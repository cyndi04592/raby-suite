'use strict';
const $=s=>document.querySelector(s);
const el=(t,c,txt)=>{const e=document.createElement(t);if(c)e.className=c;if(txt!=null)e.textContent=txt;return e;};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function toast(m){const t=$('#toast');t.textContent=window.rabyKeyText?rabyKeyText(m):m;t.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('on'),2800);}

/* ---------- 調色引擎（WebGL，瀏覽器內建） ---------- */
const BANDS=[['紅','#e5484d',0],['橙','#f08c2e',30],['黃','#e6c84a',58],['綠','#46a758',120],['青','#3fc1c9',180],['藍','#3e7bfa',225],['紫','#8e5cf7',275],['洋紅','#e24fb6',320]];
const D={shr:20,shd:25,trr:0,tra:0,trs:0,trx:0,trY:0,dfp:0,dfg:0,vm:50,vr:0,vf:50,vh:0,gs:25,gr:50,ldist:0,lca:0,pv:0,ph:0,tex:0,dz:0,exp:0,con:0,hi:0,sh:0,wh:0,bl:0,temp:0,tint:0,vib:0,sat:0,clar:0,sharp:0,smask:0,nr:0,cnr:0,vig:0,grain:0,fade:0,bw:false,hs:[0,0,0,0,0,0,0,0],hl:[0,0,0,0,0,0,0,0],hh:[0,0,0,0,0,0,0,0],cg:{sh:[0,0,0],mid:[0,0,0],hi:[0,0,0],gl:[0,0,0],bal:0,blend:50},pc:null,cv:null,cal:null,pre:null,asp:'orig',rot:0,flip:false,str:0,zoom:1,cx:0,cy:0};
const cpCg=g=>{g=g||D.cg;return{sh:[...(g.sh||[0,0,0])],mid:[...(g.mid||[0,0,0])],hi:[...(g.hi||[0,0,0])],gl:[...(g.gl||[0,0,0])],bal:g.bal||0,blend:g.blend==null?50:g.blend};};
/* 原色校正：把紅、綠、藍三個原色各自轉色相、改濃度（白色、灰色不變） */
function calMat(c){if(!c||!['rh','rs','gh','gs','bh','bs'].some(k=>c[k]))return null;const L=[.2126,.7152,.0722],k=.57735,out=[];
  [['rh','rs'],['gh','gs'],['bh','bs']].forEach(([h,sk],i)=>{const e=[0,0,0];e[i]=1;const a=(c[h]||0)/100*40*Math.PI/180,co=Math.cos(a),si=Math.sin(a),d=k*(e[0]+e[1]+e[2]);
    const cr=[k*e[2]-k*e[1],k*e[0]-k*e[2],k*e[1]-k*e[0]],r=e.map((v,j)=>v*co+cr[j]*si+k*d*(1-co)),l=L[i],m=1+(c[sk]||0)/100;out.push(...r.map(v=>l+(v-l)*m));});return out;}
const CVCH=['rgb','r','g','b'],cpCv=c=>{if(!c)return null;const o={};CVCH.forEach(k=>{if(c[k])o[k]=c[k].map(p=>[p[0],p[1]]);});return o;};
/* 曲線：單調三次內插（點跟點之間不會亂彎），回傳 256 格 */
function curveLut(pts){const P=(pts&&pts.length>=2?pts:[[0,0],[255,255]]).slice().sort((a,b)=>a[0]-b[0]),n=P.length,o=new Float32Array(256);
  const dx=[],dy=[],m=[];for(let i=0;i<n-1;i++){dx[i]=Math.max(1e-6,P[i+1][0]-P[i][0]);dy[i]=(P[i+1][1]-P[i][1])/dx[i];}
  m[0]=dy[0];m[n-1]=dy[n-2];for(let i=1;i<n-1;i++)m[i]=dy[i-1]*dy[i]<=0?0:3*(dx[i-1]+dx[i])/((2*dx[i]+dx[i-1])/dy[i-1]+(dx[i]+2*dx[i-1])/dy[i]);
  for(let x=0;x<256;x++){let y;if(x<=P[0][0])y=P[0][1];else if(x>=P[n-1][0])y=P[n-1][1];else{let i=0;while(x>P[i+1][0])i++;const h=dx[i],t=(x-P[i][0])/h,t2=t*t,t3=t2*t;y=(2*t3-3*t2+1)*P[i][1]+(t3-2*t2+t)*h*m[i]+(-2*t3+3*t2)*P[i+1][1]+(t3-t2)*h*m[i+1];}o[x]=clamp(y,0,255);}return o;}
const cps=s=>({...s,hs:[...(s.hs||D.hs)],hl:[...(s.hl||D.hl)],hh:[...(s.hh||D.hh)],cg:cpCg(s.cg),pc:s.pc?{...s.pc}:null,cv:cpCv(s.cv),cal:s.cal?{...s.cal}:null,pre:s.pre?{...s.pre}:null,mk:s.mk?s.mk.map(m=>({...m,a:{...(m.a||{})},rg:m.rg?[...m.rg]:null})):null,sp:s.sp?s.sp.map(o=>({...o})):null});
/* 每個顏色的影響範圍：跟左右兩個顏色之間線性分配，加起來剛好 1（灰色不受影響） */
const GAPL=BANDS.map((b,i)=>((b[2]-BANDS[(i+7)%8][2])+360)%360),GAPR=BANDS.map((b,i)=>((BANDS[(i+1)%8][2]-b[2])+360)%360);
function bandW(h){return BANDS.map((b,i)=>{let d=((h-b[2])%360+540)%360-180;return d<0?Math.max(0,1+d/GAPL[i]):Math.max(0,1-d/GAPR[i]);});}
function rgbHue(r,g,b){const mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;if(d<1e-4)return{h:0,s:0};let h=mx===r?((g-b)/d+6)%6:mx===g?(b-r)/d+2:(r-g)/d+4;return{h:h*60,s:d};}
const VS='attribute vec2 p;varying vec2 uvR;void main(){uvR=p*.5+.5;uvR.y=1.-uvR.y;gl_Position=vec4(p,0.,1.);}';
const FS=`precision highp float;uniform sampler2D l3;uniform float lutN,lutOn,lutAmt;varying vec2 uvR;vec2 uv;uniform float trr,tra,trs,trx,trY,ldist,lca,pv,ph,dfp,dfg;uniform sampler2D t;uniform vec2 px;uniform float exp_,con,hi,sh,wh,bl,temp,tint,vib,sat,clar,tex,dz,sharp,smask,nr,cnr,vig,grain,fade,bw,bypass,spR,spD,vgM,vgR,vgF,vgH,grS,grR;uniform float hs[8];uniform float hl[8];uniform float hh[8];uniform float hc[8];uniform float gpl[8];uniform float gr[8];uniform vec4 cgh,cgs,cgl;uniform vec2 cgb;uniform float pcOn,pcH,pcS,pcR,pcVis,cvOn,calOn;uniform mat3 calM;uniform sampler2D lut;uniform vec3 pcD;uniform float mN,mShow,asp;uniform vec4 mA[12];uniform vec4 mB[12];uniform vec4 mE[12];uniform vec4 mF[12];uniform vec4 mG[12];uniform vec4 mH[12];uniform vec2 mR[12];uniform sampler2D mtex;uniform sampler2D mtex2;
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec3 hrot(vec3 c,float a){float co=cos(a),si=sin(a);vec3 k=vec3(.57735);return c*co+cross(k,c)*si+k*dot(k,c)*(1.-co);}
vec3 chroma(float h){vec3 k=clamp(abs(mod(h/60.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.);return k-dot(k,vec3(.2126,.7152,.0722));}
float rnd(vec2 s){return fract(sin(dot(s,vec2(12.9898,78.233)))*43758.5453);}
float hue(vec3 c){float mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b)),d=mx-mn;if(d<1e-4)return 0.;float h=mx==c.r?mod((c.g-c.b)/d,6.):mx==c.g?(c.b-c.r)/d+2.:(c.r-c.g)/d+4.;return h*60.;}
vec3 lut3(vec3 c){float n=lutN,b=c.b*(n-1.),b0=floor(b),b1=min(b0+1.,n-1.),f=b-b0;vec2 xy=vec2((c.r*(n-1.)+.5)/(n*n),(c.g*(n-1.)+.5)/n);return mix(texture2D(l3,xy+vec2(b0/n,0.)).rgb,texture2D(l3,xy+vec2(b1/n,0.)).rgb,f);}
void main(){uv=uvR;vec2 q0=uvR;if(trr!=0.||tra!=0.||trs!=0.||trx!=0.||trY!=0.){vec2 d=q0-.5-vec2(trx,trY)*.5;d/=(1.+trs);float th=trr*.17453,c=cos(th),sn=sin(th),fz=abs(c)+abs(sn)*max(asp,1./asp);d/=fz;d.x*=asp;d=vec2(c*d.x+sn*d.y,-sn*d.x+c*d.y);d.x/=asp;d.x/=(1.+max(tra,0.)*.5);d.y/=(1.-min(tra,0.)*.5);q0=.5+d;uv=q0;}if(pv!=0.||ph!=0.){float a=pv*.6,b=ph*.6,sc=1./(1.+(abs(a)+abs(b))*.5);vec2 d=(q0-.5)*sc;float w=1.+a*d.y+b*d.x;uv=.5+d/w;}if(ldist!=0.){vec2 d=uv-.5;d.x*=asp;float r2=dot(d,d)/(.25*(asp*asp+1.)),k=ldist*.25,sc=k<0.?1./(1.-k):1.;d*=(1.-k*r2)*sc;d.x/=asp;uv=.5+d;}vec3 raw=texture2D(t,uv).rgb;if(lca!=0.){vec2 d=uv-.5;raw.r=texture2D(t,.5+d*(1.+lca*.006)).r;raw.b=texture2D(t,.5+d*(1.-lca*.006)).b;}if(dfp>0.||dfg>0.){vec3 W=vec3(.2126,.7152,.0722);float r=2.5;float l0=dot(raw,W),la=dot(texture2D(t,uv+vec2(px.x*r,0.)).rgb,W),lb=dot(texture2D(t,uv-vec2(px.x*r,0.)).rgb,W),lc=dot(texture2D(t,uv+vec2(0.,px.y*r)).rgb,W),ld=dot(texture2D(t,uv-vec2(0.,px.y*r)).rgb,W);float ed=max(max(la,lb),max(lc,ld))-min(min(la,lb),min(lc,ld));float E=smoothstep(.06,.22,ed);float mx=max(raw.r,max(raw.g,raw.b)),mn=min(raw.r,min(raw.g,raw.b)),ch=mx-mn;if(ch>.02&&E>0.){float h;if(mx==raw.r)h=mod((raw.g-raw.b)/ch,6.);else if(mx==raw.g)h=(raw.b-raw.r)/ch+2.;else h=(raw.r-raw.g)/ch+4.;h/=6.;float wp=smoothstep(.66,.74,h)*(1.-smoothstep(.90,.96,h)),wg=smoothstep(.17,.24,h)*(1.-smoothstep(.44,.50,h));float S=smoothstep(.02,.10,ch);float w=clamp((wp*dfp+wg*dfg)*E*S*1.6,0.,1.);raw=mix(raw,vec3(l0),w);}}if(bypass>.5){gl_FragColor=vec4(raw,1.);return;}
 float e_=exp_,cn=con,hh_=hi,ss=sh,tp=temp,tn=tint,st_=sat,cl=clar,mw=0.,rl=lum(raw),wh_=wh,bl_=bl,tx_=tex,dz_=dz,shp=sharp,nr_=nr,hu_=0.,vb_=vib;vec2 q2=vec2(uv.x*asp,uv.y);
 if(mN>0.){float gw=0.;vec4 gE=vec4(0.),gF=vec4(0.),gG=vec4(0.),gH=vec4(0.),aE=vec4(0.),aF=vec4(0.),aG=vec4(0.),aH=vec4(0.);float g0=0.;
 for(int i=0;i<12;i++){if(float(i)>=mN)break;vec4 A=mA[i],B=mB[i];float w;float iv=mod(A.y,2.),op=floor(A.y/2.+.01);
  if(A.x<.5){vec2 a=vec2(B.x*asp,B.y),d=vec2(B.z*asp,B.w)-a;float t=dot(q2-a,d)/max(dot(d,d),1e-6);w=1.-smoothstep(0.,1.,t);}
  else if(A.x>2.5){w=dot(texture2D(mtex2,uv),B);}
  else if(A.x>1.5){w=dot(texture2D(mtex,uv),B);}
  else{float co=cos(A.w),si=sin(A.w);vec2 d=vec2(uv.x-B.x,uv.y-B.y);d=vec2(d.x*co+d.y*si,-d.x*si+d.y*co);float r=length(vec2(d.x/max(B.z,1e-4),d.y/max(B.w,1e-4)));w=1.-smoothstep(1.-max(A.z,.001),1.,r);}
  if(iv>.5)w=1.-w;
  vec2 R=mR[i];if(R.x>0.||R.y<1.)w*=smoothstep(R.x-.08,R.x+.02,rl)*(1.-smoothstep(R.y-.02,R.y+.08,rl));
  if(op<.5){aE+=gw*gE;aF+=gw*gF;aG+=gw*gG;aH+=gw*gH;if(mShow>=g0&&mShow<float(i))mw=gw;gw=w;gE=mE[i];gF=mF[i];gG=mG[i];gH=mH[i];g0=float(i);}
  else if(op<1.5)gw=max(gw,w);else if(op<2.5)gw*=1.-w;else gw*=w;}
 aE+=gw*gE;aF+=gw*gF;aG+=gw*gG;aH+=gw*gH;if(mShow>=g0&&mShow<mN)mw=gw;
 e_+=aE.x;cn+=aE.y;hh_+=aE.z;ss+=aE.w;tp+=aF.x;tn+=aF.y;st_+=aF.z;cl+=aF.w;wh_+=aG.x;bl_+=aG.y;tx_+=aG.z;dz_+=aG.w;shp+=aH.x;nr_=max(0.,nr_+aH.y);hu_=aH.z;vb_+=aH.w;}
 if(nr_>0.||cnr>0.){/* 減少雜訊：附近 12 點裡，亮度跟自己接近的才拿來平均（邊緣不會糊）；顏色雜訊＝顏色取大範圍平均、亮度不動 */
  float l0=lum(raw),sg=.015+nr_*.09;vec3 acc=raw,ca=raw-l0;float ws=1.,cw=1.;
  for(int k=0;k<12;k++){float a=float(k)*2.39996,rr=1.+mod(float(k),3.);vec2 dir=vec2(cos(a),sin(a));vec3 s1=texture2D(t,uv+dir*rr*px*(1.+nr_*1.5)).rgb;float d=lum(s1)-l0,w=exp(-d*d/(sg*sg));acc+=s1*w;ws+=w;
   vec3 s2=texture2D(t,uv+dir*px*(2.+float(k)*.8)*(1.+cnr*3.)).rgb;float d2=lum(s2)-l0,w2=exp(-d2*d2/.02);ca+=(s2-lum(s2))*w2;cw+=w2;}
  vec3 dn=mix(raw,acc/ws,min(1.,nr_*1.3));if(cnr>0.)dn=mix(dn,lum(dn)+ca/cw,cnr);raw=dn;}
 vec3 c=raw;
 if(shp!=0.||cl!=0.){vec2 sr_=px*(.5+spR*2.5);vec3 n=(texture2D(t,uv+vec2(sr_.x,0.)).rgb+texture2D(t,uv-vec2(sr_.x,0.)).rgb+texture2D(t,uv+vec2(0.,sr_.y)).rgb+texture2D(t,uv-vec2(0.,sr_.y)).rgb)*.25;if(spR>.25){vec2 dg=sr_*.707;n=n*.6+(texture2D(t,uv+dg).rgb+texture2D(t,uv-dg).rgb+texture2D(t,uv+vec2(dg.x,-dg.y)).rgb+texture2D(t,uv+vec2(-dg.x,dg.y)).rgb)*.1;}float sm_=1.;if(smask>0.){vec2 q=px*2.;vec3 gx=texture2D(t,uv+vec2(q.x,q.y*.5)).rgb+texture2D(t,uv+vec2(q.x,-q.y*.5)).rgb-texture2D(t,uv-vec2(q.x,q.y*.5)).rgb-texture2D(t,uv-vec2(q.x,-q.y*.5)).rgb,gy=texture2D(t,uv+vec2(q.x*.5,q.y)).rgb+texture2D(t,uv+vec2(-q.x*.5,q.y)).rgb-texture2D(t,uv-vec2(q.x*.5,q.y)).rgb-texture2D(t,uv-vec2(-q.x*.5,q.y)).rgb;float g=(abs(lum(gx))+abs(lum(gy)))*.5;sm_=smoothstep(smask*.25,smask*.25+.08,g);}vec3 dd_=raw-n;float dl_=abs(lum(dd_));dd_*=spD<.25?mix(1./(1.+dl_*30.),1.,spD*4.):1.+(spD-.25)*1.6*(1.-smoothstep(.0,.06,dl_));c+=dd_*shp*1.6*sm_;
  vec2 r=px*9.;vec3 w=(texture2D(t,uv+r).rgb+texture2D(t,uv-r).rgb+texture2D(t,uv+vec2(r.x,-r.y)).rgb+texture2D(t,uv+vec2(-r.x,r.y)).rgb+texture2D(t,uv+vec2(r.x*1.4,0.)).rgb+texture2D(t,uv-vec2(r.x*1.4,0.)).rgb+texture2D(t,uv+vec2(0.,r.y*1.4)).rgb+texture2D(t,uv-vec2(0.,r.y*1.4)).rgb)*.125;float m=lum(raw);c+=(raw-w)*cl*.9*(1.-abs(m-.5)*1.4);}
 if(tx_!=0.){vec2 r=px*3.;vec3 w=(texture2D(t,uv+r).rgb+texture2D(t,uv-r).rgb+texture2D(t,uv+vec2(r.x,-r.y)).rgb+texture2D(t,uv+vec2(-r.x,r.y)).rgb+texture2D(t,uv+vec2(r.x*1.4,0.)).rgb+texture2D(t,uv-vec2(r.x*1.4,0.)).rgb+texture2D(t,uv+vec2(0.,r.y*1.4)).rgb+texture2D(t,uv-vec2(0.,r.y*1.4)).rgb)*.125;float m=lum(raw);c+=(raw-w)*tx_*(tx_>0.?1.6:1.)*(1.-abs(m-.5)*1.2);}
 if(dz_!=0.){vec2 r=px*30.;float k=0.;vec3 a;
  a=texture2D(t,uv).rgb;k+=min(min(a.r,a.g),a.b);a=texture2D(t,uv+r).rgb;k+=min(min(a.r,a.g),a.b);a=texture2D(t,uv-r).rgb;k+=min(min(a.r,a.g),a.b);a=texture2D(t,uv+vec2(r.x,-r.y)).rgb;k+=min(min(a.r,a.g),a.b);a=texture2D(t,uv+vec2(-r.x,r.y)).rgb;k+=min(min(a.r,a.g),a.b);
  float hz=k*.2;if(dz_>0.){float tt=max(1.-dz_*.6*hz,.4);c=(c-vec3(.92)*(1.-tt))/tt;st_+=dz_*.12;}else c=mix(c,vec3(.86),-dz_*.42*(.4+hz));}
 c.r*=1.+tp*.22;c.b*=1.-tp*.22;c.g*=1.-tn*.16;c.rb*=1.+tn*.06;
 if(calOn>.5)c=max(calM*c,0.);
 c*=pow(2.,e_);
 float l=lum(c);float l2=l+ss*.32*(1.-smoothstep(0.,.55,l))*(l+.12)+hh_*.34*smoothstep(.45,1.,l)*(l)+wh_*.22*smoothstep(.6,1.,l)+bl_*.2*(1.-smoothstep(0.,.35,l));
 c*=max(l2,0.)/max(l,1e-4);
 c=(c-.5)*(1.+cn*.8)+.5;
 c=c*(1.-fade*.22)+fade*.11;
 if(cvOn>.5){vec3 q=clamp(c,0.,1.)*(255./256.)+.5/256.;c=vec3(texture2D(lut,vec2(q.r,.5)).r,texture2D(lut,vec2(q.g,.5)).g,texture2D(lut,vec2(q.b,.5)).b);}
 l=lum(c);float mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b)),s=mx-mn;
 float h=hue(max(c,0.)),ks=0.,kl=0.,kh=0.;for(int i=0;i<8;i++){float d=mod(h-hc[i]+540.,360.)-180.;float w=d<0.?max(0.,1.+d/gpl[i]):max(0.,1.-d/gr[i]);ks+=w*hs[i];kl+=w*hl[i];kh+=w*hh[i];}
 float ws=smoothstep(.015,.12,s);
 c=hrot(c,radians(kh*30.)*ws+radians(hu_*180.));l=lum(c);c=mix(vec3(l),c,max(0.,1.+ks*ws));c*=1.+kl*(bw>.5?1.:.5)*ws;
 float pw=1.;if(pcOn>.5){float d=abs(h-pcH);d=min(d,360.-d);pw=(1.-smoothstep(pcR*.45,pcR,d))*smoothstep(.015,.1,s)*(1.-.6*smoothstep(.05,.5,abs(s-pcS)));
  c=hrot(c,radians(pcD.x*30.)*pw);l=lum(c);c=mix(vec3(l),c,max(0.,1.+pcD.y*pw));c*=1.+pcD.z*.5*pw;}
 l=clamp(lum(c),0.,1.);float m=.5+cgb.x*.25,b=.08+cgb.y*.5;float wS=1.-smoothstep(m-b-.2,m,l),wH=smoothstep(m,m+b+.2,l),wM=max(0.,1.-wS-wH);
 c+=chroma(cgh.x)*cgs.x*.3*wS+chroma(cgh.y)*cgs.y*.3*wM+chroma(cgh.z)*cgs.z*.3*wH+chroma(cgh.w)*cgs.w*.25;
 c+=vec3(cgl.x*.2*wS+cgl.y*.2*wM+cgl.z*.2*wH+cgl.w*.15);
 l=lum(c);c=mix(vec3(l),c,1.+vb_*(1.-clamp(s*1.6,0.,1.)));l=lum(c);c=mix(vec3(l),c,1.+st_);
 if(lutOn>.5)c=mix(c,lut3(clamp(c,0.,1.)),lutAmt);
 if(bw>.5)c=vec3(lum(c));
 if(pcVis>.5&&pcOn>.5)c=mix(vec3(lum(c))*.6,c,pw);
 {vec2 q=abs(uv-.5)*2.;q.x*=mix(1.,px.y/px.x,max(vgR,0.));float pe=2.+max(-vgR,0.)*6.;float d=pow(pow(q.x,pe)+pow(q.y,pe),1./pe)/pow(2.,1./pe)*1.414;
  float vin=vgM*.7,VMASK=smoothstep(vin,vin+mix(.05,1.25,vgF),d)*.85;
  if(vig>0.)c*=1.-vig*VMASK*(1.-vgH*smoothstep(.5,1.,lum(c)));else c=mix(c,vec3(1.),-vig*VMASK);}
 if(grain>0.){vec2 pc=uv/px;float cell=max(1.,(.6+grS*3.4)*max(1./px.x,1./px.y)/2000.);vec2 g=pc/cell,gi=floor(g),gf=fract(g);gf=gf*gf*(3.-2.*gf);
  float n=mix(mix(rnd(gi+.37),rnd(gi+vec2(1.,0.)+.37),gf.x),mix(rnd(gi+vec2(0.,1.)+.37),rnd(gi+vec2(1.)+.37),gf.x),gf.y);
  n=mix(n,rnd(floor(pc)+.71),grR*.7);c+=(n-.5)*grain*.16*mix(1.7,1.,grR);}
 if(mw>0.)c=mix(c,vec3(1.,.18,.25),mw*.5);
 gl_FragColor=vec4(clamp(c,0.,1.),1.);}`;
function makeGL(canvas){const gl=canvas.getContext('webgl',{preserveDrawingBuffer:true,premultipliedAlpha:false});if(!gl)return null;
  const sh=(ty,src)=>{const s=gl.createShader(ty);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s;};
  const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(pr));gl.useProgram(pr);
  const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);const loc=gl.getAttribLocation(pr,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
  const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);for(const[k,v]of[[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v);
  const lt=gl.createTexture();gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,lt);for(const[k,v]of[[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,256,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(1024));gl.activeTexture(gl.TEXTURE0);let lutKey='';
  const mt=gl.createTexture();gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,mt);for(const[k,v]of[[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));gl.activeTexture(gl.TEXTURE0);let mtKey='';
  const l3t=gl.createTexture();gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,l3t);for(const[k,v]of[[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v);gl.activeTexture(gl.TEXTURE0);let l3Key='';
  const mt2=gl.createTexture();gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,mt2);for(const[k,v]of[[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));gl.activeTexture(gl.TEXTURE0);
  const UL=new Map(),U=n=>{let u=UL.get(n);if(u===undefined)UL.set(n,u=gl.getUniformLocation(pr,n));return u;};gl.uniform1i(U('t'),0);gl.uniform1i(U('l3'),3);gl.uniform1i(U('lut'),1);gl.uniform1i(U('mtex'),2);gl.uniform1i(U('mtex2'),4);gl.uniform1fv(U('hc'),BANDS.map(b=>b[2]));gl.uniform1fv(U('gpl'),GAPL);gl.uniform1fv(U('gr'),GAPR);
  return{canvas,/* iOS 17 以前的 iPhone 一張畫布最多 4096×4096 */max:Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),window.rabyMob&&rabyMob.old?4096:1e9),
    upload(src,q){this.used=src._raw||null;this.src=src;this.q=q;q=q||1;/* 預覽縮小畫時 q＝縮小幾倍：清晰度、銳利化、顆粒的範圍照 1800 那張算，看起來才一樣 */canvas.width=src.width;canvas.height=src.height;gl.viewport(0,0,src.width,src.height);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);gl.uniform2f(U('px'),q/src.width,q/src.height);},
    draw(s,bypass){const ud=this.used;if(ud){if(bypass){/* 看調整前：原檔要換成沒調過的那張 */const src=this.src,q=this.q;if(src._raw0){this.upload(src._raw0(),q);this.used=null;try{this.draw(s,true);}finally{const c=canvas;void c;this.src=src;}this.stale=true;return;}}else{if(this.stale){this.stale=false;this.upload(this.src,this.q);}s={...s};for(const k in ud)s[k]=(s[k]||0)-ud[k];}}const f=(n,v)=>gl.uniform1f(U(n),v);f('exp_',s.exp/100);f('spR',(s.shr??20)/100);f('spD',(s.shd??25)/100);for(const k of['con','hi','sh','wh','bl','temp','tint','vib','sat','clar','sharp','vig','grain','fade'])f(k,s[k]/100);for(const k of['smask','nr','cnr','tex','dz','ldist','lca','pv','ph','dfp','dfg','trr','tra','trs','trx','trY'])f(k,(s[k]||0)/100);{const VD={vm:50,vr:0,vf:50,vh:0,gs:25,gr:50},UN={vm:'vgM',vr:'vgR',vf:'vgF',vh:'vgH',gs:'grS',gr:'grR'};for(const k in VD)f(UN[k],(s[k]==null?VD[k]:s[k])/100);}f('bw',s.bw?1:0);f('bypass',bypass?1:0);gl.uniform1fv(U('hs'),s.hs.map(v=>v/100));gl.uniform1fv(U('hl'),s.hl.map(v=>v/100));gl.uniform1fv(U('hh'),(s.hh||D.hh).map(v=>v/100));
      const g=s.cg||D.cg,Z=['sh','mid','hi','gl'];gl.uniform4fv(U('cgh'),Z.map(z=>g[z][0]));gl.uniform4fv(U('cgs'),Z.map(z=>g[z][1]/100));gl.uniform4fv(U('cgl'),Z.map(z=>g[z][2]/100));gl.uniform2f(U('cgb'),g.bal/100,g.blend/100);
      const cm=calMat(s.cal);f('calOn',cm?1:0);if(cm)gl.uniformMatrix3fv(U('calM'),false,cm);
      const cv_=window.lrEffCv?lrEffCv(s):s.cv,cvk=cv_?JSON.stringify(cv_):'';f('cvOn',cvk?1:0);if(cvk&&cvk!==lutKey){lutKey=cvk;const A=curveLut(cv_.rgb),C=['r','g','b'].map(k=>curveLut(cv_[k])),b=new Uint8Array(1024);for(let x=0;x<256;x++){const v=A[x];for(let j=0;j<3;j++){const i=Math.min(255,Math.round(v)),fr=v-Math.floor(v);const lo=C[j][Math.floor(v)],hi=C[j][Math.min(255,Math.floor(v)+1)];b[x*4+j]=Math.round(lo+(hi-lo)*fr);}b[x*4+3]=255;}
        gl.activeTexture(gl.TEXTURE1);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,256,1,0,gl.RGBA,gl.UNSIGNED_BYTE,b);gl.activeTexture(gl.TEXTURE0);}
      const pc=s.pc;f('pcOn',pc?1:0);f('pcVis',pc&&L.pcVis?1:0);if(pc){f('pcH',pc.h);f('pcS',pc.s);f('pcR',pc.r||30);gl.uniform3f(U('pcD'),(pc.dh||0)/100,(pc.ds||0)/100,(pc.dl||0)/100);}const mk=(s.mk||[]).slice(0,12),n=mk.length;f('mN',n);f('mShow',L.mkShow&&L.mkSel!=null&&L.mkSel<n&&!bypass&&canvas.id==='view'?L.mkSel:-1);f('asp',canvas.width/canvas.height);
      if(n){const A=[],B=[],E=[],F=[],G_=[],H_=[],R=[];for(let i=0;i<12;i++){const m=mk[i];if(!m){for(const q of[A,B,E,F,G_,H_])q.push(0,0,0,0);R.push(0,1);continue;}const a=m.a||{};
        A.push(m.type==='brush'?((m.ch||0)>3?3:2):m.type==='radial'?1:0,(m.inv?1:0)+2*(i>0?({add:1,sub:2,and:3})[m.op]||0:0),(m.feather==null?50:m.feather)/100,(m.rot||0)*Math.PI/180);B.push(...(m.type==='brush'?[0,1,2,3].map(c=>c===(m.ch||0)%4?1:0):m.type==='radial'?[m.cx,m.cy,m.rx,m.ry]:[m.x0,m.y0,m.x1,m.y1]));
        E.push((a.exp||0)/100,(a.con||0)/100,(a.hi||0)/100,(a.sh||0)/100);F.push((a.temp||0)/100,(a.tint||0)/100,(a.sat||0)/100,(a.clar||0)/100);G_.push((a.wh||0)/100,(a.bl||0)/100,(a.tex||0)/100,(a.dz||0)/100);H_.push((a.sharp||0)/100,(a.nr||0)/100,(a.hue||0)/100,(a.vib||0)/100);R.push(m.rg?m.rg[0]/100:0,m.rg?m.rg[1]/100:1);}
        gl.uniform4fv(U('mA[0]'),A);gl.uniform4fv(U('mB[0]'),B);gl.uniform4fv(U('mE[0]'),E);gl.uniform4fv(U('mF[0]'),F);gl.uniform4fv(U('mG[0]'),G_);gl.uniform4fv(U('mH[0]'),H_);gl.uniform2fv(U('mR[0]'),R);
        const bk=window.brushKey?brushKey(mk):'';if(bk&&bk!==mtKey){mtKey=bk;gl.activeTexture(gl.TEXTURE2);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,brushCompose(mk,0));if(mk.some(m=>m.type==='brush'&&m.ch>3)){gl.activeTexture(gl.TEXTURE4);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,brushCompose(mk,1));}gl.activeTexture(gl.TEXTURE0);}}
      {const lu=window.lrEffLut?lrEffLut(s):(s.lut&&window.LUTS&&LUTS.get(s.lut.id));f('lutOn',lu&&!bypass?1:0);if(lu){f('lutN',lu.n);f('lutAmt',lu.a!=null?lu.a:(s.lut.amt==null?100:s.lut.amt)/100);if(l3Key!==(lu.key||lu.id)){l3Key=lu.key||lu.id;gl.activeTexture(gl.TEXTURE3);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,lu.n*lu.n,lu.n,0,gl.RGBA,gl.UNSIGNED_BYTE,lu.px);gl.activeTexture(gl.TEXTURE0);}}}
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);},
    pixel(x,y){const b=new Uint8Array(4);gl.readPixels(x,canvas.height-1-y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,b);return b;},
    whole:()=>gl.drawingBufferWidth===canvas.width&&gl.drawingBufferHeight===canvas.height,
    pixels(){const w=canvas.width,h=canvas.height,b=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,b);return b;}};}
const ASPECTS={free:0,orig:0,'1:1':1,'4:5':.8,'5:4':1.25,'9:16':9/16,'16:9':16/9,'3:2':1.5,'2:3':2/3};
function geomM(ph,s,maxSide){const q=((s.rot%360)+360)%360,sw=q%180!==0,W0=sw?ph.h:ph.w,H0=sw?ph.w:ph.h,ar=(s.asp==='free'&&s.far)?s.far:(ASPECTS[s.asp]||W0/H0);
  let cw=W0,ch=W0/ar;if(ch>H0){ch=H0;cw=H0*ar;}const z=clamp(s.zoom||1,1,4);cw/=z;ch/=z;const ox=(s.cx||0)*(W0-cw)/2,oy=(s.cy||0)*(H0-ch)/2;
  const k=Math.min(1,maxSide/Math.max(cw,ch)),w=Math.max(2,Math.round(cw*k)),h=Math.max(2,Math.round(ch*k));
  const a=(s.str||0)*Math.PI/180,fill=Math.cos(Math.abs(a))+Math.sin(Math.abs(a))*Math.max(W0/H0,H0/W0);
  let M=new DOMMatrix().translate(w/2,h/2).scale(k,k).translate(-ox,-oy).rotate(a*180/Math.PI).scale(fill,fill).rotate(q);if(s.flip)M=M.scale(-1,1);return{M,w,h};}
/* 相機原檔（v449）：曝光、色溫、色調、亮部、陰影直接從原始資料沖（rabyRaw），其他滑桿照舊。c._raw＝已經用掉的調整，著色器會扣掉 */
const rawPar=s=>{const r={};for(const k in rabyRaw.ZERO)r[k]=s[k]||0;return r;},healed=s=>(s.sp&&s.sp.length)||(s.re&&s.re.length);
function rawSrc(ph,s,side){const R=ph._src&&ph._src.bm&&ph._src.raw;if(!R||!window.rabyRaw)return null;if(L.drag&&healed(s))return null;/* 有去除雜物的，拖滑桿時先用一般算法，放開再補準 */const u=rawPar(s);if(!Object.keys(u).some(k=>u[k]))return null;
  const g=geomM(ph,s,1e9),c=rabyRaw.render(R,u,healed(s)?1e9:Math.ceil((side||1e9)*Math.max(ph.w,ph.h)/Math.max(1,g.w,g.h)));return c?{c,u}:null;}
/* 整張原尺寸的照片（相機原檔用剛打開的樣子沖），用完可以 close */
const lrBmp=async p=>{if(!rabyRaw.is(p.file))return createImageBitmap(p.file,{imageOrientation:'from-image'});await lrBm.ensure(p);const R=p._src.raw,c=R&&await rabyRaw.full(p.file,R,null);return createImageBitmap(c||p.bm);};
function geom(ph,s,maxSide){const q=rawSrc(ph,s,maxSide);if(q){const o={id:ph.id,w:ph.w,h:ph.h,bm:q.c},c=geom1(o,s,maxSide);c._raw=q.u;c._raw0=()=>geom1(ph,s,maxSide);return c;}const c=geom1(ph,s,maxSide);if(ph._raw)c._raw=ph._raw;return c;}
function geom1(ph,s,maxSide){const g=geomM(ph,s,maxSide),c=document.createElement('canvas');c.width=g.w;c.height=g.h;const x=c.getContext('2d');
  x.setTransform(g.M);x.imageSmoothingQuality='high';/* 小縮圖從小張的來縮，不用每次讀整張 */const sm=maxSide<=450&&!(s.zoom>1.5)&&!healed(s)&&ph._src&&ph._src.sm;x.drawImage(sm||(window.healSrc?healSrc(ph,s):ph.bm),-ph.w/2,-ph.h/2,ph.w,ph.h);return c;}

/* ---------- 狀態 ---------- */
const L={photos:[],cur:null,before:false,noWelcome:false,clip:null,band:0,mixMode:'one',pick:null,pcVis:false,mkSel:null,mkShow:false};
let uid=1,hist=[],hi=-1,G=null,GX=null,geoKey='';
const cur=()=>L.photos.find(p=>p.id===L.cur)||null;
function commit(){hist=hist.slice(0,hi+1);hist.push({cur:L.cur,ids:L.photos.map(p=>p.id),s:L.photos.map(p=>cps(p.s))});if(hist.length>80)hist.shift();hi=hist.length-1;}
function restore(i){const h=hist[i];if(!h)return;hi=i;h.ids.forEach((id,k)=>{const p=L.photos.find(x=>x.id===id);if(p)p.s=cps(h.s[k]);});if(L.photos.some(p=>p.id===h.cur))L.cur=h.cur;render();syncUI();buildStrip();}
const undo=()=>{if(hi>0)restore(hi-1);},redo=()=>{if(hi<hist.length-1)restore(hi+1);};
/* v427 預覽順暢：照片在畫面上多大就畫多大（最多長邊 1800，放大看時一律 1800）；拖滑桿、塗遮罩跟不上時先畫小張，放開滑鼠馬上補清楚。匯出不受影響。 */
let viewBox=null,viewPend=0;L.lite=1;
function viewSide(p,s){const v=$('#view');if(!viewBox){const st=v.parentElement;viewBox=[Math.max(50,st.clientWidth-32),Math.max(50,st.clientHeight-32)];}
  const g=geomM(p,s,1800),k=Math.min(1,viewBox[0]/g.w,viewBox[1]/g.h),w=Math.round(g.w*k)+'px',h=Math.round(g.h*k)+'px';if(v.style.width!==w)v.style.width=w;if(v.style.height!==h)v.style.height=h;L.refW=g.w;
  let n=Math.min(1800,Math.ceil(Math.max(g.w,g.h)*k*(window.devicePixelRatio||1)/150)*150);if(window.lrZoomed&&lrZoomed())n=1800;return Math.max(450,Math.min(1800,Math.round(n*L.lite/50)*50));}
function feelLoad(){if(viewPend)return;viewPend=1;const t=performance.now();requestAnimationFrame(()=>requestAnimationFrame(()=>{viewPend=0;const d=performance.now()-t;if(!L.drag)return;L.slow=d>60?(L.slow||0)+1:0;if(L.slow>=2&&L.lite>.4){L.lite=L.lite>.8?.7:.4;L.slow=0;}}));}
addEventListener('pointerdown',e=>{if(e.button===0){L.drag=true;L.slow=0;}},true);
for(const t of['pointerup','pointercancel'])addEventListener(t,()=>{L.drag=false;const rh=cur();if(L.lite!==1||(rh&&rh._src&&rh._src.raw&&healed(rh.s))){L.lite=1;setTimeout(()=>{if(!L.drag)render();},60);}},true);
new ResizeObserver(()=>{viewBox=null;if(L.cur)render();}).observe($('#view').parentElement);
function render(){const p=cur();$('#welcome').style.display=(!L.photos.length&&!L.noWelcome)?'grid':'none';$('#view').style.display=p?'':'none';if(!p||!G)return;lrBm.want(p);clearTimeout(render.n);render.n=setTimeout(()=>{if(cur()===p&&!L.drag)lrBm.near(p);},400);
  const s=p.s,key=[p.id,p._src&&p._src.bm?1:0,s.asp,s.far,s.rot,s.flip,s.str,s.zoom,s.cx,s.cy,s.sp?JSON.stringify(s.sp):'',s.re?JSON.stringify(s.re):'',s.lb&&s.lb.amt>0?JSON.stringify(s.lb):'',p._src&&p._src.raw?JSON.stringify(rawPar(s))+(L.drag&&healed(s)?'d':''):''].join();const side=viewSide(p,s),k2=key+'|'+side;if(k2!==geoKey){const im=geom(p,s,side);G.upload(im,side/1800);geoKey=k2;}
  G.draw(s,L.before);if(L.drag)feelLoad();$('#badge').style.display=L.before?'':'none';clearTimeout(render.t);render.t=setTimeout(histogram,L.drag?250:120);}
/* 直方圖：先縮成小張再讀（以前每次讀整張 1800 的像素，拖滑桿會頓） */
function viewPixels(){const v=$('#view'),k=Math.min(1,320/Math.max(v.width,v.height)),c=viewPixels.c||(viewPixels.c=document.createElement('canvas')),w=Math.max(1,Math.round(v.width*k)),h=Math.max(1,Math.round(v.height*k));c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingEnabled=false;x.drawImage(v,0,0,w,h);return x.getImageData(0,0,w,h).data;}
function histogram(){if(!G||!cur())return;const b=viewPixels(),h=new Uint32Array(256),step=Math.max(4,Math.floor(b.length/4/60000)*4);for(let i=0;i<b.length;i+=step)h[Math.round(b[i]*.2126+b[i+1]*.7152+b[i+2]*.0722)]++;
  const c=$('#hist'),x=c.getContext('2d'),mx=Math.max(...h.slice(2,254))||1;x.clearRect(0,0,c.width,c.height);x.fillStyle='#9a9ca6';for(let i=0;i<256;i++){const v=Math.min(1,h[i]/mx)*c.height;x.fillRect(i*c.width/256,c.height-v,c.width/256+.5,v);}}

/* ---------- 匯入、匯出 ---------- */
/* v427 照片記憶體：以前每張照片都把長邊 4096 的畫面留在記憶體（一張約 45MB），66 張就吃 2.9GB，幾百張會把瀏覽器撐爆。
   現在每張留一張小的（長邊 900）＋最近用過的才留大的，超過上限就放掉最久沒用的，點到那張時在背景重新讀（先顯示小的，讀好自動變清楚）。
   讀檔和縮圖在背景（Web Worker）做，匯入時畫面不會停住。
   `p.bm`＝目前有的那張（大的或小的，寬高不一定等於 p.w／p.h，畫的時候一定要寫明 p.w、p.h）；匯出、印樣這類要清楚的先 `await lrBm.ensure(p,要的長邊)`。 */
const lrBm=(function(){const SM=900,CAP=()=>Math.min(4096,(G&&G.max)||4096),dm=navigator.deviceMemory,LIMIT=(dm&&dm<=4?250:dm>=8?600:400)*1048576,LIST=[];let seq=0;
  const code='onmessage=async e=>{const{id,file,cap,sm,full}=e.data;try{let b;try{b=await createImageBitmap(file,{imageOrientation:"from-image"})}catch(x){b=await createImageBitmap(file)}const ow=b.width,oh=b.height,rs=async(q,c)=>{const k=c/Math.max(q.width,q.height);return createImageBitmap(q,{resizeWidth:Math.max(1,Math.round(q.width*k)),resizeHeight:Math.max(1,Math.round(q.height*k)),resizeQuality:"high"})};if(Math.max(ow,oh)>cap){const n=await rs(b,cap);b.close();b=n}const w=b.width,h=b.height;let s=null;if(sm&&Math.max(w,h)>sm)s=await rs(b,sm);const t=[b];if(s)t.push(s);postMessage({id,bm:b,sm:s,ow,oh,w,h},t)}catch(x){postMessage({id,err:String(x&&x.message||x)})}}';
  let pool=null;const queue=[],wait=new Map();
  function start(){if(pool)return;pool=[];try{const u=URL.createObjectURL(new Blob([code],{type:'text/javascript'})),n=Math.max(1,Math.min(3,Math.floor((navigator.hardwareConcurrency||4)/2)));for(let i=0;i<n;i++){const w=new Worker(u);w.busy=false;w.onmessage=e=>{const d=e.data,q=wait.get(d.id);wait.delete(d.id);w.busy=false;next();if(q)d.err?q.rej(new Error(d.err)):q.res(d);};w.onerror=()=>{const q=wait.get(w.job);wait.delete(w.job);pool=pool.filter(x=>x!==w);if(q)q.rej(new Error('背景讀取失敗'));next();};pool.push(w);}}catch(e){pool=[];}}
  function next(){if(!pool.length){queue.splice(0).forEach(q=>q.rej(new Error('no worker')));return;}for(const w of pool){if(w.busy||!queue.length)continue;const q=queue.shift();w.busy=true;w.job=q.m.id;wait.set(q.m.id,q);w.postMessage(q.m);}}
  /* 背景不能用（很舊的瀏覽器）就照原本的方式在前景讀 */
  async function slow(f){let b;try{b=await createImageBitmap(f,{imageOrientation:'from-image'});}catch(e){b=await createImageBitmap(f);}const ow=b.width,oh=b.height,cap=CAP();if(Math.max(ow,oh)>cap){const k=cap/Math.max(ow,oh);b=await createImageBitmap(b,{resizeWidth:Math.round(ow*k),resizeHeight:Math.round(oh*k),resizeQuality:'high'});}
    let sm=null;if(Math.max(b.width,b.height)>SM){const k=SM/Math.max(b.width,b.height);sm=await createImageBitmap(b,{resizeWidth:Math.round(b.width*k),resizeHeight:Math.round(b.height*k),resizeQuality:'high'});}return{bm:b,sm,ow,oh,w:b.width,h:b.height};}
  const decode=(file,front)=>{if(window.rabyRaw&&rabyRaw.is(file))return rabyRaw.open(file,CAP(),SM);start();return new Promise((res,rej)=>{const q={m:{id:++seq,file,cap:CAP(),sm:SM},res,rej};front?queue.unshift(q):queue.push(q);next();}).catch(()=>slow(file));};
  const bytes=b=>b.width*b.height*4,rb=s=>s.raw?s.raw.half.data.byteLength:0;
  function trim(keep){let sum=0;for(const s of LIST)if(s.bm)sum+=bytes(s.bm)+rb(s);if(sum<=LIMIT)return;const c=cur(),cs=c&&c._src;for(const s of[...LIST].filter(s=>s.bm&&s.sm&&s!==keep&&s!==cs).sort((a,b)=>a.use-b.use)){sum-=bytes(s.bm)+rb(s);s.bm.close();s.bm=null;s.raw=null;if(sum<=LIMIT)return;}}
  function bind(p,src){p._src=src;Object.defineProperty(p,'bm',{configurable:true,enumerable:false,get(){return this._src.bm||this._src.sm;},set(v){this._src={bm:v,sm:null,file:this.file,use:++seq};}});return p;}
  function add(p,d){const src={bm:d.bm,sm:d.sm,raw:d.raw||null,file:p.file,use:++seq};LIST.push(src);bind(p,src);trim(src);return p;}
  function load(p,front){const s=p._src;if(!s)return Promise.resolve();s.use=++seq;if(s.bm)return Promise.resolve();return s.ing||(s.ing=decode(s.file,front).then(d=>{s.bm=d.bm;s.raw=d.raw||null;if(d.sm)d.sm.close();s.use=++seq;s.ing=null;trim(s);},()=>{s.ing=null;}));}
  /* 目前這張：沒有大的就在背景讀，讀好重畫；前後一張也先準備好 */
  function want(p){const s=p._src;if(!s)return;if(s.bm){s.use=++seq;return;}load(p,true).then(()=>{if(L.cur===p.id&&s.bm){geoKey='';render();}});}
  return{decode,add,bind,want,ensure:async(p,side)=>{if(!p||!p._src||(side&&side<=SM&&p._src.sm))return;for(let i=0;i<3&&!p._src.bm;i++)await load(p,true);},near(p){const L2=window.lrVisible?lrVisible():L.photos,i=L2.indexOf(p);for(const q of[L2[i+1],L2[i-1]])if(q)load(q);},stat:()=>({photos:LIST.length,full:LIST.filter(s=>s.bm).length,mb:Math.round(LIST.reduce((a,s)=>a+(s.bm?bytes(s.bm)+rb(s):0)+(s.sm?bytes(s.sm):0),0)/1048576)})};})();
window.lrBm=lrBm;
/* 原檔沒有相機的銳利化和降雜訊，剛打開先給一點（跟專業軟體一樣，滑桿看得到、可以改） */
const RAW_DEF=e=>({sharp:25,cnr:e&&e.iso>=3200?40:20,nr:e&&e.iso>=6400?20:0}),rawDet=p=>p&&p._src&&p.file&&window.rabyRaw&&rabyRaw.is(p.file)&&p.rawOn?RAW_DEF(p.exif):{sharp:0};
async function addFiles(files){let n=0,nj=0;const ok=[...files].filter(f=>f.type.startsWith('image/')||/\.(jpe?g|png|webp|avif|bmp)$/i.test(f.name)||(window.rabyRaw&&rabyRaw.is(f))),jobs=ok.map(f=>{const j=lrBm.decode(f);j.catch(()=>{});return j;});
  for(let i=0;i<ok.length;i++){const f=ok[i];try{const d=await jobs[i],pic=d.sm||d.bm,t=document.createElement('canvas'),k=240/Math.max(pic.width,pic.height);t.width=pic.width*k;t.height=pic.height*k;const tx=t.getContext('2d');tx.imageSmoothingQuality='high';tx.drawImage(pic,0,0,t.width,t.height);
      const p=lrBm.add({id:uid++,file:f,name:f.name.replace(/\.[^.]+$/,''),w:d.w,h:d.h,ow:d.ow,oh:d.oh,thumb:t.toDataURL('image/jpeg',.7),s:cps(D)},d);if(d.exif!==undefined&&d.exif)p.exif=d.exif;if(d.raw){p.rawOn=true;Object.assign(p.s,RAW_DEF(d.exif));}if(d.jpgOnly)nj++;L.photos.push(p);if(!L.cur||n===0)L.cur=p.id;n++;
      if(ok.length>6){if(n===1){L.noWelcome=true;render();}if(n%5===0)toast(`讀取照片 ${i+1}／${ok.length}`);}}catch(e){toast('無法讀取：'+f.name+'（檔案可能壞了，或是這台相機的原檔還不支援）');}}
  if(n){L.noWelcome=true;commit();buildStrip();syncUI();render();toast(nj?`已加入 ${n} 張。其中 ${nj} 張這種相機的原檔還不能直接沖，先用相機存在檔案裡的 JPG 開`:`已加入 ${n} 張照片`);}}
function download(blob,name){const a=el('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),8000);}
/* v57：匯出用原檔的完整解析度（畫面預覽用的是長邊 4096 的版本；以前匯出也被限制在 4096，A7III 的 6000×4000 會變小） */
/* v429 一次匯出很多張：這張在上色、壓縮檔案時，先把下一張原檔讀進來（最多只多留一張）。lrQueue(清單)＝開始，lrQueue(null)＝結束 */
let FPN=null,FPQ=null;function lrQueue(list){if(FPQ){FPQ.pr.then(r=>{if(r)r.bm.close();},()=>0);FPQ=null;}FPN=list&&list.length>1?new Map(list.map((p,i)=>[p,list[i+1]])):null;}
function fullNext(p,side){const n=FPN&&FPN.get(p);if(!n||FPQ)return;const pr=fullPh0(n,side);pr.catch(()=>0);FPQ={p:n,side,pr};}
async function fullPh(p,side){const q=FPQ;if(q){FPQ=null;if(q.p===p&&q.side===side)return q.pr;q.pr.then(r=>{if(r)r.bm.close();},()=>0);}return fullPh0(p,side);}
async function fullPh0(p,side){const rw=p.file&&window.rabyRaw&&rabyRaw.is(p.file);if(rw){await lrBm.ensure(p);const R=p._src&&p._src.raw;if(!R)return null;if(Math.min(side,GX.max)<=Math.max(p.w,p.h))return null;const u=rawPar(p.s);let c=await rabyRaw.full(p.file,R,u);if(!c)return null;const cap=Math.min(GX.max,side);if(Math.max(c.width,c.height)>cap){const k=cap/Math.max(c.width,c.height);const b=await createImageBitmap(c,{resizeWidth:Math.round(c.width*k),resizeHeight:Math.round(c.height*k),resizeQuality:'high'});c.width=1;c=b;}else c.close=()=>{c.width=1;};return{id:'full'+p.id,bm:c,w:c.width,h:c.height,_raw:u};}
  const big=Math.max(p.ow||p.w,p.oh||p.h);if(!p.file||big<=Math.max(p.w,p.h)||Math.min(side,GX.max)<=Math.max(p.w,p.h))return null;
  let bm;try{bm=await createImageBitmap(p.file,{imageOrientation:'from-image'});}catch(e){try{bm=await createImageBitmap(p.file);}catch(e2){return null;}}
  const cap=Math.min(GX.max,side);if(Math.max(bm.width,bm.height)>cap){const k=cap/Math.max(bm.width,bm.height),b2=await createImageBitmap(bm,{resizeWidth:Math.round(bm.width*k),resizeHeight:Math.round(bm.height*k),resizeQuality:'high'});bm.close();bm=b2;}
  return{id:'full'+p.id,bm,w:bm.width,h:bm.height};}
async function renderBlob(p){if(!GX)GX=makeGL(document.createElement('canvas'));if(window.brushPreload)await brushPreload(p.s);const side=+$('#expSide').value||99999,fp=await fullPh(p,side);if(!fp)await lrBm.ensure(p);let src;try{src=geom(fp||p,p.s,Math.min(side,GX.max));}finally{if(fp){fp.bm.close();window.healDrop&&healDrop(fp.id);}}fullNext(p,side);GX.upload(src);GX.draw(p.s,false);
  const out=document.createElement('canvas');out.width=src.width;out.height=src.height;const x=out.getContext('2d');/* v429：直接從顯示卡畫過來，不用把整張像素讀回來再放回去 */if(GX.whole())x.drawImage(GX.canvas,0,0);else{const b=GX.pixels(),id=x.createImageData(src.width,src.height),rw=src.width*4;for(let y=0;y<src.height;y++)id.data.set(b.subarray((src.height-1-y)*rw,(src.height-y)*rw),y*rw);x.putImageData(id,0,0);}
  if(window.lrPost)await lrPost(out,p);const fmt=$('#expFmt').value,blob=await new Promise(r=>out.toBlob(r,fmt,window.lrQ?lrQ():.93)),ext=fmt==='image/png'?'png':'jpg';return{blob,name:window.lrName?lrName(p,ext):p.name+'-調色.'+ext};}
async function exportOne(p){const r=await renderBlob(p);download(r.blob,r.name);}
async function exportAll(all){const list=all?L.photos:[cur()].filter(Boolean);if(!list.length)return toast('還沒有加入照片');try{lrQueue(list);for(const p of list){await exportOne(p);if(list.length>1)await new Promise(r=>setTimeout(r,350));}lrQueue(null);toast(list.length>1?`已匯出 ${list.length} 張（瀏覽器若詢問，請允許下載多個檔案）`:'已匯出');}catch(e){lrQueue(null);toast('匯出失敗：'+e.message);}}

/* ---------- 預設集與指令 ---------- */
const PRE_BASIC=[['原圖',{}],['鮮豔',{vib:45,sat:10,con:15,clar:15}],['淡雅清新',{exp:35,con:-20,hi:-25,sh:35,temp:-8,tint:4,sat:-12,fade:35}],['電影青橘',{con:22,hi:-20,sh:15,temp:10,vib:20,vig:22,hs:[0,35,0,-25,30,25,0,0],hl:[0,10,0,-10,-10,-15,0,0]}],['復古底片',{con:-10,fade:55,temp:18,sat:-18,grain:45,vig:20}],['黑白高對比',{bw:true,con:45,clar:30,bl:-20,wh:15,grain:18}],['暖陽',{temp:32,exp:12,vib:20,hi:-12,sh:12}],['冷調',{temp:-30,con:12,sat:-8,clar:12}],['美食',{exp:12,con:18,vib:40,temp:8,clar:22,sharp:25,hs:[15,25,15,0,0,0,0,0]}],['人像柔和',{exp:15,con:-8,hi:-18,sh:18,clar:-25,vib:12,temp:5,hl:[5,12,0,0,0,0,0,0]}],['夜景',{exp:25,hi:-45,sh:45,clar:20,vib:25,temp:-6,sharp:20}],['霧面',{fade:60,con:-18,sat:-22,sh:20}]];
/* 大師風格：學專業攝影師的調法（白平衡→亮度→曲線→顏色混合→原色校正→分區上色），名字是自己取的 */
const B8=o=>{const r=[0,0,0,0,0,0,0,0];for(const k in o)r['紅橙黃綠青藍紫洋'.indexOf(k)]=o[k];return r;};
/* 大師風格（v29 重做）：學高質感商業攝影（品牌棚拍、時尚雜誌、自然光人像）的調法。
   原則：白要乾淨不偏色、膚色先保護（橙色降飽和、提亮）、對比用曲線做柔和的「底部微抬」、分區上色只加一點點。 */
const PZ={sh:[0,0,0],mid:[0,0,0],hi:[0,0,0],gl:[0,0,0],bal:0,blend:50};
const CG=o=>({...PZ,...o});
const PRE_MASTER=[
 ['商業棚拍','純淨白棚',{exp:10,con:-5,hi:-30,wh:15,sh:15,bl:-5,temp:-3,vib:8,sat:-6,clar:5,hs:B8({橙:-8}),hl:B8({紅:5,橙:12}),cv:{rgb:[[0,6],[64,62],[192,198],[255,255]]}}],
 ['商業棚拍','奶油膚光',{exp:8,con:-8,hi:-25,sh:18,temp:8,tint:3,vib:5,sat:-10,hs:B8({橙:-12,黃:-15}),hl:B8({橙:15}),cg:CG({sh:[30,6,0],hi:[40,10,0]}),cv:{rgb:[[0,14],[128,132],[255,250]]}}],
 ['商業棚拍','鮮明撞色',{con:18,hi:-20,sh:10,bl:-12,vib:25,sat:5,clar:10,hs:B8({紅:5,橙:-8,綠:10,藍:8}),hl:B8({紅:-4,橙:6}),cv:{rgb:[[0,0],[64,56],[192,202],[255,255]]}}],
 ['商業棚拍','清透商品',{exp:5,con:10,hi:-35,wh:20,sh:20,bl:-15,temp:-4,vib:12,clar:15,sharp:25,cv:{rgb:[[0,2],[64,60],[192,200],[255,255]]}}],
 ['時尚雜誌','灰調高級',{con:10,sat:-35,vib:-5,temp:-2,tint:-3,clar:10,fade:10,hl:B8({橙:10}),cg:CG({sh:[200,8,0],hi:[40,6,0]}),cv:{rgb:[[0,16],[70,62],[190,196],[255,246]]}}],
 ['時尚雜誌','冷白極簡',{exp:12,con:-5,hi:-30,sh:20,temp:-12,tint:-2,sat:-15,hh:B8({綠:15}),hs:B8({黃:-25,綠:-30}),hl:B8({橙:12}),cg:CG({sh:[210,10,0],hi:[200,4,0]}),cv:{rgb:[[0,10],[128,134],[255,252]]}}],
 ['時尚雜誌','復古暖棕',{con:8,temp:12,tint:4,sat:-15,hh:B8({黃:-10,綠:-20}),hs:B8({綠:-30,藍:-35}),hl:B8({橙:8}),cg:CG({sh:[25,14,0],mid:[35,8,0],hi:[45,12,0]}),cv:{rgb:[[0,18],[64,60],[192,196],[255,240]]}}],
 ['時尚雜誌','濃郁時裝',{exp:-8,con:25,hi:-20,bl:-15,sat:5,vib:10,vig:15,hs:B8({紅:6,橙:-8}),hl:B8({紅:-6,橙:6,藍:-15}),cg:CG({sh:[220,12,-3],hi:[30,8,0]}),cv:{rgb:[[0,4],[64,50],[192,200],[255,250]]}}],
 ['自然光','午後窗光',{con:15,hi:-30,sh:5,bl:-8,temp:14,tint:2,vib:10,sat:-5,vig:10,hh:B8({綠:-15}),hs:B8({橙:5,綠:-20}),cg:CG({sh:[200,8,-2],hi:[40,18,2]})}],
 ['自然光','晨光透亮',{exp:18,con:-10,hi:-35,sh:30,temp:-4,tint:4,vib:6,sat:-8,clar:-8,hl:B8({橙:15}),cg:CG({hi:[35,6,0]}),cv:{rgb:[[0,12],[128,140],[255,252]]}}],
 ['自然光','綠意自然',{con:5,hi:-30,sh:20,temp:4,tint:-4,vib:10,hh:B8({黃:-8,綠:-12}),hs:B8({黃:-10,綠:-20}),hl:B8({綠:10}),cg:CG({sh:[160,8,0],hi:[45,8,0]})}],
 ['膠片質感','柔和膠片',{con:-5,temp:6,sat:-8,fade:15,grain:18,hh:B8({綠:-10,藍:-10}),hs:B8({綠:-18,藍:-15}),hl:B8({橙:8}),cg:CG({sh:[190,10,0],hi:[40,12,0]}),cv:{rgb:[[0,22],[64,70],[192,192],[255,242]]}}],
 ['膠片質感','清新綠調',{con:8,temp:-2,tint:-6,fade:10,grain:15,hh:B8({黃:10,綠:15}),hs:B8({紅:-5,綠:-10}),cal:{gh:-10},cg:CG({sh:[170,14,0],hi:[50,8,0]}),cv:{rgb:[[0,18],[128,128],[255,244]]}}],
 ['膠片質感','復古拍立得',{exp:8,con:-12,temp:8,sat:-18,fade:30,grain:18,vig:15,cg:CG({sh:[190,14,4],hi:[50,18,0]}),cv:{rgb:[[0,34],[128,134],[255,232]]}}],
 ['氛圍電影','青橙電影',{con:15,hi:-25,sh:10,bl:-8,vib:10,hh:B8({黃:-25,綠:30,藍:-30}),hs:B8({橙:10,綠:-30}),cal:{bh:-15},cg:CG({sh:[195,22,-3],hi:[35,18,0],bal:-10}),cv:{rgb:[[0,10],[60,52],[190,200],[255,246]]}}],
 ['氛圍電影','暗調情緒',{exp:-15,con:20,hi:-25,sh:-5,bl:-10,temp:-6,sat:-20,clar:10,vig:25,grain:10,cg:CG({sh:[205,18,-4],mid:[200,6,0],hi:[40,8,0]}),cv:{rgb:[[0,10],[64,52],[200,206],[255,236]]}}],
 ['氛圍電影','夜色霓虹',{exp:8,hi:-40,sh:25,temp:-15,tint:10,vib:25,clar:15,hh:B8({藍:15,紫:10}),hs:B8({橙:-15,藍:20,紫:20,洋:15}),cg:CG({sh:[235,22,0],hi:[320,10,0]})}],
 ['黑白','時裝黑白',{bw:true,con:30,clar:15,bl:-15,wh:10,grain:10,hl:B8({紅:10,橙:15}),cv:{rgb:[[0,4],[64,52],[192,204],[255,255]]}}],
 ['黑白','柔霧黑白',{bw:true,con:-10,hi:-20,sh:15,fade:18,grain:12,cv:{rgb:[[0,22],[128,132],[255,246]]}}]
];
const PRESETS=[...PRE_BASIC.map(p=>[p[0],p[1],'基本']),...PRE_MASTER.map(p=>[p[1],p[2],p[0]])];
const PGROUPS=['商業棚拍','時尚雜誌','自然光','膠片質感','氛圍電影','黑白','基本'];
/* 套風格（k＝強度 0～1）：數值照比例縮，曲線往直線靠，分區上色濃度跟亮暗縮 */
function presetState(pr,keep,k){const v=pr[1],o=Object.assign(cps(D),keep),bs=keep.base||{};for(const key in bs)if(NUM[key])o[key]=bs[key];for(const key in NUM)if(typeof v[key]==='number')o[key]=clamp(Math.round(v[key]*k)+(bs[key]||0),NUM[key][0],NUM[key][1]);if(v.bw)o.bw=true;
  for(const a of['hs','hl','hh'])if(v[a])o[a]=v[a].map(x=>Math.round(x*k));
  if(v.cg){const g=cpCg(v.cg);for(const z of['sh','mid','hi','gl']){g[z][1]=Math.round(g[z][1]*k);g[z][2]=Math.round(g[z][2]*k);}g.bal=Math.round(g.bal*k);o.cg=g;}
  if(v.cv){o.cv={};for(const ch in v.cv)o.cv[ch]=v.cv[ch].map(([x,y])=>[x,Math.round(x+(y-x)*k)]);}
  if(v.cal){o.cal={};for(const c in v.cal)o.cal[c]=Math.round(v.cal[c]*k);}
  o.pre={name:pr[0],k:Math.round(k*100)};return o;}
const CMDS={};function reg(id,label,params,run){CMDS[id]={id,label,params,run};}
const NUM={shr:[0,100],shd:[0,100],trr:[-100,100],tra:[-100,100],trs:[-50,50],trx:[-100,100],trY:[-100,100],dfp:[0,100],dfg:[0,100],vm:[0,100],vr:[-100,100],vf:[0,100],vh:[0,100],gs:[0,100],gr:[0,100],tex:[-100,100],dz:[-100,100],exp:[-300,300],con:[-100,100],hi:[-100,100],sh:[-100,100],wh:[-100,100],bl:[-100,100],temp:[-100,100],tint:[-100,100],vib:[-100,100],sat:[-100,100],clar:[-100,100],sharp:[0,100],smask:[0,100],nr:[0,100],cnr:[0,100],ldist:[-100,100],lca:[-100,100],pv:[-100,100],ph:[-100,100],vig:[-100,100],grain:[0,100],fade:[0,100]};
function need(){const p=cur();if(!p)throw new Error('請先加入照片');return p;}
reg('develop.set','調整目前這張照片（沒寫到的項目不變）','exp（曝光 -300 到 300，100＝一級）, con（對比）, hi（亮部）, sh（陰影）, wh（白色）, bl（黑色）, temp（色溫，正值偏暖）, tint（色調，正值偏洋紅）, vib（鮮豔度）, sat（飽和度）, clar（清晰度）, tex（紋理：正＝細節更立體、負＝皮膚變柔）, dz（去除霧氣：正＝更通透、負＝加霧）, sharp（銳利 0-100）, smask（只銳利邊緣 0-100，越大平坦處越不銳利）, nr（減少雜訊 0-100）, cnr（減少顏色雜訊 0-100）, vig（暗角，正值變暗）, grain（顆粒 0-100）, fade（褪色 0-100）, bw（黑白 true/false）；以上除曝光外都是 -100 到 100',a=>{const s=need().s;for(const k in NUM)if(a[k]!=null&&isFinite(+a[k]))s[k]=clamp(Math.round(+a[k]),NUM[k][0],NUM[k][1]);if(a.bw!=null)s.bw=!!a.bw;});
reg('develop.color','調整單一顏色的色相、飽和度和明亮度（例如把橘色往紅推、天空藍變深）','color（紅、橙、黃、綠、青、藍、紫、洋紅）, hue（-100 到 100，負值往前一個顏色偏、正值往後一個顏色偏，100＝轉 30 度）, sat（-100 到 100）, lum（-100 到 100）',a=>{const i=BANDS.findIndex(b=>b[0]===a.color);if(i<0)throw new Error('沒有這個顏色');const s=need().s;if(a.hue!=null)s.hh[i]=clamp(Math.round(+a.hue),-100,100);if(a.sat!=null)s.hs[i]=clamp(Math.round(+a.sat),-100,100);if(a.lum!=null)s.hl[i]=clamp(Math.round(+a.lum),-100,100);});
const ZONES={shadows:'sh',mid:'mid',highlights:'hi',all:'gl','暗部':'sh','中間調':'mid','亮部':'hi','整體':'gl'};
reg('develop.grade','分區上色：替暗部、中間調、亮部或整張加一點顏色（例如暗部偏青、亮部偏橘）','zone（shadows 暗部、mid 中間調、highlights 亮部、all 整體）, hue（0-359 色相角度：0 紅、30 橙、60 黃、120 綠、180 青、220 藍、280 紫）, sat（0 到 100，顏色濃度）, lum（-100 到 100 亮暗）, balance（-100 到 100，正值讓亮部範圍變大）, blend（0 到 100，三區交界多柔和）',a=>{const g=need().s.cg;if(a.zone!=null){const z=ZONES[a.zone];if(!z)throw new Error('zone 只能是 shadows、mid、highlights、all');const v=g[z];if(a.hue!=null)v[0]=((Math.round(+a.hue)%360)+360)%360;if(a.sat!=null)v[1]=clamp(Math.round(+a.sat),0,100);if(a.lum!=null)v[2]=clamp(Math.round(+a.lum),-100,100);}if(a.balance!=null)g.bal=clamp(Math.round(+a.balance),-100,100);if(a.blend!=null)g.blend=clamp(Math.round(+a.blend),0,100);});
reg('develop.pointColor','自選顏色：只改照片裡某一個特定顏色（例如只改這件衣服的顏色、皮膚色）','hue（0-359 要改的顏色）或 x、y（0 到 1，從照片上這個位置取色）, sat（0 到 1，要改的顏色有多鮮豔，取色時自動帶）, shiftHue（-100 到 100）, shiftSat（-100 到 100）, shiftLum（-100 到 100）, range（10 到 90 度，範圍多寬）, clear（true 清除）',a=>{const s=need().s;if(a.clear){s.pc=null;return;}
  if(a.x!=null&&a.y!=null){const c=pickAt(+a.x,+a.y,true),r=rgbHue(c[0]/255,c[1]/255,c[2]/255);if(r.s<.04)throw new Error('這個位置幾乎是灰色，挑一個有顏色的地方');s.pc={...(s.pc||{dh:0,ds:0,dl:0,r:30}),h:r.h,s:r.s,rgb:[c[0],c[1],c[2]]};}
  else if(a.hue!=null){const h=((+a.hue%360)+360)%360;s.pc={...(s.pc||{dh:0,ds:0,dl:0,r:30}),h,s:a.sat!=null?clamp(+a.sat,0,1):.5};}
  if(!s.pc)throw new Error('先告訴我要改哪個顏色（hue 或 x、y）');if(a.shiftHue!=null)s.pc.dh=clamp(Math.round(+a.shiftHue),-100,100);if(a.shiftSat!=null)s.pc.ds=clamp(Math.round(+a.shiftSat),-100,100);if(a.shiftLum!=null)s.pc.dl=clamp(Math.round(+a.shiftLum),-100,100);if(a.range!=null)s.pc.r=clamp(Math.round(+a.range),10,90);});
const CVN={rgb:'rgb',all:'rgb','全部':'rgb',r:'r','紅':'r',g:'g','綠':'g',b:'b','藍':'b'};
const CURVES={'加對比':[[0,0],[64,52],[192,206],[255,255]],'柔和':[[0,0],[64,74],[192,184],[255,255]],'底片褪色':[[0,34],[70,72],[190,196],[255,236]],'提亮暗部':[[0,0],[48,72],[160,178],[255,255]],'壓暗亮部':[[0,0],[96,92],[200,180],[255,232]]};
reg('develop.curve','曲線：調整從暗到亮每一段的亮度（也能分紅綠藍調顏色）','channel（rgb 全部、r 紅、g 綠、b 藍）, points（點的清單，每點 [原本亮度, 改成亮度]，0-255，例如 [[0,0],[64,52],[192,206],[255,255]] 是加對比）或 preset（'+Object.keys(CURVES).join('、')+'）, reset（true 這條還原、all 全部還原）',a=>{const s=need().s;if(a.reset==='all'){s.cv=null;return;}const ch=CVN[a.channel||'rgb'];if(!ch)throw new Error('channel 只能是 rgb、r、g、b');
  let pts=a.preset?CURVES[a.preset]:a.points;if(a.reset)pts=null;else{if(!Array.isArray(pts)||pts.length<2)throw new Error('至少要兩個點，或用 preset');pts=pts.map(p=>[clamp(Math.round(+p[0]),0,255),clamp(Math.round(+p[1]),0,255)]).sort((x,y)=>x[0]-y[0]);}
  const cv=cpCv(s.cv)||{};if(pts)cv[ch]=pts;else delete cv[ch];s.cv=Object.keys(cv).length?cv:null;});
/* 從照片取色：raw=true 取沒調色前的顏色（自選顏色要用調色前的，才會跟著畫面算） */
function pickAt(fx,fy,raw){if(!G)throw new Error('這個瀏覽器不支援調色');const cv=$('#view'),x=clamp(Math.round(fx*(cv.width-1)),0,cv.width-1),y=clamp(Math.round(fy*(cv.height-1)),0,cv.height-1);const p=cur();
  if(raw){const s=p.s,tmp={...cps(D),exp:s.exp,con:s.con,hi:s.hi,sh:s.sh,wh:s.wh,bl:s.bl,temp:s.temp,tint:s.tint,fade:s.fade};G.draw(tmp,false);const c=G.pixel(x,y);G.draw(s,L.before);return c;}
  return G.pixel(x,y);}
reg('develop.preset','套用風格（大師風格或基本風格）','name（'+PRESETS.map(p=>p[0]).join('、')+'）, strength（強度 0 到 100，預設 100）',a=>{const pr=PRESETS.find(p=>p[0]===a.name);if(!pr)throw new Error('沒有這個風格');const p=need(),s=p.s,g={asp:s.asp,rot:s.rot,flip:s.flip,str:s.str,zoom:s.zoom,cx:s.cx,cy:s.cy,base:s.base,mk:s.mk,sp:s.sp,lut:s.lut,prof:s.prof,sharp:rawDet(cur()).sharp,nr:s.nr||0,cnr:s.cnr||0,smask:s.smask||0,ldist:s.ldist||0,lca:s.lca||0,dfp:s.dfp||0,dfg:s.dfg||0,pv:s.pv||0,ph:s.ph||0,lb:s.lb||null};p.s=presetState(pr,g,clamp(a.strength==null?100:+a.strength,0,150)/100);});
reg('develop.calibrate','原色校正（進階）：把照片裡的紅、綠、藍三個原色整體轉色相或改濃度，日系藍綠調常用（綠往藍推、藍往綠推）','redHue, redSat, greenHue, greenSat, blueHue, blueSat（都是 -100 到 100）',a=>{const s=need().s,c={...(s.cal||{})};const m={redHue:'rh',redSat:'rs',greenHue:'gh',greenSat:'gs',blueHue:'bh',blueSat:'bs'};for(const k in m)if(a[k]!=null)c[m[k]]=clamp(Math.round(+a[k]),-100,100);s.cal=Object.values(c).some(v=>v)?c:null;});
function autoEnhance(p){if(!G)throw new Error('這個瀏覽器不支援調色');const keep=p.s;p.s=Object.assign(cps(D),{ldist:keep.ldist||0,lca:keep.lca||0,dfp:keep.dfp||0,dfg:keep.dfg||0,pv:keep.pv||0,ph:keep.ph||0,trr:keep.trr||0,tra:keep.tra||0,trs:keep.trs||0,trx:keep.trx||0,trY:keep.trY||0,asp:keep.asp,rot:keep.rot,flip:keep.flip,str:keep.str,zoom:keep.zoom,cx:keep.cx,cy:keep.cy});geoKey='';render();G.draw(p.s,false);p.s.mk=keep.mk||null;p.s.sp=keep.sp||null;p.s.lb=keep.lb||null;if(keep.lut)p.s.lut=keep.lut;if(keep.prof)p.s.prof=keep.prof;p.s.nr=keep.nr||0;p.s.cnr=keep.cnr||0;p.s.smask=keep.smask||0;p.s.sharp=keep.sharp||0;
  const b=G.pixels(),h=new Uint32Array(256),step=Math.max(4,Math.floor(b.length/4/80000)*4);let n=0,sr=0,sg=0,sb=0;for(let i=0;i<b.length;i+=step){const l=Math.round(b[i]*.2126+b[i+1]*.7152+b[i+2]*.0722);h[l]++;n++;if(l>40&&l<215){sr+=b[i];sg+=b[i+1];sb+=b[i+2];}}
  const pct=q=>{let a=0;for(let i=0;i<256;i++){a+=h[i];if(a>=n*q)return i/255;}return 1;},lo=pct(.02),mid=pct(.5),hi=pct(.98),s=p.s,r=v=>Math.round(v);
  s.exp=r(clamp(Math.log2(.46/Math.max(.04,mid))*55,-90,110));s.wh=r(clamp((.95-hi)*130,-25,45));s.bl=r(clamp((.04-lo)*160,-45,25));s.con=r(clamp((.82-(hi-lo))*70,0,30));s.sh=mid<.36?r(clamp((.36-mid)*150,0,35)):0;s.hi=hi>.97?-15:0;s.vib=8;s.clar=8;
  if(sg>0){const rb=(sb-sr)/(sr+sb+1),gm=(sg-(sr+sb)/2)/(sg+1);s.temp=r(clamp(rb*300,-30,30));s.tint=r(clamp(gm*200,-15,15));}
  s.base={};for(const k of['exp','wh','bl','con','sh','hi','temp','tint'])if(s[k])s.base[k]=s[k];}
reg('develop.whiteBalance','白平衡吸管：用照片上應該是白／灰色的那一點，自動算出色溫和色調','x, y（0 到 1，照片上的位置）',a=>{const p=need(),s=p.s,fx=clamp(+a.x,0,1),fy=clamp(+a.y,0,1);
  const c0=pickAt(fx,fy,true),hr=rgbHue(c0[0]/255,c0[1]/255,c0[2]/255);if(hr.s>.45)throw new Error('這一點顏色太鮮豔，請點本來應該是白色或灰色的地方');
  const keepT=s.temp,keepN=s.tint;let t=s.temp,n=s.tint;for(let i=0;i<8;i++){s.temp=t;s.tint=n;if(p.rawOn){geoKey='';render();}const c=pickAt(fx,fy,true),r=c[0],g=c[1],b=c[2],rb=(b-r)/(r+b+1),gm=(g-(r+b)/2)/(g+1);if(Math.abs(rb)<.004&&Math.abs(gm)<.004)break;t=clamp(t+rb*240,-100,100);n=clamp(n+gm*160,-100,100);}
  s.temp=Math.round(t);s.tint=Math.round(n);if(s.base){s.base.temp=s.temp;s.base.tint=s.tint;}if(!isFinite(s.temp)){s.temp=keepT;s.tint=keepN;}});
reg('develop.auto','一鍵自動調整目前這張的亮度、對比和顏色（會蓋掉原本的調色，構圖不變）','無',()=>{autoEnhance(need());});
reg('develop.reset','把目前這張的調色全部還原','無',()=>{const p=need();p.s=Object.assign(cps(D),rawDet(p));});
reg('crop.set','裁切與轉正','aspect（orig、free（自由，搭配 ratio 寬÷高）、1:1、4:5、5:4、9:16、16:9、3:2、2:3）, rotate（順時針轉幾度，90 的倍數）, straighten（拉正 -15 到 15 度）, flip（左右翻轉 true/false）, zoom（1 到 4）',a=>{const s=need().s;if(a.aspect in ASPECTS)s.asp=a.aspect;if(a.ratio!=null){s.asp='free';s.far=clamp(+a.ratio||1,.1,10);}if(a.cx!=null)s.cx=clamp(+a.cx||0,-1,1);if(a.cy!=null)s.cy=clamp(+a.cy||0,-1,1);if(a.rotate!=null)s.rot=((s.rot+Math.round(+a.rotate/90)*90)%360+360)%360;if(a.straighten!=null)s.str=clamp(+a.straighten||0,-15,15);if(a.flip!=null)s.flip=!!a.flip;if(a.zoom!=null)s.zoom=clamp(+a.zoom||1,1,4);});
reg('sync.all','把目前這張的調色套用到所有照片（不含裁切）','無',()=>{const p=need();L.photos.forEach(q=>{if(q!==p){const g={sp:q.s.sp,asp:q.s.asp,rot:q.s.rot,flip:q.s.flip,str:q.s.str,zoom:q.s.zoom,cx:q.s.cx,cy:q.s.cy};q.s=Object.assign(cps(p.s),g);}});});
function runCmd(id,args){const c=CMDS[id];if(!c)throw new Error('沒有這個指令：'+id);return c.run(args&&typeof args==="object"?args:{});}
function runBatch(list){let ok=0;const fail=[];for(const it of(Array.isArray(list)?list:[]).slice(0,30)){try{runCmd(it.cmd,it.args);ok++;}catch(e){fail.push((it&&it.cmd)+'：'+e.message);}}if(ok){commit();render();syncUI();}return{ok,fail};}
function act(id,args){try{const r=runCmd(id,args);if(r&&r.nocommit)return r.result;commit();render();syncUI();if(r&&r.then)return r.then(x=>x&&x.nocommit?x.result:x,e=>{toast(e.message);throw e;});return r;}catch(e){toast(e.message);}}
function summary(){const p=cur();return{photoCount:L.photos.length,current:p?{name:p.name,width:p.w,height:p.h,settings:p.s}:null};}
async function aiCommand(text){const cat=Object.values(CMDS).map(c=>`${c.id}：${c.label}。參數：${c.params}`).join('\n');
  const out=await callLLM('你是專業修圖師，在操作一個照片調色軟體。依使用者想要的感覺，輸出要執行的指令清單，只輸出 JSON 陣列，不要其他文字，格式：[{"cmd":"指令id","args":{...}}]。只能用下面列出的指令。你看不到照片本身，只能依文字描述和目前的設定判斷，所以數值要保守、自然，單一項目通常不超過 ±40。想要某種整體風格時，用一個 develop.set 把相關項目一起設定。做不到的事（例如去背、換天空、修掉路人）就不要輸出指令。\n可用指令：\n'+cat,'目前狀態：\n'+JSON.stringify(summary())+'\n\n使用者想要：'+text,2000);
  const a=out.indexOf('['),b=out.lastIndexOf(']');if(a<0||b<=a)throw new Error('AI 沒有給出可以執行的動作');let list;try{list=JSON.parse(out.slice(a,b+1));}catch(e){throw new Error('AI 回傳的格式有誤，請再試一次');}
  const r=runBatch(list);if(!r.ok&&!r.fail.length)throw new Error('這件事調色工具做不到');toast(`AI 調好了（${r.ok} 個動作）。按住「看原圖」可以比較，不滿意按復原`);}

/* ---------- 畫面 ---------- */
const SL=[['光線',[['exp','曝光',-300,300],['con','對比',-100,100],['hi','亮部',-100,100],['sh','陰影',-100,100],['wh','白色',-100,100],['bl','黑色',-100,100]]],['色彩',[['temp','色溫',-100,100],['tint','色調',-100,100],['vib','鮮豔度',-100,100],['sat','飽和度',-100,100]]],['質感',[['tex','紋理',-100,100],['clar','清晰度',-100,100],['dz','去除霧氣',-100,100],['fade','褪色',0,100],['grain','顆粒',0,100],['vig','暗角',-100,100]]],['暗角與顆粒細項',[['vm','暗角範圍（中點）',0,100],['vf','暗角邊緣柔和',0,100],['vr','暗角形狀（圓↔方）',-100,100],['vh','暗角保留亮部',0,100],['gs','顆粒大小',0,100],['gr','顆粒粗糙',0,100]]],['細節',[['sharp','銳利',0,100],['shr','銳利半徑（20＝1 像素）',0,100],['shd','銳利細節（低＝少光暈、高＝細紋理）',0,100],['smask','只銳利邊緣',0,100],['nr','減少雜訊',0,100],['cnr','減少顏色雜訊',0,100]]],['鏡頭校正',[['ldist','變形（桶狀／枕狀）',-100,100],['lca','紫邊綠邊（色差）',-100,100],['dfp','去紫邊（亮暗交界）',0,100],['dfg','去綠邊（亮暗交界）',0,100],['pv','垂直透視（往上拍變梯形）',-100,100],['ph','水平透視',-100,100],['trr','轉動（±10°）',-100,100],['tra','長寬比（拉寬／拉高）',-100,100],['trs','縮放',-50,50],['trx','左右位移',-100,100],['trY','上下位移',-100,100]]]];
const ctl={};
function slider(label,min,max,get,set){const r=el('div','srow'),i=el('input'),v=el('span','val');i.type='range';i.min=min;i.max=max;r.append(el('label','',label),i,v);
  i.oninput=()=>{if(!cur())return;set(+i.value);v.textContent=i.value;render();};i.onchange=()=>commit();i.ondblclick=()=>{if(!cur())return;set(0);commit();render();syncUI();};return{r,sync(){const p=cur();i.disabled=!p;const x=p?get():0;i.value=x;v.textContent=x;}};}
function syncUI(){Object.values(ctl).forEach(c=>c.sync());const p=cur();$('#bw').checked=!!(p&&p.s.bw);$('#asp').value=p?p.s.asp:'orig';document.querySelectorAll('#bands button').forEach((b,i)=>b.classList.toggle('on',i===L.band));syncColorUI();syncPreStr();const tk=(cur()||{}).id+':'+L.photos.length;if(tk!==thumbFor){thumbFor=tk;drawThumbs();}$('#info').textContent=p?`${p.name}　${p.ow||p.w}×${p.oh||p.h}`:'';}
function buildStrip(){const s=$('#strip');s.textContent='';L.photos.forEach(p=>{const d=el('div','th'+(p.id===L.cur?' on':''));const im=el('img');im.src=p.thumb;im.draggable=false;const x=el('button','x','✕');x.title='移除這張';x.onclick=e=>{e.stopPropagation();L.photos=L.photos.filter(q=>q!==p);if(L.cur===p.id)L.cur=L.photos[0]?L.photos[0].id:null;if(!L.photos.length)L.noWelcome=false;geoKey='';buildStrip();syncUI();render();};
    d.append(im,x);d.title=p.name;d.onclick=()=>{L.cur=p.id;buildStrip();syncUI();render();};s.append(d);});$('#count').textContent=L.photos.length?L.photos.length+' 張':'';}

/* ---------- 顏色混合、自選顏色、分區上色 ---------- */
const MIXK={hue:['hh','色相'],sat:['hs','飽和度'],lum:['hl','明亮度']};
function gradFor(i,k){const c=BANDS[i][2],a=BANDS[(i+7)%8][2],b=BANDS[(i+1)%8][2],hs=h=>`hsl(${h},75%,52%)`;
  if(k==='hh')return`linear-gradient(90deg,${hs(c-30)},${hs(c)},${hs(c+30)})`;if(k==='hs')return`linear-gradient(90deg,hsl(${c},0%,52%),${hs(c)})`;return`linear-gradient(90deg,hsl(${c},70%,22%),${hs(c)},hsl(${c},80%,80%))`;}
function mixSlider(label,i,k){const sl=slider(label,-100,100,()=>cur().s[k][i],v=>cur().s[k][i]=v);sl.r.classList.add('mix');sl.r.querySelector('input').style.setProperty('--trk',gradFor(i,k));return sl;}
function buildMix(){const box=$('#mixBody');box.textContent='';Object.keys(ctl).filter(k=>k.startsWith('_m')).forEach(k=>delete ctl[k]);
  if(L.mixMode==='one'){const bd=el('div','bands');bd.id='bands';BANDS.forEach(([n,c],i)=>{const b=el('button');b.title=n;b.style.background=c;b.onclick=()=>{L.band=i;buildMix();syncUI();};bd.append(b);});box.append(bd);
    for(const k of['hue','sat','lum']){const [key,lab]=MIXK[k];const sl=mixSlider(lab,L.band,key);ctl['_m'+k]=sl;box.append(sl.r);}}
  else{const [key]=MIXK[L.mixMode];BANDS.forEach(([n,c],i)=>{const sl=mixSlider(n,i,key);sl.r.querySelector('label').style.color=c;ctl['_m'+i]=sl;box.append(sl.r);});}
  syncUI();}
function wheel(z,label){const w=el('div','wheel'),cv=el('canvas');cv.width=cv.height=192;const lab=el('div','wl',label);
  const x=cv.getContext('2d'),R=96;for(let a=0;a<360;a++){x.beginPath();x.moveTo(R,R);x.arc(R,R,R-2,(a-1)*Math.PI/180,(a+1)*Math.PI/180);x.closePath();x.fillStyle=`hsl(${-a},90%,55%)`;x.fill();}
  const gr=x.createRadialGradient(R,R,0,R,R,R);gr.addColorStop(0,'#888');gr.addColorStop(1,'#8880');x.fillStyle=gr;x.beginPath();x.arc(R,R,R-2,0,7);x.fill();
  const dot=el('i','wdot'),bg=el('div','wbg');bg.append(cv,dot);
  const lum=slider('亮暗',-100,100,()=>cur().s.cg[z][2],v=>cur().s.cg[z][2]=v);lum.r.classList.add('wlum');ctl['_w'+z]=lum;
  const set=e=>{const p=cur();if(!p)return;const r=bg.getBoundingClientRect(),dx=(e.clientX-r.left)/r.width*2-1,dy=(e.clientY-r.top)/r.height*2-1;let d=Math.min(1,Math.hypot(dx,dy));const h=((Math.atan2(-dy,dx)*180/Math.PI)+360)%360;
    p.s.cg[z][0]=Math.round(h);p.s.cg[z][1]=Math.round(d*100);syncUI();render();};
  bg.onpointerdown=e=>{if(!cur())return;bg.setPointerCapture(e.pointerId);set(e);bg.onpointermove=set;};bg.onpointerup=()=>{bg.onpointermove=null;commit();};
  bg.ondblclick=()=>{const p=cur();if(!p)return;p.s.cg[z][0]=0;p.s.cg[z][1]=0;commit();syncUI();render();};
  ctl['_d'+z]={sync(){const p=cur(),v=p?p.s.cg[z]:[0,0,0],a=v[0]*Math.PI/180,r=v[1]/100*50;dot.style.left=(50+Math.cos(a)*r)+'%';dot.style.top=(50-Math.sin(a)*r)+'%';lab.textContent=label+(v[1]?`　${v[0]}°／${v[1]}`:'');}};
  w.append(lab,bg,lum.r);return w;}
function buildPC(){const box=$('#pcBox');box.textContent='';const p=cur(),pc=p&&p.s.pc;
  const top=el('div','pcTop'),sw=el('span','pcSw'),pk=el('button','','從照片挑顏色');pk.id='bPcPick';pk.onclick=()=>startPick('pc');top.append(sw,pk);
  if(pc){sw.style.background=pc.rgb?`rgb(${pc.rgb})`:`hsl(${pc.h},70%,50%)`;const cl=el('button','','清除');cl.onclick=()=>{act('develop.pointColor',{clear:true});buildPC();};top.append(cl);}
  else sw.title='還沒挑顏色';box.append(top);
  if(!pc){box.append(el('p','hint','按「從照片挑顏色」，再點照片上想改的顏色（例如衣服、皮膚、招牌），只有這個顏色會變。'));return;}
  const S=(lab,k,mn,mx)=>{const sl=slider(lab,mn,mx,()=>cur().s.pc?cur().s.pc[k]||0:0,v=>{if(cur().s.pc)cur().s.pc[k]=v;});ctl['_p'+k]=sl;box.append(sl.r);};
  S('色相','dh',-100,100);S('飽和度','ds',-100,100);S('明亮度','dl',-100,100);S('範圍','r',10,90);
  const r=el('div','srow'),lb=el('label','chk'),c=el('input');c.type='checkbox';c.checked=L.pcVis;c.onchange=()=>{L.pcVis=c.checked;render();};lb.append(c,' 只顯示會改到的地方');r.append(el('label','',''),lb);box.append(r);syncUI();}
function startPick(kind){if(!cur())return toast('請先加入照片');if(L.pick===kind){stopPick();return;}L.pick=kind;$('#view').classList.add('picking');document.querySelectorAll('.pickBtn,#bPcPick,#bWb').forEach(b=>b.classList.toggle('on',(kind==='pc'&&b.id==='bPcPick')||(kind==='wb'&&b.id==='bWb')||(kind==='mix'&&b.classList.contains('pickBtn'))));
  toast(kind==='pc'?'點照片上想改的顏色':kind==='wb'?'點照片上本來應該是白色或灰色的地方（例如白杯子、灰牆）':'在照片上按住想調的顏色，往上拖變多、往下拖變少（Esc 結束）');}
function stopPick(){L.pick=null;$('#view').classList.remove('picking');document.querySelectorAll('.pickBtn,#bPcPick,#bWb').forEach(b=>b.classList.remove('on'));}
function viewXY(e){const r=$('#view').getBoundingClientRect();return[clamp((e.clientX-r.left)/r.width,0,1),clamp((e.clientY-r.top)/r.height,0,1)];}
function bindPick(){const v=$('#view');v.addEventListener('pointerdown',e=>{if(!L.pick||!cur())return;e.preventDefault();const [fx,fy]=viewXY(e);
    if(L.pick==='wb'){try{runCmd('develop.whiteBalance',{x:fx,y:fy});commit();render();syncUI();stopPick();toast('已用這一點校正白平衡，不滿意可以再點一次或按復原');}catch(er){toast(er.message);}return;}
    if(L.pick==='pc'){try{act('develop.pointColor',{x:fx,y:fy});buildPC();stopPick();toast('挑好了，用下面的滑桿改這個顏色');}catch(er){toast(er.message);}return;}
    const c=pickAt(fx,fy,true),hr=rgbHue(c[0]/255,c[1]/255,c[2]/255);if(hr.s<.04){toast('這裡幾乎是灰色，挑有顏色的地方');return;}
    const w=bandW(hr.h),main=w.indexOf(Math.max(...w)),key=L.mixMode==='one'?'hs':MIXK[L.mixMode][0];if(L.mixMode==='one'&&L.band!==main){L.band=main;buildMix();}
    const s=cur().s,base=s[key].slice(),y0=e.clientY;v.setPointerCapture(e.pointerId);
    v.onpointermove=ev=>{const d=(y0-ev.clientY)*.6;BANDS.forEach((_,i)=>{if(w[i]>.01)s[key][i]=clamp(Math.round(base[i]+d*w[i]),-100,100);});syncUI();render();};
    v.onpointerup=()=>{v.onpointermove=v.onpointerup=null;commit();};});
  addEventListener('keydown',e=>{if(e.key==='Escape'&&L.pick)stopPick();});}
function buildColorUI(P){
  P.append(el('h4','','顏色混合'));const tb=el('div','mixTabs');[['one','一個顏色'],['hue','色相'],['sat','飽和度'],['lum','明亮度']].forEach(([m,t])=>{const b=el('button','',t);b.dataset.m=m;b.onclick=()=>{L.mixMode=m;buildMix();};tb.append(b);});
  const pb=el('button','pickBtn','在照片上拖曳');pb.title='按住照片上的顏色上下拖，就會調那個顏色';pb.onclick=()=>startPick('mix');tb.append(pb);P.append(tb);
  const mb=el('div');mb.id='mixBody';P.append(mb);
  P.append(el('h4','','自選顏色'));const pc=el('div');pc.id='pcBox';P.append(pc);
  P.append(el('h4','','分區上色'));const wg=el('div','wheels');wg.append(wheel('sh','暗部'),wheel('mid','中間調'),wheel('hi','亮部'),wheel('gl','整體'));P.append(wg);
  const calD=el('details','calBox');calD.append(el('summary','','原色校正（進階）'));[['rh','紅 色相'],['rs','紅 濃度'],['gh','綠 色相'],['gs','綠 濃度'],['bh','藍 色相'],['bs','藍 濃度']].forEach(([k,t])=>{const sl=slider(t,-100,100,()=>(cur().s.cal||{})[k]||0,v=>{const s=cur().s;s.cal={...(s.cal||{}),[k]:v};});ctl['_cal'+k]=sl;calD.append(sl.r);});
  ctl._cbl=slider('混合',0,100,()=>cur().s.cg.blend,v=>cur().s.cg.blend=v);ctl._cbal=slider('平衡',-100,100,()=>cur().s.cg.bal,v=>cur().s.cg.bal=v);P.append(ctl._cbl.r,ctl._cbal.r,calD);
  bindPick();setTimeout(()=>{buildMix();buildPC();});}
let pGroup='商業棚拍',thumbFor='',thumbJob=0;
function presetUI(){const w=el('div','pre');const tb=el('div','preTabs');PGROUPS.forEach(g=>{const b=el('button','',g);b.dataset.g=g;b.onclick=()=>{pGroup=g;buildPresetGrid();};tb.append(b);});
  const grid=el('div','preGrid');grid.id='preGrid';const st=el('div');st.id='preStr';w.append(tb,grid,st);setTimeout(buildPresetGrid);return w;}
function buildPresetGrid(){const g=$('#preGrid');if(!g)return;document.querySelectorAll('.preTabs button').forEach(b=>b.classList.toggle('on',b.dataset.g===pGroup));g.textContent='';const p=cur();
  PRESETS.filter(x=>x[2]===pGroup).forEach(pr=>{const b=el('button','pt');b.dataset.n=pr[0];const im=el('canvas');im.width=96;im.height=72;b.append(im,el('span','',pr[0]));b.onclick=()=>act('develop.preset',{name:pr[0]});if(p&&p.s.pre&&p.s.pre.name===pr[0])b.classList.add('on');g.append(b);});
  drawThumbs();syncPreStr();}
/* 風格縮圖看不到的時候（面板收著、捲到別處）先不畫，看到才畫 */let thWait=false,thIO=null,thG=null;
async function drawThumbs(){const p=cur(),job=++thumbJob,gr=$('#preGrid');if(p&&gr&&window.IntersectionObserver){if(thG!==gr){if(thIO)thIO.disconnect();thG=gr;gr._see=null;thIO=new IntersectionObserver(L=>{gr._see=L[L.length-1].isIntersecting;if(gr._see&&thWait){thWait=false;drawThumbs();}},{rootMargin:'300px'});thIO.observe(gr);}if(!gr._see){thWait=true;return;}}const cvs=[...document.querySelectorAll('#preGrid .pt canvas')];if(!p){cvs.forEach(c=>{const x=c.getContext('2d');x.fillStyle='#2a2b33';x.fillRect(0,0,c.width,c.height);});return;}
  if(!GX)GX=makeGL(document.createElement('canvas'));const src=geom(p,{...cps(D),asp:p.s.asp,rot:p.s.rot,flip:p.s.flip,str:p.s.str,zoom:p.s.zoom,cx:p.s.cx,cy:p.s.cy},200);GX.upload(src);
  const glc=GX.canvas;for(const c of cvs){if(job!==thumbJob)return;const pr=PRESETS.find(x=>x[0]===c.parentNode.dataset.n);if(!pr)return;GX.upload(src);GX.draw(presetState(pr,{base:cur()&&cur().s.base},1),false);const x=c.getContext('2d'),r=Math.max(c.width/src.width,c.height/src.height),w=src.width*r,h=src.height*r;x.drawImage(glc,(c.width-w)/2,(c.height-h)/2,w,h);await new Promise(r=>setTimeout(r));}}
function syncPreStr(){const box=$('#preStr');if(!box)return;const p=cur(),pre=p&&p.s.pre;document.querySelectorAll('#preGrid .pt').forEach(b=>b.classList.toggle('on',!!(pre&&pre.name===b.dataset.n)));
  if(!pre||!PRESETS.some(x=>x[0]===pre.name)){box.textContent='';delete ctl._pstr;return;}if(!ctl._pstr||!box.firstChild){box.textContent='';const sl=slider('強度',0,150,()=>(cur().s.pre||{k:100}).k,v=>{const q=cur(),pr=PRESETS.find(x=>x[0]===q.s.pre.name);const s=q.s;q.s=presetState(pr,{asp:s.asp,rot:s.rot,flip:s.flip,str:s.str,zoom:s.zoom,cx:s.cx,cy:s.cy,base:s.base,mk:s.mk,sp:s.sp,lut:s.lut,prof:s.prof,sharp:rawDet(cur()).sharp,nr:s.nr||0,cnr:s.cnr||0,smask:s.smask||0,ldist:s.ldist||0,lca:s.lca||0,pv:s.pv||0,ph:s.ph||0,lb:s.lb||null},v/100);});sl.r.title='風格套多重：100 是原本的樣子，往左淡一點，往右更重';ctl._pstr=sl;box.append(el('div','preName'),sl.r);}
  box.querySelector('.preName').textContent='目前風格：'+pre.name+'（之後手動調的滑桿，拉強度時會重算）';}
let cvCh='rgb';
function curveUI(){const w=el('div','curve');const top=el('div','cvTop');const tabs=el('div','cvTabs');[['rgb','全部','#ddd'],['r','紅','#ff6b6b'],['g','綠','#5fd068'],['b','藍','#5b9bff']].forEach(([k,t,c])=>{const b=el('button','',t);b.dataset.ch=k;b.style.setProperty('--c',c);b.onclick=()=>{cvCh=k;drawCurve();};tabs.append(b);});
  const ps=el('select');ps.append(new Option('快速曲線…',''));Object.keys(CURVES).forEach(k=>ps.append(new Option(k,k)));ps.onchange=()=>{if(ps.value)act('develop.curve',{channel:cvCh,preset:ps.value});ps.value='';};
  const rs=el('button','','還原');rs.title='這條曲線還原成直線';rs.onclick=()=>act('develop.curve',{channel:cvCh,reset:true});top.append(tabs,ps,rs);
  const cv=el('canvas');cv.id='cvCanvas';cv.width=cv.height=480;w.append(el('div','cvLab','曲線'),top,cv,el('p','hint','點線上加一個點，拖動它；把點拖出框外或點兩下就刪掉。往上拖變亮、往下變暗。'));
  let drag=-1,down=false;const pos=e=>{const r=cv.getBoundingClientRect();return[clamp(Math.round((e.clientX-r.left)/r.width*255),0,255),clamp(Math.round((1-(e.clientY-r.top)/r.height)*255),0,255),(e.clientX<r.left-12||e.clientX>r.right+12||e.clientY<r.top-12||e.clientY>r.bottom+12)];};
  const pts=()=>{const p=cur();return(p&&p.s.cv&&p.s.cv[cvCh])?p.s.cv[cvCh].map(q=>[...q]):[[0,0],[255,255]];};
  const put=a=>{const p=cur();const c=cpCv(p.s.cv)||{};const straight=a.length===2&&a[0][0]===0&&a[0][1]===0&&a[1][0]===255&&a[1][1]===255;if(straight)delete c[cvCh];else c[cvCh]=a;p.s.cv=Object.keys(c).length?c:null;render();drawCurve();};
  cv.onpointerdown=e=>{if(!cur())return;const [x,y]=pos(e),a=pts(),r=cv.getBoundingClientRect(),k=255/r.width;let i=a.findIndex(q=>Math.hypot(q[0]-x,q[1]-y)<14*k);
    if(i<0){a.push([x,y]);a.sort((p,q)=>p[0]-q[0]);i=a.findIndex(q=>q[0]===x&&q[1]===y);put(a);}drag=i;down=true;cv.setPointerCapture(e.pointerId);};
  cv.onpointermove=e=>{if(drag<0)return;const [x,y,out]=pos(e),a=pts();if(!a[drag])return;const lo=drag>0?a[drag-1][0]+1:0,hi=drag<a.length-1?a[drag+1][0]-1:255;
    if(out&&a.length>2&&drag>0&&drag<a.length-1){a.splice(drag,1);drag=-1;put(a);return;}a[drag]=[drag===0?Math.min(x,hi):drag===a.length-1?Math.max(x,lo):clamp(x,lo,hi),y];put(a);};
  cv.onpointerup=()=>{if(down){down=false;drag=-1;commit();}};
  cv.ondblclick=e=>{if(!cur())return;const [x,y]=pos(e),a=pts(),r=cv.getBoundingClientRect(),k=255/r.width;const i=a.findIndex(q=>Math.hypot(q[0]-x,q[1]-y)<14*k);if(i>0&&i<a.length-1){a.splice(i,1);put(a);commit();}};
  ctl._curve={sync:drawCurve};return w;}
function drawCurve(){const cv=$('#cvCanvas');if(!cv)return;document.querySelectorAll('.cvTabs button').forEach(b=>b.classList.toggle('on',b.dataset.ch===cvCh));const x=cv.getContext('2d'),W=cv.width,p=cur();x.clearRect(0,0,W,W);x.fillStyle='#17181c';x.fillRect(0,0,W,W);
  x.strokeStyle='#2c2e36';x.lineWidth=2;for(let i=1;i<4;i++){x.beginPath();x.moveTo(i*W/4,0);x.lineTo(i*W/4,W);x.moveTo(0,i*W/4);x.lineTo(W,i*W/4);x.stroke();}
  x.strokeStyle='#3a3c46';x.beginPath();x.moveTo(0,W);x.lineTo(W,0);x.stroke();
  const col={rgb:'#e6e7ea',r:'#ff6b6b',g:'#5fd068',b:'#5b9bff'};const cvs=p&&p.s.cv||{};
  for(const k of CVCH){if(k===cvCh||!cvs[k])continue;const l=curveLut(cvs[k]);x.strokeStyle=col[k]+'66';x.lineWidth=2;x.beginPath();for(let i=0;i<256;i++){const px=i/255*W,py=W-l[i]/255*W;i?x.lineTo(px,py):x.moveTo(px,py);}x.stroke();}
  const a=(cvs[cvCh])||[[0,0],[255,255]],l=curveLut(a);x.strokeStyle=col[cvCh];x.lineWidth=4;x.beginPath();for(let i=0;i<256;i++){const px=i/255*W,py=W-l[i]/255*W;i?x.lineTo(px,py):x.moveTo(px,py);}x.stroke();
  x.fillStyle='#fff';a.forEach(q=>{x.beginPath();x.arc(q[0]/255*W,W-q[1]/255*W,9,0,7);x.fill();x.strokeStyle='#000';x.lineWidth=2;x.stroke();});}
let _pcFor=null;
function syncColorUI(){document.querySelectorAll('.mixTabs button[data-m]').forEach(b=>b.classList.toggle('on',b.dataset.m===L.mixMode));const p=cur(),key=p?p.id+':'+!!p.s.pc+':'+(p.s.pc&&p.s.pc.h):'';if(key!==_pcFor&&$('#pcBox')){_pcFor=key;buildPC();}}
(function init(){
  try{G=makeGL($('#view'));}catch(e){G=null;}if(!G)toast('這個瀏覽器沒有開啟 WebGL，無法調色。請用 Chrome 或 Edge');
  const P=$('#panel');P.append(el('h4','','風格'),presetUI());
  SL.forEach(([title,list])=>{P.append(el('h4','',title));if(title==='色彩'){const b=el('button','','白平衡吸管：點照片上本來應該是白色或灰色的地方');b.id='bWb';b.style.cssText='width:100%;margin:2px 0 6px';b.onclick=()=>startPick('wb');P.append(b);}list.forEach(([k,label,mn,mx])=>{ctl[k]=slider(label,mn,mx,()=>cur().s[k]??D[k],v=>cur().s[k]=v);P.append(ctl[k].r);});
    if(title==='光線')P.append(curveUI());
    if(title==='色彩'){const r=el('div','srow');const lb=el('label','chk');const c=el('input');c.type='checkbox';c.id='bw';c.onchange=()=>{if(cur()){cur().s.bw=c.checked;commit();render();}};lb.append(c,' 黑白');r.append(el('label','',''),lb);P.append(r);}});
  buildColorUI(P);
  P.append(el('h4','','裁切與轉正'));const cr=el('div','srow');const as=el('select');as.id='asp';[['orig','原始比例'],['free','自由（隨意拉）'],['1:1','1:1 正方'],['4:5','4:5 IG 直式'],['9:16','9:16 限動'],['16:9','16:9 橫式'],['3:2','3:2'],['2:3','2:3'],['5:4','5:4']].forEach(([v,t])=>as.append(new Option(t,v)));as.onchange=()=>act('crop.set',{aspect:as.value});
  cr.append(el('label','','比例'),as,Object.assign(el('button','','轉 90°'),{onclick:()=>act('crop.set',{rotate:90})}),Object.assign(el('button','','翻轉'),{onclick:()=>cur()&&act('crop.set',{flip:!cur().s.flip})}));P.append(cr);
  ctl.str=slider('拉正',-15,15,()=>cur().s.str,v=>cur().s.str=v);ctl.zoom=slider('放大',100,400,()=>Math.round(cur().s.zoom*100),v=>cur().s.zoom=v/100);ctl.cx=slider('左右',-100,100,()=>Math.round(cur().s.cx*100),v=>cur().s.cx=v/100);ctl.cy=slider('上下',-100,100,()=>Math.round(cur().s.cy*100),v=>cur().s.cy=v/100);P.append(ctl.str.r,ctl.zoom.r,ctl.cx.r,ctl.cy.r);
  P.append(el('h4','','匯出設定'));const er=el('div','srow');er.innerHTML='<label>大小</label><select id="expSide"><option value="99999">原尺寸</option><option value="2048">長邊 2048</option><option value="1350">長邊 1350</option><option value="1080">長邊 1080</option></select><select id="expFmt"><option value="image/jpeg">JPG</option><option value="image/png">PNG</option></select>';P.append(er);
  document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
  const pick=()=>$('#fIn').click();$('#bAdd').onclick=pick;$('#wOpen').onclick=pick;$('#fIn').onchange=e=>{addFiles([...e.target.files]);e.target.value='';};
  $('#bExport').onclick=()=>exportAll(false);$('#bExportAll').onclick=()=>exportAll(true);$('#bUndo').onclick=undo;$('#bRedo').onclick=redo;$('#bReset').onclick=()=>act('develop.reset',{});$('#bAutoFix').onclick=()=>act('develop.auto',{});$('#bSync').onclick=()=>{if(L.photos.length<2)return toast('要有 2 張以上才需要套用到全部');act('sync.all',{});toast('已把這張的調色套用到全部照片');};
  $('#bCopy').onclick=()=>{const p=cur();if(p){L.clip=cps(p.s);toast('已複製這張的調色');}};$('#bPaste').onclick=()=>{const p=cur();if(!p||!L.clip)return toast('先在另一張按「複製調色」');const g={sp:p.s.sp,asp:p.s.asp,rot:p.s.rot,flip:p.s.flip,str:p.s.str,zoom:p.s.zoom,cx:p.s.cx,cy:p.s.cy};p.s=Object.assign(cps(L.clip),g);commit();render();syncUI();};
  const bf=$('#bBefore'),on=v=>{L.before=v;render();};bf.onpointerdown=()=>on(true);bf.onpointerup=()=>on(false);bf.onpointerleave=()=>L.before&&on(false);
  $('#bAI').onclick=()=>openAI();const go=()=>{const v=$('#aiCmd').value.trim();if(!v)return toast('先打你想要的感覺');if(!cur())return toast('請先加入照片');aiRun($('#aiCmdGo'),async()=>{await aiCommand(v);$('#aiCmd').value='';});};$('#aiCmdGo').onclick=go;$('#aiCmd').addEventListener('keydown',e=>{if(e.key==='Enter')go();});
  addEventListener('dragover',e=>{if([...e.dataTransfer.types].includes('Files'))e.preventDefault();});addEventListener('drop',e=>{if(e.dataTransfer.files.length){e.preventDefault();addFiles([...e.dataTransfer.files]);}});
  addEventListener('paste',e=>{const fs=[...e.clipboardData.files].filter(f=>f.type.startsWith('image/'));if(fs.length){e.preventDefault();addFiles(fs);}});
  addEventListener('keydown',e=>{const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox')return;if(document.querySelector('dialog[open]'))return;const k=rabyKey(e),mod=e.ctrlKey||e.metaKey;
    if((!mod&&k==='a'&&!L.cropMode||mod&&k==='u')&&!e.repeat){e.preventDefault();const b=$('#bAutoFix');if(b&&cur())b.click();}else if(mod&&k==='z'){e.preventDefault();e.shiftKey?redo():undo();}else if(mod&&k==='y'){e.preventDefault();redo();}else if(k==='\\'&&!mod&&!e.repeat){/* v639：跟 Lightroom 一樣按一下切換修改前／後 */L.before=!L.before;render();toast(L.before?'修改前（再按 \\ 回來）':'修改後');}
    else if(e.key==='ArrowRight'||e.key==='ArrowLeft'){if(ae.type==='range')return;const i=L.photos.findIndex(p=>p.id===L.cur),j=clamp(i+(e.key==='ArrowRight'?1:-1),0,L.photos.length-1);if(L.photos[j]){L.cur=L.photos[j].id;buildStrip();syncUI();render();}}});
  window.RABY_BTNKEYS=[['#bAdd','Ctrl+Shift+I','ctrl+shift+i'],['#bAdd','Ctrl+O','ctrl+o'],['#bExport','Ctrl+Shift+E','ctrl+shift+e'],['#bExportAll','Ctrl+Alt+E','ctrl+alt+e'],['#bUndo','Ctrl+Z'],['#bRedo','Ctrl+Shift+Z'],['#bAutoFix','Ctrl+U'],['#bBefore','\\'],['#bReset','Ctrl+Alt+R','ctrl+alt+r'],['#bCopy','Ctrl+Shift+C','ctrl+shift+c'],['#bPaste','Ctrl+Shift+V','ctrl+shift+v'],['#bSync','Ctrl+Shift+S','ctrl+shift+s'],['#aiCmdGo','/']];
  window.RABY_KEYS=[['Ctrl+Shift+I','匯入照片（Ctrl+O 也可以）'],['Ctrl+Shift+E','匯出這張'],['Ctrl+Alt+E','匯出全部（我們自己定的）'],['Ctrl+Shift+C／Ctrl+Shift+V','複製調色／貼上調色（跟 Lightroom 一樣）'],['Ctrl+Shift+S','同步：把調色套用到全部照片'],['Ctrl+Alt+R','還原這張（Lightroom 是 Ctrl+Shift+R，但瀏覽器會把它當重新整理）'],['Shift+R','參考照片（跟 Lightroom 一樣）'],['Ctrl+U','自動調整（一鍵變好看，A 也可以；裁切時 A 不會動作）'],['\\','切換修改前／修改後（跟 Lightroom 一樣；按住下方「修改前」按鈕也可以）'],['← →','上一張／下一張'],['Ctrl+Z／Ctrl+Shift+Z','復原／重做'],['/','跳到「叫 AI 調」輸入框（我們獨有）']];
  commit();buildStrip();syncUI();render();
})();
window.RABY_EXPORT=async()=>{const p=cur();if(!p){toast('還沒有加入照片');return null;}return renderBlob(p);};
window.RABY_IMPORT=f=>addFiles([f]);
window.raby={run:act,batch:runBatch,commands:CMDS,summary};
window.__lr={L,addFiles,render,geom,exportOne,pickAt,renderBlob,cur,PRESETS};window.__pick=pickAt;

/* ---------- 自動存檔（存在這台電腦的瀏覽器裡） ---------- */
const auto=rabyAuto('lr',{save:()=>!L.photos.length?null:{data:{cur:L.photos.findIndex(p=>p.id===L.cur),s:L.photos.map(p=>cps(p.s)),nm:L.photos.map(p=>p.vc?p.name:null)},files:L.photos.map(p=>p.file)},
  load:async s=>{const n0=L.photos.length;await addFiles(s.files);const added=L.photos.slice(n0);if(added.length===s.data.s.length)added.forEach((p,i)=>{p.s=Object.assign(cps(D),s.data.s[i]);const nm=s.data.nm&&s.data.nm[i];if(nm){p.name=nm;p.vc=true;}});if(added[s.data.cur])L.cur=added[s.data.cur].id;geoKey='';commit();render();syncUI();buildStrip();}});
{const _c=commit;commit=function(){_c();auto.touch();};}
window.__lr.auto=auto;
/* ---------- v33：放大看細節（Z 或點兩下切換、放大時拖曳移動、Ctrl／Alt＋滾輪縮放、空白鍵＋拖曳） ---------- */
(function(){const v=$('#view'),Z={k:1,tx:0,ty:0};let sp=false,B0=null,zT=0;
  const apply=()=>{v.style.transform=Z.k===1?'':`translate(${Z.tx}px,${Z.ty}px) scale(${Z.k})`;v.style.cursor=Z.k>1&&!L.pick?'grab':'';};
  const at=(k,cx,cy)=>{const t=performance.now();if(!B0||t-B0.t>250){const r=v.getBoundingClientRect();B0={x:r.left+r.width/2-Z.tx,y:r.top+r.height/2-Z.ty};}B0.t=t;/* 縮放中位置不會變，不用每一下都量 */const ox=B0.x+Z.tx,oy=B0.y+Z.ty,nk=Math.max(1,Math.min(8,k)),f=nk/Z.k;
    Z.tx+=(cx-ox)*(1-f);Z.ty+=(cy-oy)*(1-f);const was=Z.k>1;Z.k=nk;if(nk===1){Z.tx=Z.ty=0;}apply();if(was!==nk>1){clearTimeout(zT);const f=()=>{if(performance.now()-B0.t<140){zT=setTimeout(f,150);return;}render();};zT=setTimeout(f,30);}/* 手停下來才換成最清楚的，縮放途中不停頓 */};
  const full=()=>{const w=v.style.transform?v.getBoundingClientRect().width/Z.k:v.getBoundingClientRect().width;return Math.max(2,Math.max(v.width,L.refW||0)/(w||1));};window.lrZoomed=()=>Z.k>1;
  window.lrZoom=(on,cx,cy)=>{const r=v.getBoundingClientRect();if(cx==null){cx=r.left+r.width/2;cy=r.top+r.height/2;}if(on==null)on=Z.k===1;at(on?full():1,cx,cy);};
  addEventListener('keydown',e=>{if(/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)||e.ctrlKey||e.metaKey||e.altKey)return;if(e.code==='Space'){sp=true;if(Z.k>1)e.preventDefault();}if(rabyKey(e)==='z'&&cur()){e.preventDefault();lrZoom();}});
  addEventListener('keyup',e=>{if(e.code==='Space')sp=false;});
  v.addEventListener('dblclick',e=>{if(L.pick||!cur())return;lrZoom(null,e.clientX,e.clientY);});
  $('#stage').addEventListener('wheel',e=>{if(!cur())return;if(e.ctrlKey||e.metaKey||e.altKey){e.preventDefault();at(Z.k*Math.exp(-e.deltaY*.002),e.clientX,e.clientY);}else if(Z.k>1){e.preventDefault();Z.tx-=e.shiftKey?e.deltaY:e.deltaX;Z.ty-=e.shiftKey?0:e.deltaY;apply();}},{passive:false});
  $('#stage').addEventListener('pointerdown',e=>{if(e.button!==0||!(Z.k>1||sp)||(L.pick&&!sp)||e.target!==v&&e.target.id!=='stage')return;e.preventDefault();e.stopImmediatePropagation();const x0=e.clientX,y0=e.clientY,a=Z.tx,b=Z.ty;v.style.cursor='grabbing';
    const mv=ev=>{Z.tx=a+ev.clientX-x0;Z.ty=b+ev.clientY-y0;apply();},up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);apply();};addEventListener('pointermove',mv);addEventListener('pointerup',up);},true);
  reg('view.zoom','放大看細節','on（true＝放大到原始像素、false＝符合畫面，不給就切換）, scale（1-8 倍）',a=>{if(a.scale!=null){const r=v.getBoundingClientRect();at(+a.scale,r.left+r.width/2,r.top+r.height/2);}else lrZoom(a.on);});
  window.RABY_KEYS&&window.RABY_KEYS.push(['Z／點兩下照片','放大看細節／回到整張'],['放大時拖曳、空白鍵＋拖曳','移動畫面'],['Ctrl 或 Alt＋滾輪','縮放']);
})();
/* ---------- v45：局部調整（遮罩）：漸層、放射，可反轉、限定亮度範圍；每個遮罩自己的曝光／對比／亮部／陰影／色溫／色調／飽和度／清晰度 ---------- */
(function(){
  const MKA=[['exp','曝光',-300,300],['con','對比',-100,100],['hi','亮部',-100,100],['sh','陰影',-100,100],['wh','白色',-100,100],['bl','黑色',-100,100],['temp','色溫',-100,100],['tint','色調',-100,100],['hue','色相',-100,100],['vib','鮮豔度',-100,100],['sat','飽和度',-100,100],['tex','紋理',-100,100],['clar','清晰度',-100,100],['dz','去除霧氣',-100,100],['sharp','銳利度',-100,100],['nr','減少雜訊',0,100]];window.lrMkKeys=MKA.map(k=>k[0]);
  const MAXM=12,TN={linear:'漸層',radial:'放射',brush:'筆刷'};
  const list=()=>{const p=cur();return p&&p.s.mk||[];};
  const selM=()=>{const m=list();return L.mkSel!=null&&m[L.mkSel]||null;};
  function idxOf(a){const n=list().length;const i=a.index!=null?(+a.index)-(a.index>0&&a.oneBased?1:0):L.mkSel;if(i==null||!(i>=0&&i<n))throw new Error(n?'沒有這個遮罩（目前有 '+n+' 個，從 0 開始數）':'還沒有遮罩，先用 mask.add 加一個');return i;}
  function setProps(m,a){if(a.op!=null){if(['add','sub','and'].includes(a.op))m.op=a.op;else delete m.op;}for(const k of['x0','y0','x1','y1','cx','cy','rx','ry'])if(a[k]!=null)m[k]=clamp(+a[k],-1,2);for(const k of['rx','ry'])if(a[k]!=null)m[k]=clamp(+a[k],.01,2);
    if(a.feather!=null)m.feather=clamp(+a.feather,0,100);if(a.rotate!=null)m.rot=((+a.rotate%360)+360)%360;if(a.invert!=null)m.inv=!!a.invert;if(a.name)m.name=String(a.name).slice(0,20);
    if(a.range){const r=Array.isArray(a.range)?a.range:[a.range.lo,a.range.hi];m.rg=[clamp(+r[0]||0,0,100),clamp(r[1]==null?100:+r[1],0,100)];if(m.rg[0]===0&&m.rg[1]===100)m.rg=null;}
    for(const[k,,mn,mx]of MKA)if(a[k]!=null)m.a[k]=clamp(Math.round(+a[k]),mn,mx);}
  reg('mask.add','加一個局部調整（遮罩），只調照片的某一塊：漸層＝從一邊慢慢變淡（天空、地面），放射＝圓形／橢圓（臉、主角、打光）',
    'type（linear 漸層、radial 放射）, 漸層：x0,y0（效果最強那邊）x1,y1（效果消失那邊），放射：cx,cy（中心）rx,ry（半徑，都是 0-1 照片比例）, feather（放射邊緣柔和 0-100）, rotate（放射角度）, invert（true＝反過來，改外面）, op（第 2 個以後：new 獨立／add 加到上一個／sub 從上一個扣掉／and 跟上一個重疊，組合時用上一個的調整）, range（[最暗,最亮] 0-100，只影響這段亮度，例如 [60,100] 只改亮的天空）, exp, con, hi, sh, wh, bl, temp, tint, hue（色相 ±180°）, vib, sat, tex, clar, dz, sharp, nr（這塊的調整，同右邊滑桿）',a=>{
    const p=need();const t=/brush|筆|刷/.test(a.type||'')?'brush':/rad|圓|放射/.test(a.type||'')?'radial':'linear';const mk=p.s.mk?p.s.mk.slice():[];if(mk.length>=MAXM)throw new Error('最多 '+MAXM+' 個遮罩');
    let m;if(t==='brush'){const used=mk.filter(x=>x.type==='brush').map(x=>x.ch);const ch=[0,1,2,3,4,5,6,7].find(c=>!used.includes(c));if(ch==null)throw new Error('筆刷遮罩最多 8 個');m={type:t,ch,data:null,inv:false,a:{}};if(a.strokes)setTimeout(()=>brushStrokes(m,a.strokes));}
    else m=t==='radial'?{type:t,cx:.5,cy:.5,rx:.28,ry:.34,feather:50,rot:0,inv:false,a:{}}:{type:t,x0:.5,y0:0,x1:.5,y1:.55,inv:false,a:{}};
    setProps(m,a);m.name=m.name||TN[t]+' '+(mk.filter(x=>x.type===t).length+1);mk.push(m);p.s.mk=mk;L.mkSel=mk.length-1;setTimeout(buildMk);});
  reg('mask.set','修改一個遮罩（沒寫到的不變）','index（第幾個，從 0 開始；不給＝目前選的）, 其他同 mask.add',a=>{const p=need(),i=idxOf(a);const mk=p.s.mk.map(x=>({...x,a:{...x.a}}));setProps(mk[i],a);p.s.mk=mk;L.mkSel=i;setTimeout(buildMk);});
  reg('mask.delete','刪掉一個遮罩','index（不給＝目前選的）, all（true＝全部刪掉）',a=>{const p=need();if(a.all){p.s.mk=null;L.mkSel=null;}else{const i=idxOf(a);const mk=p.s.mk.slice();mk.splice(i,1);p.s.mk=mk.length?mk:null;L.mkSel=mk.length?Math.min(i,mk.length-1):null;}setTimeout(buildMk);});
  reg('mask.list','列出這張照片的遮罩','無',()=>list().map((m,i)=>({index:i,name:m.name,type:m.type,invert:!!m.inv,op:i?m.op||'new':'new',range:m.rg,adjust:m.a})));

  /* 面板 */
  const P=$('#panel'),h=el('h4','','局部調整（遮罩）'),box=el('div','mkBox');box.id='mkBox';
  const before=[...P.querySelectorAll('h4')].find(x=>x.textContent==='裁切與轉正');P.insertBefore(h,before);P.insertBefore(box,before);
  function buildMk(){Object.keys(ctl).filter(k=>k.startsWith('_k')).forEach(k=>delete ctl[k]);box.textContent='';const p=cur(),mk=list();if(L.mkSel!=null&&!mk[L.mkSel])L.mkSel=mk.length?mk.length-1:null;
    const add=el('div','mkAdd');[['linear','＋ 漸層','從一邊慢慢變淡：天空壓暗、地面提亮（M）'],['radial','＋ 放射','圓形／橢圓：臉提亮、主角打光、四周壓暗（Shift+M）'],['brush','＋ 筆刷','用筆刷塗要改的地方：衣服、天空邊緣、某個物件（K）']].forEach(([t,lab,tip])=>{const b=el('button','',lab);b.title=tip;b.dataset.t=t;b.classList.toggle('on',L.mkNew===t);b.onclick=()=>t==='brush'?addBrush():newMode(t);add.append(b);});box.append(add);
    if(!mk.length){box.append(el('p','hint','按「＋ 漸層」或「＋ 放射」，再在照片上拖一下（只點一下會放在預設位置），然後用下面的滑桿調那一塊。沒有自動選主體／天空（那要 AI 模型），範圍要自己拉。'));updOv();return;}
    const chips=el('div','mkChips');mk.forEach((m,i)=>{const c=el('button','mkChip'+(i===L.mkSel?' on':''),(i&&m.op?({add:'＋ ',sub:'－ ',and:'∩ '})[m.op]:'')+m.name);c.onclick=()=>{L.mkSel=i;buildMk();render();};const x=el('span','x','✕');x.title='刪掉這個遮罩';x.onclick=e=>{e.stopPropagation();act('mask.delete',{index:i});};c.append(x);chips.append(c);});box.append(chips);
    const m=selM();if(!m){updOv();return;}
    const opt=el('div','srow mkOpt');const ck=(lab,get,set)=>{const lb=el('label','chk'),c=el('input');c.type='checkbox';c.checked=get();c.onchange=()=>set(c.checked);lb.append(c,' '+lab);return lb;};
    opt.append(el('label','',''),ck('反轉（改外面）',()=>!!m.inv,v=>act('mask.set',{invert:v})),ck('顯示範圍',()=>L.mkShow,v=>{L.mkShow=v;render();}));box.append(opt);
    if(L.mkSel>0){const os=el('select');os.id='mkOp';[['','獨立（用自己的調整）'],['add','加到上一個（範圍變大）'],['sub','從上一個扣掉'],['and','跟上一個重疊的地方']].forEach(([v,t])=>os.append(new Option(t,v)));os.value=m.op||'';os.onchange=()=>{os.blur();act('mask.set',{op:os.value||'new'});};
      const r=el('div','srow');r.append(el('label','','組合'),os);box.append(r);if(m.op)box.append(el('p','hint','這一塊只用來改上一個遮罩的範圍（用上一個的調整），自己的滑桿不作用。例：天空遮罩＋筆刷「扣掉」把大樓擦掉。'));}
    const S=(key,lab,mn,mx,get,set)=>{const sl=slider(lab,mn,mx,()=>{const q=selM();return q?get(q):0;},v=>{const q=selM();if(q)set(q,v);});ctl['_k'+key]=sl;box.append(sl.r);return sl;};
    if(m.type==='brush'){const bs=el('div','srow');const sz=(lab,k,mn,mx)=>{const sl=slider(lab,mn,mx,()=>L.brush[k],v=>{L.brush[k]=v;});ctl['_kb'+k]=sl;box.append(sl.r);};sz('筆刷大小','size',1,40);sz('柔和度','soft',0,100);sz('流量','flow',5,100);
      const er=el('div','srow');er.append(el('label','',''),ck('擦除（或按住 Alt）',()=>L.brush.erase,v=>{L.brush.erase=v;}));box.append(er);const am=el('div','srow');am.append(el('label','',''),ck('自動找邊（只塗到相近的顏色）',()=>L.brush.auto,v=>{window.lrAutoBrush.set(v);buildMk();}));am.title='像 Lightroom 筆刷的自動遮色片：塗天空不會塗到建築、塗臉不會塗到背景。筆刷中心要放在要塗的那一邊';box.append(am);if(L.brush.auto){const ts=slider('找邊範圍',0,100,()=>L.brush.atol,v=>{window.lrAutoBrush.set(null,v);});box.append(ts.r);}box.append(el('p','hint','在照片上塗；[ ] 改大小。塗好用下面滑桿調這一塊。'));}
    if(m.type==='radial'){S('fe','羽化',0,100,q=>q.feather==null?50:q.feather,(q,v)=>q.feather=v);S('ro','角度',0,180,q=>Math.round(q.rot||0)%180,(q,v)=>q.rot=v);}
    S('lo','亮度下限',0,100,q=>q.rg?q.rg[0]:0,(q,v)=>{q.rg=[v,q.rg?q.rg[1]:100];});S('hi2','亮度上限',0,100,q=>q.rg?q.rg[1]:100,(q,v)=>{q.rg=[q.rg?q.rg[0]:0,v];});
    const sep=el('div','mkSep','這一塊的調整');box.append(sep);
    MKA.forEach(([k,lab,mn,mx])=>{const g={exp:'光線',temp:'色彩',tex:'質感'}[k];if(g){const t=el('div','mkGrp',g);t.style.cssText='font-size:11px;color:var(--mut);margin:8px 0 2px';box.append(t);}S('a'+k,lab,mn,mx,q=>q.a[k]||0,(q,v)=>q.a[k]=v);});
    const qk=el('div','mkQuick');[['天空變藍',{exp:-35,hi:-30,temp:-18,sat:18,range:[45,100]}],['臉提亮',{exp:35,sh:20,clar:-10}],['四周壓暗',{exp:-60,invert:true}],['暖色打光',{exp:20,temp:30}]].forEach(([n,v])=>{const b=el('button','',n);b.title='套到目前這個遮罩（可再微調）';b.onclick=()=>act('mask.set',v);qk.append(b);});box.append(qk);
    syncUI();updOv();}
  window.__lr.buildMk=()=>buildMk();
  /* 筆刷遮罩：每個筆刷一張小灰階圖（長邊 512），存成 PNG 網址在 m.data（進復原記錄）；四個筆刷合成一張 RGBA 貼圖給著色器 */
  L.brush={size:8,soft:60,flow:60,erase:false};const MKC=new Map();let MKV=0,paint=null;
  const mres=()=>{const w=view.width||4,h=view.height||3,k=512/Math.max(w,h);return[Math.max(8,Math.round(w*k)),Math.max(8,Math.round(h*k))];};
  function mkCanvasOf(m){if(paint&&paint.m===m)return paint.cv;if(!m.data)return null;const c=MKC.get(m.data);if(c&&c.ok)return c;if(!c){const cv=document.createElement('canvas'),im=new Image();MKC.set(m.data,cv);im.onload=()=>{cv.width=im.width;cv.height=im.height;cv.getContext('2d').drawImage(im,0,0);cv.ok=1;MKV++;render();};im.src=m.data;}return null;}
  window.brushKey=mk=>{const b=mk.filter(m=>m.type==='brush');return b.length?b.map(m=>(m.data||'').length+':'+(m.data||'').slice(-24)+':'+m.ch).join('|')+'|'+MKV:'';};
    window.brushCompose=(mk,bank=0)=>{const [w,h]=mres();const out=new ImageData(w,h),o=out.data,t=document.createElement('canvas');t.width=w;t.height=h;const tx=t.getContext('2d');
    for(const m of mk.filter(m=>m.type==='brush'&&((m.ch||0)>3?1:0)===bank)){const c=mkCanvasOf(m);if(!c||!c.width)continue;tx.clearRect(0,0,w,h);tx.drawImage(c,0,0,w,h);const d=tx.getImageData(0,0,w,h).data,ch=(m.ch||0)%4;for(let i=0;i<w*h;i++)o[i*4+ch]=d[i*4+3];}
    return out;};/* ImageData 直接上傳（不能先畫到畫布：透明的地方顏色會被清成 0） */
  window.brushPreload=async s=>{for(const m of (s.mk||[]).filter(m=>m.type==='brush'&&m.data)){const c=MKC.get(m.data);if(c&&c.ok)continue;await new Promise(res=>{const cv=document.createElement('canvas'),im=new Image();im.onload=()=>{cv.width=im.width;cv.height=im.height;cv.getContext('2d').drawImage(im,0,0);cv.ok=1;MKC.set(m.data,cv);res();};im.onerror=res;im.src=m.data;});}MKV++;};
  function stamp(x,cx,cy,r,soft,flow,erase){const g=x.createRadialGradient(cx,cy,0,cx,cy,r),k=Math.max(0,Math.min(.98,1-soft/100));g.addColorStop(0,`rgba(255,255,255,${flow})`);g.addColorStop(k,`rgba(255,255,255,${flow})`);g.addColorStop(1,'rgba(255,255,255,0)');
    x.globalCompositeOperation=erase?'destination-out':'source-over';x.fillStyle=g;x.beginPath();x.arc(cx,cy,r,0,7);x.fill();}
  /* v314 自動找邊：每一點只塗到跟筆刷中心顏色相近的地方（像 Lightroom 筆刷的自動遮色片） */
  L.brush.auto=localStorage.getItem('raby_lr_automask')==='1';L.brush.atol=+(localStorage.getItem('raby_lr_automask_tol')||40);
  function amSrc(w,h){const p=cur();if(!p)return null;const g=geomM(p,p.s,Math.max(w,h)*2),c=document.createElement('canvas');c.width=g.w;c.height=g.h;const x=c.getContext('2d');x.setTransform(g.M);x.drawImage(window.healSrc?healSrc(p,p.s):p.bm,-p.w/2,-p.h/2);
    const t=document.createElement('canvas');t.width=w;t.height=h;const tx=t.getContext('2d');tx.imageSmoothingQuality='high';tx.drawImage(c,0,0,w,h);return tx.getImageData(0,0,w,h);}
  function autoDab(P0,cx,cy,r,soft,flow,erase){const S0=P0.src,W=S0.width,H=S0.height,d=S0.data;let R=0,G=0,B=0,n=0;
    for(let yy=-1;yy<=1;yy++)for(let xx=-1;xx<=1;xx++){const X=Math.round(cx)+xx,Y=Math.round(cy)+yy;if(X<0||Y<0||X>=W||Y>=H)continue;const i=(Y*W+X)*4;R+=d[i];G+=d[i+1];B+=d[i+2];n++;}if(!n)return;R/=n;G/=n;B/=n;
    const x0=Math.max(0,Math.floor(cx-r)),y0=Math.max(0,Math.floor(cy-r)),x1=Math.min(W,Math.ceil(cx+r)),y1=Math.min(H,Math.ceil(cy+r)),bw=x1-x0,bh=y1-y0;if(bw<1||bh<1)return;
    const id=new ImageData(bw,bh),o=id.data,k=Math.max(0,Math.min(.98,1-soft/100)),T=10+(L.brush.atol||40)*1.2,T0=T*.55;
    for(let y=0;y<bh;y++)for(let x=0;x<bw;x++){const X=x0+x,Y=y0+y,q=Math.hypot(X+.5-cx,Y+.5-cy)/r;if(q>=1)continue;let a=q<=k?1:1-(q-k)/(1-k);
      const i=(Y*W+X)*4,dr=d[i]-R,dg=d[i+1]-G,db=d[i+2]-B,dd=Math.sqrt(.3*dr*dr+.59*dg*dg+.11*db*db)*1.4;let w=dd<=T0?1:dd>=T?0:1-(dd-T0)/(T-T0);w=w*w*(3-2*w);a*=w*flow;if(a<=0)continue;
      const j=(y*bw+x)*4;o[j]=o[j+1]=o[j+2]=255;o[j+3]=Math.round(a*255);}
    if(!P0.tmp)P0.tmp=document.createElement('canvas');P0.tmp.width=bw;P0.tmp.height=bh;P0.tmp.getContext('2d').putImageData(id,0,0);
    P0.x.globalCompositeOperation=erase?'destination-out':'source-over';P0.x.drawImage(P0.tmp,x0,y0);}
  window.lrAutoBrush={get:()=>({on:!!L.brush.auto,tolerance:L.brush.atol}),set:(on,tol)=>{if(on!=null){L.brush.auto=!!on;localStorage.setItem('raby_lr_automask',on?'1':'0');}if(tol!=null){L.brush.atol=Math.max(0,Math.min(100,+tol));localStorage.setItem('raby_lr_automask_tol',L.brush.atol);}return window.lrAutoBrush.get();}};
  reg('mask.autoBrush','筆刷遮罩的「自動找邊」：開了以後只塗到跟筆刷中心顏色相近的地方（on、tolerance 0-100）','on, tolerance',a=>{a=a||{};const r=window.lrAutoBrush.set(a.on,a.tolerance);if(window.__lr&&window.__lr.buildMk)window.__lr.buildMk();return{nocommit:true,result:r};});
  reg('mask.brushPaint','在目前選到的筆刷遮罩上塗（strokes:[{size,erase,points:[[x,y]…]}] 0-1、auto、tolerance）','strokes, auto, tolerance',a=>{a=a||{};const m=selM();if(!m||m.type!=='brush')throw new Error('先選一個筆刷遮罩');const sv=[L.brush.auto,L.brush.atol];if(a.auto!=null)L.brush.auto=!!a.auto;if(a.tolerance!=null)L.brush.atol=+a.tolerance;
    try{brushStrokes(m,a.strokes||[]);}finally{L.brush.auto=sv[0];L.brush.atol=sv[1];}return{nocommit:true,result:{ok:true}};});
  function startPaint(m){const [w,h]=mres(),cv=document.createElement('canvas');cv.width=w;cv.height=h;const old=m.data&&MKC.get(m.data);if(old&&old.ok)cv.getContext('2d').drawImage(old,0,0,w,h);paint={m,cv,x:cv.getContext('2d'),last:null,src:null};if(L.brush.auto){try{paint.src=amSrc(w,h);}catch(e){}}return paint;}
  function paintTo(fx,fy,erase){const P0=paint,[w]=[P0.cv.width],r=L.brush.size/100*w/2*1.6,step=Math.max(1,r*.25),fl=L.brush.flow/100*.5;const x=fx*P0.cv.width,y=fy*P0.cv.height;
    const st_=(X,Y)=>P0.src?autoDab(P0,X,Y,r,L.brush.soft,fl,erase):stamp(P0.x,X,Y,r,L.brush.soft,fl,erase);
    if(!P0.last)st_(x,y);else{const d=Math.hypot(x-P0.last[0],y-P0.last[1]),n=Math.ceil(d/step);for(let i=1;i<=n;i++)st_(P0.last[0]+(x-P0.last[0])*i/n,P0.last[1]+(y-P0.last[1])*i/n);}P0.last=[x,y];MKV++;}
  function endPaint(){if(!paint)return;const m=paint.m,url=paint.cv.toDataURL('image/png');paint.cv.ok=1;MKC.set(url,paint.cv);if(MKC.size>80)MKC.delete(MKC.keys().next().value);paint=null;
    const p=cur();if(p&&p.s.mk){const i=p.s.mk.indexOf(m);if(i>=0){const mk=p.s.mk.slice();mk[i]={...m,a:{...m.a},data:url};p.s.mk=mk;}}commit();render();}
  window.brushStrokes=(m,strokes)=>{startPaint(m);for(const st of strokes){paint.last=null;const er=!!st.erase;if(st.size)L.brush.size=st.size;for(const pt of st.points||[])paintTo(pt[0],pt[1],er);}endPaint();};
  function addBrush(){if(!cur())return toast('請先加入照片');try{runCmd('mask.add',{type:'brush'});commit();buildMk();render();$('#mkBox').scrollIntoView({block:'nearest',behavior:'smooth'});toast('在照片上塗要調整的地方；按住 Alt 擦掉，[ ] 改筆刷大小');}catch(e){toast(e.message);}}
  let cur2=null;

  /* 照片上的控制點 */
  const stage=$('#stage'),view=$('#view'),NS='http://www.w3.org/2000/svg',ov=document.createElementNS(NS,'svg');ov.id='mkOv';stage.append(ov);
  const mkE=(t,at)=>{const e=document.createElementNS(NS,t);for(const k in at)e.setAttribute(k,at[k]);return e;};
  function vr(){const r=view.getBoundingClientRect(),s=stage.getBoundingClientRect();return{x:r.left-s.left,y:r.top-s.top,w:r.width,h:r.height,sl:s.left,st:s.top};}
  function updOv(){ov.textContent='';const m=selM(),p=cur();if(!m||!p||L.before||view.style.display==='none'||m.type==='brush'){ov.style.display='none';return;}ov.style.display='';const R=vr(),X=v=>R.x+v*R.w,Y=v=>R.y+v*R.h;
    const handle=(x,y,kind,big)=>{const c=mkE('circle',{cx:x,cy:y,r:big?7:5.5,class:'mkH'+(big?' big':'')});c.dataset.k=kind;ov.append(c);return c;};
    if(m.type==='linear'){const ax=X(m.x0),ay=Y(m.y0),bx=X(m.x1),by=Y(m.y1),dx=bx-ax,dy=by-ay,L0=Math.hypot(dx,dy)||1,nx=-dy/L0*3000,ny=dx/L0*3000;
      ov.append(mkE('line',{x1:ax-nx,y1:ay-ny,x2:ax+nx,y2:ay+ny,class:'mkL'}),mkE('line',{x1:bx-nx,y1:by-ny,x2:bx+nx,y2:by+ny,class:'mkL dash'}),mkE('line',{x1:ax,y1:ay,x2:bx,y2:by,class:'mkL thin'}));
      handle(ax,ay,'p0');handle(bx,by,'p1');handle((ax+bx)/2,(ay+by)/2,'mv',true);}
    else{const cx=X(m.cx),cy=Y(m.cy),rx=m.rx*R.w,ry=m.ry*R.h,rot=m.rot||0,f=1-(m.feather==null?50:m.feather)/100;const g=mkE('g',{transform:`rotate(${rot} ${cx} ${cy})`});
      g.append(mkE('ellipse',{cx,cy,rx,ry,class:'mkL'}),mkE('ellipse',{cx,cy,rx:rx*f,ry:ry*f,class:'mkL dash'}));ov.append(g);const a=rot*Math.PI/180,co=Math.cos(a),si=Math.sin(a);
      handle(cx+rx*co,cy+rx*si,'rx');handle(cx-ry*si,cy+ry*co,'ry');handle(cx-rx*co,cy-rx*si,'rx2');handle(cx+ry*si,cy-ry*co,'ry2');handle(cx,cy,'mv',true);}}
  ov.addEventListener('pointerdown',e=>{const k=e.target.dataset&&e.target.dataset.k;if(!k)return;e.preventDefault();e.stopPropagation();const p=cur(),m0=selM();if(!m0)return;const R=vr(),fx=ev=>(ev.clientX-R.sl-R.x)/R.w,fy=ev=>(ev.clientY-R.st-R.y)/R.h,sx=fx(e),sy=fy(e),o={...m0};ov.setPointerCapture(e.pointerId);
    const mv=ev=>{const m=selM();if(!m)return;let x=fx(ev),y=fy(ev);if(ev.shiftKey&&m.type==='linear'&&(k==='p0'||k==='p1')){const ox=k==='p0'?m.x1:m.x0,oy=k==='p0'?m.y1:m.y0;if(Math.abs((x-ox)*R.w)>Math.abs((y-oy)*R.h))y=oy;else x=ox;}
      if(k==='p0'){m.x0=x;m.y0=y;}else if(k==='p1'){m.x1=x;m.y1=y;}
      else if(k==='mv'){const dx=x-sx,dy=y-sy;if(m.type==='linear'){m.x0=o.x0+dx;m.y0=o.y0+dy;m.x1=o.x1+dx;m.y1=o.y1+dy;}else{m.cx=o.cx+dx;m.cy=o.cy+dy;}}
      else{const a=(m.rot||0)*Math.PI/180,px=(x-m.cx)*R.w,py=(y-m.cy)*R.h,u=px*Math.cos(a)+py*Math.sin(a),v=-px*Math.sin(a)+py*Math.cos(a);
        if(k[1]==='x'){m.rx=clamp(Math.abs(u)/R.w,.01,2);if(ev.shiftKey)m.ry=m.rx*R.w/R.h;}else{m.ry=clamp(Math.abs(v)/R.h,.01,2);if(ev.shiftKey)m.rx=m.ry*R.h/R.w;}}
      render();},up=()=>{ov.removeEventListener('pointermove',mv);ov.removeEventListener('pointerup',up);commit();};
    ov.addEventListener('pointermove',mv);ov.addEventListener('pointerup',up);});
  /* 新增：按按鈕後在照片上拖一下 */
  function newMode(t){if(!cur())return toast('請先加入照片');if(L.mkNew===t){endNew();return;}if(L.pick)stopPick();L.mkNew=t;L.pick='mk';view.classList.add('picking');buildMk();
    toast(t==='linear'?'在照片上從「效果最強」拖到「效果消失」的地方（例如從天空頂端往下拖到地平線）':'在照片上從中心往外拖出範圍（例如從臉的中間往外拖）');}
  function endNew(){L.mkNew=null;if(L.pick==='mk'){L.pick=null;view.classList.remove('picking');}buildMk();}
  stage.addEventListener('pointerdown',e=>{if(!L.mkNew||e.button!==0||!cur())return;if(e.target!==view&&e.target!==stage&&e.target!==ov)return;e.preventDefault();e.stopImmediatePropagation();
    const t=L.mkNew,R=vr(),fx=ev=>clamp((ev.clientX-R.sl-R.x)/R.w,0,1),fy=ev=>clamp((ev.clientY-R.st-R.y)/R.h,0,1),x0=fx(e),y0=fy(e);let made=false;
    const geo=ev=>{const x=fx(ev),y=fy(ev);return t==='linear'?{x0,y0,x1:x,y1:y}:{cx:x0,cy:y0,rx:Math.max(.02,Math.abs(x-x0)*1.15),ry:Math.max(.02,Math.abs(y-y0)*1.15)};};
    const mv=ev=>{if(!made&&Math.hypot(ev.clientX-e.clientX,ev.clientY-e.clientY)<6)return;if(!made){made=true;try{runCmd('mask.add',{type:t,...geo(ev)});}catch(er){toast(er.message);cleanup();return;}}else{const m=selM();if(m)Object.assign(m,geo(ev));}render();},
      up=ev=>{cleanup();if(!made){if(t==='linear')act('mask.add',{type:t,x0,y0:Math.max(0,y0-.25),x1:x0,y1:Math.min(1,y0+.25)});else act('mask.add',{type:t,cx:x0,cy:y0});}else{commit();render();syncUI();}endNew();buildMk();setTimeout(()=>{const t=[...box.querySelectorAll('h5,h4,div,span,label')].find(e=>e.childElementCount===0&&e.textContent.trim()==='這一塊的調整')||box;t.scrollIntoView({block:'start'});},60);toast('好了：用右邊滑桿調這一塊，拖照片上的圓點改位置');},
      cleanup=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);};
    addEventListener('pointermove',mv);addEventListener('pointerup',up);},true);
  addEventListener('keydown',e=>{if(e.key==='Escape'&&L.mkNew)endNew();if(/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)&&document.activeElement.type!=='range'&&document.activeElement.type!=='checkbox')return;
    if(rabyKey(e)==='m'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&cur()){e.preventDefault();newMode(e.shiftKey?'radial':'linear');}
    if(rabyKey(e)==='o'&&!e.ctrlKey&&!e.metaKey&&selM()){e.preventDefault();L.mkShow=!L.mkShow;buildMk();render();}
    if((e.key==='Delete'||e.key==='Backspace')&&selM()&&document.activeElement.type!=='range'){e.preventDefault();act('mask.delete',{});}});
  /* 跟著畫面重畫 */
  const _r=render;render=function(){_r.apply(this,arguments);updOv();};new MutationObserver(updOv).observe(view,{attributes:true,attributeFilter:['style','width','height']});addEventListener('resize',updOv);
  const _s=syncUI;syncUI=function(){_s.apply(this,arguments);const p=cur(),key=p?p.id+':'+(p.s.mk||[]).length+':'+L.mkSel:'';if(key!==buildMk.k){buildMk.k=key;buildMk();}};
  window.RABY_KEYS&&window.RABY_KEYS.push(['M／Shift+M／K','加漸層／放射／筆刷遮罩'],['筆刷遮罩：Alt＋塗、[ ]','擦掉、改筆刷大小'],['O','顯示／隱藏遮罩範圍（紅色）'],['Delete','刪掉選到的遮罩'],['Shift＋拖圓點','漸層保持水平垂直、放射變正圓']);
  /* 筆刷：在照片上塗 */
  cur2=el('div');cur2.id='brCur';stage.append(cur2);
  stage.addEventListener('pointermove',e=>{const m=selM();if(!m||m.type!=='brush'||L.mkNew||L.pick){cur2.style.display='none';return;}const R=vr(),r=L.brush.size/100*R.w/2*1.6;cur2.style.display='';cur2.style.cssText=`display:block;left:${e.clientX-R.sl-r}px;top:${e.clientY-R.st-r}px;width:${r*2}px;height:${r*2}px`;});
  stage.addEventListener('pointerleave',()=>{cur2.style.display='none';});
  stage.addEventListener('pointerdown',e=>{const m=selM();if(!m||m.type!=='brush'||L.mkNew||L.pick||e.button!==0||!cur())return;if(e.target!==view&&e.target!==stage&&e.target!==ov&&e.target!==cur2)return;e.preventDefault();e.stopImmediatePropagation();
    const R=vr(),fx=ev=>(ev.clientX-R.sl-R.x)/R.w,fy=ev=>(ev.clientY-R.st-R.y)/R.h,er=()=>L.brush.erase||e.altKey;startPaint(m);paintTo(fx(e),fy(e),er());render();
    const mv=ev=>{for(const q of(ev.getCoalescedEvents?ev.getCoalescedEvents():[ev]))paintTo(fx(q),fy(q),L.brush.erase||ev.altKey);render();},up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);endPaint();};
    addEventListener('pointermove',mv);addEventListener('pointerup',up);},true);
  addEventListener('keydown',e=>{const m=selM();if(/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)&&document.activeElement.type!=='range')return;
    if(rabyKey(e)==='k'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&cur()){e.preventDefault();addBrush();}
    if(m&&m.type==='brush'&&(e.key==='['||e.key===']')){e.preventDefault();L.brush.size=clamp(L.brush.size+(e.key===']'?1:-1)*Math.max(1,Math.round(L.brush.size*.15)),1,40);syncUI();}});
  buildMk();
})();
/* ---------- v47：去除雜物（點一下：自動在附近找乾淨的地方補上，顏色跟周圍接起來）。改的是原圖（geom 畫的來源），所以裁切、轉正後位置還是對的 ---------- */
(function(){
  const HC=new Map();/* 照片 id → {key,cv} */
  function patch(c,x0,y0,w,h){return c.getImageData(x0,y0,w,h);}
  /* v109：「找相像的紋理拼上」（m:'fill'）：目標附近 3 倍半徑的方塊用 pmInpaint（shared/inpaint.js）補圓圈，工作範圍長邊上限 420，邊緣跟舊的一樣 smoothstep 羽化 */
  /* v278：筆刷塗抹（o.pts＝一串照片座標），洞＝沿著線、半徑 R 的範圍 */
  function segD(px,py,Q){let m=1e9;for(let i=0;i<Q.length;i++){const a=Q[i],b=Q[Math.min(i+1,Q.length-1)],dx=b[0]-a[0],dy=b[1]-a[1],L2=dx*dx+dy*dy;let t=L2?((px-a[0])*dx+(py-a[1])*dy)/L2:0;t=t<0?0:t>1?1:t;const d=Math.hypot(px-a[0]-t*dx,py-a[1]-t*dy);if(d<m)m=d;}return m;}
  function fill1(x,W,H,o){const R=Math.max(3,o.r*Math.max(W,H)),pts=o.pts&&o.pts.length>1?o.pts.map(q=>[q[0]*W,q[1]*H]):[[o.x*W,o.y*H]];let X0=1e9,Y0=1e9,X1=-1e9,Y1=-1e9;pts.forEach(q=>{X0=Math.min(X0,q[0]);Y0=Math.min(Y0,q[1]);X1=Math.max(X1,q[0]);Y1=Math.max(Y1,q[1]);});
    const P=Math.ceil(R*(pts.length>1?2.6:3.2)),bx=Math.max(0,Math.round(X0-P)),by=Math.max(0,Math.round(Y0-P)),bw=Math.min(W,Math.round(X1+P))-bx,bh=Math.min(H,Math.round(Y1+P))-by;if(bw<8||bh<8||typeof pmInpaint!=='function')return false;
    const LIM=pts.length>1?640:420,k=Math.min(1,LIM/Math.max(bw,bh)),sw=Math.max(8,Math.round(bw*k)),sh=Math.max(8,Math.round(bh*k)),c=document.createElement('canvas');c.width=sw;c.height=sh;const g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';g.drawImage(x.canvas,bx,by,bw,bh,0,0,sw,sh);
    const id=g.getImageData(0,0,sw,sh),hole=new Uint8Array(sw*sh),Qs=pts.map(q=>[(q[0]-bx)*k,(q[1]-by)*k]),rr=R*k+1.5;for(let j=0;j<sh;j++)for(let i=0;i<sw;i++)if(segD(i+.5,j+.5,Qs)<rr)hole[j*sw+i]=1;
    if(!pmInpaint(id.data,sw,sh,hole,{}))return false;g.putImageData(id,0,0);const b=document.createElement('canvas');b.width=bw;b.height=bh;const bg=b.getContext('2d',{willReadFrequently:true});bg.imageSmoothingQuality='high';bg.drawImage(c,0,0,bw,bh);
    const F=bg.getImageData(0,0,bw,bh).data,T=x.getImageData(bx,by,bw,bh),t=T.data,Qf=pts.map(q=>[q[0]-bx,q[1]-by]);
    for(let j=0;j<bh;j++)for(let i=0;i<bw;i++){const d=segD(i+.5,j+.5,Qf);if(d>=R)continue;const a=d<R*.75?1:1-(d-R*.75)/(R*.25),w=a*a*(3-2*a),q=(j*bw+i)*4;for(let ch=0;ch<3;ch++)t[q+ch]=t[q+ch]*(1-w)+F[q+ch]*w;}
    x.putImageData(T,bx,by);return true;}
  function heal1(x,W,H,o){if(o.m==='fill'&&fill1(x,W,H,o))return;const R=Math.max(3,o.r*Math.max(W,H)),tx=o.x*W,ty=o.y*H,sx=o.sx*W,sy=o.sy*H,P=Math.ceil(R*1.45),bx=Math.round(tx-P),by=Math.round(ty-P),sw=P*2+1;
    const T=patch(x,bx,by,sw,sw),S=patch(x,Math.round(sx-P),Math.round(sy-P),sw,sw),t=T.data,sd=S.data;
    /* 外圈（R 到 1.4R）的平均色差，用來把補上的顏色調得跟周圍一樣亮 */
    const m=[0,0,0];let n=0;for(let j=0;j<sw;j++)for(let i=0;i<sw;i++){const d=Math.hypot(i-P,j-P);if(d>R&&d<R*1.4){const q=(j*sw+i)*4;if(t[q+3]&&sd[q+3]){for(let c=0;c<3;c++)m[c]+=t[q+c]-sd[q+c];n++;}}}
    if(n)for(let c=0;c<3;c++)m[c]/=n;
    for(let j=0;j<sw;j++)for(let i=0;i<sw;i++){const d=Math.hypot(i-P,j-P);if(d>=R)continue;const a=d<R*.6?1:1-(d-R*.6)/(R*.4),w=a*a*(3-2*a),q=(j*sw+i)*4;if(!sd[q+3])continue;for(let c=0;c<3;c++)t[q+c]=t[q+c]*(1-w)+Math.max(0,Math.min(255,sd[q+c]+m[c]))*w;}
    x.putImageData(T,bx,by);}
  /* v57：多加一個點時只補新的那一點（以前每加一點就整張重做全部的點） */
  window.healSrc=(ph,s)=>{if(!s.sp||!s.sp.length)return ph.bm;const ks=s.sp.map(o=>JSON.stringify(o)),key=ks.join('|'),h=HC.get(ph.id);if(h&&h.key===key&&h.bm===ph.bm)return h.cv;
    if(h&&h.bm===ph.bm&&h.ks.length<ks.length&&h.ks.every((k,i)=>k===ks[i])){const x=h.cv.getContext('2d',{willReadFrequently:true});for(let i=h.ks.length;i<ks.length;i++)heal1(x,ph.w,ph.h,s.sp[i]);h.ks=ks;h.key=key;return h.cv;}
    const cv=document.createElement('canvas');cv.width=ph.w;cv.height=ph.h;const x=cv.getContext('2d',{willReadFrequently:true});x.drawImage(ph.bm,0,0,ph.w,ph.h);for(const o of s.sp)heal1(x,ph.w,ph.h,o);HC.delete(ph.id);HC.set(ph.id,{key,ks,cv,bm:ph.bm});while(HC.size>3)HC.delete(HC.keys().next().value);return cv;};
  window.healDrop=id=>HC.delete(id);
  /* 自動找來源：目標周圍 8 個方向，比外圈像素最像的 */
  function autoSrc(ph,s,x,y,r){const src=healSrc(ph,{sp:s.sp}),W=ph.w,H=ph.h,R=r*Math.max(W,H),c=document.createElement('canvas'),k=Math.min(1,48/R);c.width=Math.ceil(W*k);c.height=Math.ceil(H*k);const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(src,0,0,c.width,c.height);
    const d=g.getImageData(0,0,c.width,c.height).data,cw=c.width,ch=c.height,px=(X,Y)=>{X=Math.round(X);Y=Math.round(Y);if(X<0||Y<0||X>=cw||Y>=ch)return null;const q=(Y*cw+X)*4;return[d[q],d[q+1],d[q+2]];};
    const r2=R*k,tx=x*W*k,ty=y*H*k,ring=[];for(let a=0;a<24;a++)for(const f of[1.05,1.25,1.45])ring.push([Math.cos(a/24*6.283)*r2*f,Math.sin(a/24*6.283)*r2*f]);
    const inner=[];for(let a=0;a<12;a++)for(const f of[.3,.65])inner.push([Math.cos(a/12*6.283)*r2*f,Math.sin(a/12*6.283)*r2*f]);
    let best=null;for(const dist of[2.3,3.2,4.4])for(let a=0;a<16;a++){const cx=tx+Math.cos(a/16*6.283)*r2*dist,cy=ty+Math.sin(a/16*6.283)*r2*dist;if(cx-r2*1.5<0||cy-r2*1.5<0||cx+r2*1.5>=cw||cy+r2*1.5>=ch)continue;
      let e=0,ok=true;for(const[dx,dy]of ring){const A=px(tx+dx,ty+dy),B=px(cx+dx,cy+dy);if(!A||!B){ok=false;break;}e+=Math.abs(A[0]-B[0])+Math.abs(A[1]-B[1])+Math.abs(A[2]-B[2]);}
      /* 來源裡面要平順（避免把別的雜物搬過來） */let v=0;const c0=px(cx,cy);if(c0)for(const[dx,dy]of inner){const B=px(cx+dx,cy+dy);if(B)v+=Math.abs(B[0]-c0[0])+Math.abs(B[1]-c0[1])+Math.abs(B[2]-c0[2]);}
      if(ok){e=e+v*.8+dist*30;if(!best||e<best.e)best={e,x:cx/(W*k),y:cy/(H*k)};}}
    return best||{x:Math.min(.95,x+r*2.5*Math.max(W,H)/W),y};}
  const view=$('#view'),stage=$('#stage');
  function toPhoto(e){const p=cur(),r=view.getBoundingClientRect(),g=geomM(p,p.s,1800),vx=(e.clientX-r.left)/r.width*g.w,vy=(e.clientY-r.top)/r.height*g.h,pt=g.M.inverse().transformPoint(new DOMPoint(vx,vy));return[(pt.x+p.w/2)/p.w,(pt.y+p.h/2)/p.h];}
  function toView(p,x,y){const r=view.getBoundingClientRect(),s=stage.getBoundingClientRect(),g=geomM(p,p.s,1800),pt=g.M.transformPoint(new DOMPoint(x*p.w-p.w/2,y*p.h-p.h/2));return[r.left-s.left+pt.x/g.w*r.width,r.top-s.top+pt.y/g.h*r.height,r.width/g.w*geomScale(g)];}
  const geomScale=g=>Math.hypot(g.M.a,g.M.b);
  L.heal={on:false,size:3,sel:null,mode:localStorage.getItem('raby_lr_healm')||'fill'};
  reg('heal.spot','去除雜物：把照片上一個小東西（灰塵、痘痘、電線頭）用旁邊乾淨的地方補掉','x, y（照片上的位置 0-1，指的是目前畫面）, size（大小，照片長邊的 %，預設 3）, sx, sy（自己指定來源位置，不給就自動找）, mode（fill＝找相像的紋理拼上，copy＝從旁邊複製一塊）',a=>{const p=need();const r=clamp(+(a.size||L.heal.size),.3,20)/100;
    let x,y;if(Array.isArray(a.points)&&a.points.length&&a.x==null&&a.photoX==null){if(a.photoPoints){a.photoX=+a.points[0][0];a.photoY=+a.points[0][1];}else{a.x=+a.points[0][0];a.y=+a.points[0][1];}}if(a.photoX!=null){x=+a.photoX;y=+a.photoY;}else{const g=geomM(p,p.s,1800),pt=g.M.inverse().transformPoint(new DOMPoint((+a.x)*g.w,(+a.y)*g.h));x=(pt.x+p.w/2)/p.w;y=(pt.y+p.h/2)/p.h;}
    if(!(x>=0&&x<=1&&y>=0&&y<=1))throw new Error('位置不在照片裡');let src;if(a.sx!=null){const g=geomM(p,p.s,1800),pt=g.M.inverse().transformPoint(new DOMPoint((+a.sx)*g.w,(+a.sy)*g.h));src={x:(pt.x+p.w/2)/p.w,y:(pt.y+p.h/2)/p.h};}else if((a.mode||L.heal.mode)==='fill')src={x,y};else src=autoSrc(p,p.s,x,y,r);
    const m=a.sx==null&&(a.mode||L.heal.mode)==='fill'?{m:'fill'}:{};const extra={};
    if(Array.isArray(a.points)&&a.points.length>1){const g=geomM(p,p.s,1800),Mi=g.M.inverse(),cv1=q=>{if(a.photoPoints)return[+q[0],+q[1]];const pt=Mi.transformPoint(new DOMPoint((+q[0])*g.w,(+q[1])*g.h));return[(pt.x+p.w/2)/p.w,(pt.y+p.h/2)/p.h];};
      const raw=a.points.map(cv1).filter(q=>isFinite(q[0])&&isFinite(q[1])),Q=[raw[0]],step=r*.35;for(const q of raw.slice(1)){const l=Q[Q.length-1];if(Math.hypot((q[0]-l[0])*p.w,(q[1]-l[1])*p.h)/Math.max(p.w,p.h)>=step)Q.push(q);}const last=raw[raw.length-1];if(Q[Q.length-1]!==last)Q.push(last);
      if(Q.length>1){extra.pts=Q.slice(0,400).map(q=>[Math.round(q[0]*1e5)/1e5,Math.round(q[1]*1e5)/1e5]);m.m='fill';}}
    p.s.sp=[...(p.s.sp||[]),{x,y,r,sx:src.x,sy:src.y,...m,...extra}];L.heal.sel=p.s.sp.length-1;});
  reg('heal.clear','把這張的去除雜物全部還原','index（只刪第幾個，從 0 開始；不給＝全部）',a=>{const p=need();if(a.index!=null){const sp=(p.s.sp||[]).slice();sp.splice(+a.index,1);p.s.sp=sp.length?sp:null;}else p.s.sp=null;L.heal.sel=null;});
  /* 面板 */
  const P=$('#panel'),h=el('h4','','去除雜物'),box=el('div','hlBox');const before=[...P.querySelectorAll('h4')].find(x=>x.textContent==='局部調整（遮罩）');P.insertBefore(h,before);P.insertBefore(box,before);
  const tg=el('button','','開始去除雜物（Q）');tg.style.cssText='width:100%;margin:2px 0 6px';tg.onclick=()=>toggle();box.append(tg);
  const sz=slider('大小',1,15,()=>L.heal.size,v=>{L.heal.size=v;});ctl._hsz=sz;box.append(sz.r);
  const mr=el('div','');mr.style.cssText='display:flex;gap:6px;align-items:center;margin:4px 0';const ms=el('select','');[['fill','找相像的紋理拼上（建議）'],['copy','從旁邊複製一塊（可拖來源）']].forEach(([v,t])=>{const op=el('option','',t);op.value=v;ms.append(op);});ms.value=L.heal.mode;ms.onchange=()=>{L.heal.mode=ms.value;localStorage.setItem('raby_lr_healm',ms.value);ms.blur();};mr.append(el('span','','補法'),ms);box.append(mr);
  const info=el('p','hint','打開後點照片上的灰塵、痘痘、雜物就會補掉；長條的東西（電線、刮痕、路人）直接按住拖曳塗過去。「找相像的紋理拼上」會從附近拼出自然的紋理；「從旁邊複製一塊」可以拖虛線圈換來源。選到的按 Delete 刪。都是用照片上其他地方補，不是 AI。');box.append(info);
  const clr=el('button','','全部還原');clr.onclick=()=>act('heal.clear',{});box.append(clr);
  function toggle(on){L.heal.on=on==null?!L.heal.on:on;if(L.heal.on&&!cur()){L.heal.on=false;return toast('請先加入照片');}tg.classList.toggle('pri',L.heal.on);tg.textContent=L.heal.on?'完成（Q）':'開始去除雜物（Q）';view.classList.toggle('picking',L.heal.on);if(L.heal.on){L.mkSel=null;window.__lr.buildMk&&__lr.buildMk();}upd();}
  const NS='http://www.w3.org/2000/svg',ov=document.createElementNS(NS,'svg');ov.id='hlOv';stage.append(ov);const E=(t,a)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);return e;};
  function upd(){ov.textContent='';const p=cur();if(!L.heal.on||!p||!p.s.sp||L.before){return;}p.s.sp.forEach((o,i)=>{const[tx,ty,k]=toView(p,o.x,o.y),[sx,sy]=toView(p,o.sx,o.sy),R=o.r*Math.max(p.w,p.h)*k,on=i===L.heal.sel;
      const g=E('g',{class:'hs'+(on?' on':'')});if(o.pts&&o.pts.length>1){const d=o.pts.map((q,j)=>{const v=toView(p,q[0],q[1]);return(j?'L':'M')+v[0].toFixed(1)+' '+v[1].toFixed(1);}).join('');g.append(E('path',{d,class:'htgt hstk','stroke-width':Math.max(2,R*2),fill:'none','stroke-linecap':'round','stroke-linejoin':'round'}));}else if(o.m==='fill')g.append(E('circle',{cx:tx,cy:ty,r:R,class:'htgt'}));else g.append(E('line',{x1:tx,y1:ty,x2:sx,y2:sy,class:'hl'}),E('circle',{cx:sx,cy:sy,r:R,class:'hsrc'}),E('circle',{cx:tx,cy:ty,r:R,class:'htgt'}));g.dataset.i=i;ov.append(g);
      g.querySelector('.htgt').dataset.k='t';const hs=g.querySelector('.hsrc');if(hs)hs.dataset.k='s';});}
  window.__lr.healUpd=upd;
  ov.addEventListener('pointerdown',e=>{const g=e.target.closest&&e.target.closest('g.hs');if(!g)return;e.preventDefault();e.stopPropagation();const i=+g.dataset.i,k=e.target.dataset.k,p=cur();L.heal.sel=i;upd();if(k!=='s'&&k!=='t')return;
    const o0={...p.s.sp[i]},s0=toPhoto(e);ov.setPointerCapture(e.pointerId);const mv=ev=>{const q=toPhoto(ev),sp=p.s.sp.slice(),o={...o0};if(k==='s'){o.sx=o0.sx+q[0]-s0[0];o.sy=o0.sy+q[1]-s0[1];}else{o.x=o0.x+q[0]-s0[0];o.y=o0.y+q[1]-s0[1];if(o0.pts)o.pts=o0.pts.map(z=>[z[0]+q[0]-s0[0],z[1]+q[1]-s0[1]]);if(o.m==='fill'){o.sx=o.x;o.sy=o.y;}}sp[i]=o;p.s.sp=sp;render();},
      up=()=>{ov.removeEventListener('pointermove',mv);ov.removeEventListener('pointerup',up);commit();render();};ov.addEventListener('pointermove',mv);ov.addEventListener('pointerup',up);});
  stage.addEventListener('pointerdown',e=>{if(!L.heal.on||e.button!==0||!cur())return;if(e.target!==view&&e.target!==stage&&e.target!==ov)return;e.preventDefault();e.stopImmediatePropagation();
    const [x,y]=toPhoto(e);if(x<0||x>1||y<0||y>1)return;const p=cur(),R0=toView(p,x,y),Rv=L.heal.size/100*Math.max(p.w,p.h)*R0[2],pts=[[x,y]],vp=[[R0[0],R0[1]]];let drag=false;
    const pv=E('path',{class:'hstk htgt',fill:'none','stroke-width':Math.max(2,Rv*2),'stroke-linecap':'round','stroke-linejoin':'round',d:''});
    const mv=ev=>{const q=toPhoto(ev),v=toView(p,q[0],q[1]);if(!drag&&Math.hypot(v[0]-vp[0][0],v[1]-vp[0][1])<Math.max(4,Rv*.5))return;if(!drag){drag=true;ov.append(pv);}pts.push(q);vp.push([v[0],v[1]]);pv.setAttribute('d',vp.map((z,j)=>(j?'L':'M')+z[0].toFixed(1)+' '+z[1].toFixed(1)).join(''));},
      up=()=>{removeEventListener('pointermove',mv,true);removeEventListener('pointerup',up,true);pv.remove();try{if(drag&&pts.length>1)runCmd('heal.spot',{photoPoints:true,points:pts,mode:'fill'});else runCmd('heal.spot',{photoX:x,photoY:y});commit();render();syncUI();}catch(er){toast(er.message);}};
    addEventListener('pointermove',mv,true);addEventListener('pointerup',up,true);},true);
  addEventListener('keydown',e=>{if(/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)&&document.activeElement.type!=='range')return;if(document.querySelector('dialog[open]'))return;
    if(rabyKey(e)==='q'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&cur()){e.preventDefault();toggle();}
    if(L.heal.on&&(e.key==='['||e.key===']')){e.preventDefault();L.heal.size=clamp(L.heal.size+(e.key===']'?1:-1),1,15);syncUI();}
    if(L.heal.on&&L.heal.sel!=null&&(e.key==='Delete'||e.key==='Backspace')){e.preventDefault();e.stopImmediatePropagation();act('heal.clear',{index:L.heal.sel});}
    if(e.key==='Escape'&&L.heal.on)toggle(false);},true);
  const _r=render;render=function(){_r.apply(this,arguments);upd();};addEventListener('resize',upd);new MutationObserver(upd).observe(view,{attributes:true,attributeFilter:['style']});
  window.RABY_KEYS&&window.RABY_KEYS.push(['Q','去除雜物（點雜物自動補，[ ] 改大小）']);
})();

/* ---------- v60 批次修圖：底片條顯示調過的樣子、多選、選擇要同步哪些設定、批次匯出打包 ZIP ---------- */
(function(){
  L.sel=new Set();
  const GROUPS=[['wb','白平衡（色溫、色調）',['temp','tint'],true],['tone','亮度（曝光、對比、亮部、陰影、白色、黑色、曲線）',['exp','con','hi','sh','wh','bl','cv'],true],
    ['color','顏色（飽和度、顏色混合、自選顏色、分區上色、黑白、原色校正）',['vib','sat','hs','hl','hh','pc','cg','cal','bw'],true],['fx','效果（清晰度、暈影、顆粒、褪色）',['clar','vig','grain','fade','vm','vr','vf','vh','gs','gr'],true],
    ['detail','細節（銳利化、減少雜訊）',['sharp','shr','shd','smask','nr','cnr','dfp','dfg'],true],['pre','風格（大師風格、一鍵變好看）',['pre','base'],true],['mk','局部調整（漸層、放射、筆刷遮罩）',['mk'],true],
    ['crop','裁切、角度和透視',['asp','rot','flip','str','zoom','cx','cy','pv','ph','trr','tra','trs','trx','trY'],false],['sp','去除雜物、紅眼（每張位置不同，通常不要同步）',['sp','re'],false],['lb','鏡頭模糊',['lb'],false]];
  const known=new Set(GROUPS.flatMap(g=>g[2]));
  function syncTo(src,targets,groups){const gs=new Set(groups),keys=GROUPS.filter(g=>gs.has(g[0])).flatMap(g=>g[2]);const c=cps(src.s);
    if(gs.has('color'))Object.keys(c).forEach(k=>{if(!known.has(k))keys.push(k);});/* 之後新加的調色欄位跟著「顏色」走 */
    targets.forEach(q=>{if(q===src)return;const n=cps(q.s);keys.forEach(k=>{n[k]=c[k];});q.s=cps(n);});}
  window.lrSyncTo=syncTo;
  function selList(){return L.photos.filter(p=>L.sel.has(p.id));}
  reg('sync.all','把目前這張的調色套用到其他照片','to（"selected" 選取的、"all" 全部，或 id 陣列；不給＝有多選就選取的，否則全部）, groups（wb、tone、color、fx、detail、pre、mk、crop、sp；不給＝裁切和去除雜物以外全部）',a=>{const p=need();
    let t=Array.isArray(a.to)?L.photos.filter(q=>a.to.includes(q.id)):a.to==='all'?L.photos:a.to==='selected'||selList().length>1?selList():L.photos;if(!t.filter(q=>q!==p).length)throw new Error('沒有其他照片可以套用');
    syncTo(p,t,Array.isArray(a.groups)&&a.groups.length?a.groups:GROUPS.filter(g=>g[3]).map(g=>g[0]));return t.filter(q=>q!==p).length;});
  reg('photo.select','選取底片條上的照片（可多選，給同步、匯出用）','ids（id 陣列）或 all:true；cur（目前這張 id）',a=>{if(a.all)L.sel=new Set(L.photos.map(p=>p.id));else L.sel=new Set((a.ids||[]).map(Number).filter(id=>L.photos.some(p=>p.id===id)));if(a.cur!=null&&L.photos.some(p=>p.id===+a.cur))L.cur=+a.cur;buildStrip();});
  /* 同步對話框 */
  let last=null;
  async function syncUI2(){if(L.photos.length<2)return toast('要有 2 張以上才需要同步');const p=cur(),sl=selList().filter(q=>q!==p);
    const d=document.createElement('dialog');d.className='rabyDlg';d.style.cssText='min-width:360px;max-width:min(480px,92vw)';
    d.innerHTML='<h3 style="margin:0 0 8px">把這張的調色套用到…</h3><div class="tg" style="display:flex;gap:14px;margin-bottom:10px"></div><div class="gl" style="display:grid;gap:6px"></div><div style="display:flex;gap:8px;margin-top:6px"><button class="all">全選</button><button class="none">全不選</button></div><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px"><button class="c">取消</button><button class="pri ok">套用</button></div>';
    const tg=d.querySelector('.tg');const mk=(v,t,on)=>{const l=document.createElement('label');l.style.cssText='display:flex;gap:6px;align-items:center;cursor:pointer';const r=document.createElement('input');r.type='radio';r.name='lrsyncto';r.value=v;r.checked=on;l.append(r,document.createTextNode(t));tg.append(l);};
    if(sl.length)mk('selected',`選取的 ${sl.length} 張`,true);mk('all',`全部其他 ${L.photos.length-1} 張`,!sl.length);
    const gl=d.querySelector('.gl'),cks=GROUPS.map(g=>{const l=document.createElement('label');l.style.cssText='display:flex;gap:8px;align-items:center;cursor:pointer;font-size:13px';const c=document.createElement('input');c.type='checkbox';c.checked=last?last.includes(g[0]):g[3];c.dataset.g=g[0];l.append(c,document.createTextNode(g[1]));gl.append(l);return c;});
    d.querySelector('.all').onclick=()=>cks.forEach(c=>c.checked=true);d.querySelector('.none').onclick=()=>cks.forEach(c=>c.checked=false);
    document.body.append(d);d.showModal();
    const r=await new Promise(res=>{d.querySelector('.c').onclick=()=>res(null);d.addEventListener('cancel',e=>{e.preventDefault();res(null);});d.querySelector('.ok').onclick=()=>res({to:d.querySelector('input[name=lrsyncto]:checked').value,groups:cks.filter(c=>c.checked).map(c=>c.dataset.g)});});
    d.close();d.remove();if(!r)return;if(!r.groups.length)return toast('沒有勾選任何設定');last=r.groups;
    try{const n=runCmd('sync.all',r);commit();render();syncUI();buildStrip();toast(`已套用到 ${n} 張照片`);}catch(e){toast(e.message);}}
  $('#bSync').onclick=syncUI2;$('#bSync').title='把這張的調色套用到其他照片（可選哪幾張、哪些設定）';
  /* 底片條：Ctrl 點加選、Shift 點連續選；縮圖顯示調過的樣子 */
  buildStrip=function(){const s=$('#strip');s.textContent='';L.photos.forEach((p,i)=>{const d=el('div','th'+(p.id===L.cur?' on':'')+(L.sel.has(p.id)&&L.sel.size>1?' sel':''));d.dataset.id=p.id;const im=el('img');im.src=p.ethumb||p.thumb;im.draggable=false;
      const x=el('button','x','✕');x.title='移除這張';x.onclick=e=>{e.stopPropagation();L.photos=L.photos.filter(q=>q!==p);L.sel.delete(p.id);if(L.cur===p.id)L.cur=L.photos[0]?L.photos[0].id:null;if(!L.photos.length)L.noWelcome=false;geoKey='';buildStrip();syncUI();render();};
      d.append(im,x);if(p.edited){const b=el('span','ed','●');b.title='這張有調過';d.append(b);}d.title=p.name+'（Ctrl 點：加選；Shift 點：連續選）';
      d.onclick=e=>{if(e.ctrlKey||e.metaKey){if(!L.sel.size)L.sel.add(L.cur);L.sel.has(p.id)&&p.id!==L.cur?L.sel.delete(p.id):L.sel.add(p.id);}
        else if(e.shiftKey&&L.cur!=null){const a=L.photos.findIndex(q=>q.id===L.cur);const[lo,hi2]=a<i?[a,i]:[i,a];L.sel=new Set(L.photos.slice(lo,hi2+1).map(q=>q.id));}
        else{L.sel=new Set();L.cur=p.id;}buildStrip();syncUI();render();};s.append(d);});
    const ns=L.sel.size>1?L.sel.size:0;$('#count').textContent=L.photos.length?L.photos.length+' 張'+(ns?`，選了 ${ns} 張`:''):'';};
  /* 調過的縮圖：閒置時一張一張更新 */
  const DEF=JSON.stringify(cps(D));const keyOf=s=>JSON.stringify(s,(k,v)=>k==='data'&&typeof v==='string'?v.length+v.slice(-24):v);
  let busy=false;async function refresh(){if(busy||document.hidden)return;busy=true;try{for(const p of L.photos){const k=keyOf(p.s);if(p._tk===k)continue;if(k===DEF&&!p.rawOn&&!p._raw&&p.thumb&&!p.ethumb){/* 還沒調過：縮圖就是原本的樣子 */p.edited=false;p._tk=k;continue;}
        if(window.brushPreload)await brushPreload(p.s);if(!GX)GX=makeGL(document.createElement('canvas'));if(!GX)return;const src=geom(p,p.s,240);GX.upload(src);GX.draw(p.s,false);
        const c=document.createElement('canvas');c.width=src.width;c.height=src.height;c.getContext('2d').drawImage(GX.canvas,0,0,c.width,c.height);p.ethumb=c.toDataURL('image/jpeg',.75);p._tk=k;
        const ed=keyOf(cps(p.s))!==DEF;p.edited=ed;const im=document.querySelector(`#strip .th[data-id="${p.id}"] img`);if(im){im.src=p.ethumb;const th=im.parentNode;let b=th.querySelector('.ed');if(ed&&!b){b=el('span','ed','●');b.title='這張有調過';th.append(b);}else if(!ed&&b)b.remove();}
        await new Promise(r=>setTimeout(r,30));if(L.drag)break;}}catch(e){console.warn(e);}finally{busy=false;}}
  setInterval(refresh,700);
  /* 批次匯出：選了幾張就問要匯出哪些；可打包成一個 ZIP（不會一直跳「允許下載多個檔案」） */
  const crcT=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
  const crc=u=>{let c=0xFFFFFFFF;for(let i=0;i<u.length;i++)c=crcT[(c^u[i])&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0;};
  async function zip(files){const enc=new TextEncoder(),parts=[],cen=[];let off=0;const used=new Set(),D0=new Date(),dt=((D0.getFullYear()-1980)<<9)|((D0.getMonth()+1)<<5)|D0.getDate(),tm=(D0.getHours()<<11)|(D0.getMinutes()<<5)|(D0.getSeconds()>>1);
    for(const f of files){let nm=f.name,k=2;while(used.has(nm)){nm=f.name.replace(/(\.[^.]+)$/,`-${k++}$1`);}used.add(nm);const n=enc.encode(nm),d=new Uint8Array(await f.blob.arrayBuffer()),c=crc(d);
      const h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(10,tm,true);h.setUint16(12,dt,true);h.setUint32(14,c,true);h.setUint32(18,d.length,true);h.setUint32(22,d.length,true);h.setUint16(26,n.length,true);
      parts.push(h.buffer,n,d);const ce=new DataView(new ArrayBuffer(46));ce.setUint32(0,0x02014b50,true);ce.setUint16(4,20,true);ce.setUint16(6,20,true);ce.setUint16(8,0x0800,true);ce.setUint16(12,tm,true);ce.setUint16(14,dt,true);ce.setUint32(16,c,true);ce.setUint32(20,d.length,true);ce.setUint32(24,d.length,true);ce.setUint16(28,n.length,true);ce.setUint32(42,off,true);cen.push(ce.buffer,n);off+=30+n.length+d.length;}
    const cs=cen.reduce((a,b)=>a+b.byteLength,0),e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cs,true);e.setUint32(16,off,true);
    return new Blob([...parts,...cen,e.buffer],{type:'application/zip'});}
  window.lrZip=zip;
  async function batch(list,pack){let n=0;const files=[];lrQueue(list);try{for(const p of list){n++;toast(`匯出中 ${n}／${list.length}：${p.name}`);const r=await renderBlob(p);if(pack)files.push(r);else{download(r.blob,r.name);await new Promise(r=>setTimeout(r,350));}}}finally{lrQueue(null);}
    if(pack){toast('打包中…');const z=await zip(files);const d=new Date(),st=`${d.getMonth()+1}${String(d.getDate()).padStart(2,'0')}-${String(d.getHours()).padStart(2,'0')}${String(d.getMinutes()).padStart(2,'0')}`;download(z,`raby-lr-${list.length}張-${st}.zip`);toast(`已匯出 ${list.length} 張，打包成一個 ZIP`);return z;}
    toast(list.length>1?`已匯出 ${list.length} 張（瀏覽器若詢問，請允許下載多個檔案）`:'已匯出');}
  $('#bExportAll').onclick=async()=>{if(!L.photos.length)return toast('還沒有加入照片');const sl=selList();let list=L.photos;
    if(sl.length>1){const v=await rabyChoose('匯出哪些照片？',[['sel',`選取的 ${sl.length} 張`,''],['all',`全部 ${L.photos.length} 張`,'']],{def:0});if(!v)return;if(v==='sel')list=sl;}
    const pk=$('#expPack');try{await batch(list,list.length>1&&(!pk||pk.value==='zip'));}catch(e){toast('匯出失敗：'+e.message);}};
  {const er=$('#expSide')&&$('#expSide').parentNode;if(er&&!$('#expPack')){const s=document.createElement('select');s.id='expPack';s.title='匯出多張時';s.innerHTML='<option value="zip">多張打包成 ZIP</option><option value="each">多張分開下載</option>';s.value=localStorage.getItem('raby_lr_pack')||'zip';s.onchange=()=>localStorage.setItem('raby_lr_pack',s.value);er.append(s);}}
  reg('export.batch','批次匯出照片','ids（不給＝有多選就選取的，否則全部）, zip（true/false，預設 true）, noDownload',async a=>{const list=Array.isArray(a.ids)?L.photos.filter(p=>a.ids.includes(p.id)):selList().length>1?selList():L.photos;if(!list.length)throw new Error('沒有照片');
    if(a.noDownload){const fs=[];lrQueue(list);try{for(const p of list)fs.push(await renderBlob(p));}finally{lrQueue(null);}return a.zip===false?fs:zip(fs);}return batch(list,a.zip!==false&&list.length>1);});
  window.RABY_KEYS&&window.RABY_KEYS.push(['Ctrl／Shift 點底片條','多選照片（同步、匯出用）']);
  buildStrip();
})();

/* v62 在照片上拖曳裁切（像 Lightroom 的裁切框）：R 或按鈕進入，畫面暫時顯示整張照片＋裁切框；
   拖角落／邊改大小（比例是固定的就鎖比例；「自由」可隨意拉），拖框內移動；Enter、Esc、R 或點兩下完成。
   只是改 s.asp／s.far／s.zoom／s.cx／s.cy，跟面板滑桿是同一組數值。 */
(function(){
  const ov=document.createElement('div');ov.id='cropOv';ov.style.cssText='position:fixed;display:none;overflow:hidden;z-index:30;cursor:default;touch-action:none';
  const box=document.createElement('div');box.style.cssText='position:absolute;box-shadow:0 0 0 9999px rgba(0,0,0,.55);outline:1px solid rgba(255,255,255,.9);cursor:move;background-image:linear-gradient(rgba(255,255,255,.35),rgba(255,255,255,.35)),linear-gradient(rgba(255,255,255,.35),rgba(255,255,255,.35)),linear-gradient(90deg,rgba(255,255,255,.35),rgba(255,255,255,.35)),linear-gradient(90deg,rgba(255,255,255,.35),rgba(255,255,255,.35));background-size:100% 1px,100% 1px,1px 100%,1px 100%;background-position:0 33.33%,0 66.67%,33.33% 0,66.67% 0;background-repeat:no-repeat';
  ov.append(box);const H={};
  for(const h of ['nw','n','ne','e','se','s','sw','w']){const d=document.createElement('div');d.dataset.h=h;d.style.cssText='position:absolute;width:14px;height:14px;margin:-7px 0 0 -7px;background:#fff;border-radius:3px;box-shadow:0 0 0 1px rgba(0,0,0,.5);cursor:'+h+'-resize';box.append(d);H[h]=d;}
  const tip=document.createElement('div');tip.style.cssText='position:absolute;left:50%;bottom:8px;transform:translateX(-50%);background:rgba(0,0,0,.7);color:#fff;font-size:12px;padding:4px 10px;border-radius:10px;pointer-events:none;white-space:nowrap';tip.textContent='拖角落或邊改大小，拖框內移動；Enter 完成、Esc 取消';ov.append(tip);
  document.body.append(ov);
  const P={nw:[0,0],n:[.5,0],ne:[1,0],e:[1,.5],se:[1,1],s:[.5,1],sw:[0,1],w:[0,.5]};
  function dims(p){const q=((p.s.rot%360)+360)%360,sw=q%180!==0;return{W0:sw?p.h:p.w,H0:sw?p.w:p.h};}
  // 目前裁切 → 框（整張的 0-1）
  function boxOf(p){const s=p.s,{W0,H0}=dims(p),ar=(s.asp==='free'&&s.far)?s.far:(ASPECTS[s.asp]||W0/H0);let cw=W0,ch=W0/ar;if(ch>H0){ch=H0;cw=H0*ar;}const z=clamp(s.zoom||1,1,4);cw/=z;ch/=z;
    const cx=W0/2+(s.cx||0)*(W0-cw)/2,cy=H0/2+(s.cy||0)*(H0-ch)/2;return{x:(cx-cw/2)/W0,y:(cy-ch/2)/H0,w:cw/W0,h:ch/H0};}
  // 框 → 裁切數值
  function applyBox(p,b){const s=p.s,{W0,H0}=dims(p),bw=b.w*W0,bh=b.h*H0;if(s.asp==='free'||s.asp==='orig'&&Math.abs(bw/bh-W0/H0)>.002){s.asp='free';s.far=bw/bh;}
    const ar=(s.asp==='free'&&s.far)?s.far:(ASPECTS[s.asp]||W0/H0);let cw0=W0,ch0=W0/ar;if(ch0>H0){ch0=H0;cw0=H0*ar;}s.zoom=clamp(cw0/bw,1,4);const cw=cw0/s.zoom,ch=ch0/s.zoom;
    const mx=(b.x+b.w/2)*W0,my=(b.y+b.h/2)*H0;s.cx=W0-cw>.5?clamp((mx-W0/2)/((W0-cw)/2),-1,1):0;s.cy=H0-ch>.5?clamp((my-H0/2)/((H0-ch)/2),-1,1):0;}
  function place(){const p=cur();if(!L.cropMode||!p){ov.style.display='none';return;}const v=$('#view').getBoundingClientRect();if(!v.width){ov.style.display='none';return;}
    const PD=12;Object.assign(ov.style,{display:'block',left:v.left-PD+'px',top:v.top-PD+'px',width:v.width+PD*2+'px',height:v.height+PD*2+'px'});const b=boxOf(p);
    Object.assign(box.style,{left:PD+b.x*v.width+'px',top:PD+b.y*v.height+'px',width:b.w*v.width+'px',height:b.h*v.height+'px'});for(const h in H){H[h].style.left=P[h][0]*100+'%';H[h].style.top=P[h][1]*100+'%';}}
  const r0=render;render=function(){const p=cur();if(L.cropMode&&p){const real=p.s;p.s={...real,asp:'orig',far:0,zoom:1,cx:0,cy:0,mk:[]};try{r0();}finally{p.s=real;}}else r0();place();};
  addEventListener('resize',place);addEventListener('scroll',place,true);
  let snap=null;
  window.lrCrop=function(on){const p=cur();if(on==null)on=!L.cropMode;if(on&&!p)return toast('先加入照片');if(on===!!L.cropMode)return;
    if(on){if(L.pick&&window.stopPick)stopPick();snap=JSON.stringify(cps(p.s));L.cropMode=true;geoKey=null;}else{L.cropMode=false;geoKey=null;if(snap&&snap!==JSON.stringify(cps(p.s)))commit();snap=null;}
    const b=$('#bCropOn');if(b)b.classList.toggle('pri',!!L.cropMode);render();syncUI();};
  function cancel(){const p=cur();if(p&&snap){const o=JSON.parse(snap);Object.assign(p.s,{asp:o.asp,far:o.far,zoom:o.zoom,cx:o.cx,cy:o.cy});}snap=null;L.cropMode=false;geoKey=null;const b=$('#bCropOn');if(b)b.classList.remove('pri');render();syncUI();}
  let drag=null;
  ov.addEventListener('pointerdown',e=>{const p=cur();if(!p)return;e.preventDefault();e.stopPropagation();const v=$('#view').getBoundingClientRect(),h=e.target.dataset.h||(e.target===box?'move':null);if(!h)return;
    drag={h,x0:e.clientX,y0:e.clientY,v,b:boxOf(p),lock:p.s.asp!=="free"||e.shiftKey};drag.ra=drag.b.w/drag.b.h;ov.setPointerCapture(e.pointerId);});
  ov.addEventListener('pointermove',e=>{if(!drag)return;const p=cur(),{v,b,h}=drag,dx=(e.clientX-drag.x0)/v.width,dy=(e.clientY-drag.y0)/v.height,MIN=.04;let x0=b.x,y0=b.y,x1=b.x+b.w,y1=b.y+b.h;
    if(h==='move'){const nx=clamp(x0+dx,0,1-b.w),ny=clamp(y0+dy,0,1-b.h);x0=nx;y0=ny;x1=nx+b.w;y1=ny+b.h;}
    else{if(h.includes('w'))x0=clamp(x0+dx,0,x1-MIN);if(h.includes('e'))x1=clamp(x1+dx,x0+MIN,1);if(h.includes('n'))y0=clamp(y0+dy,0,y1-MIN);if(h.includes('s'))y1=clamp(y1+dy,y0+MIN,1);
      if(drag.lock&&(p.s.asp!=='free'||e.shiftKey)){const ra=drag.ra;let w=x1-x0,hh=y1-y0;
        if(h==='n'||h==='s'){w=hh*ra;const c=(b.x+b.w/2);x0=c-w/2;x1=c+w/2;}else if(h==='e'||h==='w'){hh=w/ra;const c=(b.y+b.h/2);y0=c-hh/2;y1=c+hh/2;}
        else{if(w/hh>ra)w=hh*ra;else hh=w/ra;if(h.includes('w'))x0=x1-w;else x1=x0+w;if(h.includes('n'))y0=y1-hh;else y1=y0+hh;}
        // 超出照片就整個縮回來（維持比例）
        const k=Math.min(1,...[x0<0?(x1-0)/(x1-x0):1,x1>1?(1-x0)/(x1-x0):1,y0<0?(y1-0)/(y1-y0):1,y1>1?(1-y0)/(y1-y0):1].map(v=>Math.max(.01,v)));
        if(k<1){const w2=(x1-x0)*k,h2=(y1-y0)*k;if(h.includes('w')||h==='n'||h==='s')x0=x1-w2;else x1=x0+w2;if(h.includes('n')||h==='e'||h==='w')y0=y1-h2;else y1=y0+h2;if(h==='n'||h==='s'){const c=(b.x+b.w/2);x0=c-w2/2;x1=c+w2/2;}if(h==='e'||h==='w'){const c=(b.y+b.h/2);y0=c-h2/2;y1=c+h2/2;}}
        x0=clamp(x0,0,1);y0=clamp(y0,0,1);x1=clamp(x1,0,1);y1=clamp(y1,0,1);}}
    applyBox(p,{x:x0,y:y0,w:x1-x0,h:y1-y0});place();syncUI();});
  const up=e=>{if(!drag)return;drag=null;};ov.addEventListener('pointerup',up);ov.addEventListener('pointercancel',up);
  ov.addEventListener('dblclick',()=>lrCrop(false));
  addEventListener('keydown',e=>{const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox')return;if(document.querySelector('dialog[open]'))return;
    if(e.ctrlKey||e.metaKey||e.altKey)return;const k=rabyKey(e);
    if(k==='r'&&!e.repeat){e.preventDefault();lrCrop();}else if(L.cropMode&&e.key==='Enter'){e.preventDefault();lrCrop(false);}else if(L.cropMode&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();cancel();}},true);
  // 面板加按鈕（放在「比例」那一列前面）
  const tryBtn=()=>{const as=$('#asp');if(!as||$('#bCropOn'))return;const b=document.createElement('button');b.id='bCropOn';b.textContent='在照片上拖曳裁切（R）';b.title='顯示整張照片和裁切框，直接拖角落、邊或框內';b.onclick=()=>lrCrop();
    const row=as.closest('.srow');const wrap=document.createElement('div');wrap.className='srow';wrap.append(b);row.parentNode.insertBefore(wrap,row);};
  tryBtn();setTimeout(tryBtn,0);
  reg('crop.box','用框裁切：x、y、w、h 是整張照片的 0-1（拉正、轉向之後的畫面）','x, y, w, h, keepRatio（true＝維持目前比例，只用 w 和位置）',a=>{const p=need();let b={x:+a.x||0,y:+a.y||0,w:+a.w||1,h:+a.h||1};if(a.keepRatio){const r=boxOf(p);b.h=b.w*r.h/r.w;}else if(p.s.asp!=='free'){p.s.asp='free';}
    b.w=clamp(b.w,.02,1);b.h=clamp(b.h,.02,1);b.x=clamp(b.x,0,1-b.w);b.y=clamp(b.y,0,1-b.h);applyBox(p,b);return boxOf(p);});
  reg('crop.mode','打開或關掉「在照片上拖曳裁切」','on（true／false，不給＝切換）',a=>{lrCrop(a.on==null?undefined:!!a.on);return{on:!!L.cropMode};});
})();
/* v73：攝影師挑片：旗標（P 留用／X 不要／U 取消）、星等（0-5）、篩選、Ctrl+A 全選看得到的；J 過曝／死黑警告 */
(function(){
  const KEY='raby-lr-rate';let store={};try{store=JSON.parse(localStorage.getItem(KEY)||'{}');}catch(e){}
  const idOf=p=>p.name+'|'+(p.file&&p.file.size||'');
  const rt=p=>{if(!p.rt){const v=store[idOf(p)];p.rt=v?{f:v.f||0,st:v.st||0}:{f:0,st:0};}return p.rt;};
  const save=()=>{try{const o={};L.photos.forEach(p=>{const r=rt(p);if(r.f||r.st)o[idOf(p)]=r;});localStorage.setItem(KEY,JSON.stringify({...store,...o}));store={...store,...o};}catch(e){}};
  L.filter=L.filter||'all';
  const FILTERS=[['all','全部'],['pick','只看留用（P）'],['norej','不看不要的'],['s1','1 星以上'],['s2','2 星以上'],['s3','3 星以上'],['s4','4 星以上'],['s5','5 星'],['none','還沒挑的']];
  const show=p=>{const r=rt(p),f=L.filter;if(f==='all')return true;if(f==='pick')return r.f===1;if(f==='norej')return r.f!==-1;if(f==='none')return !r.f&&!r.st;if(f[0]==='s')return r.st>=+f.slice(1);return true;};
  window.lrVisible=()=>L.photos.filter(show);
  function targets(){const s=L.sel&&L.sel.size>1?L.photos.filter(p=>L.sel.has(p.id)):L.photos.filter(p=>p.id===L.cur);return s;}
  function rate(list,o){list.forEach(p=>{const r=rt(p);if(o.flag!=null)r.f=o.flag;if(o.stars!=null)r.st=clamp(Math.round(o.stars),0,5);if(r.f===0&&r.st===0)delete store[idOf(p)];});save();buildStrip();}
  /* 底片條：旗標、星等、篩選 */
  const fs=el('select');fs.id='lrFilter';fs.title='篩選要看哪些照片';FILTERS.forEach(([v,t])=>fs.append(new Option(t,v)));fs.value=L.filter;fs.onchange=()=>{L.filter=fs.value;fs.blur();buildStrip();const v=lrVisible();if(v.length&&!v.some(p=>p.id===L.cur)){L.cur=v[0].id;syncUI();render();}};
  fs.style.cssText='margin:6px 8px 0;font-size:12px';$('#stripWrap').insertBefore(fs,$('#strip'));
  const _bs=buildStrip;buildStrip=function(){_bs.apply(this,arguments);let n=0;document.querySelectorAll('#strip .th').forEach(d=>{const p=L.photos.find(q=>q.id===+d.dataset.id);if(!p)return;const r=rt(p);
      if(!show(p)){d.style.display='none';return;}n++;if(r.f===-1)d.style.opacity='.4';
      if(r.f){const f=el('span','flag',r.f===1?'⚑':'✕');f.style.cssText=`position:absolute;left:3px;top:2px;font-size:13px;line-height:1;color:${r.f===1?'#fff':'#ff5a5a'};text-shadow:0 0 3px #000`;f.title=r.f===1?'留用':'不要';d.append(f);}
      if(r.st){const s=el('span','stars','★'.repeat(r.st));s.style.cssText='position:absolute;right:3px;bottom:2px;font-size:10px;color:#ffd84a;text-shadow:0 0 3px #000;letter-spacing:-1px';d.append(s);}});
    if(L.filter!=='all'&&L.photos.length){const c=$('#count');c.textContent+=`（篩出 ${n} 張）`;}};
  reg('photo.rate','挑片：旗標和星等','ids（不給＝選取的或目前這張）, flag（1 留用、-1 不要、0 取消）, stars（0-5）',a=>{const list=Array.isArray(a.ids)?L.photos.filter(p=>a.ids.includes(p.id)):targets();if(!list.length)throw new Error('沒有照片');rate(list,{flag:a.flag!=null?+a.flag:null,stars:a.stars!=null?+a.stars:null});return list.length;});
  reg('photo.filter','篩選照片','by（all、pick、norej、s1-s5、none）',a=>{const v=String(a.by||'all');if(!FILTERS.some(f=>f[0]===v))throw new Error('篩選方式不對');fs.value=v;fs.onchange();return lrVisible().length;});
  /* 過曝／死黑警告（J）：紅＝亮到沒細節、藍＝暗到沒細節 */
  const ov=el('canvas');ov.id='clipOv';ov.style.cssText='position:fixed;pointer-events:none;z-index:5;display:none;image-rendering:pixelated';document.body.append(ov);let clipOn=false;
  function drawClip(){if(!clipOn||!cur()){ov.style.display='none';return;}const v=$('#view'),r=v.getBoundingClientRect();if(!r.width){ov.style.display='none';return;}
    const W=Math.min(600,v.width),H=Math.max(1,Math.round(W*v.height/v.width));ov.width=W;ov.height=H;const c=ov.getContext('2d');c.drawImage(v,0,0,W,H);const im=c.getImageData(0,0,W,H),d=im.data;
    for(let i=0;i<d.length;i+=4){const hi=d[i]>=253&&d[i+1]>=253&&d[i+2]>=253||Math.max(d[i],d[i+1],d[i+2])>=255&&(d[i]+d[i+1]+d[i+2])>=740,lo=d[i]<=2&&d[i+1]<=2&&d[i+2]<=2;
      if(hi){d[i]=255;d[i+1]=40;d[i+2]=40;d[i+3]=255;}else if(lo){d[i]=40;d[i+1]=120;d[i+2]=255;d[i+3]=255;}else d[i+3]=0;}
    c.putImageData(im,0,0);Object.assign(ov.style,{display:'block',left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});}
  let pend=0;const _r=render;render=function(){const x=_r.apply(this,arguments);if(clipOn&&!pend){pend=requestAnimationFrame(()=>{pend=0;drawClip();});}return x;};addEventListener('resize',()=>clipOn&&drawClip());
  reg('view.clipping','過曝／死黑警告（紅＝太亮沒細節、藍＝太暗沒細節）','on（true/false，不給＝切換）',a=>{clipOn=a.on!=null?!!a.on:!clipOn;drawClip();return clipOn;});
  addEventListener('keydown',e=>{const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox')return;if(document.querySelector('dialog[open]')||L.cropMode||L.pick||window.__lrSurvey)return;
    const k=rabyKey(e),mod=e.ctrlKey||e.metaKey;if(e.altKey)return;
    if(mod&&k==='a'&&!e.shiftKey){e.preventDefault();e.stopImmediatePropagation();const v=lrVisible();L.sel=new Set(v.map(p=>p.id));buildStrip();toast('已選 '+v.length+' 張（篩選中只選看得到的）');return;}
    if(mod||e.shiftKey)return;
    const T=()=>targets();if(!cur())return;
    if(k==='p'){e.preventDefault();rate(T(),{flag:1});return;}
    if(k==='x'){e.preventDefault();rate(T(),{flag:-1});return;}
    if(k==='u'){e.preventDefault();rate(T(),{flag:0});return;}
    if(/^[0-5]$/.test(k)){e.preventDefault();rate(T(),{stars:+k});return;}
    if(k==='j'){e.preventDefault();clipOn=!clipOn;drawClip();toast(clipOn?'過曝／死黑警告：紅色＝太亮沒細節、藍色＝太暗沒細節（再按 J 關掉）':'已關掉過曝警告');return;}},true);
  window.RABY_KEYS&&window.RABY_KEYS.push(['P／X／U','留用／不要／取消旗標（挑片）'],['0-5','星等'],['Ctrl+A','全選（篩選中只選看得到的）'],['J','過曝／死黑警告']);
  buildStrip();
})();
/* v74：LUT 色彩檔（.cube）：攝影師、調色師常用的現成色調。存在這台電腦（localStorage raby-lr-luts），照片只記 s.lut={id,name,amt} */
(function(){
  const KEY='raby-lr-luts';window.LUTS=new Map();
  const b64=u=>{let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s);};
  const unb64=t=>{const s=atob(t),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u;};
  function toPx(n,rgb){const px=new Uint8Array(n*n*n*4);for(let b=0;b<n;b++)for(let g=0;g<n;g++)for(let r=0;r<n;r++){const i=(r+g*n+b*n*n)*3,o=(g*n*n+b*n+r)*4;px[o]=rgb[i];px[o+1]=rgb[i+1];px[o+2]=rgb[i+2];px[o+3]=255;}return px;}
  function parseCube(txt){let n=0,mn=[0,0,0],mx=[1,1,1];const vals=[];
    for(const line of String(txt).split(/\r?\n/)){const t=line.trim();if(!t||t[0]==='#')continue;
      if(/^LUT_1D_SIZE/i.test(t))throw new Error('這是 1D LUT，目前只支援 3D LUT（.cube 裡寫 LUT_3D_SIZE 的）');
      if(/^LUT_3D_SIZE/i.test(t)){n=parseInt(t.split(/\s+/)[1]);continue;}
      if(/^DOMAIN_MIN/i.test(t)){mn=t.split(/\s+/).slice(1).map(Number);continue;}if(/^DOMAIN_MAX/i.test(t)){mx=t.split(/\s+/).slice(1).map(Number);continue;}
      if(/^[A-Z_]/i.test(t))continue;const q=t.split(/\s+/).map(Number);if(q.length>=3&&q.every(isFinite))vals.push(q[0],q[1],q[2]);}
    if(!(n>=2&&n<=65))throw new Error('讀不到 LUT 大小（LUT_3D_SIZE），或大小超過 65');if(vals.length<n*n*n*3)throw new Error('LUT 資料不完整：應該有 '+n*n*n+' 組，只有 '+Math.floor(vals.length/3)+' 組');
    const rgb=new Uint8Array(n*n*n*3);for(let i=0;i<rgb.length;i++){const c=i%3;rgb[i]=Math.round(clamp((vals[i]-mn[c])/((mx[c]-mn[c])||1),0,1)*255);}return{n,rgb,odd:mn.some(v=>v!==0)||mx.some(v=>v!==1)};}
  function load(){let o={};try{o=JSON.parse(localStorage.getItem(KEY)||'{}');}catch(e){}for(const[id,v]of Object.entries(o)){try{LUTS.set(id,{id,name:v.name,n:v.n,rgb:unb64(v.d),px:toPx(v.n,unb64(v.d))});}catch(e){}}}
  const GONE=new Set();function persist(){let o={};try{o=JSON.parse(localStorage.getItem(KEY)||'{}');}catch(e){}GONE.forEach(id=>delete o[id]);for(const[id,v]of LUTS)o[id]={name:v.name,n:v.n,d:b64(v.rgb)};try{localStorage.setItem(KEY,JSON.stringify(o));return true;}catch(e){toast('LUT 太多，這台電腦的瀏覽器存不下了，這次可以用，重開後要再載入一次');return false;}}
  load();
  function addLut(name,txt){const r=parseCube(txt);name=String(name||'LUT').replace(/\.cube$/i,'').slice(0,40);let id='l'+Date.now().toString(36);const same=[...LUTS.values()].find(v=>v.name===name);if(same)id=same.id;
    LUTS.set(id,{id,name,n:r.n,rgb:r.rgb,px:toPx(r.n,r.rgb)});persist();return{id,name,n:r.n,odd:r.odd};}
  function applyLut(id,amt){const p=cur();if(!p)throw new Error('請先加入照片');if(id==null){delete p.s.lut;}else{const v=LUTS.get(id);if(!v)throw new Error('找不到這個 LUT');p.s.lut={id,name:v.name,amt:amt==null?(p.s.lut&&p.s.lut.id===id?p.s.lut.amt:100):clamp(+amt,0,150)};}}
  const findId=k=>{if(k==null)return null;if(LUTS.has(k))return k;const v=[...LUTS.values()].find(x=>x.name===k);if(!v)throw new Error('找不到 LUT：'+k);return v.id;};
  reg('lut.load','載入 LUT 色彩檔（.cube，3D）','text（.cube 內容）或 url, name',async a=>{let t=a.text;if(!t&&a.url)t=await (await fetch(a.url)).text();if(!t)throw new Error('沒有 LUT 內容');const r=addLut(a.name||'LUT',t);buildSel();return r;});
  reg('lut.apply','套用 LUT 到目前照片','name 或 id（null＝拿掉）, amount（強度 0-150，預設 100）',a=>{applyLut(a.name===null||a.id===null?null:findId(a.id||a.name),a.amount);commit();render();syncUI();});
  reg('lut.list','列出這台電腦存的 LUT','',()=>[...LUTS.values()].map(v=>({id:v.id,name:v.name,size:v.n})));
  reg('lut.delete','從 LUT 庫刪掉','name 或 id',a=>{const id=findId(a.id||a.name);GONE.add(id);LUTS.delete(id);persist();buildSel();});
  /* 介面：放在「風格」下面 */
  const P=$('#panel'),h=[...P.querySelectorAll('h4')].find(x=>x.textContent==='風格'),box=el('div','lutBox');box.style.cssText='display:flex;flex-direction:column;gap:6px;margin:4px 0 10px';
  const row=el('div');row.style.cssText='display:flex;gap:6px;align-items:center';const sel=el('select');sel.style.flex='1';sel.title='選一個 LUT 套在這張照片';
  const fi=el('input');fi.type='file';fi.accept='.cube';fi.multiple=true;fi.style.display='none';const bl=el('button','','載入 .cube…');bl.title='把攝影師、調色師常用的 .cube 色彩檔加進來（存在這台電腦）';bl.onclick=()=>fi.click();
  const bd=el('button','','✕');bd.title='從 LUT 庫刪掉選的這個';row.append(sel,bl,bd,fi);
  const sl=slider('LUT 強度',0,150,()=>{const p=cur();return p&&p.s.lut?Math.round(p.s.lut.amt):100;},v=>{const p=cur();if(p&&p.s.lut)p.s.lut={...p.s.lut,amt:v};});
  const note=el('p','hint','LUT 是一個固定的顏色對照表，套在你調好的顏色上面，強度可以調。只存在這台電腦的瀏覽器。');note.style.cssText='margin:0;font-size:11px;color:var(--mut)';
  box.append(row,sl.r,note);
  if(h){const nx=h.nextElementSibling;const hh=el('h4','','LUT 色彩檔');(nx&&nx.nextSibling)?P.insertBefore(hh,nx.nextSibling):P.append(hh);hh.after(box);}else P.append(el('h4','','LUT 色彩檔'),box);
  function buildSel(){const p=cur(),v=p&&p.s.lut?p.s.lut.id:'';sel.textContent='';sel.append(new Option(LUTS.size?'（不用 LUT）':'（還沒有 LUT，按右邊載入）',''));for(const x of LUTS.values())sel.append(new Option(x.name+'（'+x.n+'）',x.id));
    if(p&&p.s.lut&&!LUTS.has(p.s.lut.id))sel.append(new Option('找不到：'+p.s.lut.name,p.s.lut.id));sel.value=v;sel.disabled=!p;bd.disabled=!sel.value||!LUTS.has(sel.value);sl.sync();sl.r.style.display=v?'':'none';}
  sel.onchange=()=>{try{applyLut(sel.value||null);commit();render();buildSel();}catch(e){toast(e.message);}sel.blur();};
  bd.onclick=async()=>{const id=sel.value,v=LUTS.get(id);if(!v)return;if(!await rabyConfirm('從 LUT 庫刪掉「'+v.name+'」？（已經套用的照片會變成沒有 LUT）'))return;GONE.add(id);LUTS.delete(id);persist();buildSel();render();};
  fi.onchange=async()=>{const fs=[...fi.files];fi.value='';let last=null,bad=[];for(const f of fs){try{const r=addLut(f.name,await f.text());last=r;if(r.odd)toast('「'+r.name+'」的輸入範圍不是 0-1，已照比例換算，顏色可能跟原軟體有點差');}catch(e){bad.push(f.name+'：'+e.message);}}
    if(bad.length)toast(bad.join('；'));if(last&&cur()){applyLut(last.id);commit();render();toast('已載入並套用「'+last.name+'」，下方可調強度');}buildSel();};
  const _s=syncUI;syncUI=function(){_s.apply(this,arguments);buildSel();};buildSel();
})();
/* v75：調整前後對照（Y）：左半邊原圖、右半邊調整後，中間的線可以拖 */
(function(){
  const ov=el('canvas');ov.id='baOv';ov.style.cssText='position:fixed;pointer-events:none;z-index:4;display:none';document.body.append(ov);
  const bar=el('div');bar.id='baBar';bar.style.cssText='position:fixed;z-index:6;width:14px;margin-left:-7px;cursor:ew-resize;display:none;touch-action:none';
  bar.innerHTML='<div style="position:absolute;left:6px;top:0;bottom:0;width:2px;background:#fff;box-shadow:0 0 4px #0008"></div><div style="position:absolute;left:-9px;top:50%;width:32px;height:32px;margin-top:-16px;border-radius:50%;background:#fff;color:#222;font:700 13px sans-serif;display:grid;place-items:center;box-shadow:0 1px 6px #0009">⇔</div>';
  const tag=t=>{const d=el('div','',t);d.style.cssText='position:fixed;z-index:6;display:none;padding:3px 9px;border-radius:99px;background:#000a;color:#fff;font-size:12px;pointer-events:none';document.body.append(d);return d;};
  const tA=tag('原圖'),tB=tag('調整後');document.body.append(bar);
  let on=false,pos=.5,pend=0;
  function hide(){[ov,bar,tA,tB].forEach(x=>x.style.display='none');}
  function draw(){const p=cur(),v=$('#view');if(!on||!p||!G||L.cropMode||L.before||v.style.display==='none'){hide();return;}const r=v.getBoundingClientRect();if(!r.width){hide();return;}
    G.draw(p.s,true);if(ov.width!==v.width||ov.height!==v.height){ov.width=v.width;ov.height=v.height;}const c=ov.getContext('2d');c.clearRect(0,0,ov.width,ov.height);c.drawImage(v,0,0);G.draw(p.s,false);
    Object.assign(ov.style,{display:'block',left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',clipPath:`inset(0 ${(1-pos)*100}% 0 0)`});
    const x=r.left+r.width*pos;Object.assign(bar.style,{display:'block',left:x+'px',top:r.top+'px',height:r.height+'px'});
    Object.assign(tA.style,{display:pos>.12?'block':'none',left:(r.left+10)+'px',top:(r.top+10)+'px'});Object.assign(tB.style,{display:pos<.88?'block':'none',left:(r.right-10-tB.offsetWidth)+'px',top:(r.top+10)+'px'});}
  const _r=render;render=function(){const x=_r.apply(this,arguments);if(on&&!pend)pend=requestAnimationFrame(()=>{pend=0;draw();});else if(!on)hide();return x;};
  addEventListener('resize',()=>on&&draw());
  bar.onpointerdown=e=>{e.preventDefault();bar.setPointerCapture(e.pointerId);const mv=ev=>{const r=$('#view').getBoundingClientRect();pos=clamp((ev.clientX-r.left)/r.width,0,1);draw();};bar.onpointermove=mv;bar.onpointerup=()=>{bar.onpointermove=null;};};
  function set(v){on=v;if(on){pos=.5;draw();toast('調整前後對照：左邊原圖、右邊調整後，拖中間的線比較（再按 Y 關掉）');}else hide();}
  reg('view.beforeAfter','調整前後對照（左原圖、右調整後）','on（true/false，不給＝切換）, pos（分隔線位置 0-1）',a=>{if(a.pos!=null)pos=clamp(+a.pos,0,1);on=a.on!=null?!!a.on:!on;if(on)draw();else hide();return on;});
  addEventListener('keydown',e=>{const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox')return;if(document.querySelector('dialog[open]')||L.cropMode||L.pick)return;
    if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;if(rabyKey(e)==='y'&&cur()){e.preventDefault();set(!on);}},true);
  const bb=$('#bBefore');if(bb){const b=el('button','','前後對照');b.title='左右對照調整前後（Y）';b.onclick=()=>set(!on);bb.after(b);}
  window.RABY_KEYS&&window.RABY_KEYS.push(['Y','調整前後對照（拖中間的線）']);
})();
/* v78：建立複本（像攝影軟體的虛擬複本）：同一張照片多一份，調色各自分開（例如一張彩色一張黑白）。不會多佔原檔，共用同一張圖。 */
(function(){
  function vcopy(p){const n=lrBm.bind({...p,id:uid++,name:p.name.replace(/ 複本( \d+)?$/,'')+' 複本',s:cps(p.s),vc:true,ethumb:null,rt:undefined},p._src);
    const same=L.photos.filter(x=>x.name===n.name||x.name.startsWith(n.name+' ')).length;if(same)n.name+=' '+(same+1);
    L.photos.splice(L.photos.indexOf(p)+1,0,n);return n;}
  function make(ids){const src=(ids&&ids.length?ids:[L.cur]).map(id=>L.photos.find(p=>p.id===id)).filter(Boolean);if(!src.length)throw new Error('先選一張照片');const out=src.map(vcopy);L.cur=out[out.length-1].id;if(L.sel)L.sel=new Set(out.map(p=>p.id));commit();buildStrip();syncUI();render();return out.map(p=>p.id);}
  reg('photo.virtualCopy','建立複本：同一張照片多一份，調色各自分開','ids（照片 id 陣列，不給＝目前這張）',a=>make(a.ids));
  const ui=()=>{try{const sel=L.sel&&L.sel.size>1?[...L.sel]:null;const ids=make(sel);toast(ids.length>1?'已建立 '+ids.length+' 張複本':'已建立複本：調色跟原本那張分開，不會多佔空間');}catch(e){toast(e.message);}};
  addEventListener('keydown',e=>{const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox')return;if(document.querySelector('dialog[open]'))return;
    if((e.ctrlKey||e.metaKey)&&!e.altKey&&(e.key==="'"||e.code==='Quote')&&cur()){e.preventDefault();e.stopImmediatePropagation();ui();}},true);
  const ref=$('#bCopy')||[...document.querySelectorAll('header button,#top button,.top button')].find(b=>/複製調色/.test(b.textContent));
  if(ref){const b=el('button','','建立複本');b.title="同一張照片多一份，調色各自分開（Ctrl+'）";b.onclick=ui;ref.after(b);}
  window.RABY_KEYS&&window.RABY_KEYS.push(["Ctrl+'",'建立複本（一張照片調兩種）']);
})();
/* v79：自動拉正：找照片裡的水平線／垂直線（地平線、建築、桌邊），算出歪了幾度，自動轉回來。
   做法：縮到長邊 800，Sobel 算每點的邊緣方向，靠近水平或垂直（±12°）的邊依強度投票，0.1° 一格、平滑後取最高的那格。 */
function autoLevelAngle(p){const bm=p.bm,k=Math.min(1,800/Math.max(bm.width,bm.height)),W=Math.max(8,Math.round(bm.width*k)),H=Math.max(8,Math.round(bm.height*k)),c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(bm,0,0,W,H);
  const d=x.getImageData(0,0,W,H).data,N=W*H,g=new Float32Array(N);for(let i=0,j=0;i<d.length;i+=4,j++)g[j]=d[i]*.299+d[i+1]*.587+d[i+2]*.114;
  /* 1. 邊緣點：梯度夠強、方向接近水平或垂直（±14°），而且是局部最大（細線） */
  const mag=new Float32Array(N),ang=new Float32Array(N);for(let y=1;y<H-1;y++)for(let q=1;q<W-1;q++){const i=y*W+q,gx=g[i-W+1]+2*g[i+1]+g[i+W+1]-g[i-W-1]-2*g[i-1]-g[i+W-1],gy=g[i+W-1]+2*g[i+W]+g[i+W+1]-g[i-W-1]-2*g[i-W]-g[i-W+1];mag[i]=Math.hypot(gx,gy);ang[i]=Math.atan2(gy,gx);}
  const ms=Array.from(mag).filter(v=>v>0).sort((a,b)=>a-b),th=Math.max(60,ms[Math.floor(ms.length*.85)]||60);
  const R=14,ST=.2,NA=Math.round(2*R/ST)+1,D=Math.ceil(Math.hypot(W,H))+2,accH=new Float32Array(NA*D*2),accV=new Float32Array(NA*D*2);
  for(let y=2;y<H-2;y++)for(let q=2;q<W-2;q++){const i=y*W+q,m=mag[i];if(m<th)continue;const a=ang[i],ca=Math.cos(a),sa=Math.sin(a);
    const m1=mag[Math.round(y+sa)*W+Math.round(q+ca)],m2=mag[Math.round(y-sa)*W+Math.round(q-ca)];if(m<m1||m<m2)continue;
    let deg=a*180/Math.PI;/* 梯度方向：水平線的梯度是上下（±90°），垂直線的梯度是左右（0°/180°） */
    let fam,tilt;const dh=((deg-90)%180+540)%180-90+0;const dvv=((deg)%180+540)%180-90;/* dh：離 ±90 多遠；dvv：離 0/180 多遠 */
    const e1=((deg%180)+180)%180;/* 0..180 */
    if(Math.abs(e1-90)<=R){fam=0;tilt=e1-90;}else if(e1<=R){fam=1;tilt=e1;}else if(e1>=180-R){fam=1;tilt=e1-180;}else continue;
    const lo=Math.max(0,Math.round((tilt-6+R)/ST)),hi=Math.min(NA-1,Math.round((tilt+6+R)/ST));
    for(let b=lo;b<=hi;b++){const al=(b*ST-R)*Math.PI/180,cA=Math.cos(al),sA=Math.sin(al);
      if(fam===0){const rho=Math.round(-q*sA+y*cA)+D;accH[b*D*2+rho]+=1;}else{const rho=Math.round(q*cA+y*sA)+D;accV[b*D*2+rho]+=1;}}}
  /* 2. 找最長的幾條線（同一條線附近的格子不重複算），每條線用長度的平方投票 */
  const minLen=Math.min(W,H)*.08,lines=[];window.__lvl=lines;
  for(const acc of[accH,accV]){for(let t=0;t<14;t++){let bi=-1,bv=minLen;for(let i=0;i<acc.length;i++)if(acc[i]>bv){bv=acc[i];bi=i;}if(bi<0)break;const b=Math.floor(bi/(D*2)),rho=bi%(D*2);lines.push({a:b*ST-R,v:bv,f:acc===accH?'h':'v',r:rho-D});
      for(let bb=Math.max(0,b-25);bb<=Math.min(NA-1,b+25);bb++)for(let rr=Math.max(0,rho-6);rr<=Math.min(D*2-1,rho+6);rr++)acc[bb*D*2+rr]=0;}}
  if(lines.length<2)return null;
  /* 3. 加權中位數（少數斜的線不會帶歪） */
  lines.sort((a,b)=>a.a-b.a);const tot=lines.reduce((s,l)=>s+l.v*l.v,0);let acc=0,med=0;for(const l of lines){acc+=l.v*l.v;if(acc>=tot/2){med=l.a;break;}}
  const near=lines.filter(l=>Math.abs(l.a-med)<=.8),sup=near.reduce((s,l)=>s+l.v*l.v,0)/tot,fams=new Set(near.map(l=>l.f));if(sup<.4||near.length<2||(fams.size<2&&near.length<3))return null;
  const ws=near.reduce((s,l)=>s+l.v*l.v,0),angF=near.reduce((s,l)=>s+l.a*l.v*l.v,0)/ws;window.__lvl=lines;
  return{angle:Math.abs(angF)<.15?0:angF,conf:sup};}
(function(){
  function run(){const p=cur();if(!p)throw new Error('先選一張照片');const r=autoLevelAngle(p);if(!r)return null;const v=Math.max(-15,Math.min(15,-r.angle));p.s.str=Math.round(v*10)/10;geoKey='';commit();render();syncUI();return p.s.str;}
  reg('crop.autoStraighten','自動拉正（找水平線、垂直線，把歪掉的照片轉正）','',()=>run());
  const lab=[...document.querySelectorAll('#panel label,.srow label,label')].find(x=>x.textContent==='拉正');const row=lab&&lab.parentElement;
  if(row){const b=el('button','','自動');b.title='自動找水平線、垂直線把照片轉正';b.style.marginLeft='4px';b.onclick=()=>{try{const v=run();toast(v==null?'這張找不到明顯的水平線或垂直線，請用滑桿自己調':v===0?'看起來已經是正的了':'已自動轉正 '+(v>0?'+':'')+v+'°（不滿意可以拉滑桿微調）');}catch(e){toast(e.message);}};row.append(b);}
})();

/* v86：我的風格（像 Lightroom 的「建立預設集」）：把目前這張的調整存成自己的風格，存在這台電腦（localStorage raby-lr-mypre），
   出現在風格庫最前面的「我的風格」分頁，一樣有縮圖、強度。存的是相對「一鍵變好看」之前的數值；裁切、遮罩、去除雜物、鏡頭校正不存（每張照片不一樣）。 */
(function(){
  const KEY='raby-lr-mypre',G='我的風格';
  const load=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'[]');}catch(e){return[];}};
  const save=l=>localStorage.setItem(KEY,JSON.stringify(l));
  function sync(){for(let i=PRESETS.length-1;i>=0;i--)if(PRESETS[i][2]===G)PRESETS.splice(i,1);load().forEach(p=>PRESETS.unshift([p.name,p.v,G]));
    if(!PGROUPS.includes(G))PGROUPS.unshift(G);const tb=document.querySelector('.preTabs');if(tb&&!tb.querySelector('[data-g="'+G+'"]')){const b=el('button','',G);b.dataset.g=G;b.onclick=()=>{pGroup=G;buildPresetGrid();};tb.prepend(b);}}
  function snapshot(s){const v={},bs=s.base||{};for(const k in NUM){if(k==='ldist'||k==='lca'||k==='dfp'||k==='dfg'||k==='pv'||k==='ph'||/^tr[rasxY]$/.test(k))continue;const x=(s[k]||0)-(bs[k]||0);if(x)v[k]=x;}
    for(const a of['hs','hl','hh'])if(s[a]&&s[a].some(x=>x))v[a]=s[a].slice();if(s.cg)v.cg=cpCg(s.cg);if(s.cv)v.cv=JSON.parse(JSON.stringify(s.cv));if(s.cal)v.cal={...s.cal};if(s.bw)v.bw=true;return v;}
  function savePreset(name){name=String(name||'').trim().slice(0,30);if(!name)throw new Error('請給風格一個名字');const p=need();const all=load();const builtin=PRESETS.some(x=>x[0]===name&&x[2]!==G);if(builtin)throw new Error('「'+name+'」是內建風格的名字，換一個');
    const v=snapshot(p.s);if(!Object.keys(v).length)throw new Error('這張還沒調整，沒有東西可以存');const i=all.findIndex(x=>x.name===name);if(i>=0)all[i]={name,v};else all.push({name,v});save(all);sync();return name;}
  function delPreset(name){const all=load(),i=all.findIndex(x=>x.name===name);if(i<0)throw new Error('沒有這個自己的風格');all.splice(i,1);save(all);sync();return name;}
  sync();
  reg('preset.save','把目前這張的調整存成「我的風格」','name',a=>{const n=savePreset(a.name);pGroup=G;buildPresetGrid();return n;});
  reg('preset.delete','刪掉一個「我的風格」','name',a=>{const n=delPreset(a.name);buildPresetGrid();return n;});
  reg('preset.list','列出所有風格（含我的風格）','',()=>PRESETS.map(p=>({name:p[0],group:p[2]})));
  /* 「我的風格」分頁：最後一格是「＋ 存目前的調整」，自己的風格右鍵＝刪除 */
  const _bg=buildPresetGrid;buildPresetGrid=function(){_bg.apply(this,arguments);if(pGroup!==G)return;const g=$('#preGrid');if(!g)return;
    g.querySelectorAll('.pt').forEach(b=>{b.title='右鍵＝刪除這個風格';b.oncontextmenu=async e=>{e.preventDefault();const n=b.dataset.n;if(await rabyConfirm('刪掉「'+n+'」這個風格？（套用過的照片不受影響）')){try{runCmd('preset.delete',{name:n});toast('已刪除');}catch(er){toast(er.message);}}};});
    const add=el('button','pt preAdd');add.innerHTML='<div style="width:96px;height:72px;display:flex;align-items:center;justify-content:center;font-size:28px;border:1.5px dashed var(--line,#555);border-radius:8px;box-sizing:border-box">＋</div><span>存目前的調整</span>';
    add.onclick=async()=>{if(!cur())return toast('請先加入照片');const n=await rabyAsk('幫這個風格取個名字（存在這台電腦，下次所有照片都能用）','我的風格 '+(load().length+1));if(n==null)return;try{runCmd('preset.save',{name:n});toast('已存成「'+String(n).trim()+'」');}catch(e){toast(e.message);}};
    g.append(add);if(!load().length){const t=el('div');t.style.cssText='grid-column:1/-1;font-size:11px;color:var(--mut,#999);padding:4px 2px';t.textContent='把一張照片調到喜歡的樣子，按「＋」存起來，之後其他照片點一下就套用。';g.prepend(t);}};
})();

/* v87：步驟記錄（F9／「步驟」按鈕，shared/history.js）：commit 後幫這一步取名字（改了哪個滑桿），完全沒改到東西就不記成一步。 */
(function(){
  const NAMES={};SL.forEach(g=>g[1].forEach(x=>NAMES[x[0]]=x[1]));Object.assign(NAMES,{prof:'描述檔',asp:'裁切',rot:'拉正',str:'拉正',flip:'翻轉',zoom:'裁切',cx:'裁切',cy:'裁切',far:'裁切',cg:'分區上色',cv:'曲線',hs:'顏色混合',hl:'顏色混合',hh:'顏色混合',pc:'自選顏色',cal:'原色校正',mk:'遮罩',sp:'去除雜物',re:'紅眼修正',pre:'套用風格',lut:'LUT 色彩檔',bw:'黑白',base:'一鍵變好看'});
  const J=v=>JSON.stringify(v===undefined?null:v);
  function label(a,b){if(!a)return'開始';if(a.ids.join()!==b.ids.join())return b.ids.length>a.ids.length?'加入照片':b.ids.length<a.ids.length?'移除照片':'調整照片順序';
    const changed=[];b.ids.forEach((id,k)=>{const j=a.ids.indexOf(id);if(j<0)return;const sa=a.s[j]||{},sb=b.s[k]||{};const keys=new Set([...Object.keys(sa),...Object.keys(sb)]);const ks=[];for(const x of keys)if(J(sa[x])!==J(sb[x]))ks.push(x);if(ks.length)changed.push(ks);});
    if(!changed.length)return null;if(changed.length>1)return'同步 '+changed.length+' 張';const ks=changed[0];if(ks.includes('pre'))return'套用風格';if(ks.includes('base'))return'一鍵變好看';
    const ns=[...new Set(ks.map(k=>NAMES[k]||'調整'))];return ns.length>2?'調整 '+ns.length+' 項':ns.join('、');}
  const _c=commit;commit=function(){const prev=hist[hi];_c.apply(this,arguments);const h=hist[hi];if(!h)return;const lab=label(prev,h);if(lab===null&&prev&&h!==prev){hist.pop();hi=hist.length-1;}else h.label=lab||'調整';window.rabyHist&&rabyHist.refresh();};
  const _r=restore;restore=function(){const v=_r.apply(this,arguments);window.rabyHist&&rabyHist.refresh();return v;};
  window.RABY_HIST={list:()=>{hist.forEach((h,i)=>{if(!h.label)h.label=i?'編輯':'開始';});return hist;},cur:()=>hi,go:i=>restore(i),max:80};
})();
/* v98：透視校正（像 Lightroom 的「變形」垂直／水平＋自動垂直）：s.pv／s.ph 在著色器最前面做投影變換（直線保持直線），自動縮放不露黑邊。
   自動垂直 `autoUpright()`：縮到長邊 700，Sobel 找接近垂直的邊（偏 15° 以內），每點的斜率 dx/dy 對水平位置做加權直線回歸（3 輪去掉離群），
   往上拍時直線會「越靠兩邊越斜」，回歸的斜率換成 pv。只修垂直方向；找不到足夠的直線就回 null（介面照實說）。 */
function autoUpright(p){const bm=p.bm,k=Math.min(1,700/Math.max(bm.width,bm.height)),W=Math.max(16,Math.round(bm.width*k)),H=Math.max(16,Math.round(bm.height*k)),c=document.createElement('canvas');c.width=W;c.height=H;
  const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(bm,0,0,W,H);const d=x.getImageData(0,0,W,H).data,g=new Float32Array(W*H);for(let i=0;i<W*H;i++)g[i]=.299*d[i*4]+.587*d[i*4+1]+.114*d[i*4+2];
  const X=[],Sl=[],Wt=[],cand=new Uint8Array(W*H),slp=new Float32Array(W*H),mag=new Float32Array(W*H);for(let yy=1;yy<H-1;yy++)for(let xx=1;xx<W-1;xx++){const i=yy*W+xx,gx=(g[i-W+1]+2*g[i+1]+g[i+W+1])-(g[i-W-1]+2*g[i-1]+g[i+W-1]),gy=(g[i+W-1]+2*g[i+W]+g[i+W+1])-(g[i-W-1]+2*g[i-W]+g[i-W+1]);
    const m=Math.hypot(gx,gy);if(m<80||Math.abs(gy)>.27*Math.abs(gx))continue;cand[i]=1;slp[i]=-gy/gx;mag[i]=m;}
  /* 只算「長直線」上的點：沿著這點的斜率往上下各走 14 格，至少 24 格也是邊（毛髮、紋理這種短邊不算） */
  for(let yy=15;yy<H-15;yy++)for(let xx=2;xx<W-2;xx++){const i=yy*W+xx;if(!cand[i])continue;const sl=slp[i];let n=0;
    for(let k=-14;k<=14;k++){if(!k)continue;const x2=Math.round(xx+sl*k),j=(yy+k)*W;if(cand[j+x2]||cand[j+x2-1]||cand[j+x2+1])n++;}
    if(n>=24){X.push(xx/W-.5);Sl.push(sl*H/W);Wt.push(mag[i]);}}
  if(X.length<(W+H)*.6)return null;let use=X.map(()=>true),A=0,B=0;
  for(let it=0;it<4;it++){let sw=0,sx=0,sy=0,sxx=0,sxy=0;for(let i=0;i<X.length;i++){if(!use[i])continue;const w=Wt[i];sw+=w;sx+=w*X[i];sy+=w*Sl[i];sxx+=w*X[i]*X[i];sxy+=w*X[i]*Sl[i];}
    const den=sw*sxx-sx*sx;if(!(den>0))return null;B=(sw*sxy-sx*sy)/den;A=(sy-B*sx)/sw;const th=[.12,.07,.045,.035][it];let n=0;for(let i=0;i<X.length;i++){use[i]=Math.abs(Sl[i]-(A+B*X[i]))<th;if(use[i])n++;}if(n<X.length*.15)return null;}
  /* 有用的點要分佈在左右兩邊，不然斜率不準 */let lf=0,rt=0;for(let i=0;i<X.length;i++)if(use[i]){if(X[i]<-.15)lf+=Wt[i];else if(X[i]>.15)rt+=Wt[i];}if(Math.min(lf,rt)<.08*Math.max(lf,rt))return null;
  /* 著色器會整張放大 1/(1+|a|/2) 避免黑邊，實際效果是 a×縮放，所以反推 a＝B/(1−|B|/2)；畫面 y 方向跟著色器相反所以取負號 */
  const a=B/(1-Math.abs(B)/2);return{pv:Math.max(-100,Math.min(100,Math.round(-a/.006))),tilt:A};}
(function(){
  function run(){const p=cur();if(!p)throw new Error('先選一張照片');const r=autoUpright(p);if(!r)return null;p.s.pv=r.pv;commit();render();syncUI();return p.s.pv;}
  reg('develop.upright','自動垂直（往上拍的建築、室內，牆和柱子變直）','',()=>run());
  reg('develop.perspective','透視校正','vertical（-100～100）, horizontal（-100～100）',a=>{const p=cur();if(!p)throw new Error('先選一張照片');if(a.vertical!=null)p.s.pv=clamp(+a.vertical,-100,100);if(a.horizontal!=null)p.s.ph=clamp(+a.horizontal,-100,100);commit();render();syncUI();});
  const lab=[...document.querySelectorAll('label')].find(x=>x.textContent==='垂直透視（往上拍變梯形）');const row=lab&&lab.parentElement;
  if(row){const b=el('button','','自動');b.title='自動找牆、柱子這種直線，把往上拍的梯形拉直';b.style.marginLeft='4px';b.onclick=()=>{try{const v=run();toast(v==null?'這張找不到夠多的直線（牆、柱子、窗框），請用滑桿自己調':v===0?'看起來已經是直的了':'已自動拉直垂直線（不滿意可以拉滑桿微調）');}catch(e){toast(e.message);}};row.append(b);}
})();
/* v105：匯出設定（像 Lightroom 的匯出視窗）：JPG 品質、輸出銳利化（螢幕／列印 × 低／標準／高，用非銳利遮罩）、浮水印（文字、九宮格位置、大小、透明度、白／黑）、
   檔名（原名-調色／跟原本一樣／自訂名稱＋序號）。設定存在 localStorage raby_lr_exp，所有照片共用。 */
(function(){
  const DEF={q:93,sharp:'none',amt:'std',wm:{on:false,text:'© ',pos:'br',size:3,op:70,color:'#ffffff'},name:'suffix',base:'作品'};
  const load=()=>{try{const o=JSON.parse(localStorage.getItem('raby_lr_exp')||'{}');return{...DEF,...o,wm:{...DEF.wm,...(o.wm||{})}};}catch(e){return{...DEF};}};let X=load();const save=()=>localStorage.setItem('raby_lr_exp',JSON.stringify(X));
  window.lrQ=()=>clamp(X.q,30,100)/100;
  window.lrName=(p,ext)=>{const base=String(p.name||'photo');if(X.name==='orig')return base+'.'+ext;if(X.name==='custom'){const i=L.photos.indexOf(p)+1,n=String(Math.max(1,i)).padStart(String(L.photos.length).length<2?2:String(L.photos.length).length,'0');return(X.base||'作品')+'-'+n+'.'+ext;}return base+'-調色.'+ext;};
  function sharpen(c,r,k){const W=c.width,H=c.height,x=c.getContext('2d'),b=document.createElement('canvas');b.width=W;b.height=H;const bx=b.getContext('2d');bx.filter=`blur(${r}px)`;bx.drawImage(c,0,0);
    const o=x.getImageData(0,0,W,H),bl=bx.getImageData(0,0,W,H).data,d=o.data;for(let i=0;i<d.length;i+=4)for(let j=0;j<3;j++){const v=d[i+j],df=v-bl[i+j];if(Math.abs(df)<2)continue;d[i+j]=Math.max(0,Math.min(255,v+df*k));}x.putImageData(o,0,0);}
  function watermark(c){const w=X.wm,x=c.getContext('2d'),S0=Math.min(c.width,c.height),fs=Math.max(8,S0*clamp(+w.size||3,1,15)/100),m=S0*.03;x.save();x.font=`600 ${fs}px "Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif`;
    const t=String(w.text||'').trim();if(!t){x.restore();return;}const tw=x.measureText(t).width,ps=w.pos||'br',hx=ps[1]==='l'?'l':ps[1]==='r'?'r':'c',vy=ps[0];x.globalAlpha=clamp(+w.op||70,5,100)/100;x.fillStyle=w.color||'#fff';x.textBaseline='middle';
    const X0=hx==='l'?m:hx==='r'?c.width-m-tw:(c.width-tw)/2,Y0=vy==='t'?m+fs/2:vy==='b'?c.height-m-fs/2:c.height/2;x.shadowColor=(w.color||'#fff').toLowerCase()==='#000000'?'rgba(255,255,255,.35)':'rgba(0,0,0,.35)';x.shadowBlur=fs*.15;x.fillText(t,X0,Y0);x.restore();}
  window.lrPost=async(c)=>{if(X.sharp!=='none'){const long=Math.max(c.width,c.height),r=(X.sharp==='print'?1.1:.7)*Math.max(1,long/3000),k={low:.35,std:.6,high:1}[X.amt]||.6;sharpen(c,r,k);}if(X.wm.on)watermark(c);};
  reg('export.settings','匯出設定：品質、輸出銳利化、浮水印、檔名','quality（30-100）, sharpen（none、screen、print）, amount（low、std、high）, watermark（{on,text,pos:tl/tc/tr/ml/mc/mr/bl/bc/br,size,opacity,color}）, naming（suffix、orig、custom）, base（自訂名稱）',a=>{
    if(a.quality!=null)X.q=clamp(+a.quality,30,100);if(a.sharpen)X.sharp=a.sharpen;if(a.amount)X.amt=a.amount;if(a.watermark){X.wm={...X.wm,...a.watermark};if(a.watermark.opacity!=null)X.wm.op=+a.watermark.opacity;delete X.wm.opacity;}if(a.naming)X.name=a.naming;if(a.base!=null)X.base=String(a.base);save();return X;});
  function ui(){let d=$('#lrExpDlg');if(d)d.remove();d=document.createElement('dialog');d.id='lrExpDlg';d.className='lrDlg';d.style.cssText='min-width:360px;max-width:440px;color:var(--tx,#eee);background:var(--panel,#1e1e24);border:1px solid var(--line,#333);border-radius:14px;padding:16px';
    const P9=[['tl','左上'],['tc','上中'],['tr','右上'],['ml','左中'],['mc','正中'],['mr','右中'],['bl','左下'],['bc','下中'],['br','右下']].map(([v,t])=>`<option value="${v}">${t}</option>`).join('');
    d.innerHTML=`<h3 style="margin:0 0 10px">匯出設定</h3>
      <div class="srow"><label>JPG 品質</label><input type="range" id="xq" min="30" max="100"><span id="xqv"></span></div>
      <div class="srow"><label>輸出銳利化</label><select id="xs"><option value="none">不要</option><option value="screen">給螢幕看（IG、網站）</option><option value="print">給列印</option></select><select id="xa"><option value="low">低</option><option value="std">標準</option><option value="high">高</option></select></div>
      <div class="srow"><label><input type="checkbox" id="xw"> 浮水印</label><input id="xwt" style="flex:1" placeholder="© 你的名字"></div>
      <div class="srow"><label>位置</label><select id="xwp">${P9}</select><label>大小</label><input type="range" id="xws" min="1" max="12" step=".5" style="width:80px"></div>
      <div class="srow"><label>透明度</label><input type="range" id="xwo" min="10" max="100" style="width:110px"><select id="xwc"><option value="#ffffff">白字</option><option value="#000000">黑字</option></select></div>
      <div class="srow"><label>檔名</label><select id="xn"><option value="suffix">原本的名字-調色</option><option value="orig">跟原本一樣</option><option value="custom">自訂名字＋序號</option></select><input id="xb" style="width:110px" placeholder="例如 婚禮"></div>
      <div style="font-size:11px;color:var(--mut,#999);margin:6px 0">設定會記住，之後每次匯出（這張、全部、選取的）都照這個。浮水印和銳利化只加在匯出的檔案上，不會改到畫面。</div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px"><button id="xc">取消</button><button id="xok" class="pri">好</button></div>`;
    document.body.append(d);const $d=q=>d.querySelector(q);$d('#xq').value=X.q;$d('#xqv').textContent=X.q;$d('#xq').oninput=e=>$d('#xqv').textContent=e.target.value;$d('#xs').value=X.sharp;$d('#xa').value=X.amt;$d('#xw').checked=X.wm.on;$d('#xwt').value=X.wm.text;$d('#xwp').value=X.wm.pos;$d('#xws').value=X.wm.size;$d('#xwo').value=X.wm.op;$d('#xwc').value=X.wm.color;$d('#xn').value=X.name;$d('#xb').value=X.base;
    $d('#xc').onclick=()=>d.close();$d('#xok').onclick=()=>{runCmd('export.settings',{quality:+$d('#xq').value,sharpen:$d('#xs').value,amount:$d('#xa').value,watermark:{on:$d('#xw').checked,text:$d('#xwt').value,pos:$d('#xwp').value,size:+$d('#xws').value,opacity:+$d('#xwo').value,color:$d('#xwc').value},naming:$d('#xn').value,base:$d('#xb').value});d.close();toast('匯出設定已記住');};
    d.addEventListener('close',()=>d.remove());d.showModal();}
  window.lrExpUI=ui;
  const er=$('#expSide')&&$('#expSide').parentNode;if(er&&!$('#bExpMore')){const b=document.createElement('button');b.id='bExpMore';b.textContent='更多…';b.title='品質、輸出銳利化、浮水印、檔名';b.onclick=ui;er.append(b);}
})();
/* v117 合併 HDR（包圍曝光合成）：選 2-9 張同一個場景、不同曝光的照片，合成一張亮部暗部都有細節的照片，加進底片條（原本的照片不動）。
   做法是「曝光融合」（Mertens 2007）：每張照片每一點依 對比（拉普拉斯）× 飽和度 × 曝光適中（亮度接近 0.5）給權重，
   用拉普拉斯金字塔混合（接縫不會有光暈）。對齊用中間值門檻圖（MTB，Ward 2003）找整張平移（手持輕微晃動可以，旋轉、移動的人不行，會有鬼影）。
   不是 32 位元 HDR 檔，出來就是一般照片（可以再調色）。 */
(function(){
  const CAP=3000;
  function lum(d,N){const g=new Float32Array(N);for(let i=0;i<N;i++)g[i]=(d[i*4]*.299+d[i*4+1]*.587+d[i*4+2]*.114)/255;return g;}
  function down(src,W,H){const w=Math.ceil(W/2),h=Math.ceil(H/2),t=new Float32Array(w*H),o=new Float32Array(w*h),k=[1,4,6,4,1];
    for(let y=0;y<H;y++){const r=y*W;for(let x=0;x<w;x++){let s=0;const cx=x*2;for(let j=-2;j<=2;j++){let xx=cx+j;if(xx<0)xx=-xx;if(xx>=W)xx=2*W-2-xx;if(xx<0)xx=0;s+=src[r+xx]*k[j+2];}t[y*w+x]=s/16;}}
    for(let y=0;y<h;y++){const cy=y*2;for(let x=0;x<w;x++){let s=0;for(let j=-2;j<=2;j++){let yy=cy+j;if(yy<0)yy=-yy;if(yy>=H)yy=2*H-2-yy;if(yy<0)yy=0;s+=t[yy*w+x]*k[j+2];}o[y*w+x]=s/16;}}return o;}
  function up(src,w,h,W,H){/* 放大回 W×H：雙線性（金字塔重建用，夠平滑） */const o=new Float32Array(W*H);for(let y=0;y<H;y++){const fy=Math.min(h-1,y/2),y0=Math.floor(fy),y1=Math.min(h-1,y0+1),ay=fy-y0;
      for(let x=0;x<W;x++){const fx=Math.min(w-1,x/2),x0=Math.floor(fx),x1=Math.min(w-1,x0+1),ax=fx-x0;o[y*W+x]=(src[y0*w+x0]*(1-ax)+src[y0*w+x1]*ax)*(1-ay)+(src[y1*w+x0]*(1-ax)+src[y1*w+x1]*ax)*ay;}}return o;}
  /* MTB 對齊：回傳 [dx,dy]，讓 b 移動後對上 a */
  function mtb(ga,gb,W,H){const lv=Math.max(0,Math.min(6,Math.floor(Math.log2(Math.min(W,H)/32))));const pyr=(g)=>{const P=[[g,W,H]];for(let i=0;i<lv;i++){const[p,w,h]=P[P.length-1];P.push([down(p,w,h),Math.ceil(w/2),Math.ceil(h/2)]);}return P;};
    const A=pyr(ga),B=pyr(gb),bits=(g,N)=>{const s=Float32Array.from(g).sort(),m=s[N>>1],tb=new Uint8Array(N),eb=new Uint8Array(N);for(let i=0;i<N;i++){tb[i]=g[i]>m?1:0;eb[i]=Math.abs(g[i]-m)>.016?1:0;}return[tb,eb];};
    let dx=0,dy=0;for(let l=lv;l>=0;l--){const[a,w,h]=A[l],[b]=B[l],N=w*h,[ta,ea]=bits(a,N),[tb,eb]=bits(b,N);dx*=2;dy*=2;let best=1e18,bx=dx,by=dy;
      for(let sy=-1;sy<=1;sy++)for(let sx=-1;sx<=1;sx++){const ox=dx+sx,oy=dy+sy;let err=0;for(let y=Math.max(0,oy);y<Math.min(h,h+oy);y+=1){const ra=y*w,rb=(y-oy)*w;for(let x=Math.max(0,ox);x<Math.min(w,w+ox);x++){const i=ra+x,j=rb+x-ox;if((ta[i]^tb[j])&ea[i]&eb[j])err++;}}if(err<best){best=err;bx=ox;by=oy;}}
      dx=bx;dy=by;}return[dx,dy];}
  async function loadAt(p,W,H){let bm;try{bm=await lrBmp(p);}catch(e){bm=p.bm;}const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(bm,0,0,W,H);if(bm!==p.bm&&bm.close)bm.close();return x.getImageData(0,0,W,H).data;}
  async function mergeHDR(ids,o={}){const ps=(ids||[]).map(id=>L.photos.find(p=>p.id===id)).filter(Boolean);if(ps.length<2)throw new Error('先在底片條按住 Ctrl 選 2 張以上同一個場景、不同曝光的照片');if(ps.length>9)throw new Error('最多 9 張');
    const r0=(ps[0].ow||ps[0].w)/(ps[0].oh||ps[0].h);if(ps.some(p=>Math.abs((p.ow||p.w)/(p.oh||p.h)-r0)>.02))throw new Error('照片的長寬比例不一樣，不能合併（要同一台相機、同一個構圖）');
    const lg=Math.min(+o.max||CAP,Math.max(ps[0].ow||ps[0].w,ps[0].oh||ps[0].h)),W=Math.round(r0>=1?lg:lg*r0),H=Math.round(r0>=1?lg/r0:lg),N=W*H,prog=o.onProgress||(()=>{});
    const D=[];for(const p of ps){D.push(await loadAt(p,W,H));prog('讀取 '+D.length+'/'+ps.length);await new Promise(r=>setTimeout(r));}
    /* 以平均亮度在中間的那張為基準對齊 */
    const G=D.map(d=>lum(d,N)),mean=G.map(g=>{let s=0;for(let i=0;i<N;i+=7)s+=g[i];return s/(N/7);}),order=mean.map((m,i)=>[m,i]).sort((a,b)=>a[0]-b[0]),ref=order[order.length>>1][1],shifts=[];
    if(o.align!==false){/* 對齊在小圖上算（長邊 1200），再放大位移 */const k=Math.min(1,1200/Math.max(W,H)),w=Math.round(W*k),h=Math.round(H*k);const sm=g=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');const id=new ImageData(W,H);for(let i=0;i<N;i++){const v=g[i]*255;id.data[i*4]=id.data[i*4+1]=id.data[i*4+2]=v;id.data[i*4+3]=255;}const t=document.createElement('canvas');t.width=W;t.height=H;t.getContext('2d').putImageData(id,0,0);x.drawImage(t,0,0,w,h);const d=x.getImageData(0,0,w,h).data,out=new Float32Array(w*h);for(let i=0;i<w*h;i++)out[i]=d[i*4]/255;return out;};
      const sref=sm(G[ref]);for(let i=0;i<D.length;i++){if(i===ref){shifts.push([0,0]);continue;}/* 曝光差很多時先把亮度拉到差不多（MTB 用中間值，本來就不怕曝光差，這步讓暗的那張雜訊少一點影響） */const[dx,dy]=mtb(sref,sm(G[i]),w,h);shifts.push([Math.round(dx/k),Math.round(dy/k)]);}
      for(let i=0;i<D.length;i++){const[dx,dy]=shifts[i];if(!dx&&!dy)continue;const s=D[i],t=new Uint8ClampedArray(s.length);for(let y=0;y<H;y++){const sy=Math.min(H-1,Math.max(0,y-dy));for(let x=0;x<W;x++){const sx=Math.min(W-1,Math.max(0,x-dx)),a=(y*W+x)*4,b=(sy*W+sx)*4;t[a]=s[b];t[a+1]=s[b+1];t[a+2]=s[b+2];t[a+3]=255;}}D[i]=t;G[i]=lum(t,N);}}
    prog('算權重');await new Promise(r=>setTimeout(r));
    const Wt=D.map((d,n)=>{const g=G[n],w=new Float32Array(N);for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x,c=g[i]*4-(x>0?g[i-1]:g[i])-(x<W-1?g[i+1]:g[i])-(y>0?g[i-W]:g[i])-(y<H-1?g[i+W]:g[i]);
        const r=d[i*4]/255,gg=d[i*4+1]/255,b=d[i*4+2]/255,mu=(r+gg+b)/3,sd=Math.sqrt(((r-mu)**2+(gg-mu)**2+(b-mu)**2)/3),e=Math.exp(-((r-.5)**2+(gg-.5)**2+(b-.5)**2)/(2*.08));
        w[i]=(Math.abs(c)+.003)*(sd+.02)*e+1e-12;}return w;});
    for(let i=0;i<N;i++){let s=0;for(const w of Wt)s+=w[i];for(const w of Wt)w[i]/=s;}
    const lv=Math.max(1,Math.min(10,Math.floor(Math.log2(Math.min(W,H)))-2)),sizes=[[W,H]];for(let l=1;l<=lv;l++){const[w,h]=sizes[l-1];sizes.push([Math.ceil(w/2),Math.ceil(h/2)]);}
    const out=new Uint8ClampedArray(N*4);
    for(let c=0;c<3;c++){prog('合成 '+(c+1)+'/3');await new Promise(r=>setTimeout(r));const acc=sizes.map(([w,h])=>new Float32Array(w*h));
      for(let n=0;n<D.length;n++){const d=D[n];let img=new Float32Array(N);for(let i=0;i<N;i++)img[i]=d[i*4+c]/255;let wt=Wt[n];
        for(let l=0;l<=lv;l++){const[w,h]=sizes[l],A=acc[l];if(l===lv){for(let i=0;i<w*h;i++)A[i]+=img[i]*wt[i];break;}const[w2,h2]=sizes[l+1],dn=down(img,w,h),u=up(dn,w2,h2,w,h);for(let i=0;i<w*h;i++)A[i]+=(img[i]-u[i])*wt[i];img=dn;wt=down(wt,w,h);}}
      let R=acc[lv];for(let l=lv-1;l>=0;l--){const[w,h]=sizes[l],[w2,h2]=sizes[l+1],u=up(R,w2,h2,w,h),A=acc[l];for(let i=0;i<w*h;i++)u[i]+=A[i];R=u;}
      for(let i=0;i<N;i++)out[i*4+c]=R[i]*255;}
    for(let i=0;i<N;i++)out[i*4+3]=255;
    const cv=document.createElement('canvas');cv.width=W;cv.height=H;cv.getContext('2d').putImageData(new ImageData(out,W,H),0,0);
    const blob=await new Promise(r=>cv.toBlob(r,'image/jpeg',.95)),name=(ps[0].name||'照片')+'_HDR合成.jpg',file=new File([blob],name,{type:'image/jpeg'});
    const before=L.photos.length;await addFiles([file]);const np=L.photos[before];if(np){L.cur=np.id;if(typeof render==='function')render();}
    if(typeof commit==='function')commit();return{id:np&&np.id,w:W,h:H,shifts,ref:ps[ref].id};}
  window.mergeHDR=mergeHDR;
  window.__lrMergeTools={mtb,down,up,lum,loadAt};
  reg('photo.mergeHDR','合併 HDR：把同一個場景不同曝光的照片合成一張（亮部暗部都有細節）','ids（照片 id 陣列，2-9 張；不給＝底片條選取的）, align（false＝不自動對齊）, max（長邊上限，預設 3000）',a=>mergeHDR(a.ids||[...(L.sel||[])],a));
  const ui=async()=>{const ids=L.sel?[...L.sel]:[];if(ids.length<2)return toast('先在底片條按住 Ctrl 點選 2 張以上同一個場景、不同曝光（包圍曝光）的照片');
    toast('合成中…（'+ids.length+' 張）');try{const r=await mergeHDR(ids,{onProgress:m=>toast('合併 HDR：'+m)});const moved=r.shifts.some(s=>s[0]||s[1]);toast('已合成一張新照片加在最後（'+r.w+'×'+r.h+'）'+(moved?'，已自動對齊手持晃動':'')+'。會動的東西（人、樹葉）可能有疊影');}catch(e){toast(e.message);}};
  const ref=[...document.querySelectorAll('button')].find(b=>b.textContent==='建立複本');if(ref){const b=el('button','','合併 HDR');b.id='bHdr';b.title='選 2 張以上不同曝光的同一個場景，合成一張亮暗都有細節的照片';b.onclick=ui;ref.after(b);}
})();
/* v124 拍攝資訊＋彩色直方圖（像專業修圖軟體右上角）：讀 JPG 裡的 EXIF（相機、鏡頭、焦距、光圈、快門、ISO、曝光補償、拍攝時間），
   顯示在直方圖下面；直方圖改成紅綠藍三色疊在一起（重疊處變白／混色）。EXIF 只讀不改，匯出的照片不會帶 EXIF（瀏覽器存 JPG 本來就不帶）。 */
(function(){
  async function readExif(file){if(window.rabyRaw&&rabyRaw.is(file)){try{const i=await rabyRaw.info(file);if(i.exif)return i.exif;if(i.jpg)return readExif(file.slice(i.jpg.p,i.jpg.p+262144));}catch(e){}return null;}try{const buf=new Uint8Array(await file.slice(0,262144).arrayBuffer());if(buf[0]!==0xFF||buf[1]!==0xD8)return null;let p=2;
      while(p+4<buf.length){if(buf[p]!==0xFF)return null;const mk=buf[p+1],len=buf[p+2]<<8|buf[p+3];if(mk===0xE1&&String.fromCharCode(...buf.subarray(p+4,p+8))==='Exif')return parseTiff(buf,p+10);if(mk===0xDA)return null;p+=2+len;}}catch(e){}return null;}
  function parseTiff(b,o){const le=b[o]===0x49,u16=i=>le?b[i]|b[i+1]<<8:b[i]<<8|b[i+1],u32=i=>(le?(b[i]|b[i+1]<<8|b[i+2]<<16|b[i+3]<<24):(b[i]<<24|b[i+1]<<16|b[i+2]<<8|b[i+3]))>>>0,s32=i=>u32(i)|0,out={};
    const SZ={1:1,2:1,3:2,4:4,5:8,7:1,9:4,10:8};
    const ifd=(at,depth)=>{if(depth>3||at<=0||o+at+2>b.length)return;const n=u16(o+at);for(let k=0;k<n;k++){const e=o+at+2+k*12;if(e+12>b.length)return;const tag=u16(e),type=u16(e+2),cnt=u32(e+4),sz=(SZ[type]||1)*cnt,vp=sz>4?o+u32(e+8):e+8;if(vp+sz>b.length)continue;
        const val=type===2?new TextDecoder().decode(b.subarray(vp,vp+cnt)).replace(/\0.*$/s,'').trim():type===3?u16(vp):type===4?u32(vp):type===5?(u32(vp+4)?u32(vp)/u32(vp+4):0):type===10?(s32(vp+4)?s32(vp)/s32(vp+4):0):null;
        if(tag===0x8769)ifd(u32(e+8),depth+1);else out[tag]=val;}};
    ifd(u32(o+4),0);const r={};if(out[0x10F])r.make=out[0x10F];if(out[0x110])r.model=out[0x110];if(out[0xA434])r.lens=out[0xA434];if(out[0x920A])r.fl=out[0x920A];if(out[0xA405])r.fl35=out[0xA405];
    if(out[0x829D])r.f=out[0x829D];if(out[0x829A])r.t=out[0x829A];if(out[0x8827])r.iso=out[0x8827];if(out[0x9204]!=null)r.ev=out[0x9204];if(out[0x9003])r.date=out[0x9003];return Object.keys(r).length?r:null;}
  const shut=t=>t>=1?t.toFixed(t>=10?0:1).replace(/\.0$/,'')+' 秒':'1/'+Math.round(1/t);
  function line(e){if(!e)return'';const cam=[e.make&&!(e.model||'').toLowerCase().startsWith((e.make||'').toLowerCase().split(' ')[0])?e.make:'',e.model].filter(Boolean).join(' ');
    const a=[e.fl?Math.round(e.fl)+'mm':'',e.f?'f/'+(+e.f).toFixed(1).replace(/\.0$/,''):'',e.t?shut(e.t):'',e.iso?'ISO '+e.iso:'',e.ev?(e.ev>0?'+':'')+(+e.ev).toFixed(1)+' EV':''].filter(Boolean);return[cam,a.join('　'),e.lens||'',e.date?e.date.replace(/^(\d+):(\d+):(\d+)/,'$1/$2/$3'):''].filter(Boolean);}
  const box=el('div','exifBox');box.style.cssText='font-size:11px;line-height:1.5;color:var(--mut,#9a9ca6);padding:4px 10px 6px;border-bottom:1px solid var(--line);min-height:16px';const hc=$('#hist');if(hc)hc.after(box);
  function show(){const p=cur();box.textContent='';if(!p)return;const L2=line(p.exif);if(!L2.length){box.textContent=p.exif===undefined?'':'沒有拍攝資訊（不是相機直出的 JPG，或資訊被拿掉了）';return;}
    L2.forEach((t,i)=>{const d=el('div','',t);if(i===0)d.style.cssText='color:var(--tx,#ddd);font-weight:600';box.append(d);});}
  async function ensure(p){if(!p||p.exif!==undefined||!p.file)return;p.exif=null;const e=await readExif(p.file);p.exif=e;if(p===cur())show();}
  window.lrExif={readExif,line};
  const _h=histogram;histogram=function(){if(!G||!cur())return;const b=viewPixels(),H=[new Uint32Array(256),new Uint32Array(256),new Uint32Array(256)],step=Math.max(4,Math.floor(b.length/4/60000)*4);
    for(let i=0;i<b.length;i+=step){H[0][b[i]]++;H[1][b[i+1]]++;H[2][b[i+2]]++;}const c=$('#hist'),x=c.getContext('2d'),W=c.width,Hh=c.height;let mx=1;for(const h of H)for(let i=2;i<254;i++)mx=Math.max(mx,h[i]);
    x.clearRect(0,0,W,Hh);x.globalCompositeOperation='lighter';[['#c83c3c',0],['#3cb446',1],['#3c64dc',2]].forEach(([col,k])=>{x.fillStyle=col;x.beginPath();x.moveTo(0,Hh);for(let i=0;i<256;i++)x.lineTo(i*W/255,Hh-Math.min(1,H[k][i]/mx)*(Hh-2));x.lineTo(W,Hh);x.fill();});x.globalCompositeOperation='source-over';
    const p=cur();if(p&&p.exif===undefined)ensure(p);else show();};
  reg('photo.info','看照片的拍攝資訊（相機、鏡頭、光圈、快門、ISO…）','id（不給＝目前這張）',async a=>{const p=a.id!=null?L.photos.find(x=>x.id===+a.id):cur();if(!p)throw new Error('沒有這張照片');if(p.exif===undefined)await ensure(p);return p.exif||null;});
})();
/* v130 合併全景（接圖）：選 2-12 張「站在同一個地方、左右轉著拍、每張重疊 20% 以上」的照片，接成一張寬的照片，加在底片條最後（原照片不動）。
   做法：每張照片投影到圓柱面（焦距不知道，就用幾個候選值都試，挑接得最好的；也試「不投影」給掃描、平移拍的情況），
   相鄰兩張在縮小圖上用正規化相關（NCC）找位移（先在高 64 的小圖全範圍找，再到 256、800 細修），亮度依重疊處平均值補成一樣，
   重疊處依「離自己邊緣的距離」加權混合，最後自動裁掉上下不齊的地方。只會水平（或稍微上下）接，不處理大幅旋轉、上下拍的多列全景、會動的東西（會有疊影）。 */
(function(){
  const lumA=(d,N)=>{const g=new Float32Array(N);for(let i=0;i<N;i++)g[i]=d[i*4]*.299+d[i*4+1]*.587+d[i*4+2]*.114;return g;};
  async function load(p,H){let bm;try{bm=await lrBmp(p);}catch(e){bm=p.bm;}const W=Math.max(1,Math.round(bm.width*H/bm.height)),c=document.createElement('canvas');c.width=W;c.height=H;
    const x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(bm,0,0,W,H);if(bm!==p.bm&&bm.close)bm.close();return{d:x.getImageData(0,0,W,H).data,W,H};}
  function shrinkG(d,W,H,h){const c=document.createElement('canvas');c.width=W;c.height=H;c.getContext('2d').putImageData(new ImageData(d,W,H),0,0);const w=Math.max(4,Math.round(W*h/H)),s=document.createElement('canvas');s.width=w;s.height=h;
    const x=s.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(c,0,0,w,h);return{g:lumA(x.getImageData(0,0,w,h).data,w*h),w,h};}
  /* 圓柱投影：c＝焦距÷高（Infinity＝不投影）；回傳新圖與「有沒有像素」 */
  function cylMap(w,h,c){if(!isFinite(c))return{w2:w,fx:(x,y)=>[x,y]};const f=c*h,w2=Math.max(2,Math.round(2*f*Math.atan(w/(2*f))));return{w2,fx:(xc,yc)=>{const th=(xc-w2/2)/f,x=f*Math.tan(th)+w/2,y=(yc-h/2)/Math.cos(th)+h/2;return[x,y];}};}
  function warpG(S,c){const{g,w,h}=S,m=cylMap(w,h,c),w2=m.w2,o=new Float32Array(w2*h),v=new Uint8Array(w2*h);
    for(let y=0;y<h;y++)for(let x=0;x<w2;x++){const[sx,sy]=m.fx(x+.5,y+.5),X=sx-.5,Y=sy-.5;if(X<0||Y<0||X>w-1||Y>h-1)continue;const ix=X|0,iy=Y|0,ax=X-ix,ay=Y-iy,i=iy*w+ix,i2=Math.min(ix+1,w-1)-ix,j2=iy<h-1?w:0;
      o[y*w2+x]=(g[i]*(1-ax)+g[i+i2]*ax)*(1-ay)+(g[i+j2]*(1-ax)+g[i+j2+i2]*ax)*ay;v[y*w2+x]=1;}return{g:o,v,w:w2,h};}
  function ncc(A,B,dx,dy,st){const x0=Math.max(0,dx),x1=Math.min(A.w,dx+B.w),y0=Math.max(0,dy),y1=Math.min(A.h,dy+B.h);if(x1-x0<4||y1-y0<4)return{s:-1};
    let n=0,sa=0,sb=0,saa=0,sbb=0,sab=0;for(let y=y0;y<y1;y+=st)for(let x=x0;x<x1;x+=st){const i=y*A.w+x,j=(y-dy)*B.w+(x-dx);if(!A.v[i]||!B.v[j])continue;const a=A.g[i],b=B.g[j];n++;sa+=a;sb+=b;saa+=a*a;sbb+=b*b;sab+=a*b;}
    if(n<20)return{s:-1};const va=saa-sa*sa/n,vb=sbb-sb*sb/n;if(va<1e-3*n||vb<1e-3*n)return{s:-1};return{s:(sab-sa*sb/n)/Math.sqrt(va*vb),ma:sa/n,mb:sb/n,n};}
  function search(A,B,cx,cy,rx,ry,minOv){let best={s:-2};for(let dy=cy-ry;dy<=cy+ry;dy++)for(let dx=cx-rx;dx<=cx+rx;dx++){const ov=Math.min(A.w,dx+B.w)-Math.max(0,dx);if(ov<minOv)continue;const r=ncc(A,B,dx,dy,1);if(r.s>best.s)best={...r,dx,dy};}return best;}
  function pairMatch(Ls,i,c){/* Ls：每一層的小圖組 [{s64},{s256},{s800}] */let A=warpG(Ls[0][i],c),B=warpG(Ls[0][i+1],c);
    const mo=Math.round(.12*Math.min(A.w,B.w));let r=search(A,B,Math.round((A.w-B.w)/2),0,Math.round(A.w/2+B.w/2),Math.round(A.h*.12),mo);if(r.s<-1)return r;
    for(let l=1;l<Ls.length;l++){const k=Ls[l][i].h/Ls[l-1][i].h;A=warpG(Ls[l][i],c);B=warpG(Ls[l][i+1],c);r=search(A,B,Math.round(r.dx*k),Math.round(r.dy*k),4,4,Math.round(mo*Ls[l][i].h/Ls[0][i].h));}return r;}
  async function mergePano(ids,o={}){const ps=(ids||[]).map(id=>L.photos.find(p=>p.id===id)).filter(Boolean);if(ps.length<2)throw new Error('先在底片條按住 Ctrl 選 2 張以上要接起來的照片（照拍攝順序）');if(ps.length>12)throw new Error('最多 12 張');
    const prog=o.onProgress||(()=>{}),tick=()=>new Promise(r=>setTimeout(r));let H=Math.min(+o.max||2000,...ps.map(p=>Math.min(p.oh||p.h,p.ow||p.w)));
    const D=[];for(const p of ps){D.push(await load(p,H));prog('讀取 '+D.length+'/'+ps.length);await tick();}
    const lv=[64,256,Math.min(800,H)].filter((h,i,a)=>i===0||h>a[i-1]),Ls=lv.map(h=>D.map(x=>shrinkG(x.d,x.W,x.H,h)));
    const cands=o.flat?[Infinity]:o.focal?[+o.focal]:[.7,.9,1.15,1.5,2.2,Infinity];let best=null;
    for(const c of cands){prog('找接縫（試 '+(isFinite(c)?'圓柱 '+c:'平面')+'）');await tick();const m=[];let sum=0,ok=true;for(let i=0;i<ps.length-1;i++){const r=pairMatch(Ls,i,c);if(r.s<.35){ok=false;m.push(r);break;}m.push(r);sum+=r.s;}
      const sc=ok?sum/(ps.length-1):-1;if(!best||sc>best.sc)best={c,m,sc};}
    if(best.sc>=.45&&best.m.some((r,i)=>Math.abs(r.dx)<.08*Math.min(Ls[Ls.length-1][i].w,Ls[Ls.length-1][i+1].w)&&Math.abs(r.dy)<.08*Ls[Ls.length-1][i].h))throw new Error('有兩張幾乎是同一個畫面（沒有往旁邊轉），不用接；要接全景請左右轉著拍，每張重疊 20%-50%');
    if(best.sc<.45){const bad=best.m.findIndex(r=>r.s<.45);throw new Error('第 '+(bad+1)+' 張和第 '+(bad+2)+' 張找不到重疊的地方：要照拍攝順序選，相鄰兩張至少重疊 20%');}
    /* 位置（換成全尺寸）＋亮度補償 */const hl=Ls[Ls.length-1][0].h,K=H/hl,c=best.c,pos=[[0,0]],gain=[1];
    for(let i=0;i<best.m.length;i++){const r=best.m[i];pos.push([pos[i][0]+r.dx*K,pos[i][1]+r.dy*K]);gain.push(gain[i]*(r.mb>1?r.ma/r.mb:1));}
    const gm=Math.exp(gain.reduce((a,g)=>a+Math.log(g),0)/gain.length);for(let i=0;i<gain.length;i++)gain[i]/=gm;
    const maps=D.map(x=>cylMap(x.W,x.H,c));let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;maps.forEach((m,i)=>{x0=Math.min(x0,pos[i][0]);y0=Math.min(y0,pos[i][1]);x1=Math.max(x1,pos[i][0]+m.w2);y1=Math.max(y1,pos[i][1]+H);});
    let OW=Math.round(x1-x0),OH=Math.round(y1-y0),sc=Math.min(1,12000/OW,(o.maxOut||40e6)/(OW*OH));OW=Math.round(OW*sc);OH=Math.round(OH*sc);
    const out=new Uint8ClampedArray(OW*OH*4),WT=new Float32Array(OW*OH);
    for(let n=0;n<D.length;n++){prog('接圖 '+(n+1)+'/'+D.length);await tick();const{d,W}=D[n],m=maps[n],ox=(pos[n][0]-x0)*sc,oy=(pos[n][1]-y0)*sc,g=gain[n],bw=m.w2*sc,bh=H*sc;
      const X0=Math.max(0,Math.floor(ox)),X1=Math.min(OW,Math.ceil(ox+bw)),Y0=Math.max(0,Math.floor(oy)),Y1=Math.min(OH,Math.ceil(oy+bh));
      for(let y=Y0;y<Y1;y++)for(let x=X0;x<X1;x++){const lx=(x+.5-ox)/sc,ly=(y+.5-oy)/sc,[sx,sy]=m.fx(lx,ly),X=sx-.5,Y=sy-.5;if(X<0||Y<0||X>W-1||Y>H-1)continue;
        const w=Math.min(lx,m.w2-lx,ly*3,(H-ly)*3)+1e-3;if(w<=0)continue;const ix=X|0,iy=Y|0,ax=X-ix,ay=Y-iy,i0=(iy*W+ix)*4,dx4=ix<W-1?4:0,dy4=iy<H-1?W*4:0,o2=(y*OW+x),old=WT[o2],t=old+w;
        for(let ch=0;ch<3;ch++){const v=((d[i0+ch]*(1-ax)+d[i0+dx4+ch]*ax)*(1-ay)+(d[i0+dy4+ch]*(1-ax)+d[i0+dy4+dx4+ch]*ax)*ay)*g;out[o2*4+ch]=(out[o2*4+ch]*old+v*w)/t;}out[o2*4+3]=255;WT[o2]=t;}}
    /* 自動裁切：每一欄有像素的上下範圍取交集，左右去掉沒有像素的欄 */let cx0=0,cx1=OW,cy0=0,cy1=OH;
    if(o.crop!==false){const col=x=>{let a=-1,b=-1;for(let y=0;y<OH;y++)if(WT[y*OW+x]>0){if(a<0)a=y;b=y;}return[a,b];};let L0=0;while(L0<OW&&col(L0)[0]<0)L0++;let R0=OW-1;while(R0>L0&&col(R0)[0]<0)R0--;
      /* 左右兩端圓柱邊會往內縮，先找每欄範圍，從兩邊往內收到高度至少 85% */const rg=[];for(let x=L0;x<=R0;x++)rg.push(col(x));const full=Math.max(...rg.map(r=>r[1]-r[0]));let a=0,b=rg.length-1;
      const ok=i=>rg[i][0]>=0&&rg[i][1]-rg[i][0]>=full*.85;while(a<b&&!ok(a))a++;while(b>a&&!ok(b))b--;cy0=0;cy1=OH;for(let i=a;i<=b;i++){cy0=Math.max(cy0,rg[i][0]);cy1=Math.min(cy1,rg[i][1]+1);}cx0=L0+a;cx1=L0+b+1;
      /* 確認裁好的框裡每一點都有像素（中間如果有洞就再縮） */}
    const CW=cx1-cx0,CH=cy1-cy0;if(CW<10||CH<10)throw new Error('接出來的範圍太小，請確認照片有重疊');
    const cv=document.createElement('canvas');cv.width=OW;cv.height=OH;cv.getContext('2d').putImageData(new ImageData(out,OW,OH),0,0);const fc=document.createElement('canvas');fc.width=CW;fc.height=CH;fc.getContext('2d').drawImage(cv,cx0,cy0,CW,CH,0,0,CW,CH);
    const blob=await new Promise(r=>fc.toBlob(r,'image/jpeg',.95)),name=(ps[0].name||'照片').replace(/\.[^.]+$/,'')+'_全景.jpg',file=new File([blob],name,{type:'image/jpeg'});
    const before=L.photos.length;await addFiles([file]);const np=L.photos[before];if(np){L.cur=np.id;if(typeof render==='function')render();}if(typeof commit==='function')commit();
    return{id:np&&np.id,w:CW,h:CH,proj:isFinite(c)?'cyl':'flat',focal:isFinite(c)?c:null,score:+best.sc.toFixed(3),pos:pos.map(p=>p.map(v=>Math.round(v))),gain:gain.map(g=>+g.toFixed(3))};}
  window.mergePano=mergePano;
  reg('photo.mergePanorama','合併全景：把左右轉著拍、互相重疊的照片接成一張寬的照片','ids（照片 id 陣列，照拍攝順序，2-12 張；不給＝底片條選取的）, flat（true＝不做圓柱投影，掃描或平移拍的）, focal（焦距÷照片高，省略＝自動）, crop（false＝不自動裁切）, max（每張照片高的上限，預設 2000）',a=>mergePano(a.ids||[...(L.sel||[])],a));
  const ui=async()=>{const ids=L.sel?[...L.sel]:[];if(ids.length<2)return toast('先在底片條按住 Ctrl 照拍攝順序點選 2 張以上要接起來的照片（相鄰兩張要重疊 20% 以上）');
    const order=L.photos.filter(p=>ids.includes(p.id)).map(p=>p.id);toast('接圖中…（'+order.length+' 張）');
    try{const r=await mergePano(order,{onProgress:m=>toast('合併全景：'+m)});toast('已接成一張全景加在最後（'+r.w+'×'+r.h+'）。會動的東西可能有疊影，邊緣已自動裁齊');}catch(e){toast(e.message);}};
  const ref=document.getElementById('bHdr')||[...document.querySelectorAll('button')].find(b=>b.textContent==='建立複本');if(ref){const b=el('button','','合併全景');b.id='bPano';b.title='選 2 張以上左右轉著拍、互相重疊的照片，接成一張寬的全景';b.onclick=ui;ref.after(b);}
})();

/* v132 自動遮罩：主體／天空（shared/subject.js，跟 PS 的選取主體、選取天空同一套，不是 AI）。
   算出來的範圍存成「筆刷遮罩」（長邊 512 的透明度圖），所以之後可以再用筆刷補、擦，反轉、亮度範圍、調整滑桿都一樣能用。
   範圍是照目前的裁切算的；之後改裁切要重新加一次。 */
(function(){
  function autoMask(kind,o){o=o||{};const p=need();const src=geom(p,p.s,1600);
    const r=kind==='sky'?rabySubject.sky(src):rabySubject.mask(src);
    const k=512/Math.max(src.width,src.height),w=Math.max(8,Math.round(src.width*k)),h=Math.max(8,Math.round(src.height*k));
    const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(r.cv,0,0,w,h);
    runCmd('mask.add',{type:'brush'});const mk=p.s.mk,m=mk[mk.length-1];m.data=c.toDataURL('image/png');m.auto=kind;
    const base=kind==='sky'?'天空':'主體';m.name=base+(o.invert?'以外':'')+' '+(mk.filter(q=>q.auto===kind).length);if(o.invert)m.inv=true;
    const a={};for(const key of lrMkKeys)if(o[key]!=null)a[key]=+o[key];m.a=a;
    return{name:m.name,share:+(r.share||0).toFixed(2)};}
  reg('mask.auto','自動找出主體或天空，加一個局部調整遮罩（不是 AI：照顏色和位置判斷；之後可以用筆刷補、按住 Alt 擦）',
    'kind（subject 主體／sky 天空）, invert（true＝改範圍以外，例如背景）, exp, con, hi, sh, temp, tint, sat, clar（這塊的調整）',a=>autoMask(/sky|天/.test(a.kind||'')?'sky':'subject',a));
  function ui(kind){if(!cur())return toast('請先加入照片');toast(kind==='sky'?'正在找天空…':'正在找主體…');
    setTimeout(()=>{try{autoMask(kind);commit();window.__lr.buildMk();render();const b=document.getElementById('mkBox');if(b)b.scrollIntoView({block:'nearest',behavior:'smooth'});
      toast((kind==='sky'?'已選出天空':'已選出主體')+'，用下面的滑桿調這一塊。不準的地方：塗＝加、按住 Alt 塗＝擦（照顏色判斷，不是 AI）');}catch(e){toast(e.message);}},40);}
  window.lrAutoMask=ui;
  const addRow=()=>{const box=document.getElementById('mkBox');if(!box)return;const add=box.querySelector('.mkAdd');if(!add||box.querySelector('.mkAuto'))return;
    const row=document.createElement('div');row.className='mkAdd mkAuto';
    [['subject','＋ 主體','自動找出照片裡的主角（人、商品、動物）。照顏色判斷，背景單純最準'],['sky','＋ 天空','自動找出天空（樹枝縫隙也算）。適合壓暗天空、加藍、加雲的層次']].forEach(([k,lab,tip])=>{const b=document.createElement('button');b.textContent=lab;b.title=tip;b.dataset.auto=k;b.onclick=()=>ui(k);row.append(b);});
    add.after(row);
    const hint=[...box.querySelectorAll('p.hint')].find(q=>/沒有自動選主體/.test(q.textContent));if(hint)hint.textContent='按「＋ 漸層」或「＋ 放射」再在照片上拖一下，或按「＋ 主體」「＋ 天空」自動找範圍，然後用下面的滑桿調那一塊。';};
  const start=()=>{const box=document.getElementById('mkBox');if(!box)return setTimeout(start,300);new MutationObserver(addRow).observe(box,{childList:true});addRow();};start();
})();

/* v138 鏡頭模糊（學 Lightroom「鏡頭模糊」的做法，但沒有 AI 深度圖）：用「選取主體」（shared/subject.js）或位置（中間圓形、水平帶狀）決定哪裡清楚，
   其他地方做大光圈的模糊。背景先把主體挖掉再模糊（畫布模糊會自動用透明度加權＝只平均背景自己的顏色，主體顏色不會暈出去），再補滿透明度，主體疊回上面。
   亮點（光斑）先放大再模糊，看起來像散景圓點。s.lb={amt 0-100,mode subject/center/band,bokeh 0-100,inv}；在 geom()（裁切後、調色前）做，所以畫面、匯出、縮圖都一樣。 */
(function(){
  const MC=new Map();
  function focusMask(c,lb,key){const W=c.width,H=c.height,m=document.createElement('canvas');m.width=W;m.height=H;const x=m.getContext('2d');
    if(lb.mode==='center'){const g=x.createRadialGradient(W/2,H/2,0,W/2,H/2,Math.max(W,H)*.45);g.addColorStop(0,'#000');g.addColorStop(.35,'#000');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,W,H);return m;}
    if(lb.mode==='band'){const g=x.createLinearGradient(0,0,0,H);const c0=(lb.pos==null?.55:lb.pos),w=.12;g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(Math.max(0,c0-w*2.2),'rgba(0,0,0,0)');g.addColorStop(Math.max(0,c0-w),'#000');g.addColorStop(Math.min(1,c0+w),'#000');g.addColorStop(Math.min(1,c0+w*2.2),'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,W,H);return m;}
    /* 主體：小圖算一次（快取），再放大羽化 */
    key+='|'+W+'x'+H;let sm=MC.get(key);if(!sm){const k=Math.min(1,900/Math.max(W,H)),sc=document.createElement('canvas');sc.width=Math.round(W*k);sc.height=Math.round(H*k);sc.getContext('2d').drawImage(c,0,0,sc.width,sc.height);
      sm=rabySubject.mask(sc).cv;MC.set(key,sm);if(MC.size>6)MC.delete(MC.keys().next().value);}
    x.imageSmoothingQuality='high';x.filter=`blur(${Math.max(1,Math.max(W,H)/900)}px)`;x.drawImage(sm,0,0,W,H);x.filter='none';return m;}
  function lensBlur(c,lb,key){const W=c.width,H=c.height,L=Math.max(W,H),r=Math.max(.5,lb.amt/100*L*.022);let m;try{m=focusMask(c,lb,key);}catch(e){window.__lbErr=e.message;return c;}
    if(lb.inv){const t=document.createElement('canvas');t.width=W;t.height=H;const tx=t.getContext('2d');tx.fillRect(0,0,W,H);tx.globalCompositeOperation='destination-out';tx.drawImage(m,0,0);m=t;}
    /* 背景（挖掉清楚的地方） */const bg=document.createElement('canvas');bg.width=W;bg.height=H;const bx=bg.getContext('2d');bx.drawImage(c,0,0);bx.globalCompositeOperation='destination-out';bx.drawImage(m,0,0);bx.globalCompositeOperation='source-over';
    const bl=document.createElement('canvas');bl.width=W;bl.height=H;const lx=bl.getContext('2d');lx.filter=`blur(${r}px)`;lx.drawImage(bg,0,0);
    /* 光斑：亮的點放大後再模糊，用「變亮」疊上去 */
    if((lb.bokeh||0)>0){const k=.25,sw=Math.max(8,Math.round(W*k)),sh=Math.max(8,Math.round(H*k)),hl=document.createElement('canvas');hl.width=sw;hl.height=sh;const hx=hl.getContext('2d');hx.drawImage(bg,0,0,sw,sh);
      const id=hx.getImageData(0,0,sw,sh),d=id.data;for(let i=0;i<d.length;i+=4){const v=(d[i]*.3+d[i+1]*.59+d[i+2]*.11),t=Math.max(0,(v-200)/55);d[i+3]=Math.round(d[i+3]*Math.min(1,t*1.5));}hx.putImageData(id,0,0);
      lx.filter=`blur(${r*.55}px)`;lx.globalCompositeOperation='lighter';lx.globalAlpha=Math.min(1,lb.bokeh/100*1.2);lx.drawImage(hl,0,0,W,H);lx.globalAlpha=1;lx.globalCompositeOperation='source-over';}
    lx.filter='none';
    /* 補滿透明度（主體裡面的洞，顏色用模糊時周圍背景加權來的） */
    const id=lx.getImageData(0,0,W,H),d=id.data;for(let i=3;i<d.length;i+=4)if(d[i]>0)d[i]=255;lx.putImageData(id,0,0);
    const out=document.createElement('canvas');out.width=W;out.height=H;const ox=out.getContext('2d');ox.drawImage(c,0,0);ox.drawImage(bl,0,0);
    const fg=document.createElement('canvas');fg.width=W;fg.height=H;const fx=fg.getContext('2d');fx.drawImage(c,0,0);fx.globalCompositeOperation='destination-in';fx.drawImage(m,0,0);ox.drawImage(fg,0,0);return out;}
  const _g=geom;geom=function(ph,s,maxSide){const c=_g.apply(this,arguments);const lb=s&&s.lb;if(!lb||!(lb.amt>0))return c;
    const key=[ph.id,s.asp,s.far,s.rot,s.flip,s.str,s.zoom,s.cx,s.cy,lb.mode==='subject'||!lb.mode?'s':lb.mode].join();return lensBlur(c,lb,key);};
  reg('develop.lensBlur','鏡頭模糊：讓背景像大光圈一樣散景（不是 AI 深度：用選取主體或位置決定哪裡清楚）','amount（0-100，0＝關）, focus（subject 主體清楚／center 中間清楚／band 水平一帶清楚）, bokeh（光斑 0-100）, position（band 的位置 0-1）, invert（true＝反過來）',a=>{const p=need();const o={...(p.s.lb||{amt:0,mode:'subject',bokeh:30})};
    if(a.amount!=null)o.amt=clamp(+a.amount,0,100);if(a.focus)o.mode=/cen|中/.test(a.focus)?'center':/band|帶|水平/.test(a.focus)?'band':'subject';if(a.bokeh!=null)o.bokeh=clamp(+a.bokeh,0,100);if(a.position!=null)o.pos=clamp(+a.position,0,1);if(a.invert!=null)o.inv=!!a.invert;
    p.s.lb=o.amt>0?o:null;return o;});
  /* 面板：「鏡頭校正」後面 */
  const P=$('#panel');const hs=[...P.querySelectorAll('h4')],h=hs.find(x=>x.textContent==='鏡頭校正');const box=document.createElement('div');box.className='lbBox';box.append(el('h4','','鏡頭模糊'));
  const lbOf=()=>{const p=cur();return p&&p.s.lb||{amt:0,mode:'subject',bokeh:30};};
  const upd=(k,v)=>{const p=cur();if(!p)return;const o={...lbOf(),[k]:v};p.s.lb=o.amt>0?o:null;};
  const sa=slider('模糊量',0,100,()=>lbOf().amt||0,v=>{const p=cur();if(p&&!p.s.lb&&v>0&&!lbOf().mode)upd('mode','subject');upd('amt',v);});ctl._lbA=sa;box.append(sa.r);
  const sb=slider('光斑',0,100,()=>lbOf().bokeh||0,v=>upd('bokeh',v));ctl._lbB=sb;box.append(sb.r);
  const row=el('div','srow');const sel=el('select');[['subject','主體清楚（自動找主體）'],['center','中間清楚'],['band','水平一帶清楚（縮時模型感）']].forEach(([v,t])=>sel.append(new Option(t,v)));
  sel.onchange=()=>{upd('mode',sel.value);commit();render();};row.append(el('label','','清楚的地方'),sel);box.append(row);
  ctl._lbM={sync(){sel.value=lbOf().mode||'subject';sel.disabled=!cur();}};
  box.append(el('p','hint','不是 AI 深度圖：「主體清楚」用照顏色找的主體，背景複雜時邊緣可能不準；拉高模糊量時頭髮、細邊會比較硬。'));
  if(h){let n=h.nextElementSibling;while(n&&n.tagName!=='H4')n=n.nextElementSibling;if(n)P.insertBefore(box,n);else P.append(box);}else P.append(box);
})();

/* v148 圖庫格狀檢視（G）＋並排比較（N）（像專業相片軟體的 Grid／Survey 檢視，做法自己寫）：
   #lrGrid 蓋在 #stage 上。格狀：所有看得到的照片（照篩選）大縮圖，旗標、星等、檔名、有調過的點；點＝選、Ctrl／Shift 點＝多選、點兩下或 Enter／E＝回單張、
   方向鍵移動、P／X／U／0-5 照常（會更新格子）、滑桿改縮圖大小（記在 localStorage raby_lr_gsz）。
   並排比較：選 2-9 張按 N，每張用 GX 照自己的調整畫成格子大小（長邊上限 1600），點一張＝變成目前這張（藍框），X 標不要後自動拿掉、只剩一張回單張。 */
(function(){
  const st=$('#stage');if(!st)return;const G2=el('div');G2.id='lrGrid';G2.style.cssText='position:absolute;inset:0;z-index:6;background:#121316;display:none;flex-direction:column';st.append(G2);
  const bar=el('div');bar.style.cssText='display:flex;gap:8px;align-items:center;padding:6px 10px;border-bottom:1px solid var(--line,#2a2c31);font-size:12px;color:var(--mut,#aaa)';
  const ttl=el('b');ttl.style.color='var(--tx,#eee)';const tip=el('span');tip.style.flex='1';const sz=el('input');sz.type='range';sz.min=100;sz.max=360;sz.value=localStorage.getItem('raby_lr_gsz')||180;sz.title='縮圖大小';sz.style.width='120px';
  const back=el('button');back.textContent='回單張（E）';bar.append(ttl,tip,sz,back);const body=el('div');body.style.cssText='flex:1;overflow:auto;padding:10px';G2.append(bar,body);
  let mode='';const rt=p=>p.rt||{f:0,st:0};
  function close(){mode='';window.__lrMode='';window.__lrSurvey=false;G2.style.display='none';render();}
  back.onclick=()=>{close();};
  sz.oninput=()=>{localStorage.setItem('raby_lr_gsz',sz.value);if(mode==='grid')buildGrid();};sz.onchange=()=>sz.blur();
  function badge(t,p){const r=rt(p);if(r.f){const f=el('span');f.textContent=r.f===1?'⚑':'✕';f.style.cssText=`position:absolute;left:6px;top:4px;font-size:15px;color:${r.f===1?'#fff':'#ff5a5a'};text-shadow:0 0 3px #000`;t.append(f);}
    if(r.st){const s=el('span');s.textContent='★'.repeat(r.st);s.style.cssText='position:absolute;right:6px;bottom:22px;font-size:12px;color:#ffd84a;text-shadow:0 0 3px #000';t.append(s);}
    if(p.edited){const e=el('span');e.textContent='●';e.title='有調過';e.style.cssText='position:absolute;right:6px;top:4px;font-size:10px;color:var(--acc)';t.append(e);}if(r.f===-1)t.style.opacity='.45';}
  function buildGrid(){const vis=lrVisible(),S2=+sz.value;ttl.textContent='格狀檢視';tip.textContent=vis.length+' 張'+(L.sel.size>1?'，選了 '+L.sel.size+' 張':'')+'　點兩下或 E 回單張，N 並排比較選取的照片，P／X／數字鍵挑片';
    body.textContent='';body.style.display='grid';body.style.gridTemplateColumns=`repeat(auto-fill,minmax(${S2}px,1fr))`;body.style.gap='10px';body.style.alignContent='start';
    vis.forEach((p,i)=>{const t=el('div');t.dataset.id=p.id;const on=p.id===L.cur,ms=L.sel.size>1&&L.sel.has(p.id);t.style.cssText=`position:relative;background:#1b1d21;border-radius:var(--r2,8px);padding:6px 6px 20px;cursor:pointer;outline:${on?'2px solid var(--acc)':ms?'2px solid #ffffff66':'1px solid transparent'};outline-offset:1px`;
      const im=el('img');im.src=p.ethumb||p.thumb;im.draggable=false;im.loading='lazy';im.style.cssText=`width:100%;height:${S2*.72}px;object-fit:contain;display:block`;const nm=el('div');nm.textContent=p.name;nm.style.cssText='position:absolute;left:6px;right:6px;bottom:3px;font-size:11px;color:var(--mut,#999);white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
      t.append(im,nm);badge(t,p);
      t.onclick=e=>{if(e.ctrlKey||e.metaKey){if(!L.sel.size)L.sel.add(L.cur);L.sel.has(p.id)&&p.id!==L.cur?L.sel.delete(p.id):L.sel.add(p.id);}else if(e.shiftKey&&L.cur!=null){const a=vis.findIndex(q=>q.id===L.cur);const[lo,h]=a<i?[a,i]:[i,a];L.sel=new Set(vis.slice(lo,h+1).map(q=>q.id));}else{L.sel=new Set();L.cur=p.id;}buildStrip();syncUI();};
      t.ondblclick=()=>{L.sel=new Set();L.cur=p.id;close();buildStrip();syncUI();render();};body.append(t);});
    const o=body.querySelector(`[data-id="${L.cur}"]`);if(o&&o.scrollIntoViewIfNeeded)o.scrollIntoViewIfNeeded(false);}
  let sv=0;async function buildSurvey(){const ids=[...L.sel].filter(id=>L.photos.some(p=>p.id===id&&lrVisible().includes(p))),ps=ids.map(id=>L.photos.find(p=>p.id===id));if(ps.length<2){close();return;}
    const my=++sv;ttl.textContent='並排比較';tip.textContent=ps.length+' 張　點一張＝選它（藍框），X 標不要會拿掉，P 留用、數字鍵打星，E 回單張';body.textContent='';body.style.display='grid';
    const n=ps.length,cols=n<=2?2:n<=4?2:3,rows=Math.ceil(n/cols);body.style.gridTemplateColumns=`repeat(${cols},1fr)`;body.style.gridTemplateRows=`repeat(${rows},1fr)`;body.style.gap='8px';body.style.alignContent='stretch';
    const cells=ps.map(p=>{const t=el('div');t.dataset.id=p.id;t.style.cssText=`position:relative;min-height:0;background:#0d0e10;border-radius:var(--r2,8px);outline:${p.id===L.cur?'2px solid var(--acc)':'1px solid #2a2c31'};display:flex;align-items:center;justify-content:center;overflow:hidden;padding-bottom:18px`;
      const c=el('canvas');c.style.cssText='max-width:100%;max-height:100%;object-fit:contain';const im=el('img');im.src=p.ethumb||p.thumb;im.style.cssText='max-width:100%;max-height:100%;object-fit:contain;position:absolute;filter:blur(1px)';
      const nm=el('div');nm.textContent=p.name;nm.style.cssText='position:absolute;left:8px;bottom:2px;font-size:11px;color:var(--mut,#999)';t.append(im,c,nm);badge(t,p);
      t.onclick=()=>{L.cur=p.id;syncUI();cells.forEach(x=>x.t.style.outline=x.p.id===L.cur?'2px solid var(--acc)':'1px solid #2a2c31');buildStrip();};body.append(t);return{t,c,im,p};});
    await new Promise(r=>requestAnimationFrame(r));
    for(const x of cells){if(my!==sv)return;const r=x.t.getBoundingClientRect(),side=Math.min(1600,Math.round(Math.max(r.width,r.height-18)*(devicePixelRatio||1)));
      try{if(window.brushPreload)await brushPreload(x.p.s);await lrBm.ensure(x.p,side);if(!GX)GX=makeGL(document.createElement('canvas'));if(!GX)break;const src=geom(x.p,x.p.s,side);GX.upload(src);GX.draw(x.p.s,false);x.c.width=src.width;x.c.height=src.height;x.c.getContext('2d').drawImage(GX.canvas,0,0,src.width,src.height);x.im.remove();}catch(e){}
      await new Promise(r=>setTimeout(r,0));}}
  function open(m){if(!L.photos.length)return toast('請先加入照片');if(m==='survey'&&!(L.sel.size>1))return toast('先在底片條或格狀檢視 Ctrl 點選 2 張以上，再按 N 並排比較');mode=m;window.__lrMode=m;window.__lrSurvey=m==='survey';G2.style.display='flex';m==='grid'?buildGrid():buildSurvey();}
  window.lrView=v=>{if(v==='grid'||v==='survey')open(v);else close();return mode||'loupe';};
  const _bs=buildStrip;buildStrip=function(){_bs.apply(this,arguments);if(mode==='grid')buildGrid();else if(mode==='survey'){const want=[...L.sel].filter(id=>{const p=L.photos.find(q=>q.id===id);return p&&rt(p).f!==-1&&lrVisible().includes(p);});
      const now=[...body.children].map(t=>+t.dataset.id);if(want.length<2){L.sel=new Set();close();}else if(want.join()!==now.join()){L.sel=new Set(want);buildSurvey();}else[...body.children].forEach(t=>{const p=L.photos.find(q=>q.id===+t.dataset.id);[...t.querySelectorAll('span')].forEach(s=>s.remove());t.style.opacity='';if(p)badge(t,p);});}};
  addEventListener('keydown',e=>{const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox')return;if(document.querySelector('dialog[open]'))return;if(e.ctrlKey||e.metaKey||e.altKey)return;
    const k=e.key.toLowerCase();if(k==='g'){e.preventDefault();e.stopImmediatePropagation();mode==='grid'?close():open('grid');return;}
    if(k==='n'){e.preventDefault();e.stopImmediatePropagation();open('survey');return;}
    if(!mode)return;
    /* 並排比較時挑片只作用在目前這張（藍框），跟專業軟體一樣 */
    if(mode==='survey'&&/^[pxu0-5]$/.test(k)){e.preventDefault();e.stopImmediatePropagation();const o=k==='p'?{flag:1}:k==='x'?{flag:-1}:k==='u'?{flag:0}:{stars:+k};try{runCmd('photo.rate',{ids:[L.cur],...o});}catch(er){}
      if(k==='x'){const left=[...L.sel].filter(id=>{const q=L.photos.find(z=>z.id===id);return q&&rt(q).f!==-1;});if(left.length&&!left.includes(L.cur)){L.cur=left[0];syncUI();}buildStrip();}return;}
    if(k==='e'||k==='enter'||k==='escape'){e.preventDefault();e.stopImmediatePropagation();close();return;}
    if(mode==='grid'&&/^arrow/.test(k)){e.preventDefault();e.stopImmediatePropagation();const vis=lrVisible(),i=vis.findIndex(p=>p.id===L.cur),cols=Math.max(1,Math.round(body.clientWidth/((+sz.value)+10)));
      const d=k==='arrowleft'?-1:k==='arrowright'?1:k==='arrowup'?-cols:cols,j=clamp((i<0?0:i)+d,0,vis.length-1);if(vis[j]){L.sel=new Set();L.cur=vis[j].id;buildStrip();syncUI();}}},true);
  /* 上方按鈕 */
  const ref=document.getElementById('bHdr')||document.getElementById('bPano');const mk=(id,t,tt,f)=>{const b=el('button');b.id=id;b.textContent=t;b.title=tt;b.onclick=f;return b;};
  const bg=mk('bGrid','格狀（G）','所有照片大縮圖，挑片用（G 開關）',()=>mode==='grid'?close():open('grid')),bn=mk('bSurvey','並排比較（N）','選 2 張以上，並排看哪張最好',()=>open('survey'));
  const tb=ref?ref.parentNode:document.querySelector('#top,header,.top');if(tb){if(ref)ref.before(bg,bn);else tb.append(bg,bn);}
  reg('view.mode','切換檢視：單張、格狀、並排比較','mode（loupe 單張、grid 格狀、survey 並排比較，要先多選 2 張以上）',a=>{const m=a.mode||'grid';if(m==='survey'&&!(L.sel.size>1))throw new Error('先多選 2 張以上');window.lrView(m==='loupe'?'':m);return{nocommit:true,result:mode||'loupe'};});
})();
/* v157 快照（像專業修圖軟體的「快照」）：把這張照片目前的全部調整存成有名字的版本，之後點一下就回到那個版本（可以復原）。
   每張照片各自的快照存在這台電腦的瀏覽器（IndexedDB raby-auto 的 kv，key 'lr-snaps'），以「檔名|大小」為鍵（複本另外加名字），所以重開、自動存檔還原都還在。 */
(function(){
  let DB={};const KEY='lr-snaps';
  const idb=()=>new Promise((res,rej)=>{const r=indexedDB.open('raby-auto',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
  const load=async()=>{try{const d=await idb();DB=await new Promise(res=>{const q=d.transaction('kv').objectStore('kv').get(KEY);q.onsuccess=()=>res(q.result||{});q.onerror=()=>res({});});d.close();}catch(e){DB={};}draw();};
  let tm=0;const persist=()=>{clearTimeout(tm);tm=setTimeout(async()=>{try{const d=await idb();await new Promise(res=>{const t=d.transaction('kv','readwrite');t.objectStore('kv').put(DB,KEY);t.oncomplete=res;t.onerror=res;});d.close();}catch(e){}},300);};
  const keyOf=p=>p.name+'|'+(p.file&&p.file.size||'')+(p.vc?'|複本':'');
  const list=p=>DB[keyOf(p)]||[];
  const now=()=>{const d=new Date(),z=n=>String(n).padStart(2,'0');return(d.getMonth()+1)+'/'+d.getDate()+' '+z(d.getHours())+':'+z(d.getMinutes());};
  function save(name){const p=cur();if(!p)throw new Error('請先加入照片');const nm=String(name||('快照 '+now())).slice(0,40);const l=list(p).filter(x=>x.name!==nm);l.push({name:nm,ts:Date.now(),s:JSON.parse(JSON.stringify(p.s))});DB={...DB,[keyOf(p)]:l};persist();draw();return{name:nm,count:l.length};}
  function apply(name){const p=cur();if(!p)throw new Error('請先加入照片');const v=list(p).find(x=>x.name===name)||list(p)[+name];if(!v)throw new Error('這張照片沒有這個快照：'+name);
    p.s=Object.assign(cps(D),JSON.parse(JSON.stringify(v.s)));geoKey='';commit();render();syncUI();try{buildStrip();}catch(e){}return{name:v.name};}
  function del(name){const p=cur();if(!p)throw new Error('請先加入照片');const l=list(p).filter(x=>x.name!==name);DB={...DB,[keyOf(p)]:l};if(!l.length)delete DB[keyOf(p)];persist();draw();return{count:l.length};}
  function rename(o,n){const p=cur();const l=list(p).map(x=>x.name===o?{...x,name:String(n).slice(0,40)}:x);DB={...DB,[keyOf(p)]:l};persist();draw();}
  reg('snapshot.save','把目前照片的調整存成快照','name（不給＝日期時間）',a=>{const r=save(a.name);return r;});
  reg('snapshot.apply','回到某個快照（可以復原）','name（或第幾個，0 起算）',a=>apply(a.name!=null?a.name:a.index));
  reg('snapshot.delete','刪掉快照','name',a=>del(a.name));
  reg('snapshot.list','列出目前照片的快照','',()=>{const p=cur();return p?list(p).map(x=>({name:x.name,time:new Date(x.ts).toLocaleString()})):[];});
  // 介面：放在 LUT 那塊後面（沒有就放最上面）
  const box=el('div','snapBox');box.style.cssText='display:flex;flex-direction:column;gap:4px;margin:4px 0 10px';
  const h=el('h4','','快照');const add=el('button','','＋ 存成快照');add.title='把這張照片現在的全部調整存成一個版本（例如「客戶版」「黑白版」），之後點一下就回來';
  add.onclick=async()=>{const p=cur();if(!p)return toast('請先加入照片');const v=await rabyAsk('快照名字',('快照 '+now()));if(v==null)return;save(v);toast('已存快照「'+v+'」');};
  const ul=el('div','snapList');ul.style.cssText='display:flex;flex-direction:column;gap:2px';
  function draw(){ul.textContent='';const p=typeof cur==='function'?cur():null;if(!p){return;}const l=list(p);if(!l.length){const e=el('div','','還沒有快照');e.style.cssText='color:var(--mut,#999);font-size:11px';ul.append(e);return;}
    l.slice().reverse().forEach(x=>{const r=el('div');r.style.cssText='display:flex;gap:6px;align-items:center;padding:3px 6px;border-radius:8px;cursor:pointer;background:var(--field,#222)';r.title='點一下回到這個版本；點兩下改名；右鍵刪除';
      const a=el('span','',x.name);a.style.flex='1';const t=el('span','',new Date(x.ts).toLocaleDateString());t.style.cssText='color:var(--mut,#999);font-size:10px';r.append(a,t);
      r.onclick=()=>{try{apply(x.name);toast('已回到快照「'+x.name+'」（Ctrl+Z 可以回去）');}catch(e){toast(e.message);}};
      r.ondblclick=async e=>{e.stopPropagation();const v=await rabyAsk('快照名字',x.name);if(v&&v!==x.name)rename(x.name,v);};
      r.oncontextmenu=async e=>{e.preventDefault();if(await rabyConfirm('刪掉快照「'+x.name+'」？'))del(x.name);};ul.append(r);});}
  box.append(h,add,ul);
  const P=$('#panel'),lb=P.querySelector('.lutBox');if(lb)lb.after(box);else P.prepend(box);
  window.lrSnap={save,apply,del,list:()=>{const p=cur();return p?list(p):[];},draw,reload:load};
  // 換照片時更新清單
  const _sync=syncUI;syncUI=function(){const r=_sync.apply(this,arguments);draw();return r;};
  load();
})();
/* v164 配合曝光：把選取的照片調到跟目前這張一樣亮（只改曝光） */
(function(){
  async function meanL(p,s){if(window.brushPreload)await brushPreload(s);if(!GX)GX=makeGL(document.createElement('canvas'));if(!GX)throw new Error('這台電腦的瀏覽器不能做調色預覽');
    const src=geom(p,s,160);GX.upload(src);GX.draw(s,false);const c=document.createElement('canvas');c.width=src.width;c.height=src.height;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(GX.canvas,0,0,c.width,c.height);
    const d=x.getImageData(0,0,c.width,c.height).data;let t=0,n=0;for(let i=0;i<d.length;i+=4){t+=.2126*d[i]+.7152*d[i+1]+.0722*d[i+2];n++;}return t/n;}
  async function matchExposure(ids,refId){const ref=L.photos.find(p=>p.id===(refId!=null?+refId:L.cur));if(!ref)throw new Error('先選一張當標準的照片');
    const list=(ids&&ids.length?ids.map(Number):[...(L.sel||[])]).map(id=>L.photos.find(p=>p.id===id)).filter(p=>p&&p!==ref);
    if(!list.length)throw new Error('先在底片條按住 Ctrl 多選幾張，再按一次（目前這張是標準）');
    const goal=await meanL(ref,ref.s),out=[];
    for(const p of list){const s=cps(p.s),from=s.exp||0;let lo=-300,hi=300;
      for(let k=0;k<11;k++){s.exp=(lo+hi)/2;const m=await meanL(p,s);if(m<goal)lo=s.exp;else hi=s.exp;}
      const v=Math.round((lo+hi)/2);s.exp=v;const got=await meanL(p,s);p.s.exp=v;
      out.push({id:p.id,name:p.name,from,to:v,diff:+(got-goal).toFixed(1),limit:Math.abs(v)>=298});}
    commit();buildStrip();syncUI();render();return {ref:ref.name,goal:+goal.toFixed(1),photos:out};}
  window.lrMatchExposure=matchExposure;
  reg('develop.matchExposure','配合曝光：把選取的照片調到跟目前這張一樣亮（只改曝光，其他調整不動）','ids（照片 id 陣列；不給＝底片條多選的），ref（當標準的照片 id；不給＝目前這張）',a=>matchExposure(a.ids,a.ref));
  async function ui(){try{toast('計算中…');const r=await matchExposure();const lim=r.photos.filter(p=>p.limit).length;
      toast(`已把 ${r.photos.length} 張調到跟「${r.ref}」一樣亮`+(lim?`（${lim} 張差太多，曝光已到上限）`:''));}catch(e){toast(e.message);}}
  const s=document.getElementById('bSync');if(s){const b=el('button','','配合曝光');b.id='bMatchExp';b.title='多選幾張後按：以目前這張為標準，把其他張的曝光調成一樣亮（Ctrl+Alt+Shift+M）';b.onclick=ui;s.after(b);}
  addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.altKey&&e.shiftKey&&e.key.toLowerCase()==='m'&&!/INPUT|TEXTAREA|SELECT/.test((document.activeElement||{}).tagName)){e.preventDefault();ui();}});
})();
/* v171 顏色範圍遮罩（像 Lightroom 遮罩的「顏色範圍」）：在照片上點一個顏色（Shift 再點＝加一個顏色），跟這些顏色接近的地方就是遮罩範圍。
   算法：geom（目前裁切）的照片縮到長邊 1600，Lab 距離（亮度權重 0.5）跟最近的挑選色比，amt（範圍 1-100）決定距離門檻，smoothstep 柔和邊緣；
   結果存成筆刷遮罩（m.auto='color'，m.cr={cols:[[L,a,b]],amt}），所以之後一樣可以用筆刷補、擦、反轉、調滑桿。 */
(function(){
  const LIN=c=>{c/=255;return c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4);},f=t=>t>.008856?Math.cbrt(t):7.787*t+16/116;
  const LT=new Float32Array(256);for(let i=0;i<256;i++)LT[i]=LIN(i);
  function lab(r,g,b){r=LT[r];g=LT[g];b=LT[b];const x=f((.4124*r+.3576*g+.1805*b)/.95047),y=f(.2126*r+.7152*g+.0722*b),z=f((.0193*r+.1192*g+.9505*b)/1.08883);return[116*y-16,500*(x-y),200*(y-z)];}
  let SRC=null,SRCK='';
  function srcOf(p){const k=p.id+'|'+JSON.stringify([p.s.asp,p.s.far,p.s.rot,p.s.flip,p.s.str,p.s.zoom,p.s.cx,p.s.cy,p.s.pv,p.s.ph]);if(SRC&&SRCK===k)return SRC;const g=geom(p,p.s,1600);const c=document.createElement('canvas');c.width=g.width;c.height=g.height;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(g,0,0);SRC={c,d:x.getImageData(0,0,c.width,c.height).data};SRCK=k;return SRC;}
  function colAt(p,fx,fy){const S=srcOf(p),W=S.c.width,H=S.c.height,cx=Math.round(fx*(W-1)),cy=Math.round(fy*(H-1));let r=0,g=0,b=0,n=0;for(let y=cy-2;y<=cy+2;y++)for(let x=cx-2;x<=cx+2;x++){if(x<0||y<0||x>=W||y>=H)continue;const i=(y*W+x)*4;r+=S.d[i];g+=S.d[i+1];b+=S.d[i+2];n++;}return lab(r/n|0,g/n|0,b/n|0);}
  function maskData(p,cr){const S=srcOf(p),W=S.c.width,H=S.c.height,k=512/Math.max(W,H),w=Math.max(8,Math.round(W*k)),h=Math.max(8,Math.round(H*k));
    const big=document.createElement('canvas');big.width=W;big.height=H;const bx=big.getContext('2d'),id=bx.createImageData(W,H),D=id.data;const T=6+(cr.amt||30)*.55,T0=T*.45;
    const cache=new Map();for(let i=0;i<D.length;i+=4){const key=(S.d[i]>>2)<<12|(S.d[i+1]>>2)<<6|(S.d[i+2]>>2);let v=cache.get(key);
      if(v===undefined){const q=lab(S.d[i],S.d[i+1],S.d[i+2]);let best=1e9;for(const c of cr.cols){const dl=(q[0]-c[0])*.5,da=q[1]-c[1],db=q[2]-c[2];const d=Math.sqrt(dl*dl+da*da+db*db);if(d<best)best=d;}
        const t=Math.max(0,Math.min(1,(T-best)/(T-T0)));v=Math.round(t*t*(3-2*t)*255);cache.set(key,v);}D[i]=D[i+1]=D[i+2]=255;D[i+3]=v;}
    bx.putImageData(id,0,0);const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.imageSmoothingQuality='high';x.filter='blur(0.6px)';x.drawImage(big,0,0,w,h);return c.toDataURL('image/png');}
  function addColor(fx,fy,o){o=o||{};const p=need();const col=colAt(p,fx,fy);let mk=p.s.mk||[];let m=o.extend&&L.mkSel!=null&&mk[L.mkSel]&&mk[L.mkSel].cr?mk[L.mkSel]:null;
    if(m){m.cr={...m.cr,cols:[...m.cr.cols,col].slice(-5)};}else{runCmd('mask.add',{type:'brush'});mk=p.s.mk;m=mk[mk.length-1];m.auto='color';m.cr={cols:[col],amt:o.amount!=null?+o.amount:30};m.name='顏色範圍 '+mk.filter(q=>q.auto==='color').length;
      if(o.invert)m.inv=true;const a={};for(const key of lrMkKeys)if(o[key]!=null)a[key]=+o[key];m.a=a;}
    m.data=maskData(p,m.cr);return{name:m.name,colors:m.cr.cols.length,amount:m.cr.amt};}
  function setAmt(v){const p=need(),m=(p.s.mk||[])[L.mkSel];if(!m||!m.cr)throw new Error('先選一個顏色範圍遮罩');m.cr={...m.cr,amt:Math.max(1,Math.min(100,+v||30))};m.data=maskData(p,m.cr);return m.cr.amt;}
  reg('mask.colorRange','顏色範圍遮罩：照片上跟某個顏色接近的地方（例如只調藍天、只調衣服、只調綠葉）','x, y（照片上的位置 0-1）, extend（true＝加到目前選的顏色範圍遮罩）, amount（範圍 1-100，預設 30）, invert, exp, con, hi, sh, temp, tint, sat, clar',a=>{
    if(a.amount!=null&&a.x==null)return setAmt(a.amount);return addColor(+a.x,+a.y,a);});
  // 在照片上點
  let picking=false,ext=false;const v=$('#view');
  addEventListener('pointerdown',e=>{if(!picking||!cur())return;const vr=v.getBoundingClientRect();if(e.clientX<vr.left||e.clientX>vr.right||e.clientY<vr.top||e.clientY>vr.bottom||(e.target.closest&&e.target.closest('button,input,select,#mkBox,.panel')))return;e.preventDefault();e.stopImmediatePropagation();const[fx,fy]=viewXY(e);
    try{const r=addColor(fx,fy,{extend:ext||e.shiftKey});commit();window.__lr.buildMk();render();toast(r.colors>1?'已加入第 '+r.colors+' 個顏色':'已選出跟這個顏色接近的地方，用下面的滑桿調。Shift 點照片＝再加一個顏色');}catch(er){toast(er.message);}
    if(!e.shiftKey){picking=false;ext=false;v.classList.remove('picking');}},true);
  addEventListener('keydown',e=>{if(picking&&e.key==='Escape'){picking=false;v.classList.remove('picking');}});
  function start(extend){if(!cur())return toast('請先加入照片');picking=true;ext=!!extend;v.classList.add('picking');toast(extend?'點照片上要再加進來的顏色':'點照片上想調的顏色（例如藍天、衣服、草地）；按住 Shift 可以連續點好幾個顏色');}
  window.lrColorRange={start,addColor,setAmt};
  const addRow=()=>{const box=document.getElementById('mkBox');if(!box)return;const row=box.querySelector('.mkAuto');if(row&&!row.querySelector('[data-auto=color]')){const b=document.createElement('button');b.textContent='＋ 顏色範圍';b.dataset.auto='color';b.title='點照片上一個顏色，跟它接近的地方都選進來（只調藍天、衣服、葉子）';b.onclick=()=>start(false);row.append(b);}
    const p=cur(),m=p&&p.s.mk&&p.s.mk[L.mkSel];const old=box.querySelector('.crRow');if(!m||!m.cr){if(old)old.remove();return;}if(old&&old.dataset.k===String(L.mkSel))return;if(old)old.remove();
    const r=document.createElement('div');r.className='crRow';r.dataset.k=String(L.mkSel);r.style.cssText='display:flex;align-items:center;gap:6px;margin:6px 0;flex-wrap:wrap';const lb=document.createElement('span');lb.textContent='顏色範圍寬窄';lb.style.fontSize='12px';
    const s=document.createElement('input');s.type='range';s.min=1;s.max=100;s.value=m.cr.amt;s.style.flex='1';let tm=0;s.oninput=()=>{clearTimeout(tm);tm=setTimeout(()=>{try{setAmt(+s.value);render();}catch(e){}},80);};s.onchange=()=>{try{setAmt(+s.value);commit();render();}catch(e){}};
    const add=document.createElement('button');add.textContent='＋ 再挑一個顏色';add.onclick=()=>start(true);
    const sw=document.createElement('span');sw.style.cssText='display:flex;gap:3px';m.cr.cols.forEach(c=>{const d=document.createElement('span');const y=(c[0]+16)/116,X=.95047*Math.pow(y+c[1]/500,3),Y=Math.pow(y,3),Z=1.08883*Math.pow(y-c[2]/200,3);const g=u=>Math.round(255*Math.max(0,Math.min(1,u<=.0031308?u*12.92:1.055*Math.pow(u,1/2.4)-.055)));
      d.style.cssText=`width:14px;height:14px;border-radius:4px;border:1px solid #fff4;background:rgb(${g(3.2406*X-1.5372*Y-.4986*Z)},${g(-.9689*X+1.8758*Y+.0415*Z)},${g(.0557*X-.204*Y+1.057*Z)})`;sw.append(d);});
    r.append(lb,sw,s,add);const anchor=box.querySelector('.mkAuto');(anchor||box.firstChild).after(r);};
  const st=()=>{const box=document.getElementById('mkBox');if(!box)return setTimeout(st,300);new MutationObserver(()=>setTimeout(addRow)).observe(box,{childList:true,subtree:false});addRow();};st();
  const _bm=window.__lr&&window.__lr.buildMk;if(_bm)window.__lr.buildMk=function(){const r=_bm.apply(this,arguments);setTimeout(addRow);return r;};
})();
/* v178 顏色標籤、關鍵字、匯出帶拍攝資訊（攝影師整理照片的習慣）：
   - 標籤：6 紅、7 黃、8 綠、9 藍（再按一次拿掉），紫色用指令／選單；關鍵字：逗號分隔。存在 localStorage `raby-lr-meta`（「檔名|大小」為鍵，跟旗標星等一樣，不放進調整，所以同步、複製調色不會帶到）。
   - 底片條上方：顏色篩選＋找關鍵字（跟旗標篩選一起作用，格狀檢視也照用 lrVisible）；縮圖下緣有顏色條。
   - 匯出 JPG：抄原檔的 Exif（相機、鏡頭、光圈快門、拍攝時間），方向改成 1（畫面已經轉正），再加 XMP（星等、標籤、關鍵字，不要的照片星等 -1），Lightroom、Bridge、相簿 App 看得到。 */
(function(){
  const KEY='raby-lr-meta';let M={};try{M=JSON.parse(localStorage.getItem(KEY)||'{}');}catch(e){}
  const idOf=p=>p.name+'|'+(p.file&&p.file.size||'');const get=p=>M[idOf(p)]||{};
  const put=(p,o)=>{const k=idOf(p),v={...(M[k]||{}),...o};if(!v.c)delete v.c;if(!v.k||!v.k.length)delete v.k;if(Object.keys(v).length)M[k]=v;else delete M[k];};
  const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(M));}catch(e){toast('瀏覽器存不下了，關鍵字可能沒存到');}};
  const LAB=[['red','紅','#e5484d','6','Red'],['yellow','黃','#f5c518','7','Yellow'],['green','綠','#30a46c','8','Green'],['blue','藍','#3e7bfa','9','Blue'],['purple','紫','#8e4ec6','','Purple']];
  const labOf=c=>LAB.find(x=>x[0]===c);
  L.lab=L.lab||'';L.kw=L.kw||'';
  const match=p=>{const m=get(p);if(L.lab==='none'&&m.c)return false;if(L.lab&&L.lab!=='none'&&m.c!==L.lab)return false;if(L.kw){const q=L.kw.trim().toLowerCase();if(q&&!(m.k||[]).some(k=>k.toLowerCase().includes(q))&&!p.name.toLowerCase().includes(q))return false;}return true;};
  const _v=window.lrVisible||(()=>L.photos);window.lrVisible=()=>_v().filter(match);
  function targets(){return L.sel&&L.sel.size>1?L.photos.filter(p=>L.sel.has(p.id)):L.photos.filter(p=>p.id===L.cur);}
  function setLabel(list,c,toggle){const all=toggle&&list.every(p=>get(p).c===c);list.forEach(p=>put(p,{c:all?undefined:c||undefined}));save();buildStrip();return all?null:c;}
  const norm=s=>String(s).split(/[,，、;；\n]+/).map(x=>x.trim()).filter(Boolean).map(x=>x.slice(0,40));
  function setKw(list,o){list.forEach(p=>{let k=[...(get(p).k||[])];if(o.set)k=norm(o.set);if(o.add)norm(o.add).forEach(x=>{if(!k.includes(x))k.push(x);});if(o.remove){const r=norm(o.remove);k=k.filter(x=>!r.includes(x));}put(p,{k:k.slice(0,50)});});save();buildStrip();}
  window.lrMeta={get,setLabel,setKw,idOf,put:(p,o)=>{put(p,o);save();}};
  /* 篩選列 */
  const row=el('div');row.id='lrMetaRow';row.style.cssText='display:flex;flex-wrap:wrap;gap:4px;margin:4px 8px 0;align-items:center;min-width:0';
  const ls=el('select');ls.id='lrLab';ls.title='只看某個顏色標籤';ls.style.cssText='font-size:12px;flex:1 1 100%;min-width:0';ls.append(new Option('所有顏色',''));LAB.forEach(x=>ls.append(new Option('● '+x[1]+(x[3]?'（'+x[3]+'）':''),x[0])));ls.append(new Option('沒有標籤','none'));ls.value=L.lab;
  const kw=el('input');kw.id='lrKw';kw.type='search';kw.placeholder='找關鍵字、檔名';kw.style.cssText='font-size:12px;flex:1;min-width:0';kw.value=L.kw;
  const kb=el('button','','關鍵字…');kb.title='幫選取的照片加關鍵字（多張一起加）';kb.style.cssText='font-size:12px;flex:0 0 auto';
  const after=()=>{buildStrip();const v=lrVisible();if(v.length&&!v.some(p=>p.id===L.cur)){L.cur=v[0].id;syncUI();render();}};
  ls.onchange=()=>{L.lab=ls.value;ls.blur();after();};let kt=0;kw.oninput=()=>{clearTimeout(kt);kt=setTimeout(()=>{L.kw=kw.value;after();},200);};kw.onkeydown=e=>{e.stopPropagation();if(e.key==='Enter'||e.key==='Escape')kw.blur();};
  kb.onclick=async()=>{const t=targets();if(!t.length)return toast('先選照片');const cur=t.length===1?(get(t[0]).k||[]).join(', '):'';
    const v=await rabyAsk(t.length===1?'這張照片的關鍵字（逗號分隔，例如：婚禮, 新娘, 戶外）':'要加給這 '+t.length+' 張的關鍵字（逗號分隔；前面加 - ＝拿掉，例如：-草稿）',cur);if(v==null)return;
    if(t.length===1)setKw(t,{set:v});else{const ws=norm(v),add=ws.filter(x=>x[0]!=='-'),rm=ws.filter(x=>x[0]==='-').map(x=>x.slice(1));setKw(t,{add:add.join(','),remove:rm.join(',')});}toast('已更新關鍵字');};
  row.append(ls,kw,kb);const fs=$('#lrFilter');if(fs&&fs.parentNode)fs.after(row);else{const w=$('#stripWrap');if(w)w.insertBefore(row,$('#strip'));}
  const _bs=buildStrip;buildStrip=function(){_bs.apply(this,arguments);let n=0,any=L.lab||L.kw;document.querySelectorAll('#strip .th').forEach(d=>{const p=L.photos.find(q=>q.id===+d.dataset.id);if(!p)return;const m=get(p);
      if(any&&!match(p)){d.style.display='none';return;}if(d.style.display!=='none')n++;
      if(m.c){const lb=labOf(m.c);const b=el('span','lab');b.style.cssText=`position:absolute;left:0;right:0;bottom:0;height:4px;background:${lb?lb[2]:'#888'}`;d.append(b);}
      if(m.k&&m.k.length)d.title=(d.title?d.title+'\n':'')+'關鍵字：'+m.k.join('、');});
    if(any&&L.photos.length){const c=$('#count');if(c&&!/篩出/.test(c.textContent))c.textContent+=`（篩出 ${n} 張）`;}};
  addEventListener('keydown',e=>{const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox')return;if(document.querySelector('dialog[open]')||L.cropMode||L.pick)return;if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
    const k=e.key;const lb=LAB.find(x=>x[3]===k);if(!lb||!L.photos.length)return;e.preventDefault();e.stopImmediatePropagation();const t=window.__lrSurvey?L.photos.filter(p=>p.id===L.cur):targets();const r=setLabel(t,lb[0],true);toast(r?'標成'+lb[1]+'色':'已拿掉'+lb[1]+'色標籤');},true);
  reg('photo.label','顏色標籤','ids（不給＝選取的或目前這張）, color（red、yellow、green、blue、purple、none）',a=>{const list=Array.isArray(a.ids)?L.photos.filter(p=>a.ids.includes(p.id)):targets();if(!list.length)throw new Error('沒有照片');const c=a.color==='none'||!a.color?'':String(a.color);if(c&&!labOf(c))throw new Error('顏色只能是 red、yellow、green、blue、purple、none');setLabel(list,c,false);return list.length;});
  reg('photo.keywords','照片關鍵字','ids, set（整個換掉）, add, remove（逗號分隔或陣列）',a=>{const list=Array.isArray(a.ids)?L.photos.filter(p=>a.ids.includes(p.id)):targets();if(!list.length)throw new Error('沒有照片');const j=v=>Array.isArray(v)?v.join(','):v;setKw(list,{set:a.set!=null?j(a.set):null,add:a.add!=null?j(a.add):null,remove:a.remove!=null?j(a.remove):null});return list.map(p=>({id:p.id,keywords:get(p).k||[]}));});
  reg('photo.find','用顏色標籤、關鍵字篩選','label（顏色、none、空白＝全部）, keyword（空白＝全部）',a=>{if(a.label!=null){L.lab=String(a.label||'');ls.value=L.lab;}if(a.keyword!=null){L.kw=String(a.keyword||'');kw.value=L.kw;}after();return lrVisible().map(p=>p.id);});
  /* 匯出 JPG 帶拍攝資訊和 XMP */
  let ON=true;try{ON=localStorage.getItem('raby_lr_meta_exp')!=='0';}catch(e){}
  const u8=s=>new TextEncoder().encode(s),esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  function exifSeg(buf){const d=new Uint8Array(buf);if(d[0]!==0xFF||d[1]!==0xD8)return null;let i=2;while(i+4<d.length&&d[i]===0xFF){const mk=d[i+1],len=d[i+2]<<8|d[i+3];if(mk===0xDA||mk===0xD9)break;
      if(mk===0xE1&&d[i+4]===0x45&&d[i+5]===0x78&&d[i+6]===0x69&&d[i+7]===0x66&&d[i+8]===0&&d[i+9]===0){const seg=d.slice(i,i+2+len),t=10,le=seg[t]===0x49,r16=o=>le?seg[t+o]|seg[t+o+1]<<8:seg[t+o]<<8|seg[t+o+1],r32=o=>le?(seg[t+o]|seg[t+o+1]<<8|seg[t+o+2]<<16|seg[t+o+3]<<24)>>>0:((seg[t+o]<<24)|seg[t+o+1]<<16|seg[t+o+2]<<8|seg[t+o+3])>>>0;
        try{const ifd=r32(4),n=r16(ifd);for(let k=0;k<n;k++){const e=ifd+2+k*12;if(r16(e)===0x0112){const o=t+e+8;if(le){seg[o]=1;seg[o+1]=0;}else{seg[o]=0;seg[o+1]=1;}}}}catch(er){}return seg;}
      i+=2+len;}return null;}
  function xmpSeg(p){const m=get(p),r=p.rt||{},rating=r.f===-1?-1:(r.st||0),lb=m.c&&labOf(m.c),X=(window.lrMetaExtra&&lrMetaExtra(p))||{};if(!rating&&!lb&&!(m.k&&m.k.length)&&!X.title&&!X.desc&&!X.creator&&!X.rights)return null;
    const alt=(t,v)=>v?`<dc:${t}><rdf:Alt><rdf:li xml:lang="x-default">${esc(v)}</rdf:li></rdf:Alt></dc:${t}>`:'';
    const xml=`<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmpRights="http://ns.adobe.com/xap/1.0/rights/"${rating?` xmp:Rating="${rating}"`:''}${lb?` xmp:Label="${lb[4]}"`:''}${X.rights?' xmpRights:Marked="True"':''}${X.url?` xmpRights:WebStatement="${esc(X.url)}"`:''}>${m.k&&m.k.length?`<dc:subject><rdf:Bag>${m.k.map(k=>`<rdf:li>${esc(k)}</rdf:li>`).join('')}</rdf:Bag></dc:subject>`:''}${alt('title',X.title)}${alt('description',X.desc)}${X.creator?`<dc:creator><rdf:Seq><rdf:li>${esc(X.creator)}</rdf:li></rdf:Seq></dc:creator>`:''}${alt('rights',X.rights)}</rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;
    const hd=u8('http://ns.adobe.com/xap/1.0/\0'),body=u8(xml),len=2+hd.length+body.length;if(len>65535)return null;const s=new Uint8Array(2+len);s[0]=0xFF;s[1]=0xE1;s[2]=len>>8;s[3]=len&255;s.set(hd,4);s.set(body,4+hd.length);return s;}
  async function inject(blob,p){const d=new Uint8Array(await blob.arrayBuffer());if(d[0]!==0xFF||d[1]!==0xD8)return blob;let ex=null;try{if(p.file&&/jpe?g$/i.test(p.file.type||p.file.name||''))ex=exifSeg(await p.file.slice(0,262144).arrayBuffer());else if(p.file&&window.rabyRaw&&rabyRaw.is(p.file)&&p.exif)ex=rabyRaw.exifSeg(p.exif);}catch(e){}const xm=xmpSeg(p);if(!ex&&!xm)return blob;
    let at=2;if(d[2]===0xFF&&d[3]===0xE0)at=4+(d[4]<<8|d[5]);const parts=[d.subarray(0,at)];if(ex)parts.push(ex);if(xm)parts.push(xm);parts.push(d.subarray(at));return new Blob(parts,{type:'image/jpeg'});}
  window.lrMetaInject=inject;
  const _rb=renderBlob;renderBlob=async function(p){const r=await _rb.apply(this,arguments);if(ON&&r&&r.blob&&r.blob.type==='image/jpeg'){try{r.blob=await inject(r.blob,p);}catch(e){}}return r;};
  const fmt=$('#expFmt');if(fmt&&fmt.parentNode){const lab=el('label');lab.style.cssText='display:flex;gap:6px;align-items:center;font-size:12px;margin:4px 0';lab.title='JPG 會帶原本的相機、鏡頭、光圈快門、拍攝時間，加上星等、顏色標籤、關鍵字（Lightroom、相簿 App 看得到）';
    const c=el('input');c.type='checkbox';c.id='expMeta';c.checked=ON;c.onchange=()=>{ON=c.checked;try{localStorage.setItem('raby_lr_meta_exp',ON?'1':'0');}catch(e){}c.blur();};lab.append(c,document.createTextNode('帶拍攝資訊、星等、關鍵字'));const host=fmt.closest('.row,.srow,div')||fmt.parentNode;host.after(lab);}
  reg('export.metadata','匯出 JPG 時要不要帶拍攝資訊（Exif）、星等、顏色標籤、關鍵字（XMP）','on',a=>{ON=a.on!=null?!!a.on:!ON;try{localStorage.setItem('raby_lr_meta_exp',ON?'1':'0');}catch(e){}const c=$('#expMeta');if(c)c.checked=ON;return ON;});
})();
/* v184 參數曲線（像 Lightroom 曲線的「區域」：亮部、亮色調、暗色調、陰影四個滑桿＋三個分界）：
   `s.pcv={hi,li,da,sh（-100～100）,s1,s2,s3（分界 0-255，預設 64／128／192）}`。每一區中間放一個控制點，往上下移（最多約 ±區域寬的 45%），
   用跟點曲線一樣的單調三次內插（curveLut）做成表，再接上原本的「全部」點曲線（先參數、後點曲線，跟 Lightroom 一樣），
   合成後取 33 個點當成 rgb 曲線交給著色器（`lrEffCv(s)`，第 94 行用它）；紅綠藍各自的點曲線照舊。 */
(function(){
  const DEF={hi:0,li:0,da:0,sh:0,s1:64,s2:128,s3:192};const active=p=>p&&(p.hi||p.li||p.da||p.sh);
  function paramPts(p){p={...DEF,...p};const s1=clamp(p.s1,10,p.s2-10),s2=clamp(p.s2,s1+10,p.s3-10),s3=clamp(p.s3,s2+10,245),edges=[0,s1,s2,s3,255],amt=[p.sh,p.da,p.li,p.hi];
    const pts=[[0,0]];for(let i=0;i<4;i++){const c=(edges[i]+edges[i+1])/2,w=edges[i+1]-edges[i];pts.push([c,c+clamp(amt[i],-100,100)/100*w*.45]);}pts.push([255,255]);
    for(let i=1;i<pts.length;i++)pts[i][1]=Math.max(pts[i][1],pts[i-1][1]+.5);for(let i=pts.length-2;i>=0;i--)pts[i][1]=Math.min(pts[i][1],pts[i+1][1]-.5);pts[0][1]=0;pts[pts.length-1][1]=255;return pts;}
  function paramLut(p){return curveLut(paramPts(p));}
  window.lrEffCv=function(s){if(!active(s.pcv))return s.cv;const P=paramLut(s.pcv),R=curveLut(s.cv&&s.cv.rgb),pts=[];for(let x=0;x<=256;x+=8){const xx=Math.min(255,x),v=P[xx],i=Math.floor(v),f=v-i;pts.push([xx,+(R[i]+(R[Math.min(255,i+1)]-R[i])*f).toFixed(2)]);}return{...(s.cv||{}),rgb:pts};};
  window.lrParamLut=paramLut;
  reg('develop.paramCurve','參數曲線：用亮部、亮色調、暗色調、陰影四個區域調曲線（不用拉點）','highlights, lights, darks, shadows（-100～100）, split1, split2, split3（分界 0-255，預設 64、128、192）, reset（true）',a=>{const s=need().s;if(a.reset){delete s.pcv;return;}
    const p={...DEF,...(s.pcv||{})};const M={highlights:'hi',lights:'li',darks:'da',shadows:'sh',split1:'s1',split2:'s2',split3:'s3'};for(const k in M)if(a[k]!=null){const v=+a[k];if(!isFinite(v))throw new Error(k+' 要是數字');p[M[k]]=k.startsWith('split')?clamp(Math.round(v),10,245):clamp(Math.round(v),-100,100);}
    if(!(p.s1<p.s2&&p.s2<p.s3))throw new Error('分界要由小到大');s.pcv=active(p)||p.s1!==64||p.s2!==128||p.s3!==192?p:undefined;if(!s.pcv)delete s.pcv;});
  /* 介面：曲線編輯器下面加一組滑桿；畫曲線時多畫一條虛線＝合起來的實際效果 */
  const ROWS=[['hi','亮部'],['li','亮色調'],['da','暗色調'],['sh','陰影']];let live=null;
  const _cu=curveUI;curveUI=function(){return addBox(_cu.apply(this,arguments));};function addBox(w){if(!w||w.querySelector('.pcvBox'))return w;const box=el('div','pcvBox');box.style.cssText='margin-top:8px';box.append(el('div','cvLab','區域（參數曲線）'));const rs={};
    ROWS.forEach(([k,t])=>{const r=el('input');r.type='range';r.min=-100;r.max=100;r.step=1;r.dataset.k=k;const v=el('span','pcvV','0');v.style.cssText='width:34px;text-align:right;font-variant-numeric:tabular-nums';
      r.oninput=()=>{const p=cur();if(!p)return;p.s.pcv={...DEF,...(p.s.pcv||{}),[k]:+r.value};v.textContent=r.value;render();drawCurve();};r.onchange=()=>{const p=cur();if(p&&!active(p.s.pcv)&&p.s.pcv&&p.s.pcv.s1===64&&p.s.pcv.s2===128&&p.s.pcv.s3===192)delete p.s.pcv;commit();r.blur();};
      r.ondblclick=()=>{r.value=0;r.oninput();r.onchange();};const row=el('div','pcvRow');row.style.cssText='display:grid;grid-template-columns:56px 1fr 34px;gap:6px;align-items:center;font-size:12px;margin:2px 0';row.append(el('span','',t),r,v);box.append(row);rs[k]=[r,v];});
    const sp=el('div','pcvSp');sp.style.cssText='display:grid;grid-template-columns:56px 1fr 1fr 1fr;gap:4px;align-items:center;font-size:12px;margin-top:4px';sp.append(el('span','','分界'));
    ['s1','s2','s3'].forEach(k=>{const r=el('input');r.type='range';r.style.minWidth='0';r.style.width='100%';r.min=10;r.max=245;r.step=1;r.title='拖動改變區域的範圍（點兩下還原）';r.oninput=()=>{const p=cur();if(!p)return;const q={...DEF,...(p.s.pcv||{})};q[k]=+r.value;if(!(q.s1<q.s2&&q.s2<q.s3)){r.value=(p.s.pcv||DEF)[k];return;}p.s.pcv=q;render();drawCurve();};
      r.onchange=()=>{commit();r.blur();};r.ondblclick=()=>{r.value=DEF[k];r.oninput();r.onchange();};sp.append(r);rs[k]=[r];});
    const h=el('p','hint','先調區域再調上面的點曲線（兩個會疊在一起，虛線＝合起來的樣子）。點兩下滑桿＝歸零。');box.append(sp,h);w.append(box);live=rs;sync();return w;}
  document.querySelectorAll('.curve').forEach(addBox);
  function sync(){if(!live)return;const p=cur(),q={...DEF,...((p&&p.s.pcv)||{})};for(const k in live){const [r,v]=live[k];if(document.activeElement===r)continue;r.value=q[k];if(v)v.textContent=q[k];}try{drawCurve();}catch(e){}}
  const _su=syncUI;syncUI=function(){const r=_su.apply(this,arguments);sync();return r;};
  const _dc=drawCurve;drawCurve=function(){const r=_dc.apply(this,arguments);const cv=$('#cvCanvas'),p=cur();if(!cv||!p||!active(p.s.pcv)||cvCh!=='rgb')return r;const x=cv.getContext('2d'),W=cv.width,e=lrEffCv(p.s).rgb,l=curveLut(e);
    x.save();x.strokeStyle='#ffd166';x.lineWidth=3;x.setLineDash([10,7]);x.beginPath();for(let i=0;i<256;i++){const px=i/255*W,py=W-l[i]/255*W;i?x.lineTo(px,py):x.moveTo(px,py);}x.stroke();
    const q={...DEF,...p.s.pcv};x.setLineDash([4,6]);x.strokeStyle='#ffffff40';x.lineWidth=2;[q.s1,q.s2,q.s3].forEach(s=>{const px=s/255*W;x.beginPath();x.moveTo(px,0);x.lineTo(px,W);x.stroke();});x.restore();return r;};
})();
/* v189 印樣（像相片軟體列印模組的「聯絡表／索引印樣」，做法自己寫）：把照片照各自的調整排成一頁一頁的格子，匯出多頁 PDF（給客戶挑片、印出來對稿）或每頁一張 JPG。
   每格用 GX 畫成格子大小（不是縮圖放大），下面可加檔名、星等、旗標。PDF 是自己寫的（每頁一張 JPG，DCTDecode），紙張大小照毫米。 */
(function(){
  const PAPER={a4:[210,297],a3:[297,420],letter:[215.9,279.4]};
  const KEY='raby_lr_sheet';const D={paper:'a4',orient:'p',cols:4,rows:5,margin:10,gap:4,dpi:200,name:true,stars:true,title:'',bg:'#ffffff',fmt:'pdf',which:'auto'};
  const cfg=()=>{try{return Object.assign({},D,JSON.parse(localStorage.getItem(KEY)||'{}'));}catch(e){return Object.assign({},D);}};
  const save=o=>{try{localStorage.setItem(KEY,JSON.stringify(o));}catch(e){}};
  const rt=p=>p.rt||{f:0,st:0};
  function listOf(w,ids){if(Array.isArray(ids))return L.photos.filter(p=>ids.includes(p.id));const vis=window.lrVisible?lrVisible():L.photos;const sel=vis.filter(p=>L.sel.has(p.id));
    if(w==='sel')return sel;if(w==='all')return vis;return sel.length>1?sel:vis;}
  async function cellImg(p,side){if(window.brushPreload)await brushPreload(p.s);await lrBm.ensure(p,side);if(!GX)GX=makeGL(document.createElement('canvas'));const src=geom(p,p.s,side);GX.upload(src);GX.draw(p.s,false);
    const c=document.createElement('canvas');c.width=src.width;c.height=src.height;c.getContext('2d').drawImage(GX.canvas,0,0,c.width,c.height);return c;}
  async function pages(list,o,onP){const [pw0,ph0]=PAPER[o.paper]||PAPER.a4,land=o.orient==='l',pw=land?ph0:pw0,ph=land?pw0:ph0,k=o.dpi/25.4;
    const W=Math.round(pw*k),H=Math.round(ph*k),m=o.margin*k,g=o.gap*k,cols=Math.max(1,Math.min(12,o.cols|0)),rows=Math.max(1,Math.min(15,o.rows|0)),per=cols*rows;
    const th=o.title?Math.round(7*k):0,cw=(W-2*m-(cols-1)*g)/cols,ch=(H-2*m-th-(rows-1)*g)/rows,lab=(o.name||o.stars)?Math.max(10,Math.min(cw*.09,3.4*k)):0,fs=lab*.78;
    const out=[];const n=Math.ceil(list.length/per);
    for(let pi=0;pi<n;pi++){const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');x.fillStyle=o.bg;x.fillRect(0,0,W,H);
      const dark=/^#(?:[0-3])/i.test(o.bg),tx=dark?'#e8e8e8':'#222',mt=dark?'#aaa':'#777';
      if(th){x.fillStyle=tx;x.font=`600 ${Math.round(4.2*k)}px system-ui,sans-serif`;x.textBaseline='middle';x.fillText(o.title,m,m+th*.42);x.fillStyle=mt;x.font=`${Math.round(2.6*k)}px system-ui,sans-serif`;x.textAlign='right';x.fillText(`${pi+1} / ${n}`,W-m,m+th*.42);x.textAlign='left';}
      for(let i=0;i<per;i++){const p=list[pi*per+i];if(!p)break;const cx=m+(i%cols)*(cw+g),cy=m+th+Math.floor(i/cols)*(ch+g),bw=cw,bh=ch-lab;
        if(onP)onP(pi*per+i,list.length);const im=await cellImg(p,Math.ceil(Math.max(bw,bh)));const s=Math.min(bw/im.width,bh/im.height),dw=im.width*s,dh=im.height*s;
        x.drawImage(im,cx+(bw-dw)/2,cy+(bh-dh)/2,dw,dh);
        if(lab){x.textBaseline='middle';x.font=`${Math.round(fs)}px system-ui,sans-serif`;const yy=cy+(bh+dh)/2+lab*.55;const r=rt(p);let st='';
          if(o.stars){st=(r.st?'★'.repeat(r.st):'')+(r.f===1?' ⚑':r.f===-1?' ✕':'');}
          const sw=st?x.measureText(st).width+fs*.4:0;if(o.name){x.fillStyle=tx;let nm=p.name||'';while(nm.length>3&&x.measureText(nm).width>bw-sw)nm=nm.slice(0,-2)+'…';x.fillText(nm,cx,yy);}
          if(st){x.fillStyle=r.f===-1?'#d33':'#e0a400';x.textAlign='right';x.fillText(st,cx+bw,yy);x.textAlign='left';}}}
      out.push({c,mmW:pw,mmH:ph});await new Promise(r=>setTimeout(r,0));}
    return out;}
  async function pdfOf(pgs){const enc=new TextEncoder(),parts=[enc.encode('%PDF-1.4\n%\u00e2\u00e3\n')],xref=[];let off=parts[0].length;const objs=[];
    const kids=pgs.map((_,i)=>`${3+i*3} 0 R`).join(' ');objs.push(enc.encode('<< /Type /Catalog /Pages 2 0 R >>'),enc.encode(`<< /Type /Pages /Kids [${kids}] /Count ${pgs.length} >>`));
    for(let i=0;i<pgs.length;i++){const P=pgs[i],w=P.mmW/25.4*72,h=P.mmH/25.4*72,f=n=>(+n.toFixed(2)).toString();
      const jb=new Uint8Array(await (await new Promise(r=>P.c.toBlob(r,'image/jpeg',.9))).arrayBuffer()),cs=enc.encode(`q ${f(w)} 0 0 ${f(h)} 0 0 cm /I0 Do Q`),n=3+i*3;
      objs.push(enc.encode(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(w)} ${f(h)}] /Resources << /XObject << /I0 ${n+2} 0 R >> >> /Contents ${n+1} 0 R >>`),
        [enc.encode(`<< /Length ${cs.length} >>\nstream\n`),cs,enc.encode('\nendstream')],
        [enc.encode(`<< /Type /XObject /Subtype /Image /Width ${P.c.width} /Height ${P.c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jb.length} >>\nstream\n`),jb,enc.encode('\nendstream')]);}
    objs.forEach((o,i)=>{xref.push(off);const hd=enc.encode(`${i+1} 0 obj\n`),tl=enc.encode('\nendobj\n'),b=Array.isArray(o)?o:[o];parts.push(hd,...b,tl);off+=hd.length+b.reduce((a,x)=>a+x.length,0)+tl.length;});
    parts.push(enc.encode(`xref\n0 ${objs.length+1}\n0000000000 65535 f \n`+xref.map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size ${objs.length+1} /Root 1 0 R /Info << /Producer (raby studio) >> >>\nstartxref\n${off}\n%%EOF\n`));
    return new Blob(parts,{type:'application/pdf'});}
  async function make(a){const o=Object.assign(cfg(),a||{});const list=listOf(o.which,a&&a.ids);if(!list.length)throw new Error('沒有照片可以排（篩選條件下是空的）');
    const pgs=await pages(list,o,a&&a.onProgress);const base=(o.title||'印樣').replace(/[\\/:*?"<>|]/g,'_');let blob,name;
    if(o.fmt==='jpg'){if(pgs.length===1){blob=await new Promise(r=>pgs[0].c.toBlob(r,'image/jpeg',.92));name=base+'.jpg';}
      else{const fs=[];for(let i=0;i<pgs.length;i++)fs.push({name:`${base}-${i+1}.jpg`,blob:await new Promise(r=>pgs[i].c.toBlob(r,'image/jpeg',.92))});blob=await rabyZip(fs);name=base+'.zip';}}
    else{blob=await pdfOf(pgs);name=base+'.pdf';}
    if(!(a&&a.noDownload))download(blob,name);return{pages:pgs.length,photos:list.length,bytes:blob.size,name,blob:a&&a.noDownload?blob:undefined};}
  function ui(){const o=cfg();const dl=document.createElement('dialog');dl.className='shDlg';dl.style.cssText='background:var(--panel,#222);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:14px;padding:16px;min-width:330px';
    const sel=(k,opts)=>`<select data-k="${k}">${opts.map(([v,t])=>`<option value="${v}"${String(o[k])===String(v)?' selected':''}>${t}</option>`).join('')}</select>`;
    const num=(k,mn,mx)=>`<input type="number" data-k="${k}" min="${mn}" max="${mx}" value="${o[k]}" style="width:60px">`;
    const vis=window.lrVisible?lrVisible():L.photos,ns=vis.filter(p=>L.sel.has(p.id)).length;
    dl.innerHTML=`<h3 style="margin:0 0 10px">印樣（多張照片排在一頁）</h3><div style="display:grid;grid-template-columns:auto 1fr;gap:8px 10px;align-items:center">
      <span>照片</span>${sel('which',[['auto',ns>1?`選取的 ${ns} 張`:`目前看得到的 ${vis.length} 張`],['all',`目前看得到的 ${vis.length} 張`],['sel',`選取的 ${ns} 張`]])}
      <span>紙張</span><span>${sel('paper',[['a4','A4'],['a3','A3'],['letter','Letter']])} ${sel('orient',[['p','直式'],['l','橫式']])}</span>
      <span>每頁</span><span>${num('cols',1,12)} 欄 × ${num('rows',1,15)} 列</span>
      <span>留白</span><span>邊 ${num('margin',0,40)} 間距 ${num('gap',0,20)} 公釐</span>
      <span>標題</span><input data-k="title" value="${(o.title||'').replace(/"/g,'&quot;')}" placeholder="例如：客戶名 婚紗選片">
      <span>每張下面</span><span><label><input type="checkbox" data-k="name"${o.name?' checked':''}> 檔名</label> <label><input type="checkbox" data-k="stars"${o.stars?' checked':''}> 星等、旗標</label></span>
      <span>底色</span>${sel('bg',[['#ffffff','白'],['#f2f2f2','淺灰'],['#1a1a1a','黑']])}
      <span>格式</span><span>${sel('fmt',[['pdf','PDF（多頁）'],['jpg','JPG（每頁一張）']])} ${sel('dpi',[['150','150dpi'],['200','200dpi'],['300','300dpi']])}</span></div>
      <p class="shInfo" style="opacity:.75;font-size:12px;margin:10px 0"></p><div style="display:flex;gap:8px;justify-content:flex-end"><button data-x>取消</button><button data-ok class="pri">匯出</button></div>`;
    document.body.append(dl);const rd=()=>{const r=Object.assign({},o);dl.querySelectorAll('[data-k]').forEach(e=>{const k=e.dataset.k;r[k]=e.type==='checkbox'?e.checked:e.type==='number'||k==='dpi'?+e.value:e.value;});return r;};
    const info=()=>{const r=rd(),n=listOf(r.which).length,per=Math.max(1,r.cols*r.rows);dl.querySelector('.shInfo').textContent=`${n} 張照片，每頁 ${per} 張，共 ${Math.ceil(n/per)} 頁。每張照自己的調整畫出來。`;};
    dl.addEventListener('input',info);dl.addEventListener('change',info);info();dl.querySelector('[data-x]').onclick=()=>{dl.close();dl.remove();};
    dl.querySelector('[data-ok]').onclick=async()=>{const r=rd();save(r);const b=dl.querySelector('[data-ok]');b.disabled=true;
      try{const res=await make(Object.assign({},r,{onProgress:(i,n)=>{b.textContent=`排版中 ${i+1}/${n}`;}}));toast(`印樣完成：${res.photos} 張排成 ${res.pages} 頁`);}catch(e){toast(e.message);}dl.close();dl.remove();};
    dl.addEventListener('keydown',e=>e.stopPropagation());dl.showModal();}
  const ref=document.getElementById('bSurvey')||document.getElementById('bHdr');if(ref){const b=el('button','','印樣');b.id='bSheet';b.title='把多張照片排成一頁（給客戶挑片、印出來對稿），匯出 PDF 或 JPG';b.onclick=()=>{if(!L.photos.length)return toast('請先加入照片');ui();};ref.after(b);}
  reg('export.contactSheet','把照片排成印樣（多張一頁）匯出 PDF／JPG','ids、which（auto／all／sel）、paper（a4／a3／letter）、orient（p／l）、cols、rows、margin、gap（公釐）、title、name、stars、bg、fmt（pdf／jpg）、dpi、noDownload',a=>make(a||{}));
  window.lrSheet={make,pdfOf};
})();
/* v195 印刷預覽（像相片軟體的「軟打樣」，做法自己寫）：Shift+S 或上方「印刷預覽」。兩種看法：
   sim＝模擬印出來（太鮮豔的顏色換成印得出來的最近顏色；可加「紙白和墨黑」：白不是螢幕的純白、黑不是純黑，對比會變低）；warn＝螢光粉紅標出印不出來的顏色。
   色域判斷用 shared/color.js 的 rabyColor.printCheck（四色印刷大概色域），事先做成 32 階的查表。只是預覽，不改照片；正式以印刷廠打樣為準。 */
(function(){
  const N=32;let LUT=null;function lut(){if(LUT)return LUT;LUT=new Uint8Array(N*N*N*4);const h=v=>v.toString(16).padStart(2,'0');
    for(let r=0;r<N;r++)for(let g=0;g<N;g++)for(let b=0;b<N;b++){const R=Math.round(r*255/(N-1)),G=Math.round(g*255/(N-1)),B=Math.round(b*255/(N-1)),q=rabyColor.printCheck('#'+h(R)+h(G)+h(B)),i=((r*N+g)*N+b)*4;
      if(!q||q.ok){LUT[i]=R;LUT[i+1]=G;LUT[i+2]=B;LUT[i+3]=0;}else{const f=q.fix;LUT[i]=parseInt(f.slice(1,3),16);LUT[i+1]=parseInt(f.slice(3,5),16);LUT[i+2]=parseInt(f.slice(5,7),16);LUT[i+3]=1;}}return LUT;}
  const O={on:false,mode:'sim',paper:true};try{Object.assign(O,JSON.parse(localStorage.getItem('raby_lr_proof')||'{}'),{on:false});}catch(e){}
  const save=()=>{try{localStorage.setItem('raby_lr_proof',JSON.stringify({mode:O.mode,paper:O.paper}));}catch(e){}};
  const ov=el('canvas');ov.id='spOv';ov.style.cssText='position:fixed;pointer-events:none;z-index:5;display:none';document.body.append(ov);
  const tag=el('div','spTag');tag.style.cssText='position:fixed;z-index:6;display:none;padding:4px 10px;border-radius:10px;background:#000b;color:#fff;font-size:12px;pointer-events:auto;gap:8px;align-items:center';document.body.append(tag);
  let last=null;
  function compute(){const v=$('#view');if(!v||!v.width)return null;const W=Math.min(900,v.width),H=Math.max(1,Math.round(W*v.height/v.width));ov.width=W;ov.height=H;const c=ov.getContext('2d',{willReadFrequently:true});c.drawImage(v,0,0,W,H);
    const im=c.getImageData(0,0,W,H),d=im.data,T=lut(),s=255/(N-1);let out=0,n=0;const pw=[246,244,238],pk=[30,28,28];
    for(let i=0;i<d.length;i+=4){if(d[i+3]<8)continue;n++;const r=Math.round(d[i]/s),g=Math.round(d[i+1]/s),b=Math.round(d[i+2]/s),j=((r*N+g)*N+b)*4,bad=T[j+3];if(bad)out++;
      if(O.mode==='warn'){if(bad){d[i]=255;d[i+1]=43;d[i+2]=214;d[i+3]=255;}else d[i+3]=0;}
      else{let R=d[i],G=d[i+1],B=d[i+2];if(bad){/* 換成印得出來的：用查表的修正量（保留原本細節） */R=Math.max(0,Math.min(255,R+T[j]-r*s));G=Math.max(0,Math.min(255,G+T[j+1]-g*s));B=Math.max(0,Math.min(255,B+T[j+2]-b*s));}
        if(O.paper){R=pk[0]+R*(pw[0]-pk[0])/255;G=pk[1]+G*(pw[1]-pk[1])/255;B=pk[2]+B*(pw[2]-pk[2])/255;}d[i]=R;d[i+1]=G;d[i+2]=B;d[i+3]=255;}}
    c.putImageData(im,0,0);return{pct:n?out/n*100:0};}
  function drawP(){if(!O.on||!cur()){ov.style.display='none';tag.style.display='none';return;}const v=$('#view'),r=v.getBoundingClientRect();if(!r.width){ov.style.display='none';return;}
    last=compute();if(!last)return;Object.assign(ov.style,{display:'block',left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
    tag.innerHTML='';const t=el('span');t.textContent=(O.mode==='sim'?'印刷預覽（模擬印出來）':'印不出來的顏色＝粉紅')+'　約 '+last.pct.toFixed(1)+'% 超出印刷色域';
    const m=el('button','',O.mode==='sim'?'改看警告':'改看模擬');m.onclick=()=>{O.mode=O.mode==='sim'?'warn':'sim';save();drawP();};
    const p=el('label');const pc=el('input');pc.type='checkbox';pc.checked=O.paper;pc.onchange=()=>{O.paper=pc.checked;save();drawP();};p.append(pc,' 紙白墨黑');
    const x=el('button','','✕');x.onclick=()=>setOn(false);tag.append(t,m);if(O.mode==='sim')tag.append(p);tag.append(x);
    Object.assign(tag.style,{display:'flex',left:(r.left+8)+'px',top:(r.top+8)+'px'});}
  function setOn(v){O.on=v==null?!O.on:!!v;drawP();if(O.on)toast('印刷預覽：只是預覽，不改照片；正式以印刷廠打樣為準');return O.on;}
  let pend=0;const _r=render;render=function(){const x=_r.apply(this,arguments);if(O.on&&!pend){pend=requestAnimationFrame(()=>{pend=0;drawP();});}return x;};addEventListener('resize',()=>O.on&&drawP());
  addEventListener('keydown',e=>{const ae=document.activeElement;if(ae&&/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox')return;if(document.querySelector('dialog[open]'))return;
    if(e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&(e.key==='S'||e.key==='s')){e.preventDefault();e.stopImmediatePropagation();setOn();}},true);
  const ref=document.getElementById('bSheet')||document.getElementById('bSurvey');if(ref){const b=el('button','','印刷預覽');b.id='bProof';b.title='看照片印出來大概的樣子（太鮮豔的顏色會變暗變灰），或標出印不出來的顏色（Shift+S）';b.onclick=()=>{if(!cur())return toast('請先加入照片');setOn();};ref.after(b);}
  reg('view.softProof','印刷預覽：模擬印出來的樣子或標出印不出來的顏色','on（不給＝切換）, mode（sim 模擬、warn 標出來）, paper（紙白墨黑 true/false）',a=>{a=a||{};if(a.mode)O.mode=a.mode==='warn'?'warn':'sim';if(a.paper!=null)O.paper=!!a.paper;save();const on=setOn(a.on);return{on,mode:O.mode,outOfGamut:last?+last.pct.toFixed(2):null};});
  window.lrProof={get:()=>({...O,pct:last&&last.pct})};
})();
/* v201 幻燈片影片（像相片軟體的「幻燈片放映」模組，做法自己寫）：選取的照片（或目前篩選看得到的）照各自的調整做成 MP4。
   每張先用 GX 畫成長邊＝畫面長邊×1.25（推近拉遠才不會糊），每格：可能有兩張重疊（轉場），每張照自己的生命週期做慢慢推近／拉遠＋一點平移（Ken Burns，單雙張方向交替）。
   轉場：fade 交叉淡化、black 先變黑再亮、cut 直接切。fit：cover 填滿、contain 整張放進（後面墊同一張模糊放大）。片頭字（開頭 2.5 秒）。
   音樂：OfflineAudioContext 解碼裁到影片長度、最後 2 秒淡出。編碼用 shared/fastexport.js（rabyFast.encode，H.264＋AAC／Opus），需要時才載入。 */
(function(){
  const KEY='raby_lr_slides',D={size:'1920x1080',per:3,trans:.8,type:'fade',kb:true,fit:'cover',title:'',which:'auto',fps:30};
  const cfg=()=>{try{return Object.assign({},D,JSON.parse(localStorage.getItem(KEY)||'{}'));}catch(e){return Object.assign({},D);}};
  let music=null;
  function loadFast(){if(window.rabyFast)return Promise.resolve();return new Promise((ok,no)=>{const v=(document.querySelector('script[src*="lr.js"]')||{}).src||'';const q=(v.split('?')[1]||'');const s=document.createElement('script');s.src='shared/fastexport.js'+(q?'?'+q:'');s.onload=()=>ok();s.onerror=()=>no(new Error('匯出元件載入失敗'));document.head.append(s);});}
  function listOf(w,ids){if(Array.isArray(ids))return L.photos.filter(p=>ids.includes(p.id));const vis=window.lrVisible?lrVisible():L.photos;const sel=vis.filter(p=>L.sel.has(p.id));if(w==='sel')return sel;if(w==='all')return vis;return sel.length>1?sel:vis;}
  async function shot(p,side){if(window.brushPreload)await brushPreload(p.s);await lrBm.ensure(p,side);if(!GX)GX=makeGL(document.createElement('canvas'));const src=geom(p,p.s,side);GX.upload(src);GX.draw(p.s,false);const c=document.createElement('canvas');c.width=src.width;c.height=src.height;c.getContext('2d').drawImage(GX.canvas,0,0,c.width,c.height);return c;}
  async function audioOf(file,T){const buf=await file.arrayBuffer(),dc=new OfflineAudioContext(2,48000,48000);let ab;try{ab=await dc.decodeAudioData(buf);}catch(e){throw new Error('音樂檔讀不出來（試試 MP3、M4A、WAV）');}
    const sr=48000,oc=new OfflineAudioContext(2,Math.max(1,Math.ceil(T*sr)),sr),s=oc.createBufferSource(),g=oc.createGain();s.buffer=ab;s.loop=ab.duration<T;s.connect(g);g.connect(oc.destination);const fo=Math.min(2,T/3);g.gain.setValueAtTime(1,Math.max(0,T-fo));g.gain.linearRampToValueAtTime(0,T);s.start();return oc.startRendering();}
  async function make(o,onP){o=Object.assign(cfg(),o||{});const list=listOf(o.which,o.ids);if(!list.length)throw new Error('沒有照片：先加入照片');if(list.length>300)throw new Error('一次最多 300 張');
    const m=/^(\d+)x(\d+)$/.exec(o.size)||[0,1920,1080],W=+m[1]&~1,H=+m[2]&~1,per=Math.max(1,Math.min(20,+o.per||3)),tr=o.type==='cut'?0:Math.max(.2,Math.min(per*.8,+o.trans||.8)),fps=o.fps===24||o.fps===25||o.fps===60?o.fps:30;
    const T=list.length*per+tr;if(T>600)throw new Error('影片太長（最多 10 分鐘）：每張秒數少一點或少選幾張');await loadFast();
    const chk=await rabyFast.check(W,H,fps,8e6,!!(o.musicFile));if(chk.why)throw new Error('這個瀏覽器不能匯出 MP4：'+chk.why);
    const side=Math.round(Math.max(W,H)*1.25),imgs=[];for(let i=0;i<list.length;i++){imgs.push(await shot(list[i],side));onP&&onP(i/list.length*.25);}
    const cv=document.createElement('canvas');cv.width=W;cv.height=H;const x=cv.getContext('2d');x.imageSmoothingQuality='high';
    const bgs=o.fit==='contain'?imgs.map(im=>{const b=document.createElement('canvas'),k=Math.max(W/im.width,H/im.height)/8;b.width=Math.max(4,Math.round(im.width*k));b.height=Math.max(4,Math.round(im.height*k));const bx=b.getContext('2d');bx.filter='blur(3px) brightness(70%)';bx.drawImage(im,0,0,b.width,b.height);return b;}):null;
    const life=per+tr;
    function slide(k,lt,al){const im=imgs[k],u=Math.max(0,Math.min(1,lt/life)),e=u*u*(3-2*u);x.save();x.globalAlpha=al;
      const base=o.fit==='contain'?Math.min(W/im.width,H/im.height):Math.max(W/im.width,H/im.height);let z=1,dx=0,dy=0;if(o.kb){const zin=k%2===0;z=zin?1+.1*e:1.1-.1*e;const dir=[[1,0],[-1,0],[0,1],[0,-1]][k%4];dx=dir[0]*(e-.5)*W*.025;dy=dir[1]*(e-.5)*H*.025;}
      if(bgs){const b=bgs[k],kb=Math.max(W/b.width,H/b.height)*1.05;x.drawImage(b,(W-b.width*kb)/2,(H-b.height*kb)/2,b.width*kb,b.height*kb);}
      const s=base*z,w=im.width*s,h=im.height*s;x.drawImage(im,(W-w)/2+dx,(H-h)/2+dy,w,h);x.restore();}
    function frame(t){x.globalAlpha=1;x.fillStyle='#000';x.fillRect(0,0,W,H);
      for(let k=0;k<imgs.length;k++){const s0=k*per,e0=s0+life;if(t<s0||t>=e0+1e-6)continue;let al=1;
        if(o.type==='fade'&&k>0)al=Math.min(1,(t-s0)/tr);
        if(o.type==='black'){const into=t-s0,out=e0-t;if(k>0&&into<tr)al=Math.max(0,(into-tr/2)/(tr/2));if(k<imgs.length-1&&out<tr)al=Math.min(al,Math.max(0,(out-tr/2)/(tr/2)));}
        if(o.type==='cut'&&k<imgs.length-1&&t>=s0+per)continue;
        if(al>0)slide(k,t-s0,al);}
      if(o.title&&t<3){const a=t<.4?t/.4:t>2.4?Math.max(0,(3-t)/.6):1;x.save();x.globalAlpha=a;const fs=Math.round(Math.min(W,H)*.075);x.font=`600 ${fs}px "Noto Serif TC","Songti TC",serif`;x.textAlign='center';x.textBaseline='middle';x.shadowColor='rgba(0,0,0,.6)';x.shadowBlur=fs*.4;x.fillStyle='#fff';x.fillText(String(o.title).slice(0,40),W/2,H/2);x.restore();}}
    let audio=null;if(o.musicFile)audio=await audioOf(o.musicFile,T);
    const blob=await rabyFast.encode({canvas:cv,w:W,h:H,fps,bitrate:Math.round(W*H*fps*.13),duration:T,audio,renderFrame:async(i,t)=>frame(t),onProgress:f=>onP&&onP(.25+f*.75)});
    blob.seconds=T;blob.count=list.length;return blob;}
  window.lrSlideshow={make};
  reg('export.slideshow','把照片做成幻燈片影片（MP4）','ids（照片 id 陣列，不給＝選取的，沒多選就全部）, size（1920x1080、1080x1920、1080x1080、3840x2160）, per（每張秒數）, trans（轉場秒數）, type（fade 淡化、black 經過黑畫面、cut 直接切）, kb（true＝慢慢推近拉遠）, fit（cover 填滿、contain 整張放進）, title（片頭字）, music（音樂網址）, fps（24/25/30/60）, name, noDownload',async a=>{a=a||{};
    if(a.music){const r=await fetch(a.music);if(!r.ok)throw new Error('音樂下載失敗');a.musicFile=new File([await r.blob()],'music');}
    const b=await make(a,f=>{});if(!a.noDownload)download(b,(a.name||'raby-幻燈片')+'.mp4');return{size:b.size,seconds:b.seconds,photos:b.count,audio:b.audioCodec||''};});
  /* 介面 */
  function dlg(){if(!L.photos.length)return toast('請先加入照片');const c=cfg(),d=document.createElement('dialog');d.className='ssDlg';d.style.cssText='background:var(--panel,#222);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:16px;padding:16px 18px;min-width:360px';
    const n=listOf(c.which).length;d.innerHTML=`<h3 style="margin:0 0 10px">幻燈片影片</h3><div style="font-size:12px;color:var(--mut,#999);margin-bottom:8px">共 ${n} 張（多選時只用選取的）。每張照片用你調好的樣子。</div>
    <div class="srow"><label>畫面</label><select data-k="size"><option value="1920x1080">橫的 16:9（1920×1080）</option><option value="1080x1920">直的 9:16（限動、短影音）</option><option value="1080x1080">正方形 1:1</option><option value="3840x2160">4K 橫的</option></select></div>
    <div class="srow"><label>每張幾秒</label><input data-k="per" type="number" min="1" max="20" step=".5" style="width:70px"></div>
    <div class="srow"><label>轉場</label><select data-k="type"><option value="fade">交叉淡化</option><option value="black">經過黑畫面</option><option value="cut">直接切換</option></select> <input data-k="trans" type="number" min=".2" max="5" step=".1" style="width:60px"> 秒</div>
    <div class="srow"><label>照片</label><select data-k="fit"><option value="cover">填滿畫面（會裁邊）</option><option value="contain">整張放進（後面墊模糊）</option></select></div>
    <div class="srow"><label><input data-k="kb" type="checkbox"> 慢慢推近拉遠（有動態感）</label></div>
    <div class="srow"><label>片頭字</label><input data-k="title" type="text" placeholder="可以不填" style="flex:1"></div>
    <div class="srow"><label>音樂</label><button data-m>選音樂…</button> <span data-mn style="font-size:12px;color:var(--mut,#999)">${music?music.name:'沒有音樂'}</span></div>
    <div data-bar style="height:6px;background:#0004;border-radius:3px;margin:10px 0;overflow:hidden"><div style="height:100%;width:0;background:var(--acc,#4da3ff)"></div></div>
    <div style="display:flex;gap:8px;justify-content:flex-end"><button data-x>取消</button><button data-ok class="pri">做成影片</button></div>`;
    d.querySelectorAll('[data-k]').forEach(e=>{const k=e.dataset.k;if(e.type==='checkbox')e.checked=!!c[k];else e.value=c[k];});
    d.querySelector('[data-m]').onclick=()=>{const i=document.createElement('input');i.type='file';i.accept='audio/*';i.onchange=()=>{music=i.files[0]||null;d.querySelector('[data-mn]').textContent=music?music.name:'沒有音樂';};i.click();};
    d.querySelector('[data-x]').onclick=()=>d.close();d.addEventListener('close',()=>d.remove());
    d.querySelector('[data-ok]').onclick=async()=>{const o={};d.querySelectorAll('[data-k]').forEach(e=>{const k=e.dataset.k;o[k]=e.type==='checkbox'?e.checked:e.type==='number'?+e.value:e.value;});try{localStorage.setItem(KEY,JSON.stringify(Object.assign(c,o)));}catch(e){}
      const ok=d.querySelector('[data-ok]');ok.disabled=true;ok.textContent='做影片中…';const bar=d.querySelector('[data-bar] div');
      try{const b=await make({...o,musicFile:music},f=>{bar.style.width=Math.round(f*100)+'%';});download(b,'raby-幻燈片.mp4');toast(`幻燈片影片好了：${b.count} 張、${b.seconds.toFixed(1)} 秒`+(music&&!b.audioCodec?'（這個瀏覽器不能編聲音，影片沒有音樂）':''));d.close();}
      catch(e){toast(e.message);ok.disabled=false;ok.textContent='做成影片';}};
    document.body.append(d);d.showModal();}
  window.lrSlideshowUI=dlg;
  const ref=document.getElementById('bProof')||document.getElementById('bSheet');if(ref){const b=el('button','','幻燈片影片');b.id='bSlides';b.title='把照片做成有轉場、慢慢推近、可配音樂的 MP4（給客戶看、放社群）';b.onclick=dlg;ref.after(b);}
})();

/* v213 LR 參考線拉正（像 Lightroom「變形」的參考線模式）：在照片上沿著應該是直的牆、柱子、地平線拉 1-4 條線，
   程式算出垂直透視 pv、水平透視 ph、拉正角度 str，讓那些線變成真正的垂直／水平。
   做法：線一畫下去就換算成「進入模式那一刻」的貼圖座標（著色器 uv＝F(畫面 uv)，F 是 v98 的投影變換），之後每次都從那個狀態重算：
   候選 (a,b,θ)：貼圖點先繞中心轉 θ（拉正角度改變＝貼圖內容旋轉），再用 F 的反函式回到畫面，量每條線離垂直（或水平）多少度，平方加總，
   用樣式搜尋（每次步長減半）找最小。自由度：有線就能轉 θ；垂直線 ≥2 條才改 pv；水平線 ≥2 條才改 ph（跟 Lightroom 一樣，線不夠時其他維持原樣）。 */
(function(){
  const F=(x,y,a,b)=>{const sc=1/(1+(Math.abs(a)+Math.abs(b))/2),dx=(x-.5)*sc,dy=(y-.5)*sc,w=1+a*dy+b*dx;return[.5+dx/w,.5+dy/w];};
  const Fi=(x,y,a,b)=>{const sc=1/(1+(Math.abs(a)+Math.abs(b))/2),ex=x-.5,ey=y-.5,w=1/(1-a*ey-b*ex),dx=ex*w,dy=ey*w;return[.5+dx/sc,.5+dy/sc];};
  const rot=(x,y,t,asp,k)=>{k=k||1;const c=Math.cos(t)*k,s=Math.sin(t)*k,X=(x-.5)*asp,Y=y-.5;return[.5+(X*c-Y*s)/asp,.5+X*s+Y*c];};
  /* 拉正角度改變時 geom 會照 fill＝cos+sin×長寬比 放大內容（不露黑邊），也要算進去 */
  const fillOf=(deg,r)=>{const a=Math.abs(deg)*Math.PI/180;return Math.cos(a)+Math.sin(a)*r;};const Sk=(g,t)=>fillOf((g.s0.str||0)+t*180/Math.PI,g.pr)/fillOf(g.s0.str||0,g.pr);
  let G=null; // {s0:{pv,ph,str},asp,lines:[{t:[[x,y],[x,y]],v}]}
  const A=s=>(s.pv||0)*.006,Bv=s=>(s.ph||0)*.006;
  function solve(g){const nv=g.lines.filter(l=>l.v).length,nh=g.lines.length-nv,a0=A(g.s0),b0=Bv(g.s0),asp=g.asp;if(!g.lines.length)return{a:a0,b:b0,t:0,err:0};
    const err=(a,b,t)=>{let e=0;const k=Sk(g,t);for(const l of g.lines){const p=l.t.map(q=>{const r=rot(q[0],q[1],t,asp,k);return Fi(r[0],r[1],a,b);});const dx=(p[1][0]-p[0][0])*asp,dy=p[1][1]-p[0][1];const ang=l.v?Math.atan2(dx,Math.abs(dy)||1e-9):Math.atan2(dy,Math.abs(dx)||1e-9);e+=ang*ang;}
      return e+((a-a0)**2+(b-b0)**2)*1e-4+t*t*1e-5;};
    const fa=nv>=2,fb=nh>=2,lim=[.6,.6,15*Math.PI/180];let x=[a0,b0,0],best=err(...x),st=[.08,.08,.03];
    for(let it=0;it<400&&Math.max(...st)>2e-6;it++){let imp=false;for(let k=0;k<3;k++){if(k===0&&!fa||k===1&&!fb)continue;for(const sg of[1,-1]){const y=x.slice();y[k]=Math.max(-lim[k],Math.min(lim[k],y[k]+sg*st[k]));const e=err(...y);if(e<best){best=e;x=y;imp=true;break;}}}if(!imp)st=st.map(v=>v/2);}
    return{a:x[0],b:x[1],t:x[2],err:best};}
  function apply(){const p=cur();if(!p||!G)return null;const r=solve(G);p.s.pv=clamp(Math.round(r.a/.006*10)/10,-100,100);p.s.ph=clamp(Math.round(r.b/.006*10)/10,-100,100);p.s.str=clamp(Math.round(((G.s0.str||0)+r.t*180/Math.PI)*100)/100,-15,15);render();syncUI();draw();
    return{pv:p.s.pv,ph:p.s.ph,straighten:p.s.str,left:Math.round(Math.sqrt(r.err/Math.max(1,G.lines.length))*180/Math.PI*100)/100};}
  // 畫面 uv（目前）→ 模式開始時的貼圖 uv
  const toT=(x,y)=>{const p=cur(),s=p.s,dt=((s.str||0)-(G.s0.str||0))*Math.PI/180,q=F(x,y,A(s),Bv(s));return rot(q[0],q[1],-dt,G.asp,1/Sk(G,dt));};
  const toD=(x,y)=>{const p=cur(),s=p.s,dt=((s.str||0)-(G.s0.str||0))*Math.PI/180,q=rot(x,y,dt,G.asp,Sk(G,dt));return Fi(q[0],q[1],A(s),Bv(s));};
  function start(){const p=cur();if(!p)throw new Error('先選一張照片');if(window.lrStraightenLine)lrStraightenLine.stop();const v=$('#view');G={pr:Math.max(p.w/p.h,p.h/p.w),s0:{pv:p.s.pv||0,ph:p.s.ph||0,str:p.s.str||0},asp:(v.width||1)/(v.height||1),lines:[],snap:JSON.stringify(p.s)};ov.style.display='block';bar.style.display='flex';draw();}
  function stop(ok){const p=cur();if(G&&p){if(!ok){Object.assign(p.s,JSON.parse(G.snap));render();syncUI();}else if(G.lines.length)commit();}G=null;ov.style.display='none';bar.style.display='none';}
  const ov=document.createElementNS('http://www.w3.org/2000/svg','svg');ov.id='guOv';ov.style.cssText='position:fixed;z-index:6;display:none;cursor:crosshair;touch-action:none';document.body.append(ov);
  const bar=el('div');bar.className='guBar';bar.style.cssText='position:fixed;left:50%;top:58px;transform:translateX(-50%);z-index:30;background:#22303c;color:#fff;border:1px solid #4da3ff;border-radius:12px;padding:6px 10px;display:none;gap:8px;align-items:center;font-size:13px;box-shadow:0 6px 20px #0008';
  const tip=el('span','','沿著應該是直的牆、柱子、地平線拉線（最多 4 條），放開就自動拉正');const bClr=el('button','','清掉線'),bOk=el('button','','完成（Enter）'),bNo=el('button','','取消（Esc）');bar.append(tip,bClr,bOk,bNo);document.body.append(bar);
  bClr.onclick=()=>{if(!G)return;G.lines=[];const p=cur();Object.assign(p.s,{pv:G.s0.pv,ph:G.s0.ph,str:G.s0.str});render();syncUI();draw();};bOk.onclick=()=>stop(true);bNo.onclick=()=>stop(false);
  function draw(){if(!G){ov.style.display='none';return;}const v=$('#view'),r=v.getBoundingClientRect();Object.assign(ov.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});ov.setAttribute('viewBox',`0 0 ${r.width} ${r.height}`);ov.textContent='';
    const mk=(n,at)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',n);for(const k in at)e.setAttribute(k,at[k]);ov.append(e);return e;};
    G.lines.forEach((l,i)=>{const p=l.t.map(q=>toD(q[0],q[1])).map(q=>[q[0]*r.width,q[1]*r.height]);const col=l.v?'#ffd21f':'#29e0ff';
      mk('line',{x1:p[0][0],y1:p[0][1],x2:p[1][0],y2:p[1][1],stroke:'#000a','stroke-width':4});mk('line',{x1:p[0][0],y1:p[0][1],x2:p[1][0],y2:p[1][1],stroke:col,'stroke-width':2});
      p.forEach((q,j)=>mk('circle',{cx:q[0],cy:q[1],r:6,fill:col,stroke:'#000','stroke-width':1,'data-l':i,'data-e':j,style:'cursor:move'}));});}
  const _r=render;render=function(){const x=_r.apply(this,arguments);if(G)requestAnimationFrame(draw);return x;};addEventListener('resize',()=>G&&draw());
  ov.addEventListener('pointerdown',e=>{if(!G)return;e.preventDefault();e.stopPropagation();const r=ov.getBoundingClientRect(),uv=ev=>[clamp((ev.clientX-r.left)/r.width,0,1),clamp((ev.clientY-r.top)/r.height,0,1)];
    const h=e.target.dataset&&e.target.dataset.l!=null?{i:+e.target.dataset.l,j:+e.target.dataset.e}:null;if(e.altKey&&h){G.lines.splice(h.i,1);apply();return;}
    let L0;if(h)L0=G.lines[h.i];else{if(G.lines.length>=4){toast('最多 4 條線（拖線頭可以改，Alt 點線頭刪掉）');return;}const q=uv(e);const t=toT(...q);L0={t:[t,t.slice()],v:true,d:[q,q.slice()],nw:true};}
    const j=h?h.j:1;const d0=L0.t.map(q=>toD(q[0],q[1]));
    const mv=ev=>{const q=uv(ev);const d=d0.slice();d[j]=q;const dx=(d[1][0]-d[0][0])*G.asp,dy=d[1][1]-d[0][1];if(L0.nw&&Math.hypot(dx,dy)<.02)return;if(L0.nw&&!G.lines.includes(L0)){G.lines.push(L0);}L0.t[j]=toT(...q);if(L0.nw)L0.v=Math.abs(dy)>=Math.abs(dx);draw();};
    const up=()=>{removeEventListener('pointermove',mv,true);removeEventListener('pointerup',up,true);delete L0.nw;if(G&&G.lines.includes(L0)){const res=apply();if(res)tip.textContent=`已依 ${G.lines.length} 條線拉正（垂直透視 ${res.pv}、水平透視 ${res.ph}、角度 ${res.straighten}°）`;}};
    addEventListener('pointermove',mv,true);addEventListener('pointerup',up,true);},true);
  addEventListener('keydown',e=>{if(!G)return;if(e.key==='Enter'){e.preventDefault();e.stopImmediatePropagation();stop(true);}else if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();stop(false);}},true);
  // 按鈕：放在「垂直透視」那列
  const lab=[...document.querySelectorAll('label')].find(x=>x.textContent==='垂直透視（往上拍變梯形）');const row=lab&&lab.parentElement;
  if(row){const b=el('button','','參考線…');b.title='在照片上沿著牆、柱子、地平線拉線，照著那些線拉正（Shift+T）';b.style.marginLeft='4px';b.onclick=()=>{try{G?stop(true):start();}catch(er){toast(er.message);}};row.append(b);}
  addEventListener('keydown',e=>{const t=e.target;if(t&&/INPUT|TEXTAREA|SELECT/.test(t.tagName)&&t.type!=='range')return;if(document.querySelector('dialog[open]'))return;if(e.shiftKey&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&(e.key==='T'||e.key==='t')&&cur()){e.preventDefault();try{G?stop(true):start();}catch(er){toast(er.message);}}});
  reg('develop.guidedUpright','參考線拉正：給幾條應該是直的線，算出透視和角度','lines（[[x1,y1,x2,y2],…] 目前畫面上的位置 0-1，最多 4 條；比較直立的當垂直線、比較橫的當水平線）, types（可選，["v","h",…]）',a=>{const p=cur();if(!p)throw new Error('先選一張照片');
    const ls=Array.isArray(a.lines)?a.lines.slice(0,4):[];if(!ls.length)throw new Error('至少要一條線');start();for(let i=0;i<ls.length;i++){const q=ls[i].map(Number);const t0=toT(q[0],q[1]),t1=toT(q[2],q[3]);const dx=(q[2]-q[0])*G.asp,dy=q[3]-q[1];G.lines.push({t:[t0,t1],v:a.types&&a.types[i]?a.types[i]==='v':Math.abs(dy)>=Math.abs(dx)});}
    const r=apply();stop(true);return r;});
  window.lrGuided={F,Fi,solve,start,stop,toD,toT,get state(){return G;}};
})();

/* v219 LR 黑白混合（濾鏡色）＋顯示污點（像 Lightroom 的黑白混合、去除污點的「視覺化污點」）
   黑白：本來勾「黑白」只是取亮度。其實顏色混合的「明亮度」在灰階之前就作用，所以它就是黑白混合；勾黑白時顏色混合自動切到明亮度、
   標題變成「黑白混合」，加上攝影師用的黑白濾鏡（黃／橙／紅／綠／藍：模擬黑白底片在鏡頭前加色片，紅色讓藍天變暗、膚色變亮）和「自動」（看照片裡哪種顏色最多來挑）。
   顯示污點：去除雜物時，把照片變成黑底白線（亮度跟附近平均的差），灰塵、感光元件上的髒點會變成明顯的小圈；拉桿改靈敏度。只是幫忙看，不會改照片。 */
(function(){
  const FILT={yellow:['黃色濾鏡（經典，天空稍微暗）',[10,15,20,0,-15,-30,-10,0]],orange:['橙色濾鏡（天空暗、膚色乾淨）',[25,30,20,-5,-25,-45,-20,5]],red:['紅色濾鏡（天空很暗、戲劇感）',[40,25,10,-25,-40,-60,-25,15]],
    green:['綠色濾鏡（樹葉亮、膚色比較深）',[-20,-5,10,40,20,-10,-15,-20]],blue:['藍色濾鏡（天空亮、像老照片）',[-35,-25,-15,0,25,40,20,0]],none:['不加（照亮度轉黑白）',[0,0,0,0,0,0,0,0]]};
  /* 自動：照片縮小後統計每個顏色區的「彩度×面積」，藍天多→橙、綠多→綠、膚色（橙）多→黃、其他→黃 */
  function autoPick(p){const W=160,H=Math.max(1,Math.round(W*p.h/p.w)),c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(p.bm,0,0,W,H);const d=x.getImageData(0,0,W,H).data,m=new Float64Array(8);
    for(let i=0;i<d.length;i+=4){const r=d[i]/255,g=d[i+1]/255,b=d[i+2]/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),s=mx-mn;if(s<.08)continue;let h=mx===r?60*((g-b)/s):mx===g?60*((b-r)/s+2):60*((r-g)/s+4);if(h<0)h+=360;
      let bi=0,bd=1e9;BANDS.forEach((B,k)=>{const dd=Math.abs(((h-B[2]+540)%360)-180);if(dd<bd){bd=dd;bi=k;}});m[bi]+=s;}
    const tot=m.reduce((a,b)=>a+b,0)||1,f=k=>m[k]/tot,sky=f(4)+f(5),grn=f(3),skin=f(1);
    return tot<W*H*.02?'yellow':sky>.3?'orange':grn>.35?'green':skin>.4?'yellow':sky>.15?'yellow':'yellow';}
  function setFilter(p,name){const F=FILT[name];if(!F)throw new Error('沒有這種濾鏡：'+name+'（可用 '+Object.keys(FILT).join('、')+'、auto）');p.s.hl=F[1].slice();p.s.bwf=name;p.s.bw=true;}
  reg('develop.bwMix','黑白混合：轉黑白並調整原本各顏色變成多亮（像黑白底片加色片）','filter（yellow、orange、red、green、blue、none、auto）, 或 red、orange、yellow、green、aqua、blue、purple、magenta（-100～100 各顏色變多亮）, off（true＝回到彩色）',a=>{const p=need();
    if(a.off){p.s.bw=false;return{bw:false};}let f=a.filter;if(f==='auto')f=autoPick(p);if(f)setFilter(p,f);else p.s.bw=true;
    const K=['red','orange','yellow','green','aqua','blue','purple','magenta'];if(K.some(k=>a[k]!=null)){p.s.hl=p.s.hl.slice();K.forEach((k,i)=>{if(a[k]!=null)p.s.hl[i]=clamp(Math.round(+a[k]),-100,100);});p.s.bwf='custom';}
    return{bw:true,filter:f||p.s.bwf||null,mix:p.s.hl.slice()};});
  const _bm=buildMix;buildMix=function(){const p=cur();if(p&&p.s.bw&&L.mixMode!=='lum'){L.mixMode='lum';}const r=_bm.apply(this,arguments);if(!p||!p.s.bw)return r;
    const box=$('#mixBody');if(!box)return r;const hd=el('div','bwMix');hd.style.cssText='border:1px solid var(--line);border-radius:var(--r2,8px);padding:6px 8px;margin:4px 0 8px;font-size:12px';
    hd.append(el('div','hint','黑白混合：下面每條＝照片裡原本是那個顏色的地方，轉黑白後要亮一點還是暗一點。'));
    const s=el('select');s.id='bwFilt';s.append(new Option('黑白濾鏡…',''));s.append(new Option('自動（看照片的顏色挑）','auto'));Object.entries(FILT).forEach(([k,v])=>s.append(new Option(v[0],k)));s.value='';
    s.onchange=()=>{if(!s.value)return;const v=s.value;s.blur();const r=act('develop.bwMix',{filter:v});buildMix();if(r)toast('黑白濾鏡：'+FILT[r.filter][0]);};hd.append(s);
    const cur0=p.s.bwf&&FILT[p.s.bwf]?FILT[p.s.bwf][0]:p.s.bwf==='custom'?'自己調過':'';if(cur0)hd.append(el('div','hint','目前：'+cur0));box.prepend(hd);
    const h=[...document.querySelectorAll('#panel h4')].find(x=>/顏色混合|黑白混合/.test(x.textContent));if(h&&h.firstChild)h.firstChild.nodeValue='黑白混合';return r;};
  const _bm2=buildMix;buildMix=function(){const r=_bm2.apply(this,arguments);const p=cur();if(!p||!p.s.bw){const h=[...document.querySelectorAll('#panel h4')].find(x=>x.textContent.startsWith('黑白混合'));if(h)h.firstChild.nodeValue='顏色混合';}return r;};
  const bwc=$('#bw');if(bwc)bwc.addEventListener('change',()=>setTimeout(()=>{buildMix();},0));
  const _su=syncUI;let lastBw=null;syncUI=function(){const r=_su.apply(this,arguments);const p=cur(),b=!!(p&&p.s.bw)+':'+(p&&p.id);if(b!==lastBw){lastBw=b;setTimeout(buildMix,0);}return r;};
  /* ---------- 顯示污點 ---------- */
  const ov=el('canvas');ov.id='vsOv';ov.style.cssText='position:fixed;pointer-events:none;z-index:4;display:none';document.body.append(ov);
  const VS={on:false,lv:50};
  function drawVS(){const v=$('#view');if(!VS.on||!L.heal||!L.heal.on||!cur()||!v){ov.style.display='none';return;}const r=v.getBoundingClientRect();if(!r.width){ov.style.display='none';return;}
    const W=Math.min(1400,v.width),H=Math.max(1,Math.round(W*v.height/v.width));ov.width=W;ov.height=H;const c=ov.getContext('2d',{willReadFrequently:true});c.drawImage(v,0,0,W,H);
    const a=c.getImageData(0,0,W,H),b=document.createElement('canvas');b.width=W;b.height=H;const bx=b.getContext('2d',{willReadFrequently:true});bx.filter=`blur(${Math.max(1.5,W/500)}px)`;bx.drawImage(ov,0,0);const bd=bx.getImageData(0,0,W,H).data,d=a.data;
    const t=1+(100-VS.lv)*.25;for(let i=0;i<d.length;i+=4){const l=.299*d[i]+.587*d[i+1]+.114*d[i+2],m=.299*bd[i]+.587*bd[i+1]+.114*bd[i+2],x=Math.abs(l-m)>t?255:0;d[i]=d[i+1]=d[i+2]=x;d[i+3]=255;}
    c.putImageData(a,0,0);Object.assign(ov.style,{display:'block',left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});}
  let pend=0;const later=()=>{if(!pend)pend=requestAnimationFrame(()=>{pend=0;drawVS();});};
  const _r=render;render=function(){const x=_r.apply(this,arguments);if(VS.on)later();return x;};addEventListener('resize',()=>VS.on&&later());
  setInterval(()=>{if(VS.on&&L.heal&&!L.heal.on&&ov.style.display!=='none')ov.style.display='none';else if(VS.on&&L.heal&&L.heal.on&&ov.style.display==='none')later();},400);
  reg('view.visualizeSpots','顯示污點：去除雜物時把照片變成黑底白線，灰塵髒點會變成明顯的小圈（只是看，不改照片）','on（true/false，不給＝切換）, level（靈敏度 1-100）',a=>{VS.on=a.on!=null?!!a.on:!VS.on;if(a.level!=null)VS.lv=clamp(+a.level,1,100);if(VS.on&&L.heal&&!L.heal.on){const b=document.querySelector('.hlBox button');if(b)b.click();}syncVS();drawVS();return{on:VS.on,level:VS.lv};});
  const hb=document.querySelector('.hlBox');let cb,rg;
  function syncVS(){if(cb)cb.checked=VS.on;if(rg){rg.value=VS.lv;rg.parentNode.style.display=VS.on?'flex':'none';}}
  if(hb){const lab=el('label');lab.style.cssText='display:flex;gap:6px;align-items:center;margin:6px 0 2px;font-size:12px';cb=el('input');cb.type='checkbox';cb.id='vsOn';cb.onchange=()=>{VS.on=cb.checked;cb.blur();syncVS();drawVS();if(VS.on&&L.heal&&!L.heal.on)toast('按「開始去除雜物」才會顯示');};
    lab.append(cb,'顯示污點（黑底白線，找灰塵）');lab.title='照片變成黑底白線：灰塵、感光元件髒點、細小雜物會變成小圈圈，比較好找。只是幫忙看，不會改照片';hb.insertBefore(lab,hb.querySelector('p.hint'));
    const rr=el('div');rr.style.cssText='display:none;gap:6px;align-items:center;font-size:12px';rg=el('input');rg.type='range';rg.min=1;rg.max=100;rg.value=VS.lv;rg.id='vsLv';rg.style.flex='1';rg.oninput=()=>{VS.lv=+rg.value;later();};rg.onchange=()=>rg.blur();rr.append(el('span','','靈敏度'),rg);hb.insertBefore(rr,hb.querySelector('p.hint'));}
  window.lrBW={FILT,autoPick,VS,drawVS};
})();
/* v231 排序＋相簿（像相片管理的「排序方式」和收藏集）。
   排序直接改 L.photos 的順序（匯出、印樣、幻燈片都跟著），p._ord 記加入順序。
   相簿存在 localStorage raby-lr-coll＝{相簿名:[「檔名|大小」]}，跟旗標星等一樣不放進調整；L.coll＝目前只看哪本。 */
(function(){
  const idOf=p=>(window.lrMeta?lrMeta.idOf(p):p.name+'|'+(p.file&&p.file.size||''));
  const CK='raby-lr-coll';let CO={};try{CO=JSON.parse(localStorage.getItem(CK)||'{}');}catch(e){}
  const save=()=>{try{localStorage.setItem(CK,JSON.stringify(CO));}catch(e){toast('瀏覽器存不下了，相簿可能沒存到');}};
  L.coll=L.coll||'';let ordN=0;const ord=p=>{if(p._ord==null)p._ord=++ordN;return p._ord;};
  const inColl=p=>!L.coll||(CO[L.coll]||[]).includes(idOf(p));
  const _v=window.lrVisible||(()=>L.photos);window.lrVisible=()=>_v().filter(inColl);
  function targets(){return L.sel&&L.sel.size>1?L.photos.filter(p=>L.sel.has(p.id)):L.photos.filter(p=>p.id===L.cur);}
  const SORTS=[['added','加入順序'],['time','拍攝時間'],['name','檔名'],['rating','星等（高到低）'],['flag','旗標（留用在前）'],['edited','有調過的在前'],['label','顏色標籤']];
  let sortBy='added',rev=false;try{const o=JSON.parse(localStorage.getItem('raby_lr_sort')||'{}');sortBy=o.by||'added';rev=!!o.rev;}catch(e){}
  const rt=p=>p.rt||{f:0,st:0};const LBO={red:1,yellow:2,green:3,blue:4,purple:5};
  async function timeOf(p){if(p._tm!=null)return p._tm;let t=0;try{if(p.exif===undefined&&p.file&&window.lrExif){p.exif=await lrExif.readExif(p.file);}const s=p.exif&&(p.exif.DateTimeOriginal||p.exif.time||p.exif.date);if(s){const m=String(s).match(/(\d{4})[:\-/](\d\d)[:\-/](\d\d)[ T](\d\d):(\d\d):(\d\d)/);if(m)t=Date.UTC(+m[1],m[2]-1,+m[3],+m[4],+m[5],+m[6]);}}catch(e){}
    if(!t&&p.file&&p.file.lastModified)t=p.file.lastModified;p._tm=t;return t;}
  async function doSort(by,r){by=by||sortBy;if(!SORTS.some(s=>s[0]===by))throw new Error('排序要是 '+SORTS.map(s=>s[0]).join('、'));sortBy=by;rev=!!r;try{localStorage.setItem('raby_lr_sort',JSON.stringify({by,rev}));}catch(e){}
    L.photos.forEach(ord);if(by==='time')await Promise.all(L.photos.map(timeOf));
    const coll=new Intl.Collator('zh-Hant',{numeric:true,sensitivity:'base'});const lab=p=>{const m=window.lrMeta?lrMeta.get(p):{};return LBO[m.c]||9;};
    const key={added:(a,b)=>a._ord-b._ord,time:(a,b)=>(a._tm-b._tm)||(a._ord-b._ord),name:(a,b)=>coll.compare(a.name,b.name)||(a._ord-b._ord),rating:(a,b)=>(rt(b).st-rt(a).st)||(a._ord-b._ord),flag:(a,b)=>(rt(b).f-rt(a).f)||(a._ord-b._ord),edited:(a,b)=>((b.edited?1:0)-(a.edited?1:0))||(a._ord-b._ord),label:(a,b)=>(lab(a)-lab(b))||(a._ord-b._ord)}[by];
    L.photos.sort(key);if(rev)L.photos.reverse();buildStrip();return L.photos.map(p=>p.id);}
  /* 新加的照片也要有順序號碼 */
  const _af=window.addFiles;if(typeof addFiles==='function'){const a0=addFiles;addFiles=async function(){const r=await a0.apply(this,arguments);L.photos.forEach(ord);if(sortBy!=='added')doSort(sortBy,rev);return r;};}
  function mkColl(name){name=String(name||'').trim().slice(0,40);if(!name)throw new Error('相簿要有名字');if(!CO[name]){CO[name]=[];save();}return name;}
  function addTo(name,list){name=mkColl(name);const s=new Set(CO[name]);list.forEach(p=>s.add(idOf(p)));CO[name]=[...s];save();refresh();return CO[name].length;}
  function removeFrom(name,list){if(!CO[name])throw new Error('沒有這本相簿');const r=new Set(list.map(idOf));CO[name]=CO[name].filter(k=>!r.has(k));save();refresh();after();return CO[name].length;}
  function delColl(name){if(!CO[name])throw new Error('沒有這本相簿');delete CO[name];save();if(L.coll===name)L.coll='';refresh();after();}
  function showColl(name){if(name&&!CO[name])throw new Error('沒有這本相簿');L.coll=name||'';refresh();after();return lrVisible().map(p=>p.id);}
  const after=()=>{buildStrip();const v=lrVisible();if(v.length&&!v.some(p=>p.id===L.cur)){L.cur=v[0].id;syncUI();render();}};
  /* 底片條：不在相簿的藏起來 */
  const _bs=buildStrip;buildStrip=function(){_bs.apply(this,arguments);if(!L.coll)return;let n=0;document.querySelectorAll('#strip .th').forEach(d=>{const p=L.photos.find(q=>q.id===+d.dataset.id);if(!p)return;if(!inColl(p)){d.style.display='none';return;}if(d.style.display!=='none')n++;});const c=$('#count');if(c)c.textContent=c.textContent.replace(/（篩出.*?）/,'')+`（相簿「${L.coll}」${n} 張）`;};
  /* 介面：在 #lrMetaRow 前面加一列 */
  const row=el('div');row.id='lrCollRow';row.style.cssText='display:flex;flex-wrap:wrap;gap:4px;margin:4px 8px 0;align-items:center;min-width:0';
  const ss=el('select');ss.id='lrSort';ss.title='照片排序';ss.style.cssText='font-size:12px;flex:1;min-width:0';SORTS.forEach(([v,t])=>ss.append(new Option('排序：'+t,v)));ss.value=sortBy;
  const rb=el('button','',rev?'↑':'↓');rb.id='lrSortRev';rb.title='反過來排';rb.style.cssText='font-size:12px;flex:0 0 auto';
  const cs=el('select');cs.id='lrColl';cs.title='相簿：只看某本相簿的照片';cs.style.cssText='font-size:12px;flex:1 1 100%;min-width:0';
  const ab=el('button','','加入相簿…');ab.id='lrCollAdd';ab.style.cssText='font-size:12px;flex:1';const xb=el('button','','從相簿拿掉');xb.id='lrCollDel';xb.style.cssText='font-size:12px;flex:1';
  function refresh(){cs.textContent='';cs.append(new Option('所有照片（'+L.photos.length+'）',''));Object.keys(CO).forEach(n=>cs.append(new Option('📁 '+n+'（'+CO[n].length+'）',n)));cs.append(new Option('＋ 新相簿…','__new'));if(L.coll)cs.append(new Option('🗑 刪掉這本相簿','__del'));cs.value=L.coll;xb.style.display=L.coll?'':'none';}
  ss.onchange=async()=>{ss.blur();try{await doSort(ss.value,rev);}catch(e){toast(e.message);}};rb.onclick=async()=>{rev=!rev;rb.textContent=rev?'↑':'↓';await doSort(sortBy,rev);};
  cs.onchange=async()=>{cs.blur();const v=cs.value;if(v==='__new'){const n=await rabyAsk('新相簿名字（例如：客戶精選、要修的）','');if(n){try{const nm=mkColl(n);const t=targets();if(L.sel&&L.sel.size>1)addTo(nm,t);showColl(nm);toast('已建立相簿「'+nm+'」'+(L.sel&&L.sel.size>1?'，放進 '+t.length+' 張':'，選照片後按「加入相簿…」'));}catch(e){toast(e.message);}}refresh();return;}
    if(v==='__del'){const nm=L.coll;if(await rabyConfirm('刪掉相簿「'+nm+'」？（照片不會被刪，只是拿掉這本相簿）'))delColl(nm);refresh();return;}showColl(v);};
  ab.onclick=async()=>{const t=targets();if(!t.length)return toast('先選照片');const names=Object.keys(CO);const v=await rabyChoose('放進哪本相簿？（'+t.length+' 張）',[...names.map(n=>[n,'📁 '+n,CO[n].length+' 張']),['__new','＋ 新相簿…','']]);if(!v)return;let nm=v;if(v==='__new'){nm=await rabyAsk('新相簿名字','');if(!nm)return;}try{const n=addTo(nm,t);toast('已放進「'+nm+'」，這本現在 '+n+' 張');}catch(e){toast(e.message);}};
  xb.onclick=()=>{const t=targets();if(!t.length||!L.coll)return;removeFrom(L.coll,t);toast('已從「'+L.coll+'」拿掉 '+t.length+' 張');};
  row.append(ss,rb,cs,ab,xb);refresh();
  const mr=$('#lrMetaRow');if(mr&&mr.parentNode)mr.parentNode.insertBefore(row,mr);else{const s=$('#strip');s&&s.parentNode&&s.parentNode.insertBefore(row,s);}
  const _bs2=buildStrip;buildStrip=function(){_bs2.apply(this,arguments);const v=cs.value;if(cs.options[0]&&!/__/.test(v))cs.options[0].text='所有照片（'+L.photos.length+'）';};
  reg('photo.sort','照片排序','by（added 加入順序／time 拍攝時間／name 檔名／rating 星等／flag 旗標／edited 有調過／label 顏色標籤）, reverse',async a=>{const r=await doSort(a.by||'added',!!a.reverse);ss.value=sortBy;rb.textContent=rev?'↑':'↓';return r;});
  reg('collection.create','建立相簿','name, ids（一起放進去的照片，可省略）',a=>{const n=mkColl(a.name);if(Array.isArray(a.ids))addTo(n,L.photos.filter(p=>a.ids.includes(p.id)));refresh();return n;});
  reg('collection.add','把照片放進相簿（沒有就建立）','name, ids（不給＝選取的或目前這張）',a=>addTo(a.name,Array.isArray(a.ids)?L.photos.filter(p=>a.ids.includes(p.id)):targets()));
  reg('collection.remove','把照片從相簿拿掉','name, ids',a=>removeFrom(a.name,Array.isArray(a.ids)?L.photos.filter(p=>a.ids.includes(p.id)):targets()));
  reg('collection.delete','刪掉相簿（照片不會被刪）','name',a=>{delColl(a.name);return true;});
  reg('collection.show','只看某本相簿的照片（空白＝全部）','name',a=>showColl(a.name||''));
  reg('collection.list','列出相簿','',()=>Object.keys(CO).map(n=>({name:n,count:CO[n].length,here:L.photos.filter(p=>CO[n].includes(idOf(p))).map(p=>p.id)})));
  window.lrColl={doSort,addTo,showColl};
})();
/* v237 直方圖拖曳＋曲線在照片上拖曳（像 Lightroom：直方圖分五區，左右拖＝改黑色／陰影／曝光度／亮部／白色；曲線旁的 ◎ 按下後在照片上點住上下拖＝改那個亮度的曲線）。
   直方圖：滑過時那一區變亮、左上寫名字（histogram 包一層畫），拖曳 dx（畫布寬的比例）×200（曝光度 ×300）加到原本的值，放開 commit 一次。
   曲線：pickAt(x,y,true)＝曲線之前的顏色，取亮度當輸入 x；曲線上 x 附近 6 以內有點就移它，沒有就照目前曲線的值加一個點，往上拖變亮（每像素 0.6）。曲線圖上畫一條黃色直線標出這個亮度。 */
(function(){
  const ZONES=[['bl','黑色',0,.12],['sh','陰影',.12,.38],['exp','曝光度',.38,.66],['hi','亮部',.66,.88],['wh','白色',.88,1]];
  const zoneAt=f=>ZONES.find(z=>f>=z[2]&&f<=z[3])||ZONES[2];let hov=null,drag=null;
  const _h=histogram;histogram=function(){_h.apply(this,arguments);const z=drag?drag.z:hov;if(!z||!cur())return;const c=$('#hist'),x=c.getContext('2d');x.fillStyle='rgba(255,255,255,.10)';x.fillRect(z[2]*c.width,0,(z[3]-z[2])*c.width,c.height);
    const v=Math.round(cur().s[z[0]]||0);x.font='600 11px system-ui,sans-serif';x.fillStyle='#fff';x.fillText(z[1]+' '+(z[0]==='exp'?(v>0?'+':'')+(v/100).toFixed(2):(v>0?'+':'')+v),6,13);};
  const H=$('#hist');H.style.cursor='ew-resize';H.title='左右拖曳：左邊＝黑色、陰影，中間＝曝光度，右邊＝亮部、白色';
  const frac=e=>{const r=H.getBoundingClientRect();return Math.max(0,Math.min(1,(e.clientX-r.left)/r.width));};
  H.addEventListener('pointermove',e=>{if(drag){const p=cur();if(!p)return;const r=H.getBoundingClientRect(),dx=(e.clientX-drag.x0)/r.width,k=drag.z[0],lim=NUM[k]||[-100,100];p.s[k]=Math.round(Math.max(lim[0],Math.min(lim[1],drag.v0+dx*(k==='exp'?300:200))));render();if(typeof syncUI==='function')syncUI();histogram();return;}
    const z=zoneAt(frac(e));if(z!==hov){hov=z;histogram();}});
  H.addEventListener('pointerleave',()=>{if(!drag){hov=null;histogram();}});
  H.addEventListener('pointerdown',e=>{const p=cur();if(!p)return;e.preventDefault();const z=zoneAt(frac(e));drag={z,x0:e.clientX,v0:+p.s[z[0]]||0};H.setPointerCapture(e.pointerId);});
  const up=()=>{if(!drag)return;const p=cur(),ch=p&&(+p.s[drag.z[0]]||0)!==drag.v0;drag=null;if(ch)commit();histogram();};H.addEventListener('pointerup',up);H.addEventListener('pointercancel',up);
  function histAdjust(zone,delta){const p=cur();if(!p)throw new Error('請先加入照片');const z=ZONES.find(q=>q[0]===zone||q[1]===zone);if(!z)throw new Error('區域要是 bl／sh／exp／hi／wh');const lim=NUM[z[0]]||[-100,100];p.s[z[0]]=Math.round(Math.max(lim[0],Math.min(lim[1],(+p.s[z[0]]||0)+(+delta||0))));return{[z[0]]:p.s[z[0]]};}
  reg('develop.histogram','在直方圖上調（黑色／陰影／曝光度／亮部／白色）','zone（bl／sh／exp／hi／wh 或中文）, delta（加多少，曝光度 100＝1 格）',a=>histAdjust(a.zone,a.delta));
  /* 曲線 */
  let mark=null;const lum=c=>Math.round(c[0]*.2126+c[1]*.7152+c[2]*.0722);
  function curvePoint(fx,fy,delta,ch){const p=cur();if(!p)throw new Error('請先加入照片');ch=ch||cvCh||'rgb';const x0=Math.max(1,Math.min(254,lum(pickAt(fx,fy,true))));const c=cpCv(p.s.cv)||{};const a=(c[ch]||[[0,0],[255,255]]).map(q=>[...q]);const lut=curveLut(a);
    let i=a.findIndex(q=>Math.abs(q[0]-x0)<=6);if(i<0){a.push([x0,Math.round(lut[x0])]);a.sort((p,q)=>p[0]-q[0]);i=a.findIndex(q=>q[0]===x0);}
    const lo=i>0?a[i-1][1]:0,hi=i<a.length-1?a[i+1][1]:255;a[i][1]=Math.round(Math.max(0,Math.min(255,a[i][1]+(+delta||0))));void lo;void hi;c[ch]=a;p.s.cv=c;mark=a[i][0];return{x:a[i][0],y:a[i][1],channel:ch};}
  const _dc=drawCurve;drawCurve=function(){_dc.apply(this,arguments);const cv=$('#cvCanvas');if(!cv||mark==null)return;const x=cv.getContext('2d'),W=cv.width;x.strokeStyle='#ffd23f';x.lineWidth=2;x.setLineDash([6,5]);x.beginPath();x.moveTo(mark/255*W,0);x.lineTo(mark/255*W,W);x.stroke();x.setLineDash([]);};
  let cvd=null;
  $('#view').addEventListener('pointerdown',e=>{if(L.pick!=='cv'||!cur())return;e.preventDefault();e.stopImmediatePropagation();const [fx,fy]=viewXY(e);const ch=cvCh||'rgb';const p=cur();cvd={fx,fy,y0:e.clientY,ch,base:cpCv(p.s.cv),last:0};try{curvePoint(fx,fy,0,ch);render();drawCurve();}catch(er){toast(er.message);cvd=null;return;}$('#view').setPointerCapture(e.pointerId);},true);
  $('#view').addEventListener('pointermove',e=>{if(!cvd)return;e.stopImmediatePropagation();const p=cur();const d=Math.round((cvd.y0-e.clientY)*.6);p.s.cv=cpCv(cvd.base);curvePoint(cvd.fx,cvd.fy,d,cvd.ch);render();drawCurve();},true);
  const cup=e=>{if(!cvd)return;e.stopImmediatePropagation();cvd=null;commit();toast('曲線已調整（按 Esc 或再按一次 ◎ 結束）');};$('#view').addEventListener('pointerup',cup,true);$('#view').addEventListener('pointercancel',cup,true);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&L.pick==='cv'){stopPick();mark=null;drawCurve();btnSync();}},true);
  function btnSync(){document.querySelectorAll('.cvTat').forEach(b=>b.classList.toggle('on',L.pick==='cv'));}
  const addTat=top=>{if(!top||top.querySelector('.cvTat'))return;const b=el('button','cvTat','◎');b.title='在照片上點住上下拖：直接改那個亮度的曲線（往上＝變亮）';b.onclick=()=>{startPick('cv');btnSync();if(L.pick==='cv')toast('在照片上點住你想改的地方，上下拖');else{mark=null;drawCurve();}};top.append(b);};const _cu=curveUI;curveUI=function(){const w=_cu.apply(this,arguments);try{addTat(w.querySelector('.cvTop'));}catch(e){}return w;};document.querySelectorAll('.cvTop').forEach(addTat);
  const _sp=stopPick;stopPick=function(){_sp.apply(this,arguments);btnSync();};
  reg('develop.curvePoint','在照片上的某一點改曲線（像曲線的「在照片上拖曳」）','x, y（照片上的位置 0-1）, delta（往上＝變亮，0-255 的單位）, channel（rgb／r／g／b）',a=>curvePoint(+a.x,+a.y,a.delta,a.channel));
  window.lrHistDrag={histAdjust,curvePoint,ZONES};
})();
/* v243 參考照片（像相片管理軟體的「參照檢視」）＋照參考配合曝光和顏色：
   先把一張調好的照片設成參考（`L.refId`），換到別張時畫面左下角浮一個 `#refPan` 顯示參考照片（照它自己的調整畫出來），
   下面寫「目前這張跟參考比」：亮多少格（Lab 亮度換算約略的格數）、偏暖／偏冷、偏綠／偏洋紅。
   「配合參考」＝每張照片輪流二分搜尋曝光（對亮度 L*）、色溫（對 b*）、色調（對 a*）三輪，算的是整張平均（160px），不懂主體，所以參考跟目標的內容差很多時（例如白牆 vs 夜景）會配得怪，要照實講。 */
(function(){
  const lab=(r,g,b)=>{const f=v=>{v/=255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);};const R=f(r),G=f(g),B=f(b);let X=(R*.4124+G*.3576+B*.1805)/.95047,Y=R*.2126+G*.7152+B*.0722,Z=(R*.0193+G*.1192+B*.9505)/1.08883;
    const h=t=>t>.008856?Math.cbrt(t):7.787*t+16/116;const fx=h(X),fy=h(Y),fz=h(Z);return[116*fy-16,500*(fx-fy),200*(fy-fz)];};
  async function meanLab(p,s,side=160){if(window.brushPreload)await brushPreload(s);if(!GX)GX=makeGL(document.createElement('canvas'));if(!GX)throw new Error('這台電腦的瀏覽器不能做調色預覽');
    const src=geom(p,s,side);GX.upload(src);GX.draw(s,false);const c=document.createElement('canvas');c.width=src.width;c.height=src.height;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(GX.canvas,0,0,c.width,c.height);
    const d=x.getImageData(0,0,c.width,c.height).data;let L=0,A=0,B=0,n=0,LA=0,n2=0;for(let i=0;i<d.length;i+=4){const q=lab(d[i],d[i+1],d[i+2]);L+=q[0];/* 顏色只看沒有爆掉、沒有死黑的地方 */if(q[0]>4&&q[0]<97){A+=q[1];B+=q[2];n2++;}n++;}
    return[L/n,n2?A/n2:0,n2?B/n2:0];}
  const ev=(a,b)=>{/* L* 差換成約略的格數：Y 比例的 log2 */const y=v=>v>8?Math.pow((v+16)/116,3):v/903.3;return Math.log2(Math.max(1e-4,y(a))/Math.max(1e-4,y(b)));};
  async function bs(p,s,key,goal,idx,lo,hi,steps=9){const f=async v=>{s[key]=v;return (await meanLab(p,s))[idx];};const flo=await f(lo),fhi=await f(hi),up=fhi>=flo;
    for(let k=0;k<steps;k++){const m=(lo+hi)/2,v=await f(m);if((v<goal)===up)lo=m;else hi=m;}s[key]=Math.round((lo+hi)/2);return s[key];}
  async function matchRef(ids,refId,o={}){const ref=L.photos.find(p=>p.id===(refId!=null?+refId:L.refId));if(!ref)throw new Error('先設一張參考照片');
    const list=(ids&&ids.length?ids.map(Number):(L.sel&&[...L.sel].length>1?[...L.sel]:[L.cur])).map(id=>L.photos.find(p=>p.id===id)).filter(p=>p&&p!==ref);if(!list.length)throw new Error('先換到要配合的照片（或多選幾張），參考照片自己不用配');
    const g=await meanLab(ref,ref.s),out=[];
    for(const p of list){const s=cps(p.s),from={exp:s.exp||0,temp:s.temp||0,tint:s.tint||0};
      for(let r=0;r<(o.color===false?1:3);r++){await bs(p,s,'exp',g[0],0,-300,300);if(o.color===false)break;await bs(p,s,'temp',g[2],2,-100,100,8);await bs(p,s,'tint',g[1],1,-100,100,8);}
      const got=await meanLab(p,s);p.s.exp=s.exp;if(o.color!==false){p.s.temp=s.temp;p.s.tint=s.tint;}
      out.push({id:p.id,name:p.name,from,to:{exp:p.s.exp,temp:p.s.temp,tint:p.s.tint},diff:{L:+(got[0]-g[0]).toFixed(1),a:+(got[1]-g[1]).toFixed(1),b:+(got[2]-g[2]).toFixed(1)}});}
    commit();buildStrip();syncUI();render();upd(true);return{ref:ref.name,goal:g.map(v=>+v.toFixed(1)),photos:out};}
  let pan=null,refKey='',statT=0;
  function panel(){if(pan)return pan;pan=el('div','refPan');pan.id='refPan';pan.style.cssText='position:absolute;left:10px;bottom:10px;z-index:30;width:30%;min-width:180px;max-width:420px;background:rgba(18,19,22,.92);border:1px solid #444;border-radius:12px;padding:8px;color:#eee;font-size:12px;box-shadow:0 6px 24px #0008';
    pan.innerHTML='<div style="display:flex;gap:6px;align-items:center;margin-bottom:6px"><b style="flex:1" class="rpN">參考照片</b><select class="rpSz"><option value="22">小</option><option value="30" selected>中</option><option value="45">大</option></select><button class="rpX" title="關閉參考照片">✕</button></div><canvas class="rpC" style="width:100%;border-radius:6px;display:block;background:#000"></canvas><div class="rpS" style="margin:6px 0;line-height:1.5"></div><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="rpM">配合參考（曝光＋顏色）</button><button class="rpE">只配曝光</button></div>';
    pan.querySelector('.rpX').onclick=()=>setRef(null);pan.querySelector('.rpSz').onchange=e=>{pan.style.width=e.target.value+'%';e.target.blur();};
    const go=async c=>{try{toast('配合中…');const r=await matchRef(null,null,{color:c});const p=r.photos[0];toast(r.photos.length>1?`已配合 ${r.photos.length} 張`:`曝光 ${p.to.exp}、色溫 ${p.to.temp}、色調 ${p.to.tint}`);}catch(e){toast(e.message);}};
    pan.querySelector('.rpM').onclick=()=>go(true);pan.querySelector('.rpE').onclick=()=>go(false);$('#stage').append(pan);return pan;}
  async function upd(force){const ref=L.photos.find(p=>p.id===L.refId);if(!ref||L.cur===L.refId){if(pan)pan.style.display='none';return;}const P=panel();P.style.display='';
    const k=ref.id+'|'+JSON.stringify(ref.s);if(force||k!==refKey){refKey=k;P.querySelector('.rpN').textContent='參考：'+ref.name;const src=geom(ref,ref.s,800);if(!GX)GX=makeGL(document.createElement('canvas'));GX.upload(src);GX.draw(ref.s,false);const c=P.querySelector('.rpC');c.width=src.width;c.height=src.height;c.getContext('2d').drawImage(GX.canvas,0,0,c.width,c.height);}
    const p=cur();if(!p)return;const [a,b]=await Promise.all([meanLab(ref,ref.s),meanLab(p,p.s)]);const e=ev(b[0],a[0]),db=b[2]-a[2],da=b[1]-a[1];
    const t=[Math.abs(e)<.1?'亮度差不多':`比參考${e>0?'亮':'暗'} ${Math.abs(e).toFixed(1)} 格`,Math.abs(db)<1.5?'冷暖差不多':`偏${db>0?'暖（黃）':'冷（藍）'} ${Math.abs(db).toFixed(1)}`,Math.abs(da)<1.5?'':`偏${da>0?'洋紅':'綠'} ${Math.abs(da).toFixed(1)}`].filter(Boolean);
    P.querySelector('.rpS').textContent='目前這張：'+t.join('，');P.dataset.ev=e.toFixed(2);P.dataset.db=db.toFixed(2);P.dataset.da=da.toFixed(2);}
  function setRef(id){L.refId=id==null?null:+id;if(L.refId==null&&pan){pan.remove();pan=null;}refKey='';upd(true);const b=$('#bRef');if(b)b.classList.toggle('on',L.refId!=null);}
  const _r=render;render=function(){const r=_r.apply(this,arguments);if(L.refId!=null){clearTimeout(statT);statT=setTimeout(()=>upd(false).catch(()=>{}),350);}return r;};
  reg('view.reference','設定參考照片：之後換到別張時，畫面左下角會顯示參考照片和「比參考亮／暗、偏暖／冷」','id（照片 id；不給＝目前這張；null 或 off:true＝關掉）',a=>{if(a.off||a.id===null)setRef(null);else{const id=a.id!=null?+a.id:L.cur;if(!L.photos.some(p=>p.id===id))throw new Error('找不到這張照片');setRef(id);}return{ref:L.refId};});
  reg('develop.matchReference','照參考照片配合曝光（和色溫色調）：輪流試算讓整張平均亮度、冷暖、綠洋紅跟參考一樣','ids（不給＝多選的或目前這張）, ref（參考照片 id，不給＝已設的參考）, color（false＝只配曝光）',a=>matchRef(a.ids,a.ref,{color:a.color}));
  const anchor=document.getElementById('bMatchExp')||document.getElementById('bSync');if(anchor){const b=el('button','','參考照片');b.id='bRef';b.title='把目前這張設成參考照片，換到別張時可以對照、一鍵配合曝光和顏色（Shift+R）';
    b.onclick=async()=>{if(!cur())return toast('請先加入照片');if(L.refId==null){setRef(L.cur);toast('已設成參考照片：換到別張就會在左下角對照');return;}
      const v=await rabyChoose('參考照片',[['set','把目前這張設成參考','換掉原本的參考'],['off','關掉參考照片','']]);if(v==='set'){setRef(L.cur);toast('已設成參考照片');}else if(v==='off')setRef(null);};anchor.after(b);}
  document.addEventListener('keydown',e=>{if(e.shiftKey&&!e.ctrlKey&&!e.altKey&&(e.key==='R'||e.key==='r')&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName||'')){if(!cur())return;e.preventDefault();e.stopImmediatePropagation();setRef(L.refId===L.cur?null:L.cur);toast(L.refId!=null?'已設成參考照片':'關掉參考照片');}},true);
  window.lrRef={meanLab,matchRef,setRef,upd};
})();
/* v249 網頁相簿（像相片軟體的「網頁模組」，做法自己寫）：把照片照各自的調整輸出成一個資料夾（ZIP）：index.html＋images／thumbs，
   解壓縮後點 index.html 就能看（不用網路、不用任何套件），也可以整個資料夾放到自己的網站。網頁有格子縮圖、點開大圖、左右鍵或滑動換張、
   可選「讓客戶挑片」：每張有愛心，客戶挑完按「複製我挑的檔名」貼給你（挑的結果只存在客戶自己的瀏覽器）。可加文字浮水印（畫在大圖上）。 */
(function(){
  const KEY='raby_lr_web';const D={title:'',sub:'',long:2048,thumb:480,q:86,theme:'dark',cap:'name',stars:false,pick:true,wm:'',which:'auto'};
  const cfg=()=>{try{return Object.assign({},D,JSON.parse(localStorage.getItem(KEY)||'{}'));}catch(e){return Object.assign({},D);}};
  const save=o=>{try{localStorage.setItem(KEY,JSON.stringify(o));}catch(e){}};
  const H=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function listOf(w,ids){if(Array.isArray(ids))return L.photos.filter(p=>ids.includes(p.id));const vis=window.lrVisible?lrVisible():L.photos;const sel=vis.filter(p=>L.sel.has(p.id));
    if(w==='sel')return sel;if(w==='all')return vis;return sel.length>1?sel:vis;}
  async function render(p,side){if(window.brushPreload)await brushPreload(p.s);await lrBm.ensure(p,side);if(!GX)GX=makeGL(document.createElement('canvas'));const src=geom(p,p.s,side);GX.upload(src);GX.draw(p.s,false);
    const c=document.createElement('canvas');c.width=src.width;c.height=src.height;c.getContext('2d').drawImage(GX.canvas,0,0,c.width,c.height);return c;}
  function scaleTo(c,long){const k=Math.min(1,long/Math.max(c.width,c.height));if(k>=1)return c;const o=document.createElement('canvas');o.width=Math.max(1,Math.round(c.width*k));o.height=Math.max(1,Math.round(c.height*k));const x=o.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(c,0,0,o.width,o.height);return o;}
  function mark(c,t){if(!t)return c;const x=c.getContext('2d'),fs=Math.max(12,Math.round(Math.min(c.width,c.height)*.03));x.font=`600 ${fs}px system-ui,sans-serif`;x.textAlign='right';x.textBaseline='bottom';x.shadowColor='rgba(0,0,0,.45)';x.shadowBlur=fs*.3;x.fillStyle='rgba(255,255,255,.75)';x.fillText(t,c.width-fs*.8,c.height-fs*.7);return c;}
  const blobOf=(c,q)=>new Promise(r=>c.toBlob(r,'image/jpeg',q/100));
  function page(o,items){const dark=o.theme!=='light',bg=dark?'#121212':'#fafafa',fg=dark?'#eee':'#222',mut=dark?'#999':'#777',card=dark?'#1d1d1d':'#fff';
    const data=JSON.stringify(items).replace(/</g,'\\u003c');
    return `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${H(o.title||'相簿')}</title><style>
*{box-sizing:border-box}body{margin:0;background:${bg};color:${fg};font:15px/1.5 system-ui,-apple-system,"PingFang TC","Microsoft JhengHei",sans-serif}
header{padding:40px 24px 18px;text-align:center}h1{margin:0;font-size:28px;font-weight:600;letter-spacing:.04em}header p{margin:6px 0 0;color:${mut}}
.bar{display:flex;gap:10px;justify-content:center;align-items:center;flex-wrap:wrap;color:${mut};font-size:13px;margin-bottom:8px}.bar button{background:${card};color:${fg};border:1px solid ${mut}55;border-radius:999px;padding:6px 14px;font:inherit;cursor:pointer}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px;padding:10px 18px 60px;max-width:1600px;margin:0 auto}
figure{margin:0;background:${card};border-radius:10px;overflow:hidden;position:relative;cursor:zoom-in}figure img{display:block;width:100%;aspect-ratio:var(--ar);object-fit:cover;background:${mut}22}
figcaption{padding:6px 10px;font-size:12px;color:${mut};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.st{color:#e0a400}
.hb{position:absolute;top:8px;right:8px;width:34px;height:34px;border-radius:50%;border:0;background:#0006;color:#fff;font-size:18px;cursor:pointer;line-height:34px}.hb.on{background:#e8455e}
#lb{position:fixed;inset:0;background:#000e;display:none;align-items:center;justify-content:center;z-index:9;touch-action:pan-y}#lb.on{display:flex}#lb img{max-width:94vw;max-height:86vh;object-fit:contain;box-shadow:0 10px 40px #000}
#lb .nv{position:absolute;top:50%;transform:translateY(-50%);background:#fff2;color:#fff;border:0;width:48px;height:64px;font-size:28px;cursor:pointer;border-radius:10px}#lb .pv{left:14px}#lb .nx{right:14px}
#lb .x{position:absolute;top:12px;right:16px;background:none;border:0;color:#fff;font-size:30px;cursor:pointer}#lb .cp{position:absolute;bottom:14px;left:0;right:0;text-align:center;color:#ccc;font-size:13px}#lb .hb{top:auto;bottom:10px;right:18px}
footer{text-align:center;color:${mut};font-size:12px;padding:0 0 30px}</style></head><body>
<header><h1>${H(o.title||'相簿')}</h1>${o.sub?`<p>${H(o.sub)}</p>`:''}</header>
${o.pick?`<div class="bar"><span>點每張右上角的 ♥ 挑照片，已挑 <b id="pc">0</b> 張</span><button id="cpy">複製我挑的檔名</button><button id="onlyp">只看挑的</button></div>`:''}
<main id="g"></main><div id="lb"><button class="x" aria-label="關閉">×</button><button class="nv pv" aria-label="上一張">‹</button><img alt=""><button class="nv nx" aria-label="下一張">›</button>${o.pick?'<button class="hb" aria-label="挑這張">♥</button>':''}<div class="cp"></div></div>
<footer>${items.length} 張照片</footer>
<script>(function(){var P=${data},PICK=${o.pick?'true':'false'},K='raby-gallery-'+location.pathname+'|'+${JSON.stringify(String(o.title||''))},S={},only=false,cur=0;try{S=JSON.parse(localStorage.getItem(K)||'{}')}catch(e){}
var g=document.getElementById('g'),lb=document.getElementById('lb'),li=lb.querySelector('img'),cp=lb.querySelector('.cp');function sv(){try{localStorage.setItem(K,JSON.stringify(S))}catch(e){}var n=Object.keys(S).length,e=document.getElementById('pc');if(e)e.textContent=n}
function vis(){return P.filter(function(p){return!only||S[p.n]})}function build(){g.textContent='';vis().forEach(function(p){var f=document.createElement('figure'),i=document.createElement('img');i.loading='lazy';i.src=p.t;i.alt=p.c||p.n;f.style.setProperty('--ar',p.w+'/'+p.h);f.appendChild(i);
if(p.c||p.s){var c=document.createElement('figcaption');c.textContent=p.c||'';if(p.s){var s=document.createElement('span');s.className='st';s.textContent=(p.c?'  ':'')+'\\u2605'.repeat(p.s);c.appendChild(s)}f.appendChild(c)}
if(PICK){var b=document.createElement('button');b.className='hb'+(S[p.n]?' on':'');b.textContent='\\u2665';b.onclick=function(e){e.stopPropagation();tog(p);b.classList.toggle('on',!!S[p.n])};f.appendChild(b)}f.onclick=function(){open(vis().indexOf(p))};g.appendChild(f)})}
function tog(p){if(S[p.n])delete S[p.n];else S[p.n]=1;sv()}function show(){var L=vis(),p=L[cur];if(!p)return;li.src=p.i;cp.textContent=(cur+1)+' / '+L.length+(p.c?'  \\u00b7  '+p.c:'');var h=lb.querySelector('.hb');if(h)h.classList.toggle('on',!!S[p.n])}
function open(i){cur=i;lb.classList.add('on');show()}function close(){lb.classList.remove('on');build()}function go(d){var n=vis().length;cur=(cur+d+n)%n;show()}
lb.querySelector('.x').onclick=close;lb.querySelector('.pv').onclick=function(){go(-1)};lb.querySelector('.nx').onclick=function(){go(1)};lb.onclick=function(e){if(e.target===lb)close()};
var hb=lb.querySelector('.hb');if(hb)hb.onclick=function(){tog(vis()[cur]);show()};document.addEventListener('keydown',function(e){if(!lb.classList.contains('on'))return;if(e.key==='ArrowLeft')go(-1);else if(e.key==='ArrowRight')go(1);else if(e.key==='Escape')close()});
var sx=null;lb.addEventListener('touchstart',function(e){sx=e.touches[0].clientX},{passive:true});lb.addEventListener('touchend',function(e){if(sx==null)return;var d=e.changedTouches[0].clientX-sx;if(Math.abs(d)>50)go(d<0?1:-1);sx=null});
var cy=document.getElementById('cpy');if(cy)cy.onclick=function(){var t=P.filter(function(p){return S[p.n]}).map(function(p){return p.n}).join('\\n');if(!t){alert('還沒有挑照片');return}(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(function(){cy.textContent='已複製 '+t.split('\\n').length+' 個檔名'},function(){prompt('複製下面的檔名：',t.replace(/\\n/g,', '))})};
var op=document.getElementById('onlyp');if(op)op.onclick=function(){only=!only;op.textContent=only?'看全部':'只看挑的';build()};sv();build()})();</script></body></html>`;}
  async function make(a){const o=Object.assign(cfg(),a||{});o.long=Math.max(640,Math.min(4096,+o.long||2048));o.thumb=Math.max(160,Math.min(1024,+o.thumb||480));o.q=Math.max(50,Math.min(98,+o.q||86));
    const list=listOf(o.which,a&&a.ids);if(!list.length)throw new Error('沒有照片可以放（篩選條件下是空的）');if(list.length>500)throw new Error('一次最多 500 張');
    const files=[],items=[],used=new Set();
    for(let i=0;i<list.length;i++){const p=list[i];if(a&&a.onProgress)a.onProgress(i,list.length);let base=String(p.name||('photo'+(i+1))).replace(/\.[^.]+$/,'').replace(/[\\/:*?"<>|#%]/g,'_')||('photo'+(i+1));let nm=base,k=2;while(used.has(nm.toLowerCase()))nm=base+'-'+k++;used.add(nm.toLowerCase());
      const full=await render(p,o.long),big=mark(scaleTo(full,o.long),o.wm),th=scaleTo(big,o.thumb);
      files.push({name:'images/'+nm+'.jpg',blob:await blobOf(big,o.q)},{name:'thumbs/'+nm+'.jpg',blob:await blobOf(th,Math.min(o.q,82))});
      const r=p.rt||{};items.push({n:p.name||nm,i:'images/'+encodeURIComponent(nm)+'.jpg',t:'thumbs/'+encodeURIComponent(nm)+'.jpg',w:big.width,h:big.height,c:o.cap==='name'?(p.name||nm):'',s:o.stars?(r.st||0):0});await new Promise(r=>setTimeout(r,0));}
    files.unshift({name:'index.html',blob:new Blob([page(o,items)],{type:'text/html'})});const blob=await rabyZip(files);const name=(o.title||'網頁相簿').replace(/[\\/:*?"<>|]/g,'_')+'.zip';
    if(!(a&&a.noDownload))download(blob,name);return{photos:list.length,bytes:blob.size,name,files:files.map(f=>f.name),blob:a&&a.noDownload?blob:undefined,html:a&&a.noDownload?page(o,items):undefined};}
  function ui(){const o=cfg();const dl=document.createElement('dialog');dl.className='wgDlg';dl.style.cssText='background:var(--panel,#222);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:14px;padding:16px;min-width:340px';
    const sel=(k,opts)=>`<select data-k="${k}">${opts.map(([v,t])=>`<option value="${v}"${String(o[k])===String(v)?' selected':''}>${t}</option>`).join('')}</select>`;
    const vis=window.lrVisible?lrVisible():L.photos,ns=vis.filter(p=>L.sel.has(p.id)).length;
    dl.innerHTML=`<h3 style="margin:0 0 10px">網頁相簿（給客戶看、挑片）</h3><div style="display:grid;grid-template-columns:auto 1fr;gap:8px 10px;align-items:center">
      <span>照片</span>${sel('which',[['auto',ns>1?`選取的 ${ns} 張`:`目前看得到的 ${vis.length} 張`],['all',`目前看得到的 ${vis.length} 張`],['sel',`選取的 ${ns} 張`]])}
      <span>標題</span><input data-k="title" value="${H(o.title)}" placeholder="例如：王小姐 婚紗初選">
      <span>副標</span><input data-k="sub" value="${H(o.sub)}" placeholder="例如：2026.12 台北">
      <span>大圖</span><span>${sel('long',[['1600','長邊 1600'],['2048','長邊 2048'],['3000','長邊 3000']])} ${sel('q',[['80','品質 80'],['86','品質 86'],['92','品質 92']])}</span>
      <span>外觀</span>${sel('theme',[['dark','深色'],['light','淺色']])}
      <span>每張下面</span><span>${sel('cap',[['name','檔名'],['none','不顯示']])} <label><input type="checkbox" data-k="stars"${o.stars?' checked':''}> 星等</label></span>
      <span>挑片</span><label><input type="checkbox" data-k="pick"${o.pick?' checked':''}> 讓客戶按愛心挑照片、複製檔名給你</label>
      <span>浮水印</span><input data-k="wm" value="${H(o.wm)}" placeholder="空白＝不加，例如：© RiDEA"></div>
      <p class="wgInfo" style="opacity:.75;font-size:12px;margin:10px 0"></p><div style="display:flex;gap:8px;justify-content:flex-end"><button data-x>取消</button><button data-ok class="pri">做成 ZIP</button></div>`;
    document.body.append(dl);const rd=()=>{const r=Object.assign({},o);dl.querySelectorAll('[data-k]').forEach(e=>{const k=e.dataset.k;r[k]=e.type==='checkbox'?e.checked:/^(long|q)$/.test(k)?+e.value:e.value;});return r;};
    const info=()=>{const r=rd(),n=listOf(r.which).length;dl.querySelector('.wgInfo').textContent=`${n} 張照片。解壓縮後點 index.html 就能看（不用網路），也可以整個資料夾放到自己的網站。挑片結果只存在客戶自己的瀏覽器，要請客戶按「複製我挑的檔名」傳給你。`;};
    dl.addEventListener('input',info);dl.addEventListener('change',info);info();dl.querySelector('[data-x]').onclick=()=>{dl.close();dl.remove();};
    dl.querySelector('[data-ok]').onclick=async()=>{const r=rd();save(r);const b=dl.querySelector('[data-ok]');b.disabled=true;
      try{const res=await make(Object.assign({},r,{onProgress:(i,n)=>{b.textContent=`輸出中 ${i+1}/${n}`;}}));toast(`網頁相簿完成：${res.photos} 張（${(res.bytes/1048576).toFixed(1)} MB）`);}catch(e){toast(e.message);}dl.close();dl.remove();};
    dl.addEventListener('keydown',e=>e.stopPropagation());dl.showModal();}
  const ref=document.getElementById('bSheet')||document.getElementById('bSurvey');if(ref){const b=el('button','','網頁相簿');b.id='bWebGal';b.title='把照片做成可以直接點開看的網頁相簿（ZIP），客戶可以按愛心挑片';b.onclick=()=>{if(!L.photos.length)return toast('請先加入照片');ui();};ref.after(b);}
  reg('export.webGallery','把照片做成網頁相簿（index.html＋大圖＋縮圖的 ZIP），可讓客戶挑片','ids、which（auto／all／sel）、title、sub、long（大圖長邊）、thumb、q（品質）、theme（dark／light）、cap（name／none）、stars、pick、wm（浮水印文字）、noDownload',a=>make(a||{}));
  window.lrWebGallery={make,page};
})();
/* v255 匯出大小和格式（像照片管理軟體的匯出：長邊／短邊／百萬像素／寬×高／印刷尺寸＋解析度、TIFF、WebP、不放大）：
   設定 localStorage `raby_lr_size`＝{mode:'preset'|'long'|'short'|'mp'|'wh'|'print',long,short,mp,w,h,cw,ch（公分）,ppi,enlarge}。
   做法：mode 不是 preset 時 renderBlob 先用原尺寸算（#expSide 暫時當作原尺寸），在 lrPost（輸出銳利化、浮水印）之前把畫布縮到要的大小（一次縮一半以內，畫質好），所以銳利化照最後大小算。
   格式：JPG（JFIF 寫入解析度 ppi，印刷店看得到）、PNG（pHYs 寫解析度）、WebP、TIFF（自己寫：8 位元 RGB 不壓縮，帶解析度）。 */
(function(){
  const KEY='raby_lr_size';const DEF={mode:'preset',long:3000,short:1080,mp:12,w:1920,h:1080,cw:15,ch:10,ppi:300,enlarge:false};
  let Z={...DEF};try{Z={...DEF,...JSON.parse(localStorage.getItem(KEY)||'{}')};}catch(e){}
  const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(Z));}catch(e){}};
  function scaleOf(W,H){const mx=Math.max(W,H),mn=Math.min(W,H);let s=1;
    if(Z.mode==='long')s=Z.long/mx;else if(Z.mode==='short')s=Z.short/mn;else if(Z.mode==='mp')s=Math.sqrt(Z.mp*1e6/(W*H));else if(Z.mode==='wh')s=Math.min(Z.w/W,Z.h/H);
    else if(Z.mode==='print'){let a=Z.cw/2.54*Z.ppi,b=Z.ch/2.54*Z.ppi;if((W>=H)!==(a>=b))[a,b]=[b,a];s=Math.min(a/W,b/H);}
    if(!Z.enlarge)s=Math.min(1,s);return s;}
  function resizeTo(c,w,h){let cur=c,cw=c.width,ch=c.height;while(cw/2>=w&&ch/2>=h){const t=document.createElement('canvas');t.width=Math.round(cw/2);t.height=Math.round(ch/2);const x=t.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(cur,0,0,t.width,t.height);cur=t;cw=t.width;ch=t.height;}
    const t=document.createElement('canvas');t.width=w;t.height=h;const x=t.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(cur,0,0,w,h);c.width=w;c.height=h;c.getContext('2d').drawImage(t,0,0);}
  let lastOut=null;
  const _post=window.lrPost;window.lrPost=async function(c,p){if(Z.mode!=='preset'){const s=scaleOf(c.width,c.height);if(Math.abs(s-1)>1e-3){resizeTo(c,Math.max(1,Math.round(c.width*s)),Math.max(1,Math.round(c.height*s)));}}lastOut=c;return _post?_post.apply(this,arguments):undefined;};
  /* v493：走 shared/tiffsave.js（有壓縮，也可以存印刷四色） */const isT=f=>/^image\/tiff/.test(f);
  function tiff(c,ppi){const w=c.width,h=c.height,d=c.getContext('2d').getImageData(0,0,w,h).data,n=w*h*3,ent=11,ifd=8,dataOff=ifd+2+ent*12+4,bpsOff=dataOff,resOff=bpsOff+6,img=resOff+16,buf=new ArrayBuffer(img+n),v=new DataView(buf),u=new Uint8Array(buf);
    v.setUint16(0,0x4949);v.setUint16(2,42,true);v.setUint32(4,ifd,true);v.setUint16(ifd,ent,true);let o=ifd+2;const E=(tag,type,cnt,val)=>{v.setUint16(o,tag,true);v.setUint16(o+2,type,true);v.setUint32(o+4,cnt,true);if(type===3&&cnt===1)v.setUint16(o+8,val,true);else v.setUint32(o+8,val,true);o+=12;};
    E(256,4,1,w);E(257,4,1,h);E(258,3,3,bpsOff);E(259,3,1,1);E(262,3,1,2);E(273,4,1,img);E(277,3,1,3);E(278,4,1,h);E(279,4,1,n);E(282,5,1,resOff);E(283,5,1,resOff+8);
    /* ResolutionUnit 沒寫＝預設英吋 */v.setUint32(o,0,true);
    [8,8,8].forEach((b,i)=>v.setUint16(bpsOff+i*2,b,true));v.setUint32(resOff,Math.round(ppi),true);v.setUint32(resOff+4,1,true);v.setUint32(resOff+8,Math.round(ppi),true);v.setUint32(resOff+12,1,true);
    for(let i=0,j=img;i<w*h;i++){u[j++]=d[i*4];u[j++]=d[i*4+1];u[j++]=d[i*4+2];}return new Blob([buf],{type:'image/tiff'});}
  async function jpgDpi(b,ppi){const u=new Uint8Array(await b.arrayBuffer());if(u[2]===0xFF&&u[3]===0xE0&&u[6]===0x4A&&u[7]===0x46){u[13]=1;u[14]=ppi>>8&255;u[15]=ppi&255;u[16]=ppi>>8&255;u[17]=ppi&255;}return new Blob([u],{type:'image/jpeg'});}
  const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return b=>{let c=0xFFFFFFFF;for(const x of b)c=t[(c^x)&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0;};})();
  async function pngDpi(b,ppi){const u=new Uint8Array(await b.arrayBuffer()),ppm=Math.round(ppi/0.0254),ch=new Uint8Array(21),v=new DataView(ch.buffer);v.setUint32(0,9);ch.set([0x70,0x48,0x59,0x73],4);v.setUint32(8,ppm);v.setUint32(12,ppm);ch[16]=1;v.setUint32(17,CRC(ch.subarray(4,17)));
    const at=8+25;/* IHDR 後面 */return new Blob([u.subarray(0,at),ch,u.subarray(at)],{type:'image/png'});}
  const ppiNow=()=>Z.mode==='print'?Z.ppi:(Z.ppi||300);
  const _rb=renderBlob;renderBlob=async function(p){const fs=$('#expFmt'),fmt=fs?fs.value:'image/jpeg',side=$('#expSide');let restore=null;
    if(isT(fmt)&&fs){fs.value='image/png';restore=()=>{fs.value=fmt;};}
    lastOut=null;let r;try{r=await _rb.apply(this,arguments);}finally{if(restore)restore();}
    if(!r||!r.blob)return r;const base=r.name.replace(/\.[a-z]+$/i,'');
    if(isT(fmt)&&lastOut){r.blob=window.rabyTiff?await rabyTiff.save(lastOut,{ppi:ppiNow(),cmyk:fmt==='image/tiff-cmyk'}):tiff(lastOut,ppiNow());r.name=base+'.tif';}
    else if(fmt==='image/webp'){r.name=base+'.webp';}
    else if(r.blob.type==='image/jpeg'){try{r.blob=await jpgDpi(r.blob,ppiNow());}catch(e){}}
    else if(r.blob.type==='image/png'){try{r.blob=await pngDpi(r.blob,ppiNow());}catch(e){}}
    return r;};
  // 介面：格式加 WebP／TIFF，大小加「自訂…」
  const fs=$('#expFmt'),sd=$('#expSide');if(fs){fs.append(new Option('WebP','image/webp'),new Option('TIFF（印刷四色 CMYK）','image/tiff-cmyk'),new Option('TIFF（印刷、無損）','image/tiff'));}
  let box=null;function ui(){if(!sd)return;if(![...sd.options].some(o=>o.value==='custom'))sd.append(new Option('自訂…','custom'));if(!box){box=el('div','expSz');box.id='expSz';box.style.cssText='display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:12px;margin:4px 0';sd.closest('.srow').after(box);}
    sd.value=Z.mode==='preset'?(sd.value==='custom'?'99999':sd.value):'custom';box.style.display=Z.mode==='preset'?'none':'flex';box.innerHTML='';
    const m=document.createElement('select');m.id='expMode';[['long','長邊'],['short','短邊'],['mp','總像素（百萬）'],['wh','放進寬×高'],['print','印刷尺寸（公分）']].forEach(([v,t])=>m.append(new Option(t,v)));m.value=Z.mode==='preset'?'long':Z.mode;m.onchange=()=>{Z.mode=m.value;save();ui();};box.append(m);
    const num=(k,w,st)=>{const i=document.createElement('input');i.type='number';i.step=st||1;i.value=Z[k];i.dataset.k=k;i.style.width=(w||64)+'px';i.onchange=()=>{const v=+i.value;if(v>0){Z[k]=v;save();}i.blur();hint();};return i;};
    const sp=t=>{const s=document.createElement('span');s.textContent=t;return s;};
    if(Z.mode==='long')box.append(num('long'),sp('像素'));else if(Z.mode==='short')box.append(num('short'),sp('像素'));else if(Z.mode==='mp')box.append(num('mp',56,.5),sp('百萬像素'));
    else if(Z.mode==='wh')box.append(num('w'),sp('×'),num('h'),sp('像素'));else if(Z.mode==='print')box.append(num('cw',52,.1),sp('×'),num('ch',52,.1),sp('公分'));
    box.append(sp('解析度'),num('ppi',52),sp('ppi'));const ck=document.createElement('label');const ci=document.createElement('input');ci.type='checkbox';ci.checked=!!Z.enlarge;ci.id='expEnl';ci.onchange=()=>{Z.enlarge=ci.checked;save();hint();};ck.append(ci,' 小照片也放大');box.append(ck);
    const h=document.createElement('div');h.className='hint';h.id='expSzHint';h.style.cssText='width:100%;opacity:.7';box.append(h);hint();}
  function hint(){const h=document.getElementById('expSzHint');if(!h)return;const p=typeof cur==='function'?cur():null;if(!p||!p.bm){h.textContent='';return;}const W=p.ow||p.bm.width,H=p.oh||p.bm.height,s=scaleOf(W,H),w=Math.round(W*s),hh=Math.round(H*s);
    h.textContent=`這張（未裁切）約 ${w}×${hh} 像素`+(Z.ppi?`，印出約 ${(w/Z.ppi*2.54).toFixed(1)}×${(hh/Z.ppi*2.54).toFixed(1)} 公分（${Z.ppi} ppi）`:'')+(s>=1&&!Z.enlarge&&Z.mode!=='preset'?'，原圖比較小不會放大':'');}
  if(sd){sd.addEventListener('change',()=>{if(sd.value==='custom'){if(Z.mode==='preset')Z.mode='long';}else Z.mode='preset';save();ui();});ui();}
  reg('export.size','匯出大小：長邊、短邊、總像素、放進寬×高、印刷尺寸（公分＋ppi），解析度寫進檔案','mode（preset／long／short／mp／wh／print）, long, short, mp, w, h, cw, ch（公分）, ppi, enlarge',a=>{a=a||{};
    if(a.mode!=null){if(!['preset','long','short','mp','wh','print'].includes(a.mode))throw new Error('mode 要是 preset、long、short、mp、wh、print');Z.mode=a.mode;}
    ['long','short','mp','w','h','cw','ch','ppi'].forEach(k=>{if(a[k]!=null){const v=+a[k];if(!(v>0))throw new Error(k+' 要大於 0');Z[k]=v;}});if(a.enlarge!=null)Z.enlarge=!!a.enlarge;save();ui();return{...Z};});
  reg('export.format','匯出格式：jpg／png／webp／tiff／tiff-cmyk（印刷四色）','format',a=>{const m={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',tiff:'image/tiff',tif:'image/tiff','tiff-cmyk':'image/tiff-cmyk'}[String((a||{}).format||'').toLowerCase()];if(!m)throw new Error('format 要是 jpg、png、webp、tiff');if(fs)fs.value=m;return m;});
  window.lrExportSize={scaleOf,tiff,get:()=>({...Z})};
})();

/* ---------- v261 讀入／存出 Lightroom 預設集（.xmp） ---------- */
(function(){
  const KEY='raby-lr-mypre',G='我的風格',COL=['Red','Orange','Yellow','Green','Aqua','Blue','Purple','Magenta'];
  const MAP=[['Exposure2012','exp',100],['Contrast2012','con',1],['Highlights2012','hi',1],['Shadows2012','sh',1],['Whites2012','wh',1],['Blacks2012','bl',1],['Texture','tex',1],['Clarity2012','clar',1],['Dehaze','dz',1],
    ['Vibrance','vib',1],['Saturation','sat',1],['IncrementalTemperature','temp',1],['IncrementalTint','tint',1],['Sharpness','sharp',100/150],['SharpenEdgeMasking','smask',1],['SharpenDetail','shd',1],['LuminanceSmoothing','nr',1],['ColorNoiseReduction','cnr',1],
    ['PostCropVignetteAmount','vig',1],['PostCropVignetteMidpoint','vm',1],['PostCropVignetteRoundness','vr',1],['PostCropVignetteFeather','vf',1],['PostCropVignetteHighlightContrast','vh',1],
    ['GrainAmount','grain',1],['GrainSize','gs',1],['GrainFrequency','gr',1],['DefringePurpleAmount','dfp',5],['DefringeGreenAmount','dfg',5],['PerspectiveVertical','pv',1],['PerspectiveHorizontal','ph',1],['LensManualDistortionAmount','ldist',1],['PerspectiveRotate','trr',10],['PerspectiveAspect','tra',1],['PerspectiveX','trx',1],['PerspectiveY','trY',1]];
  const KNOWN=new Set(['Version','ProcessVersion','PresetType','Cluster','UUID','SupportsAmount','SupportsAmount2','SupportsColor','SupportsMonochrome','SupportsHighDynamicRange','SupportsNormalDynamicRange','SupportsSceneReferred','SupportsOutputReferred','CameraModelRestriction','Copyright','ContactInfo','Name','ShortName','SortName','Group','Description','HasSettings','RequiresRGBTables','CameraProfile','Look','ToneCurveName2012','WhiteBalance','AutoLateralCA','LensProfileEnable','ConvertToGrayscale','Temperature','Tint','OverrideLookVignette','ToneCurvePV2012','ToneCurvePV2012Red','ToneCurvePV2012Green','ToneCurvePV2012Blue','ParametricShadows','ParametricDarks','ParametricLights','ParametricHighlights','ParametricShadowSplit','ParametricMidtoneSplit','ParametricHighlightSplit','ColorGradeBlending','ColorGradeShadowLum','ColorGradeMidtoneLum','ColorGradeHighlightLum','ColorGradeGlobalLum','ColorGradeMidtoneHue','ColorGradeMidtoneSat','ColorGradeGlobalHue','ColorGradeGlobalSat','SplitToningShadowHue','SplitToningShadowSaturation','SplitToningHighlightHue','SplitToningHighlightSaturation','SplitToningBalance','RedHue','RedSaturation','GreenHue','GreenSaturation','BlueHue','BlueSaturation','ShadowTint','HasCrop','CropTop','CropLeft','CropBottom','CropRight','CropAngle','CropConstrainToWarp','SharpenRadius','SharpenDetail','LuminanceNoiseReductionDetail','LuminanceNoiseReductionContrast','ColorNoiseReductionDetail','ColorNoiseReductionSmoothness','PostCropVignetteStyle','GrainSeed','ToneMapStrength','PerspectiveUpright','PerspectiveRotate','PerspectiveScale','PerspectiveAspect','PerspectiveX','PerspectiveY','UprightVersion','UprightCenterMode','UprightCenterNormX','UprightCenterNormY','UprightFocalMode','UprightFocalLength35mm','UprightPreview','UprightTransformCount','UprightFourSegmentsCount','VignetteAmount','VignetteMidpoint','DefringePurpleHueLo','DefringePurpleHueHi','DefringeGreenHueLo','DefringeGreenHueHi','LensManualDistortionAmount']);
  const cl=(v,a,b)=>Math.max(a,Math.min(b,v));
  function parseXmp(txt){const doc=new DOMParser().parseFromString(txt,'application/xml');if(doc.querySelector('parsererror'))throw new Error('讀不懂這個檔（要是 Lightroom 的 .xmp 預設集）');
    const NS='http://ns.adobe.com/camera-raw-settings/1.0/',A={},seq={};let name='';
    doc.querySelectorAll('*').forEach(e=>{for(const at of e.attributes)if(at.namespaceURI===NS)A[at.localName]=at.value;if(e.namespaceURI===NS){const lis=[...e.getElementsByTagNameNS('http://www.w3.org/1999/02/22-rdf-syntax-ns#','li')];
        if(/^ToneCurvePV2012/.test(e.localName))seq[e.localName]=lis.map(l=>l.textContent.split(',').map(Number));else if(e.localName==='Name'&&lis.length)name=lis[0].textContent;else if(!lis.length&&e.children.length===0)A[e.localName]=e.textContent;}});
    if(!Object.keys(A).length&&!Object.keys(seq).length)throw new Error('這個檔沒有 Lightroom 的調整設定');
    const n=k=>A[k]==null?null:parseFloat(A[k]),v={},notes=[];
    for(const[x,k,m]of MAP){const z=n(x);if(z!=null&&!isNaN(z)&&z!==0){const R=NUM[k]||[-100,100];v[k]=Math.round(cl(z*m,R[0],R[1]));}}
    {const z=n('SharpenRadius');if(z!=null&&!isNaN(z))v.shr=Math.round(cl((z-.5)/2.5*100,0,100));}
    if(v.vm===50)delete v.vm;if(v.vf===50)delete v.vf;if(v.gs===25)delete v.gs;if(v.gr===50)delete v.gr;
    if(n('IncrementalTemperature')==null&&n('Temperature')!=null){const T=n('Temperature');if(T&&A.WhiteBalance!=='As Shot'){v.temp=Math.round(cl((T-5500)/45,-100,100));notes.push('色溫是原始檔的絕對值（'+T+'K），換成約略的冷暖');}}
    if(n('IncrementalTint')==null&&n('Tint')){v.tint=Math.round(cl(n('Tint'),-100,100));}
    const bw=A.ConvertToGrayscale==='True';if(bw)v.bw=true;
    for(const[pre,key]of[['HueAdjustment','hh'],['SaturationAdjustment','hs'],['LuminanceAdjustment','hl']]){const a=COL.map(c=>Math.round(n(pre+c)||0));if(a.some(x=>x))v[key]=a;}
    if(bw){const g=COL.map(c=>Math.round(n('GrayMixer'+c)||0));if(g.some(x=>x))v.hl=g;}
    const cg={sh:[n('ColorGradeShadowHue')??n('SplitToningShadowHue')??0,n('ColorGradeShadowSat')??n('SplitToningShadowSaturation')??0,n('ColorGradeShadowLum')||0],
      mid:[n('ColorGradeMidtoneHue')||0,n('ColorGradeMidtoneSat')||0,n('ColorGradeMidtoneLum')||0],
      hi:[n('ColorGradeHighlightHue')??n('SplitToningHighlightHue')??0,n('ColorGradeHighlightSat')??n('SplitToningHighlightSaturation')??0,n('ColorGradeHighlightLum')||0],
      gl:[n('ColorGradeGlobalHue')||0,n('ColorGradeGlobalSat')||0,n('ColorGradeGlobalLum')||0],bal:Math.round(n('SplitToningBalance')||0),blend:Math.round(n('ColorGradeBlending')??50)};
    if(['sh','mid','hi','gl'].some(z=>cg[z][1]||cg[z][2])||cg.bal){for(const z of['sh','mid','hi','gl'])cg[z]=cg[z].map(Math.round);v.cg=cg;}
    const cvc={},lin=p=>p.length===2&&p[0][0]===0&&p[0][1]===0&&p[1][0]===255&&p[1][1]===255;for(const[x,ch]of[['ToneCurvePV2012','rgb'],['ToneCurvePV2012Red','r'],['ToneCurvePV2012Green','g'],['ToneCurvePV2012Blue','b']]){const p=seq[x];if(p&&p.length>=2&&!lin(p))cvc[ch]=p.map(([a,b])=>[cl(Math.round(a),0,255),cl(Math.round(b),0,255)]);}
    const pcv={hi:n('ParametricHighlights')||0,li:n('ParametricLights')||0,da:n('ParametricDarks')||0,sh:n('ParametricShadows')||0,s1:Math.round((n('ParametricShadowSplit')??25)*2.55),s2:Math.round((n('ParametricMidtoneSplit')??50)*2.55),s3:Math.round((n('ParametricHighlightSplit')??75)*2.55)};
    let cv=Object.keys(cvc).length?cvc:null;if(pcv.hi||pcv.li||pcv.da||pcv.sh){const e=window.lrEffCv?lrEffCv({pcv,cv:cv||{}}):null;if(e&&e.rgb)cv={...(cv||{}),rgb:e.rgb.map(([a,b])=>[Math.round(a),Math.round(b)])};}
    if(cv)v.cv=cv;
    const cal={rh:n('RedHue')||0,rs:n('RedSaturation')||0,gh:n('GreenHue')||0,gs:n('GreenSaturation')||0,bh:n('BlueHue')||0,bs:n('BlueSaturation')||0};if(Object.values(cal).some(x=>x))v.cal=cal;
    if(A.HasCrop==='True')notes.push('裁切沒有帶進來（每張照片不一樣）');if(A.CameraProfile&&!/Adobe (Standard|Color)/.test(A.CameraProfile))notes.push('相機描述檔「'+A.CameraProfile+'」沒有對應（我們用的是照片本身的顏色）');
    if(A.Look||doc.getElementsByTagNameNS(NS,'Look').length)notes.push('預設集裡的「描述檔／Look」（LUT 類）沒有帶進來');if(doc.getElementsByTagNameNS(NS,'MaskGroupBasedCorrections').length||doc.getElementsByTagNameNS(NS,'GradientBasedCorrections').length||doc.getElementsByTagNameNS(NS,'PaintBasedCorrections').length)notes.push('局部調整（遮罩）沒有帶進來');
    const unk=Object.keys(A).filter(k=>!KNOWN.has(k)&&!MAP.some(m=>m[0]===k)&&!/^(HueAdjustment|SaturationAdjustment|LuminanceAdjustment|GrayMixer)/.test(k)&&!/^ColorGrade(Shadow|Highlight)(Hue|Sat)$/.test(k));
    if(unk.length)notes.push('沒用到的設定：'+unk.slice(0,8).join('、')+(unk.length>8?' 等 '+unk.length+' 項':''));
    if(!name){const t=doc.getElementsByTagNameNS(NS,'Name')[0];if(t)name=t.textContent.trim();}
    return{name:name||'',v,notes};}
  function addPreset(name,v){name=String(name||'').trim().slice(0,30)||'Lightroom 預設';let all;try{all=JSON.parse(localStorage.getItem(KEY)||'[]');}catch(e){all=[];}
    if(PRESETS.some(x=>x[0]===name&&x[2]!==G))name+='（LR）';const i=all.findIndex(x=>x.name===name);if(i>=0)all[i]={name,v};else all.push({name,v});localStorage.setItem(KEY,JSON.stringify(all));
    for(let j=PRESETS.length-1;j>=0;j--)if(PRESETS[j][2]===G)PRESETS.splice(j,1);all.forEach(p=>PRESETS.unshift([p.name,p.v,G]));if(!PGROUPS.includes(G))PGROUPS.unshift(G);return name;}
  /* 存出 .xmp（給用 Lightroom 的人） */
  function toXmp(name,s){const bs=s.base||{},A={};const val=k=>(s[k]||0)-(bs[k]||0);
    for(const[x,k,m]of MAP){if(k==='ldist'||k==='pv'||k==='ph')continue;const z=val(k);if(z)A[x]=k==='exp'?(z/100).toFixed(2):String(Math.round(z/m));}
    if(s.shr!=null&&s.shr!==20)A.SharpenRadius=(.5+s.shr/100*2.5).toFixed(1);
    const sg=x=>(+x>0?'+':'')+x;['Exposure2012','Contrast2012','Highlights2012','Shadows2012','Whites2012','Blacks2012','Texture','Clarity2012','Dehaze','Vibrance','Saturation','IncrementalTemperature','IncrementalTint'].forEach(k=>{if(A[k]!=null)A[k]=sg(A[k]);});
    for(const[pre,key]of[['HueAdjustment','hh'],['SaturationAdjustment','hs'],['LuminanceAdjustment','hl']])if(s[key]&&s[key].some(x=>x))COL.forEach((c,i)=>A[(s.bw&&key==='hl'?'GrayMixer':pre)+c]=String(s[key][i]));
    if(s.bw)A.ConvertToGrayscale='True';
    if(s.cg){const g=s.cg,P={sh:'Shadow',mid:'Midtone',hi:'Highlight',gl:'Global'};for(const z in P){if(!g[z])continue;A['ColorGrade'+P[z]+'Hue']=String(Math.round(g[z][0]));A['ColorGrade'+P[z]+'Sat']=String(Math.round(g[z][1]));A['ColorGrade'+P[z]+'Lum']=String(Math.round(g[z][2]));}A.ColorGradeBlending=String(g.blend??50);A.SplitToningBalance=String(g.bal||0);}
    if(s.cal)Object.entries({rh:'RedHue',rs:'RedSaturation',gh:'GreenHue',gs:'GreenSaturation',bh:'BlueHue',bs:'BlueSaturation'}).forEach(([k,x])=>{if(s.cal[k])A[x]=String(Math.round(s.cal[k]));});
    const esc=t=>String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');const cv=window.lrEffCv?lrEffCv(s):s.cv;
    const seqX=(tag,p)=>`   <crs:${tag}>\n    <rdf:Seq>\n${p.map(([a,b])=>`     <rdf:li>${Math.round(a)}, ${Math.round(b)}</rdf:li>`).join('\n')}\n    </rdf:Seq>\n   </crs:${tag}>\n`;
    let curves='';if(cv){for(const[ch,t]of[['rgb','ToneCurvePV2012'],['r','ToneCurvePV2012Red'],['g','ToneCurvePV2012Green'],['b','ToneCurvePV2012Blue']])if(cv[ch]&&cv[ch].length>=2)curves+=seqX(t,cv[ch]);}
    const attrs=Object.entries(A).map(([k,v])=>`    crs:${k}="${esc(v)}"`).join('\n');
    return`<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="Raby Studio">\n <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">\n  <rdf:Description rdf:about=""\n    xmlns:crs="http://ns.adobe.com/camera-raw-settings/1.0/"\n    crs:PresetType="Normal"\n    crs:Cluster=""\n    crs:UUID="${[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,'0')).join('').toUpperCase()}"\n    crs:SupportsAmount="False"\n    crs:SupportsColor="True"\n    crs:SupportsMonochrome="True"\n    crs:SupportsHighDynamicRange="True"\n    crs:SupportsNormalDynamicRange="True"\n    crs:SupportsSceneReferred="True"\n    crs:SupportsOutputReferred="False"\n    crs:Version="16.0"\n    crs:ProcessVersion="11.0"\n${attrs}${attrs?'\n':''}    crs:HasSettings="True">\n   <crs:Name>\n    <rdf:Alt>\n     <rdf:li xml:lang="x-default">${esc(name)}</rdf:li>\n    </rdf:Alt>\n   </crs:Name>\n${curves}  </rdf:Description>\n </rdf:RDF>\n</x:xmpmeta>\n`;}
  function dl(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);}
  async function importFiles(files){const out=[];for(const f of files){const t=await f.text();try{const r=parseXmp(t);const nm=addPreset(r.name||f.name.replace(/\.xmp$/i,''),r.v);out.push({name:nm,keys:Object.keys(r.v),notes:r.notes});}catch(e){out.push({name:f.name,error:e.message});}}
    pGroup=G;if(typeof buildPresetGrid==='function')buildPresetGrid();return out;}
  window.lrXmp={parseXmp,toXmp,importFiles};
  reg('preset.importXmp','讀入 Lightroom／Camera Raw 的預設集（.xmp），變成「我的風格」','text（檔案內容）, name, url',async a=>{let t=a.text;if(!t&&a.url)t=await (await fetch(a.url)).text();if(!t)throw new Error('要給 text 或 url');const r=parseXmp(t);const nm=addPreset(a.name||r.name||'Lightroom 預設',r.v);pGroup=G;buildPresetGrid();return{name:nm,keys:Object.keys(r.v),notes:r.notes,v:r.v};});
  reg('preset.exportXmp','把目前這張的調整存成 Lightroom 能讀的 .xmp 預設集','name, noDownload',a=>{const p=cur();if(!p)throw new Error('請先加入照片');const name=String(a.name||'Raby 風格');const x=toXmp(name,p.s);if(!a.noDownload)dl(new Blob([x],{type:'application/rdf+xml'}),name+'.xmp');return{name,text:a.noDownload?x:undefined,bytes:x.length};});
  /* 「我的風格」分頁加兩顆按鈕 */
  const _bg=buildPresetGrid;buildPresetGrid=function(){_bg.apply(this,arguments);if(pGroup!==G)return;const g=$('#preGrid');if(!g)return;const bar=el('div');bar.style.cssText='grid-column:1/-1;display:flex;gap:6px;flex-wrap:wrap;margin:2px 0 4px';
    const bi=el('button','','讀入 Lightroom 預設 (.xmp)…');bi.id='bXmpIn';bi.onclick=()=>{const f=document.createElement('input');f.type='file';f.accept='.xmp';f.multiple=true;f.onchange=async()=>{const r=await importFiles([...f.files]);const ok=r.filter(x=>!x.error),bad=r.filter(x=>x.error);
        const notes=[...new Set(ok.flatMap(x=>x.notes))];toast('讀入 '+ok.length+' 個風格'+(bad.length?'，'+bad.length+' 個讀不懂':'')+(notes.length?'。'+notes.slice(0,2).join('；'):''));};f.click();};
    const bo=el('button','','把目前的調整存成 .xmp…');bo.id='bXmpOut';bo.title='給用 Lightroom 的同事';bo.onclick=async()=>{if(!cur())return toast('請先加入照片');const n=await rabyAsk('預設集名字（Lightroom 裡會顯示這個名字）','Raby 風格');if(n==null)return;try{runCmd('preset.exportXmp',{name:n});}catch(e){toast(e.message);}};
    bar.append(bi,bo);g.prepend(bar);};
})();
/* v267 智慧型相簿（像相片管理的智慧型收藏集）：不用一張一張放，照條件自動收：星等、旗標、顏色標籤、關鍵字、檔名、有沒有調過、相機、鏡頭、ISO、焦距、拍攝日期、直橫、複本。
   存在 localStorage raby-lr-smart＝{名字:{any（符合任一條件，預設全部都要符合）,rules:[{f,op,v}]}}；L.smart＝目前看哪本（跟一般相簿 L.coll 互斥）。
   lrVisible 包一層過濾，底片條藏起不符合的；拍攝資訊（Exif）沒讀過的先讀（只有 JPG 有），讀完再重排一次。 */
(function(){
  const SK='raby-lr-smart';let SM={};try{SM=JSON.parse(localStorage.getItem(SK)||'{}');}catch(e){}
  const save=()=>{try{localStorage.setItem(SK,JSON.stringify(SM));}catch(e){toast('瀏覽器存不下了');}};
  L.smart=L.smart||'';
  const F={rating:['星等','num'],flag:['旗標','flag'],label:['顏色標籤','label'],keyword:['關鍵字','text'],name:['檔名','text'],edited:['有沒有調過','bool'],camera:['相機','text'],lens:['鏡頭','text'],iso:['ISO','num'],focal:['焦距（mm）','num'],date:['拍攝日期','date'],orient:['直橫','orient'],copy:['複本','bool']};
  const OPS={num:[['ge','≥'],['le','≤'],['eq','＝']],text:[['has','包含'],['not','不包含'],['is','剛好是']],date:[['after','在這天之後（含）'],['before','在這天之前（含）'],['days','最近幾天內']],flag:[['is','是']],label:[['is','是'],['isnt','不是']],bool:[['is','是']],orient:[['is','是']]};
  const VALS={flag:[['pick','留用'],['reject','不要'],['none','沒標']],label:[['red','紅'],['yellow','黃'],['green','綠'],['blue','藍'],['purple','紫'],['none','沒有標籤']],bool:[['yes','是'],['no','不是']],orient:[['h','橫的'],['v','直的'],['sq','正方']]};
  const meta=p=>window.lrMeta?lrMeta.get(p)||{}:{};const rt=p=>p.rt||{f:0,st:0};
  const dOf=p=>{const s=p.exif&&p.exif.date;const m=s&&String(s).match(/(\d{4})[:\-/](\d\d)[:\-/](\d\d)/);if(m)return Date.UTC(+m[1],m[2]-1,+m[3]);const t=p.file&&p.file.lastModified;if(!t)return null;const d=new Date(t);return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate());};
  const dayOf=s=>{const m=String(s||'').match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);return m?Date.UTC(+m[1],m[2]-1,+m[3]):NaN;};
  function test(p,r){const v=r.v,low=x=>String(x==null?'':x).toLowerCase(),e=p.exif||{};
    const txt=x=>{const a=low(x),b=low(v);return r.op==='has'?a.includes(b):r.op==='not'?!a.includes(b):a===b;};
    const num=x=>{if(x==null||x===''||isNaN(+x))return false;x=+x;return r.op==='ge'?x>=+v:r.op==='le'?x<=+v:Math.abs(x-v)<1e-6;};
    switch(r.f){case'rating':return num(rt(p).st||0);
      case'flag':return(v==='pick'?1:v==='reject'?-1:0)===(rt(p).f||0);
      case'label':{const c=meta(p).c||'none';return r.op==='isnt'?c!==v:c===v;}
      case'keyword':{const k=(meta(p).k||[]).map(low);const b=low(v);return r.op==='has'?k.some(x=>x.includes(b)):r.op==='not'?!k.some(x=>x.includes(b)):k.includes(b);}
      case'name':return txt(p.name);case'camera':return txt([e.make,e.model].filter(Boolean).join(' '));case'lens':return txt(e.lens);
      case'iso':return num(e.iso);case'focal':return num(e.fl);
      case'edited':return!!p.edited===(v==='yes');case'copy':return!!p.vc===(v==='yes');
      case'orient':{const w=p.ow||p.w||(p.bm&&p.bm.width),h=p.oh||p.h||(p.bm&&p.bm.height);if(!w||!h)return false;const o=Math.abs(w-h)<Math.max(w,h)*.02?'sq':w>h?'h':'v';return o===v;}
      case'date':{const d=dOf(p);if(d==null)return false;if(r.op==='days'){const t=new Date();const now=Date.UTC(t.getFullYear(),t.getMonth(),t.getDate());return now-d<=(+v||0)*864e5&&d<=now;}const x=dayOf(v);if(isNaN(x))return false;return r.op==='after'?d>=x:d<=x;}}
    return false;}
  const match=(p,c)=>{c=c||SM[L.smart];if(!c||!c.rules||!c.rules.length)return true;return c.any?c.rules.some(r=>test(p,r)):c.rules.every(r=>test(p,r));};
  const _v=window.lrVisible||(()=>L.photos);window.lrVisible=()=>{const a=_v();return L.smart?a.filter(p=>match(p)):a;};
  let exifBusy=false;async function needExif(){if(exifBusy||!window.lrExif)return;const todo=L.photos.filter(p=>p.exif===undefined&&p.file);if(!todo.length)return;exifBusy=true;try{for(const p of todo){try{p.exif=await lrExif.readExif(p.file);}catch(e){p.exif=null;}}}finally{exifBusy=false;}after();}
  const usesExif=c=>c&&c.rules.some(r=>/camera|lens|iso|focal|date/.test(r.f));
  const after=()=>{buildStrip();const v=lrVisible();if(v.length&&!v.some(p=>p.id===L.cur)){L.cur=v[0].id;syncUI();render();}};
  function clean(rules){if(!Array.isArray(rules)||!rules.length)throw new Error('至少要一個條件');return rules.map(r=>{const f=String(r.f||r.field||'');if(!F[f])throw new Error('條件欄位要是 '+Object.keys(F).join('、'));const ty=F[f][1],op=String(r.op||OPS[ty][0][0]);if(!OPS[ty].some(o=>o[0]===op))throw new Error(F[f][0]+' 的比較方式要是 '+OPS[ty].map(o=>o[0]).join('、'));let v=r.v??r.value;if(ty==='num')v=+v;else v=String(v??'');return{f,op,v};});}
  function setSmart(name,rules,any){name=String(name||'').trim().slice(0,40);if(!name)throw new Error('智慧型相簿要有名字');SM[name]={any:!!any,rules:clean(rules)};save();refresh();if(L.smart===name)after();return count(name);}
  const count=name=>L.photos.filter(p=>match(p,SM[name])).length;
  function show(name){if(name&&!SM[name])throw new Error('沒有這本智慧型相簿');L.smart=name||'';if(name&&L.coll){L.coll='';const c=$('#lrColl');if(c)c.value='';}refresh();after();if(name&&usesExif(SM[name]))needExif();return lrVisible().map(p=>p.id);}
  function del(name){if(!SM[name])throw new Error('沒有這本智慧型相簿');delete SM[name];save();if(L.smart===name)L.smart='';refresh();after();}
  /* 一般相簿切換時，關掉智慧型相簿 */
  document.addEventListener('change',e=>{if(e.target&&e.target.id==='lrColl'&&L.smart&&e.target.value&&!/^__/.test(e.target.value)){L.smart='';refresh();after();}},true);
  const _bs=buildStrip;buildStrip=function(){_bs.apply(this,arguments);if(!L.smart)return;let n=0;document.querySelectorAll('#strip .th').forEach(d=>{const p=L.photos.find(q=>q.id===+d.dataset.id);if(!p)return;if(!match(p)){d.style.display='none';return;}if(d.style.display!=='none')n++;});const c=$('#count');if(c)c.textContent=c.textContent.replace(/（篩出.*?）|（相簿.*?）|（智慧型.*?）/g,'')+`（智慧型相簿「${L.smart}」${n} 張）`;};
  /* 介面：相簿那列多一個選單 */
  const sel=el('select');sel.id='lrSmart';sel.title='智慧型相簿：照條件自動收照片';sel.style.cssText='font-size:12px;flex:1 1 100%;min-width:0';
  function refresh(){sel.textContent='';sel.append(new Option('⚡ 智慧型相簿：不使用',''));Object.keys(SM).forEach(n=>sel.append(new Option('⚡ '+n+'（'+count(n)+'）',n)));sel.append(new Option('＋ 新智慧型相簿…','__new'));if(L.smart){sel.append(new Option('✎ 改這本的條件…','__edit'));sel.append(new Option('🗑 刪掉這本','__del'));}sel.value=L.smart;}
  sel.onchange=async()=>{sel.blur();const v=sel.value;if(v==='__new'){refresh();dlg('');return;}if(v==='__edit'){refresh();dlg(L.smart);return;}if(v==='__del'){const nm=L.smart;refresh();if(await rabyConfirm('刪掉智慧型相簿「'+nm+'」？（照片不會被刪）'))del(nm);return;}show(v);};
  const TPL=[['五星照片',[{f:'rating',op:'ge',v:5}]],['四星以上',[{f:'rating',op:'ge',v:4}]],['留用的',[{f:'flag',op:'is',v:'pick'}]],['還沒調的',[{f:'edited',op:'is',v:'no'}]],['最近 7 天拍的',[{f:'date',op:'days',v:7}]],['直的照片',[{f:'orient',op:'is',v:'v'}]],['高 ISO（3200 以上）',[{f:'iso',op:'ge',v:3200}]]];
  function dlg(name){const old=name?SM[name]:null;let rules=old?old.rules.map(r=>({...r})):[{f:'rating',op:'ge',v:4}],any=old?!!old.any:false;
    const d=document.createElement('dialog');d.className='smDlg';d.style.cssText='background:var(--panel,#222);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:14px;padding:14px;width:min(560px,94vw);font-size:13px';
    d.innerHTML=`<b style="font-size:15px">${name?'改智慧型相簿':'新智慧型相簿'}</b><div style="margin:8px 0;display:flex;gap:6px;align-items:center">名字 <input class="smN" style="flex:1" value=""></div>
      <div style="margin:4px 0;color:var(--mut,#999);font-size:12px">常用：<span class="smT"></span></div>
      <div style="margin:6px 0">照片 <select class="smAny"><option value="0">全部條件都符合</option><option value="1">符合任一個條件</option></select> 就收進來</div><div class="smR"></div>
      <button class="smAdd" style="margin:6px 0">＋ 加條件</button><div class="smC" style="color:var(--acc,#ffb52e);margin:6px 0"></div>
      <div style="display:flex;gap:8px;justify-content:flex-end"><button class="smX">取消</button><button class="smOk" style="background:var(--acc);color:var(--onacc)">儲存</button></div>`;
    document.body.append(d);const q=s=>d.querySelector(s);q('.smN').value=name||'';q('.smAny').value=any?'1':'0';
    TPL.forEach(([t,r])=>{const b=document.createElement('button');b.textContent=t;b.style.cssText='font-size:11px;margin:2px';b.onclick=()=>{rules=r.map(x=>({...x}));if(!q('.smN').value)q('.smN').value=t;draw();};q('.smT').append(b);});
    function draw(){const box=q('.smR');box.textContent='';rules.forEach((r,i)=>{const row=document.createElement('div');row.style.cssText='display:flex;gap:4px;margin:3px 0;align-items:center';
      const fs=document.createElement('select');Object.keys(F).forEach(k=>fs.append(new Option(F[k][0],k)));fs.value=r.f;const ty=F[r.f][1];const os=document.createElement('select');OPS[ty].forEach(o=>os.append(new Option(o[1],o[0])));os.value=r.op;
      let vi;if(VALS[ty]){vi=document.createElement('select');VALS[ty].forEach(o=>vi.append(new Option(o[1],o[0])));vi.value=r.v||VALS[ty][0][0];r.v=vi.value;}else{vi=document.createElement('input');vi.style.cssText='flex:1;min-width:60px';vi.value=r.v??'';if(ty==='num'||r.op==='days')vi.type='number';else if(ty==='date')vi.type='date';vi.placeholder=ty==='text'?'例如 sony、婚禮':'';}
      const x=document.createElement('button');x.textContent='✕';x.title='拿掉這個條件';
      fs.onchange=()=>{r.f=fs.value;const t=F[r.f][1];r.op=OPS[t][0][0];r.v=VALS[t]?VALS[t][0][0]:t==='num'?(r.f==='rating'?4:0):'';draw();};os.onchange=()=>{r.op=os.value;draw();};vi.oninput=vi.onchange=()=>{r.v=vi.value;upd();};x.onclick=()=>{rules.splice(i,1);draw();};
      row.append(fs,os,vi,x);box.append(row);});upd();}
    function upd(){try{const c=clean(rules);const n=L.photos.filter(p=>match(p,{any:q('.smAny').value==='1',rules:c})).length;q('.smC').textContent=`現在有 ${n} 張符合`+(c.some(r=>/camera|lens|iso|focal|date/.test(r.f))?'（相機、日期這類要讀拍攝資訊，只有 JPG 有）':'');}catch(e){q('.smC').textContent=e.message;}}
    q('.smAny').onchange=upd;q('.smAdd').onclick=()=>{rules.push({f:'keyword',op:'has',v:''});draw();};q('.smX').onclick=()=>{d.close();d.remove();};
    q('.smOk').onclick=()=>{try{const nm=q('.smN').value.trim();if(name&&nm!==name)delete SM[name];setSmart(nm,rules,q('.smAny').value==='1');d.close();d.remove();show(nm);toast(`智慧型相簿「${nm}」：${count(nm)} 張，之後符合條件的照片會自動出現`);}catch(e){toast(e.message);}};
    draw();d.showModal();needExif().then(upd);}
  const row=$('#lrCollRow');if(row)row.append(sel);else{const s=$('#strip');s&&s.parentNode&&s.parentNode.insertBefore(sel,s);}refresh();
  const _bs2=buildStrip;buildStrip=function(){_bs2.apply(this,arguments);if(!/__/.test(sel.value)){const v=sel.value;refresh();sel.value=v;}};
  window.lrSmart={match,setSmart,show,del,list:()=>SM,dlg};
  reg('smartCollection.set','建立或修改智慧型相簿（照條件自動收照片）','name, rules（[{f:rating|flag|label|keyword|name|edited|camera|lens|iso|focal|date|orient|copy, op, v}]）, any（符合任一個就收）',a=>{const n=setSmart(a.name,a.rules,a.any);return{name:String(a.name).trim(),count:n};});
  reg('smartCollection.show','只看某本智慧型相簿（空白＝不使用）','name',async a=>{const r=show(a.name||'');if(a.name&&usesExif(SM[a.name])){await needExif();return lrVisible().map(p=>p.id);}return r;});
  reg('smartCollection.delete','刪掉智慧型相簿','name',a=>{del(a.name);return true;});
  reg('smartCollection.list','列出智慧型相簿和張數','',async()=>{await needExif();return Object.keys(SM).map(n=>({name:n,any:!!SM[n].any,rules:SM[n].rules,count:count(n)}));});
})();
/* v273 自動同步（像相片管理軟體的「自動同步」開關）：打開後，多選幾張照片時，在目前這張改的每一個設定都會即時套到其他選取的照片。
   commit 包一層：拿上一步記錄裡這張的設定比對，改到的欄位（深拷貝）照抄到其他選取的照片；去除雜物（sp，位置是每張自己的）不抄。
   一鍵變好看（autoEnhance）會在每一張各自重算，不是抄同樣的數字。開關存在 localStorage raby_lr_autosync，上方按鈕會顯示「自動同步：開」。 */
(function(){
  const KEY='raby_lr_autosync';let on=false;try{on=localStorage.getItem(KEY)==='1';}catch(e){}
  const SKIP=new Set(['sp','re']);let autoDone=false,busy=false,last=0;
  const others=()=>{const p=cur();if(!on||!p||!L.sel||L.sel.size<2||!L.sel.has(p.id))return[];return L.photos.filter(q=>q!==p&&L.sel.has(q.id));};
  const _ae=autoEnhance;autoEnhance=function(p){const r=_ae.apply(this,arguments);if(!busy&&p===cur()){const o=others();if(o.length){busy=true;try{const keepCur=L.cur;o.forEach(q=>{L.cur=q.id;geoKey='';try{_ae(q);}catch(e){}});L.cur=keepCur;geoKey='';render();}finally{busy=false;}/* 每張要換成目前照片才畫得到它自己的樣子 */autoDone=true;}}return r;};
  const _c=commit;commit=function(){const p=cur(),o=others();if(p&&o.length&&!busy){if(autoDone){autoDone=false;}else{const h=hist[hi];const i=h?h.ids.indexOf(p.id):-1;const prev=i>=0?h.s[i]:null;
      if(prev){const ch=Object.keys({...prev,...p.s}).filter(k=>!SKIP.has(k)&&JSON.stringify(prev[k])!==JSON.stringify(p.s[k]));
        if(ch.length){const src=cps(p.s);o.forEach(q=>{const s=cps(q.s);ch.forEach(k=>{if(src[k]===undefined)delete s[k];else s[k]=src[k]&&typeof src[k]==='object'?JSON.parse(JSON.stringify(src[k])):src[k];});q.s=s;});last=o.length;}}}}
    return _c.apply(this,arguments);};
  function set(v){on=!!v;try{localStorage.setItem(KEY,on?'1':'0');}catch(e){}btn&&paint();return on;}
  let btn=null;const paint=()=>{btn.textContent=on?'自動同步：開':'自動同步';btn.classList.toggle('on',on);btn.style.borderColor=on?'var(--acc,#4af)':'';btn.style.color=on?'var(--acc,#4af)':'';};
  const s=document.getElementById('bSync');if(s){btn=el('button','','自動同步');btn.id='bAutoSync';btn.title='打開後：多選幾張照片，在目前這張改的設定會即時套到其他選取的照片（去除雜物不會套）';btn.onclick=()=>{set(!on);toast(on?'自動同步已打開：多選照片後，改目前這張會一起改其他選取的照片':'自動同步已關閉');};s.after(btn);paint();}
  window.lrAutoSync={get:()=>on,set,others:()=>others().map(q=>q.id)};
  reg('sync.auto','自動同步開關：多選時改目前這張，其他選取的照片一起改','on（true／false，不給＝切換）',a=>{set(a&&a.on!=null?!!a.on:!on);return{nocommit:true,result:{on,targets:others().length}};});
})();
/* v290 描述檔（像專業修圖軟體選「色彩、鮮豔、風景、人像…」那一排）：照片最基本的色調，在所有滑桿之前先選一個，再用強度 0-200 調。
   做法：每個描述檔是一個顏色函式，做成 33³ 的 3D 查表；有 LUT 色彩檔時兩個合成一張表（先描述檔再 LUT），沿用原本著色器的 LUT 那一步（在顏色調整之後、黑白之前）。
   照片只記 s.prof={id,amt}。名稱和數值都是自己調的，不是 Adobe 的描述檔。 */
(function(){
  const cl=v=>v<0?0:v>1?1:v,lum=(r,g,b)=>.2126*r+.7152*g+.0722*b,ss=x=>x*x*(3-2*x);
  function hsv(r,g,b){const mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;let h=0;if(d>1e-6){if(mx===r)h=((g-b)/d+6)%6;else if(mx===g)h=(b-r)/d+2;else h=(r-g)/d+4;h*=60;}return[h,mx?d/mx:0,mx];}
  const hw=(h,c,w)=>{let d=Math.abs(h-c);d=Math.min(d,360-d);return d>=w?0:.5+.5*Math.cos(Math.PI*d/w);};
  const satBy=(c,k)=>{const l=lum(c[0],c[1],c[2]);return c.map(v=>l+(v-l)*k);};
  const curve=(x,k)=>k>=0?x+(ss(x)-x)*k:.5+(x-.5)*(1+k);
  const tone=(c,k)=>{const l=lum(...c),n=cl(curve(cl(l),k));const r=l>1e-4?n/l:1;return c.map(v=>v*r);};
  const hueRot=(c,deg)=>{const a=deg*Math.PI/180,co=Math.cos(a),si=Math.sin(a),k=1/3,s3=Math.sqrt(k);const m=[co+(1-co)*k,k*(1-co)-s3*si,k*(1-co)+s3*si,k*(1-co)+s3*si,co+k*(1-co),k*(1-co)-s3*si,k*(1-co)-s3*si,k*(1-co)+s3*si,co+k*(1-co)];
    return[m[0]*c[0]+m[1]*c[1]+m[2]*c[2],m[3]*c[0]+m[4]*c[1]+m[5]*c[2],m[6]*c[0]+m[7]*c[1]+m[8]*c[2]];};
  const lift=(c,lo,hi)=>c.map(v=>lo+v*(hi-lo));
  const PROF=[
    ['std','標準','不加任何色調（原本的樣子）',c=>c],
    ['vivid','鮮豔','顏色更飽和、對比稍強，適合商品、美食、旅遊',c=>{c=tone(c,.22);const[,s]=hsv(...c);return satBy(c,1.28-.12*s);}],
    ['land','風景','綠色、藍色更濃，天空更深一點',c=>{const[h,s]=hsv(...c),g=hw(h,115,60),b=hw(h,215,45);c=satBy(c,1+.32*g+.28*b);c=c.map(v=>v*(1-.07*b*s));return tone(c,.12);}],
    ['port','人像','膚色柔和、不偏紅，對比稍低',c=>{const[h,s]=hsv(...c),sk=hw(h,22,30)*Math.min(1,s*3);c=hueRot(c,4*sk);c=satBy(c,1-.14*sk+.04*(1-sk));return tone(c,-.06);}],
    ['flat','平淡','後製用：對比、顏色都放低，留最多細節給你自己調',c=>{c=tone(c,-.28);c=lift(c,.035,.965);return satBy(c,.86);}],
    ['film','柔和膠片','黑色微微浮起偏青、亮部偏暖，像底片',c=>{c=tone(c,.1);const l=lum(...c);c=satBy(c,.9);c=[c[0]+.035*l-.012*(1-l),c[1]+.004,c[2]-.03*l+.02*(1-l)];return lift(c,.05,.98);}],
    ['cine','電影青橙','暗部偏青綠、亮部偏橘，膚色保留',c=>{const[h,s]=hsv(...c),sk=hw(h,25,28)*Math.min(1,s*3),l=lum(...c),sh=(1-l)*(1-l),hi=l*l*(1-sk*.6);c=[c[0]-.06*sh+.06*hi,c[1]+.015*sh+.012*hi,c[2]+.05*sh-.07*hi];return tone(c,.14);}],
    ['warm','暖調','整體偏暖一點，亮部帶金色',c=>{const l=lum(...c);return[c[0]*1.04+.02*l,c[1]*1.01+.008*l,c[2]*.93];}],
    ['cool','冷調','整體偏冷一點，乾淨清爽',c=>{const l=lum(...c);return[c[0]*.95,c[1]*1.0+.005*l,c[2]*1.05+.015*l];}],
    ['mono','黑白 標準','一般的黑白',c=>{const l=cl(lum(...c));return[l,l,l];}],
    ['monoHi','黑白 高反差','像加了紅色濾鏡：天空變暗、對比強',c=>{let l=cl(.5*c[0]+.42*c[1]+.08*c[2]);l=cl(curve(l,.55));return[l,l,l];}],
    ['monoSoft','黑白 柔和','黑色浮起、亮部柔和，像霧面相紙',c=>{let l=cl(lum(...c));l=.06+cl(curve(l,-.12))*.9;return[l,l,l];}],
  ];
  const BY=Object.fromEntries(PROF.map(p=>[p[0],p]));
  function findP(x){if(x==null||x==='')return null;return BY[x]||PROF.find(p=>p[1]===x)||PROF.find(p=>p[1].includes(x))||null;}
  // 使用者 LUT 取樣（三線性）
  function sampleUser(lu,r,g,b){const n=lu.n,px=lu.px,f=v=>{v=cl(v)*(n-1);const i=Math.min(n-2,Math.floor(v));return[i,v-i];};const[ri,rf]=f(r),[gi,gf]=f(g),[bi,bf]=f(b);const at=(R,G,B,k)=>px[((G*n*n)+B*n+R)*4+k]/255;const o=[0,0,0];
    for(let k=0;k<3;k++){const c00=at(ri,gi,bi,k)*(1-rf)+at(ri+1,gi,bi,k)*rf,c10=at(ri,gi+1,bi,k)*(1-rf)+at(ri+1,gi+1,bi,k)*rf,c01=at(ri,gi,bi+1,k)*(1-rf)+at(ri+1,gi,bi+1,k)*rf,c11=at(ri,gi+1,bi+1,k)*(1-rf)+at(ri+1,gi+1,bi+1,k)*rf;
      o[k]=(c00*(1-gf)+c10*gf)*(1-bf)+(c01*(1-gf)+c11*gf)*bf;}return o;}
  const CACHE=new Map();
  function effLut(s){const pr=s.prof&&findP(s.prof.id),amt=s.prof?(s.prof.amt==null?100:+s.prof.amt)/100:1,ul=s.lut&&window.LUTS&&LUTS.get(s.lut.id);
    if(!pr||pr[0]==='std'||amt===0)return ul||null;const ua=ul?(s.lut.amt==null?100:s.lut.amt)/100:0;const key='P:'+pr[0]+':'+amt+'|'+(ul?ul.id+':'+ua:'');if(CACHE.has(key))return CACHE.get(key);
    const n=33,px=new Uint8Array(n*n*n*4);for(let g=0;g<n;g++)for(let b=0;b<n;b++)for(let r=0;r<n;r++){const c0=[r/(n-1),g/(n-1),b/(n-1)],q=pr[3](c0.slice());let c=c0.map((v,k)=>cl(v+(q[k]-v)*amt));
      if(ul){const u=sampleUser(ul,c[0],c[1],c[2]);c=c.map((v,k)=>v+(u[k]-v)*ua);}const i=((g*n*n)+b*n+r)*4;px[i]=Math.round(cl(c[0])*255);px[i+1]=Math.round(cl(c[1])*255);px[i+2]=Math.round(cl(c[2])*255);px[i+3]=255;}
    const o={n,px,key,a:1};if(CACHE.size>12)CACHE.delete(CACHE.keys().next().value);CACHE.set(key,o);return o;}
  window.lrEffLut=effLut;
  function setProf(p,id,amt){const pr=findP(id);if(id!=null&&!pr)throw new Error('沒有這個描述檔：'+id+'（可以用：'+PROF.map(x=>x[1]).join('、')+'）');
    if(!pr||pr[0]==='std'){delete p.s.prof;return;}p.s.prof={id:pr[0],amt:amt==null?(p.s.prof&&p.s.prof.id===pr[0]?p.s.prof.amt:100):clamp(+amt,0,200)};}
  reg('develop.profile','選描述檔（照片最基本的色調：標準、鮮豔、風景、人像、平淡、膠片、黑白…），強度 0-200','name（'+PROF.map(x=>x[1]).join('、')+'；英文 id 也可以）, amount（強度，預設 100）',a=>{const p=need();
    if(a.name==null&&a.amount!=null){if(!p.s.prof)throw new Error('這張還沒有選描述檔');p.s.prof={...p.s.prof,amt:clamp(+a.amount,0,200)};}else setProf(p,a.name,a.amount);return p.s.prof?{id:p.s.prof.id,name:BY[p.s.prof.id][1],amount:p.s.prof.amt}:{id:'std',name:'標準'};});
  reg('profile.list','列出描述檔','',()=>({nocommit:true,result:PROF.map(x=>({id:x[0],name:x[1],desc:x[2]}))}));
  /* 介面：放在右邊面板最上面 */
  const P=$('#panel');if(!P)return;const h=el('h4','','描述檔'),box=el('div','profBox');box.style.cssText='margin:2px 0 10px';
  const grid=el('div');grid.style.cssText='display:grid;grid-template-columns:repeat(4,1fr);gap:5px';const chips=new Map();
  for(const pr of PROF){const b=el('button');b.title=pr[2];b.style.cssText='display:flex;flex-direction:column;align-items:stretch;gap:2px;padding:3px;border-radius:9px;min-width:0';
    const c=document.createElement('canvas');c.width=64;c.height=44;c.style.cssText='width:100%;height:auto;border-radius:6px;background:#111;display:block';const t=el('span','',pr[1]);t.style.cssText='font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
    b.append(c,t);b.onclick=()=>{const p=cur();if(!p)return toast('請先加入照片');setProf(p,pr[0]);commit();render();sync();b.blur();};grid.append(b);chips.set(pr[0],{b,c});}
  const sl=slider('強度',0,200,()=>{const p=cur();return p&&p.s.prof?Math.round(p.s.prof.amt):100;},v=>{const p=cur();if(p&&p.s.prof)p.s.prof={...p.s.prof,amt:v};});
  const note=el('p','hint','先選一個基本色調再調滑桿。縮圖是用原圖預覽的樣子；強度 100 以上會更明顯。');note.style.cssText='margin:4px 0 0;font-size:11px;color:var(--mut)';
  box.append(grid,sl.r,note);const first=P.querySelector('h4');first?P.insertBefore(h,first):P.append(h);h.after(box);
  let thumbFor='';
  function thumbs(){const p=cur();const k=p?p.id:'';if(k===thumbFor)return;thumbFor=k;if(!p||!p.bm){chips.forEach(({c})=>c.getContext('2d').clearRect(0,0,64,44));return;}
    const t=document.createElement('canvas');t.width=64;t.height=44;const x=t.getContext('2d');const bm=p.bm,r=Math.max(64/bm.width,44/bm.height),w=bm.width*r,hh=bm.height*r;x.drawImage(bm,(64-w)/2,(44-hh)/2,w,hh);const src=x.getImageData(0,0,64,44);
    for(const pr of PROF){const d=new ImageData(new Uint8ClampedArray(src.data),64,44),a=d.data;for(let i=0;i<a.length;i+=4){const q=pr[3]([a[i]/255,a[i+1]/255,a[i+2]/255]);a[i]=cl(q[0])*255;a[i+1]=cl(q[1])*255;a[i+2]=cl(q[2])*255;}chips.get(pr[0]).c.getContext('2d').putImageData(d,0,0);}}
  function sync(){const p=cur(),id=p&&p.s.prof?p.s.prof.id:'std';chips.forEach(({b},k)=>{b.classList.toggle('on',k===id);b.style.outline=k===id?'2px solid var(--acc,#4da3ff)':'none';b.disabled=!p;});sl.sync();sl.r.style.display=id==='std'?'none':'';thumbs();}
  const _s=syncUI;syncUI=function(){_s.apply(this,arguments);sync();};sync();
  window.lrProfile={list:PROF,find:findP,effLut};
})();

/* v296 匯出預設：把「大小、格式、品質、銳利化、浮水印、檔名、拍攝資訊」存成一組有名字的設定，
   一鍵切換，也可以一次用好幾組匯出（每組一個資料夾，打包 ZIP）。存在 localStorage raby-lr-exppre。 */
(function(){
  const KEY='raby-lr-exppre';const sl=()=>L.photos.filter(p=>L.sel&&L.sel.has&&L.sel.has(p.id));
  const BUILT=[
    {name:'IG 貼文（長邊 1080）',v:{side:'1080',fmt:'jpg',size:{mode:'preset'},exp:{q:90,sharp:'screen',amt:'std',wm:{on:false},name:'suffix'},meta:false}},
    {name:'網頁／作品集（長邊 2048）',v:{side:'2048',fmt:'jpg',size:{mode:'preset'},exp:{q:85,sharp:'screen',amt:'std',wm:{on:false},name:'suffix'},meta:true}},
    {name:'客戶看片（浮水印）',v:{side:'99999',fmt:'jpg',size:{mode:'long',long:1600,enlarge:false},exp:{q:80,sharp:'screen',amt:'low',wm:{on:true,text:'© 樣片 PROOF',pos:'mc',size:6,op:35,color:'#ffffff'},name:'suffix'},meta:false}},
    {name:'列印（原尺寸 300ppi）',v:{side:'99999',fmt:'jpg',size:{mode:'preset',ppi:300},exp:{q:100,sharp:'print',amt:'std',wm:{on:false},name:'suffix'},meta:true}},
    {name:'印刷 A4（TIFF 300ppi）',v:{side:'99999',fmt:'tiff',size:{mode:'print',cw:29.7,ch:21,ppi:300,enlarge:true},exp:{q:100,sharp:'print',amt:'std',wm:{on:false},name:'suffix'},meta:false}}];
  const MIME={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/tiff':'tiff','image/tiff-cmyk':'tiff-cmyk'};
  const mine=()=>{try{const a=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(a)?a:[];}catch(e){return[];}};
  const saveMine=a=>{try{localStorage.setItem(KEY,JSON.stringify(a));}catch(e){}};
  const all=()=>[...BUILT.map(p=>({...p,built:true})),...mine()];
  const find=n=>{const s=String(n||'').trim();return all().find(p=>p.name===s)||all().find(p=>p.name.includes(s)&&s);};
  const J=(k,d)=>{try{return JSON.parse(localStorage.getItem(k)||'null')||d;}catch(e){return d;}};
  function capture(){const sd=$('#expSide'),fs=$('#expFmt');return{side:sd?(sd.value==='custom'?'99999':sd.value):'99999',fmt:MIME[fs?fs.value:'image/jpeg']||'jpg',size:J('raby_lr_size',{mode:'preset'}),exp:J('raby_lr_exp',{}),meta:localStorage.getItem('raby_lr_meta_exp')!=='0'};}
  function put(v){const size={...v.size};if(!size.mode)size.mode='preset';
    CMDS['export.size'].run(size);const sd=$('#expSide');if(sd&&size.mode==='preset'){if(![...sd.options].some(o=>o.value===String(v.side)))sd.append(new Option('長邊 '+v.side,String(v.side)));sd.value=String(v.side||'99999');}
    CMDS['export.format'].run({format:v.fmt||'jpg'});
    const e=v.exp||{},a={};if(e.q!=null)a.quality=e.q;if(e.sharp)a.sharpen=e.sharp;if(e.amt)a.amount=e.amt;if(e.name)a.naming=e.name;if(e.base!=null)a.base=e.base;if(e.wm)a.watermark={...e.wm,...(e.wm.op!=null?{opacity:e.wm.op}:{})};CMDS['export.settings'].run(a);
    if(v.meta!=null&&CMDS['export.metadata'])CMDS['export.metadata'].run({on:!!v.meta});}
  let curName='';
  function apply(n){const p=find(n);if(!p)throw new Error('找不到匯出預設「'+n+'」');put(p.v);curName=p.name;refresh();return{name:p.name};}
  function save(n){n=String(n||'').trim();if(!n)throw new Error('要取一個名字');if(BUILT.some(b=>b.name===n))throw new Error('不能跟內建的名字一樣');const a=mine().filter(p=>p.name!==n);a.push({name:n,v:capture()});saveMine(a);curName=n;refresh();return{name:n,count:a.length};}
  function del(n){const a=mine(),b=a.filter(p=>p.name!==n);if(a.length===b.length)throw new Error(BUILT.some(x=>x.name===n)?'內建的不能刪':'找不到「'+n+'」');saveMine(b);if(curName===n)curName='';refresh();return{count:b.length};}
  const safe=s=>String(s).replace(/[\\/:*?"<>|]/g,'_');
  async function exportWith(names,o){o=o||{};const ps=(names||[]).map(n=>{const p=find(n);if(!p)throw new Error('找不到匯出預設「'+n+'」');return p;});if(!ps.length)throw new Error('至少選一組匯出預設');
    const list=Array.isArray(o.ids)?L.photos.filter(p=>o.ids.includes(p.id)):(sl().length>1?sl():L.photos);if(!list.length)throw new Error('沒有照片');
    const keep=capture(),keepName=curName,files=[];let i=0;
    try{for(const pr of ps){put(pr.v);const used=new Set();lrQueue(list);for(const p of list){i++;if(o.onProgress)o.onProgress(i,ps.length*list.length);const r=await renderBlob(p);let nm=r.name,k=2;while(used.has(nm)){nm=r.name.replace(/(\.[a-z]+)$/i,'-'+(k++)+'$1');}used.add(nm);files.push({name:(ps.length>1?safe(pr.name)+'/':'')+nm,blob:r.blob});}}}
    finally{lrQueue(null);put(keep);curName=keepName;refresh();}
    const res={files:files.length,presets:ps.map(p=>p.name),photos:list.length,names:files.map(f=>f.name),sizes:files.map(f=>f.blob.size)};
    if(o.noDownload){res.blobs=files;return res;}
    if(files.length===1)download(files[0].blob,files[0].name.split('/').pop());else download(await rabyZip(files),(ps.length===1?safe(ps[0].name):'匯出')+'.zip');return res;}
  window.lrExportPresets={all,apply,save,del,exportWith,capture};
  // 介面：「匯出設定」標題下面一列
  let row=null;
  function refresh(){if(!row)return;const s=row.querySelector('#expPre');s.innerHTML='';s.append(new Option('（目前的設定）',''));
    const g1=document.createElement('optgroup');g1.label='內建';BUILT.forEach(p=>g1.append(new Option(p.name,p.name)));s.append(g1);const m=mine();if(m.length){const g2=document.createElement('optgroup');g2.label='我的';m.forEach(p=>g2.append(new Option(p.name,p.name)));s.append(g2);}
    s.value=all().some(p=>p.name===curName)?curName:'';row.querySelector('#expPreDel').style.display=mine().some(p=>p.name===curName)?'':'none';}
  function build(){const h=[...document.querySelectorAll('h4')].find(x=>x.textContent==='匯出設定');if(!h||row)return;row=el('div','srow');row.id='expPreRow';row.style.cssText='display:flex;gap:6px;align-items:center;flex-wrap:wrap';
    row.innerHTML='<label>預設</label><select id="expPre" style="flex:1;min-width:120px" title="一鍵換成整組匯出設定"></select><button id="expPreSave" title="把目前的大小、格式、品質、浮水印、檔名存成一組">存</button><button id="expPreDel">刪</button><button id="expPreMulti" title="一次用好幾組匯出，每組一個資料夾">多組匯出…</button>';
    h.after(row);row.querySelector('#expPre').onchange=e=>{const v=e.target.value;e.target.blur();if(!v){curName='';return;}try{apply(v);toast('匯出設定換成「'+v+'」');}catch(er){toast(er.message);}};
    row.querySelector('#expPreSave').onclick=async()=>{const n=await rabyAsk('這組匯出設定叫什麼？（大小、格式、品質、銳利化、浮水印、檔名都會記住）',curName&&!BUILT.some(b=>b.name===curName)?curName:'');if(!n)return;try{save(n);toast('已存成「'+n+'」');}catch(er){toast(er.message);}};
    row.querySelector('#expPreDel').onclick=async()=>{if(!curName)return;if(!await rabyConfirm('刪掉匯出預設「'+curName+'」？'))return;try{del(curName);toast('已刪掉');}catch(er){toast(er.message);}};
    row.querySelector('#expPreMulti').onclick=multiUI;refresh();}
  function multiUI(){let d=$('#expMultiDlg');if(d)d.remove();d=document.createElement('dialog');d.id='expMultiDlg';d.className='lrDlg';d.style.cssText='min-width:340px;max-width:420px;color:var(--tx,#eee);background:var(--panel,#1e1e24);border:1px solid var(--line,#333);border-radius:14px;padding:16px';
    const n=(sl().length>1?sl():L.photos).length;
    d.innerHTML=`<h3 style="margin:0 0 6px">一次用好幾組匯出</h3><div class="hint" style="opacity:.75;margin-bottom:8px">${n} 張照片 × 勾的組數，每組放一個資料夾，打包成 ZIP。</div><div id="emList" style="display:grid;gap:4px;max-height:260px;overflow:auto"></div><div id="emProg" class="hint" style="margin-top:8px;opacity:.8"></div><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button id="emCancel">取消</button><button id="emGo" class="pri">匯出</button></div>`;
    const lst=d.querySelector('#emList');let last=[];try{last=JSON.parse(localStorage.getItem('raby_lr_exppre_last')||'[]');}catch(e){}
    all().forEach((p,i)=>{const l=document.createElement('label');l.style.cssText='display:flex;gap:6px;align-items:center';const c=document.createElement('input');c.type='checkbox';c.value=p.name;c.checked=last.length?last.includes(p.name):i<2;l.append(c,p.name+(p.built?'':'（我的）'));lst.append(l);});
    document.body.append(d);d.showModal();d.querySelector('#emCancel').onclick=()=>d.close();
    d.querySelector('#emGo').onclick=async()=>{const names=[...lst.querySelectorAll('input:checked')].map(c=>c.value);if(!names.length)return toast('至少勾一組');try{localStorage.setItem('raby_lr_exppre_last',JSON.stringify(names));}catch(e){}
      const g=d.querySelector('#emGo'),pg=d.querySelector('#emProg');g.disabled=true;try{const r=await exportWith(names,{onProgress:(i,t)=>{pg.textContent=`做第 ${i}／${t} 張…`;}});toast(`已匯出 ${r.files} 個檔（${r.presets.length} 組）`);d.close();}catch(er){pg.textContent=er.message;toast(er.message);}finally{g.disabled=false;}};}
  build();
  reg('export.preset','匯出預設：換成一組存好的匯出設定，或把目前的存起來／刪掉','action（apply／save／delete／list）, name',a=>{a=a||{};const ac=a.action||(a.name?'apply':'list');
    if(ac==='list')return{nocommit:true,result:all().map(p=>({name:p.name,built:!!p.built,fmt:p.v.fmt,side:p.v.side,size:p.v.size&&p.v.size.mode}))};
    if(ac==='apply')return{nocommit:true,result:apply(a.name)};if(ac==='save')return{nocommit:true,result:save(a.name)};if(ac==='delete')return{nocommit:true,result:del(a.name)};throw new Error('action 要是 apply、save、delete、list');});
  reg('export.withPresets','用一組或好幾組匯出預設一次匯出（每組一個資料夾，ZIP）','names（預設名稱陣列）, ids（照片 id，不給＝選取的或全部）, noDownload',async a=>{a=a||{};const r=await exportWith(Array.isArray(a.names)?a.names:[a.names||a.name],{ids:a.ids,noDownload:a.noDownload});if(r.blobs)delete r.blobs;return{nocommit:true,result:r};});
})();

/* v302 照片資訊（標題、說明）、版權範本、匯出批次改名（像 Lightroom 的「中繼資料」面板＋檔名範本）：
   標題／說明存在 v178 的 `raby-lr-meta`（t、d，跟星等關鍵字一樣不放進調整）；版權範本 localStorage `raby_lr_copy`={on,creator,rights,url}；
   匯出 JPG 時寫進 XMP（dc:title、dc:description、dc:creator、dc:rights、xmpRights:Marked、WebStatement），Windows 檔案內容、Lightroom、相簿 App 都看得到。
   改名範本 localStorage `raby_lr_rename`={on,tpl,start,digits}，代換 {檔名}{序號}{日期}{時間}{相機}{星等}{標題}{作者}，包 lrName（v105）。 */
(function(){
  const LS=(k,d)=>{try{return{...d,...JSON.parse(localStorage.getItem(k)||'{}')};}catch(e){return{...d};}},SV=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}};
  let CP=LS('raby_lr_copy',{on:false,creator:'',rights:'© {年} ',url:''}),RN=LS('raby_lr_rename',{on:false,tpl:'{日期}-{序號}',start:1,digits:3});
  const M=()=>window.lrMeta;const get=p=>M()?M().get(p):{};
  const yr=()=>String(new Date().getFullYear());const fill=s=>String(s||'').replace(/\{年\}/g,yr()).trim();
  window.lrMetaExtra=p=>{const m=get(p),o={title:m.t||'',desc:m.d||''};if(CP.on){o.creator=fill(CP.creator);o.rights=fill(CP.rights);o.url=fill(CP.url);}return o;};
  function targets(ids){if(Array.isArray(ids))return ids.map(i=>L.photos.find(p=>p.id===+i)).filter(Boolean);return L.sel&&L.sel.size>1?L.photos.filter(p=>L.sel.has(p.id)):L.photos.filter(p=>p.id===L.cur);}
  function setMeta(list,o){if(!list.length)throw new Error('沒有選照片');list.forEach(p=>{const v={};if(o.title!=null)v.t=String(o.title).slice(0,200)||undefined;if(o.caption!=null)v.d=String(o.caption).slice(0,2000)||undefined;M().put(p,v);});return list.length;}
  const pad=(n,d)=>String(n).padStart(Math.max(0,d|0),'0');
  function dateOf(p){const s=p.exif&&(p.exif.DateTimeOriginal||p.exif.time||p.exif.date);const m=s&&String(s).match(/(\d{4})[:\-/](\d\d)[:\-/](\d\d)[ T](\d\d):(\d\d):(\d\d)/);if(m)return m.slice(1);
    const d=new Date(p.file&&p.file.lastModified||Date.now());return[d.getFullYear(),pad(d.getMonth()+1,2),pad(d.getDate(),2),pad(d.getHours(),2),pad(d.getMinutes(),2),pad(d.getSeconds(),2)].map(String);}
  const camOf=p=>{const e=p.exif||{};const k=Object.keys(e).find(k=>/^model$/i.test(k));return k?String(e[k]).trim():'';};
  const clean=s=>String(s).replace(/[\\/:*?"<>|\u0000-\u001f]+/g,'_').replace(/\s+/g,' ').trim().slice(0,120);
  function nameOf(p,idx,o){o=o||RN;const d=dateOf(p),m=get(p),r=p.rt||{};const base=String(p.name||'photo').replace(/\.[^.]+$/,'');
    let s=String(o.tpl||'{檔名}').replace(/\{檔名\}/g,base).replace(/\{序號\}/g,pad((+o.start||1)+idx,+o.digits||0)).replace(/\{日期\}/g,d[0]+d[1]+d[2]).replace(/\{時間\}/g,d[3]+d[4]+d[5])
      .replace(/\{相機\}/g,camOf(p)).replace(/\{星等\}/g,r.st?r.st+'星':'').replace(/\{標題\}/g,m.t||'').replace(/\{作者\}/g,fill(CP.creator));s=clean(s).replace(/([-_.])(?:\s*[-_.])+/g,'$1').replace(/^[-_ .]+|[-_ .]+$/g,'');return s||base;}
  const idxOf=p=>{const v=(window.lrVisible?lrVisible():L.photos);let i=v.indexOf(p);if(i<0)i=L.photos.indexOf(p);return Math.max(0,i);};
  const _ln=window.lrName;window.lrName=function(p,ext){if(!RN.on)return _ln?_ln.apply(this,arguments):p.name+'-調色.'+ext;return nameOf(p,idxOf(p))+'.'+ext;};
  /* 匯出前先讀拍攝日期（改名範本用到 {日期}{時間}{相機} 時） */
  const _rb=renderBlob;renderBlob=async function(p){if(RN.on&&/\{(日期|時間|相機)\}/.test(RN.tpl)&&p&&p.exif===undefined&&p.file&&window.lrExif){try{p.exif=await lrExif.readExif(p.file);}catch(e){p.exif=null;}}return _rb.apply(this,arguments);};
  window.lrInfo={setMeta,nameOf,get copyright(){return{...CP};},get rename(){return{...RN};}};
  reg('photo.metadata','照片標題、說明（匯出 JPG 時寫進檔案）','ids（不給＝選取的或目前這張）, title, caption',a=>setMeta(targets(a.ids),a||{}));
  reg('photo.metadataGet','看照片的標題、說明','id',a=>{const p=a&&a.id!=null?L.photos.find(x=>x.id===+a.id):L.photos.find(x=>x.id===L.cur);if(!p)throw new Error('沒有這張照片');const m=get(p);return{nocommit:true,result:{title:m.t||'',caption:m.d||'',keywords:m.k||[]}};});
  reg('metadata.copyright','版權範本：匯出 JPG 時自動寫上作者、版權、網址（{年}＝今年）','on, creator, rights, url',a=>{a=a||{};if(a.on!=null)CP.on=!!a.on;['creator','rights','url'].forEach(k=>{if(a[k]!=null)CP[k]=String(a[k]).slice(0,200);});if(a.creator!=null&&a.on==null)CP.on=true;SV('raby_lr_copy',CP);return{nocommit:true,result:{...CP}};});
  reg('export.rename','匯出時用範本改檔名','on, template（{檔名}{序號}{日期}{時間}{相機}{星等}{標題}{作者}）, start, digits；回傳前 3 張的檔名',a=>{a=a||{};if(a.template!=null){RN.tpl=String(a.template).slice(0,120);if(a.on==null)RN.on=true;}if(a.on!=null)RN.on=!!a.on;if(a.start!=null)RN.start=Math.max(0,Math.round(+a.start)||0);if(a.digits!=null)RN.digits=Math.max(0,Math.min(6,Math.round(+a.digits)||0));SV('raby_lr_rename',RN);
    const v=(window.lrVisible?lrVisible():L.photos).slice(0,3);return{nocommit:true,result:{...RN,preview:v.map((p,i)=>nameOf(p,i))}};});
  /* 介面 */
  async function dlg(){const list=targets();if(!list.length)return toast('先選照片');document.querySelector('.mdDlg')?.remove();const d=document.createElement('dialog');d.className='mdDlg';d.style.cssText='width:min(460px,94vw);background:var(--panel2,#2a2a2e);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:var(--r4,14px);padding:16px';
    const same=k=>{const vs=[...new Set(list.map(p=>get(p)[k]||''))];return vs.length===1?vs[0]:null;};const t0=same('t'),d0=same('d');
    d.innerHTML=`<h3 style="margin:0 0 8px">照片資訊${list.length>1?`（${list.length} 張）`:''}</h3>
      <label style="display:grid;gap:4px;margin:6px 0">標題<input id="mdT" maxlength="200"></label><label style="display:grid;gap:4px;margin:6px 0">說明<textarea id="mdD" rows="3" maxlength="2000"></textarea></label>
      <h4 style="margin:12px 0 4px">版權範本（所有照片）</h4><label><input type="checkbox" id="mdCp"> 匯出時寫上作者和版權</label>
      <div style="display:grid;grid-template-columns:auto 1fr;gap:6px 8px;align-items:center;margin-top:6px"><span>作者</span><input id="mdCr"><span>版權</span><input id="mdRt" placeholder="© {年} 你的名字"><span>網址</span><input id="mdUrl" placeholder="https://…"></div>
      <h4 style="margin:12px 0 4px">匯出時改檔名</h4><label><input type="checkbox" id="mdRn"> 用範本改名</label>
      <div style="display:flex;gap:6px;margin-top:6px"><input id="mdTpl" style="flex:1"><label>起始 <input id="mdSt" type="number" style="width:56px"></label><label>位數 <input id="mdDg" type="number" min="0" max="6" style="width:44px"></label></div>
      <div id="mdTok" style="display:flex;flex-wrap:wrap;gap:4px;margin:6px 0"></div><div id="mdPrev" class="hint" style="opacity:.8;font-size:12px"></div>
      <p class="hint" style="font-size:12px;opacity:.7">標題、說明、版權只寫進 JPG（PNG、TIFF、WebP 不帶）。檔名不能用 \\ / : * ? " < > |，會換成 _。</p>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px"><button id="mdNo">取消</button><button id="mdOk" class="pri">好</button></div>`;
    document.body.append(d);const $d=s=>d.querySelector(s);$d('#mdT').value=t0??'';$d('#mdT').placeholder=t0==null?'（每張不一樣，不改就留空）':'';$d('#mdD').value=d0??'';$d('#mdD').placeholder=d0==null?'（每張不一樣，不改就留空）':'';
    $d('#mdCp').checked=CP.on;$d('#mdCr').value=CP.creator;$d('#mdRt').value=CP.rights;$d('#mdUrl').value=CP.url;$d('#mdRn').checked=RN.on;$d('#mdTpl').value=RN.tpl;$d('#mdSt').value=RN.start;$d('#mdDg').value=RN.digits;
    ['{檔名}','{序號}','{日期}','{時間}','{相機}','{星等}','{標題}','{作者}'].forEach(tk=>{const b=document.createElement('button');b.textContent=tk;b.style.fontSize='12px';b.onclick=()=>{const i=$d('#mdTpl');const p=i.selectionStart??i.value.length;i.value=i.value.slice(0,p)+tk+i.value.slice(i.selectionEnd??p);i.focus();prev();};$d('#mdTok').append(b);});
    const prev=()=>{const o={tpl:$d('#mdTpl').value,start:+$d('#mdSt').value||0,digits:+$d('#mdDg').value||0};const v=(window.lrVisible?lrVisible():L.photos).slice(0,3);$d('#mdPrev').textContent='例如：'+v.map((p,i)=>nameOf(p,i,o)+'.jpg').join('、');};
    ['#mdTpl','#mdSt','#mdDg'].forEach(s=>$d(s).oninput=prev);prev();
    $d('#mdNo').onclick=()=>{d.close();d.remove();};
    $d('#mdOk').onclick=()=>{const o={};const T=$d('#mdT').value,D=$d('#mdD').value;if(t0!=null||T)o.title=T;if(d0!=null||D)o.caption=D;if(Object.keys(o).length)setMeta(list,o);
      CMDS['metadata.copyright'].run({on:$d('#mdCp').checked,creator:$d('#mdCr').value,rights:$d('#mdRt').value,url:$d('#mdUrl').value});
      CMDS['export.rename'].run({on:$d('#mdRn').checked,template:$d('#mdTpl').value,start:$d('#mdSt').value,digits:$d('#mdDg').value});d.close();d.remove();toast('已存照片資訊'+(RN.on?'，匯出會用範本改名':''));};
    d.showModal();setTimeout(()=>$d('#mdT').focus(),30);}
  window.lrInfo.ui=dlg;
  const mr=$('#lrMetaRow');if(mr){const b=el('button','','資訊…');b.id='lrInfoEd';b.title='照片標題、說明、版權範本、匯出改檔名（Ctrl+Alt+Shift+I）';b.style.cssText='font-size:12px;padding:2px 8px';b.onclick=()=>dlg();mr.append(b);}
  addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.altKey&&e.shiftKey&&rabyKey(e)==='i'){const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName))return;e.preventDefault();dlg();}},true);
})();
/* ---------- v308：紅眼修正（像 Lightroom 的紅眼／寵物眼）。s.re=[{x,y（原圖 0-1）,r（照片長邊比例）,k:'red'|'pet',sz 瞳孔大小 0-100,dk 變暗 0-100,cl 寵物眼反光}]
   改的是原圖（包 healSrc，跟去除雜物同一層），所以裁切、轉正後位置還是對的。點的時候會在附近找紅色的中心和大小（自動對準）。 ---------- */
window.lrRedEye=(function(){
  const sm=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
  function fix1(x,W,H,o){const R0=Math.max(2,o.r*Math.max(W,H)),Rf=R0*(.6+(o.sz??50)/100*.8),cx=o.x*W,cy=o.y*H,P=Math.ceil(Rf*1.6)+2,bx=Math.max(0,Math.round(cx-P)),by=Math.max(0,Math.round(cy-P)),bw=Math.min(W,Math.round(cx+P))-bx,bh=Math.min(H,Math.round(cy+P))-by;if(bw<3||bh<3)return;
    const T=x.getImageData(bx,by,bw,bh),t=T.data,m=new Float32Array(bw*bh),dk=(o.dk??50)/100;
    if(o.k==='pet'){/* 寵物眼：瞳孔整片發亮（綠、黃、白），用外圈平均亮度當參考 */let s=0,n=0;for(let j=0;j<bh;j++)for(let i=0;i<bw;i++){const d=Math.hypot(i+bx+.5-cx,j+by+.5-cy);if(d>Rf*1.15&&d<Rf*1.5){const q=(j*bw+i)*4;s+=.3*t[q]+.59*t[q+1]+.11*t[q+2];n++;}}const ring=n?s/n:80;
      for(let j=0;j<bh;j++)for(let i=0;i<bw;i++){const d=Math.hypot(i+bx+.5-cx,j+by+.5-cy),q=(j*bw+i)*4,l=.3*t[q]+.59*t[q+1]+.11*t[q+2];m[j*bw+i]=(1-sm(Rf*.95,Rf*1.2,d))*Math.max(.35,sm(ring*.5,ring*.5+40,l));}}
    else for(let j=0;j<bh;j++)for(let i=0;i<bw;i++){const q=(j*bw+i)*4,r=t[q],g=t[q+1],b=t[q+2],red=(r-(g+b)/2)/(r+1),d=Math.hypot(i+bx+.5-cx,j+by+.5-cy);m[j*bw+i]=sm(.42,.62,red)*sm(60,100,r)*(1-sm(Rf*.85,Rf*1.05,d));}
    /* 遮罩柔一點（3×3 平均兩次），邊上不會有一圈紅 */for(let it=0;it<2;it++){const c=m.slice();for(let j=1;j<bh-1;j++)for(let i=1;i<bw-1;i++){let s=0;for(let v=-1;v<=1;v++)for(let u=-1;u<=1;u++)s+=c[(j+v)*bw+i+u];m[j*bw+i]=Math.max(c[j*bw+i]*.6,s/9);}}
    for(let k=0;k<m.length;k++){const w=m[k];if(w<.003)continue;const q=k*4,r=t[q],g=t[q+1],b=t[q+2];let nr,ng,nb;
      if(o.k==='pet'){const v=14+(1-dk)*40;nr=v;ng=v;nb=v*1.05;}else{const base=Math.min(g,b)*.5+(g+b)/4,f=1-dk*.65;nr=base*f;ng=g*f;nb=b*f;}
      t[q]=r*(1-w)+nr*w;t[q+1]=g*(1-w)+ng*w;t[q+2]=b*(1-w)+nb*w;}
    if(o.k==='pet'&&o.cl!==false){/* 補一個小反光，不然眼睛會像黑洞 */const hx=cx-Rf*.32,hy=cy-Rf*.32,hr=Math.max(1.2,Rf*.16);for(let j=0;j<bh;j++)for(let i=0;i<bw;i++){const d=Math.hypot(i+bx+.5-hx,j+by+.5-hy);if(d>hr)continue;const w=(1-sm(hr*.4,hr,d))*.9,q=(j*bw+i)*4;for(let c=0;c<3;c++)t[q+c]=t[q+c]*(1-w)+250*w;}}
    x.putImageData(T,bx,by);}
  const RC=new Map();
  const _hs=window.healSrc;window.healSrc=(ph,s)=>{const src=_hs(ph,s);if(!s.re||!s.re.length)return src;const key=JSON.stringify(s.re)+'|'+(s.sp?JSON.stringify(s.sp):''),h=RC.get(ph.id);if(h&&h.key===key&&h.src===src&&h.bm===ph.bm)return h.cv;
    const cv=document.createElement('canvas');cv.width=ph.w;cv.height=ph.h;const x=cv.getContext('2d',{willReadFrequently:true});x.drawImage(src,0,0,ph.w,ph.h);for(const o of s.re)fix1(x,ph.w,ph.h,o);RC.delete(ph.id);RC.set(ph.id,{key,src,bm:ph.bm,cv});while(RC.size>3)RC.delete(RC.keys().next().value);return cv;};
  const _hd=window.healDrop;window.healDrop=id=>{_hd&&_hd(id);RC.delete(id);};
  /* 自動對準：點的附近（半徑×2）找紅色（或寵物眼的亮點）中心和大小 */
  function detect(p,x,y,r,k){const W=p.w,H=p.h,R=r*Math.max(W,H)*2,bx=Math.max(0,Math.round(x*W-R)),by=Math.max(0,Math.round(y*H-R)),bw=Math.min(W,Math.round(x*W+R))-bx,bh=Math.min(H,Math.round(y*H+R))-by;if(bw<4||bh<4)return null;
    const sc=Math.min(1,160/Math.max(bw,bh)),cw=Math.max(4,Math.round(bw*sc)),ch=Math.max(4,Math.round(bh*sc)),c=document.createElement('canvas');c.width=cw;c.height=ch;const g=c.getContext('2d',{willReadFrequently:true});const kb=p.bm.width/p.w;g.drawImage(p.bm,bx*kb,by*kb,bw*kb,bh*kb,0,0,cw,ch);const d=g.getImageData(0,0,cw,ch).data;
    let sx=0,sy=0,n=0,L=[];for(let j=0;j<ch;j++)for(let i=0;i<cw;i++){const q=(j*cw+i)*4,R2=d[q],G2=d[q+1],B2=d[q+2];if(k==='pet'){const mx=Math.max(R2,G2,B2),mn=Math.min(R2,G2,B2);L.push(.3*R2+.59*G2+.11*B2);if(mx-mn>95&&mx>120){sx+=i;sy+=j;n++;}}else if((R2-(G2+B2)/2)/(R2+1)>.52&&R2>90){sx+=i;sy+=j;n++;}}
    if(k==='pet'&&n<4){sx=sy=n=0;const s2=L.slice().sort((a,b)=>a-b),th=s2[Math.floor(s2.length*.9)];if(th<90)return null;L.forEach((v,idx)=>{if(v>=th){sx+=idx%cw;sy+=Math.floor(idx/cw);n++;}});}
    if(n<4)return null;const fx=(bx+(sx/n+.5)/sc)/W,fy=(by+(sy/n+.5)/sc)/H,rad=Math.sqrt(n/Math.PI)/sc*1.15/Math.max(W,H);return{x:fx,y:fy,r:Math.max(rad,.002)};}
  function toPh(p,vx,vy){const g=geomM(p,p.s,1800),pt=g.M.inverse().transformPoint(new DOMPoint(vx*g.w,vy*g.h));return[(pt.x+p.w/2)/p.w,(pt.y+p.h/2)/p.h];}
  const ST={on:false,k:localStorage.getItem('raby_lr_rek')||'red',size:2,sel:null};
  function add(a){const p=need();let x,y;if(a.photoX!=null){x=+a.photoX;y=+a.photoY;}else[x,y]=toPh(p,+a.x,+a.y);if(!(x>=0&&x<=1&&y>=0&&y<=1))throw new Error('位置不在照片裡');
    const k=a.kind==='pet'?'pet':a.kind==='red'?'red':ST.k;let r=clamp(+(a.size||ST.size),.2,10)/100;let found=false;if(a.auto!==false){const d=detect(p,x,y,r,k);if(d){x=d.x;y=d.y;if(a.size==null)r=clamp(d.r,.002,.1);found=true;}}
    const o={x:+x.toFixed(5),y:+y.toFixed(5),r:+r.toFixed(5),k,sz:a.pupil!=null?clamp(+a.pupil,0,100):50,dk:a.darken!=null?clamp(+a.darken,0,100):50};if(k==='pet')o.cl=a.catchlight!==false;
    p.s.re=[...(p.s.re||[]),o];ST.sel=p.s.re.length-1;return{index:ST.sel,found,x:o.x,y:o.y,r:o.r};}
  function set(a){const p=need(),L2=(p.s.re||[]).slice(),i=a.index!=null?+a.index:ST.sel;if(!L2[i])throw new Error('沒有這個紅眼修正');const o={...L2[i]};if(a.pupil!=null)o.sz=clamp(+a.pupil,0,100);if(a.darken!=null)o.dk=clamp(+a.darken,0,100);if(a.kind)o.k=a.kind==='pet'?'pet':'red';if(a.catchlight!=null)o.cl=!!a.catchlight;if(a.size!=null)o.r=clamp(+a.size,.2,10)/100;L2[i]=o;p.s.re=L2;return{index:i};}
  reg('redeye.add','紅眼修正：點眼睛（會自動找紅色的中心和大小）','x, y（目前畫面 0-1）或 photoX, photoY（原圖 0-1）、kind（red 人／pet 寵物眼）、size（照片長邊 %，不給＝自動）、pupil（瞳孔大小 0-100）、darken（變暗 0-100）、auto（false＝不自動對準）',a=>add(a||{}));
  reg('redeye.set','改一個紅眼修正','index、pupil、darken、kind、catchlight、size',a=>set(a||{}));
  reg('redeye.clear','拿掉紅眼修正','index（不給＝全部）',a=>{const p=need();if(a&&a.index!=null){const L2=(p.s.re||[]).slice();L2.splice(+a.index,1);p.s.re=L2.length?L2:null;}else p.s.re=null;ST.sel=null;});
  reg('redeye.list','這張的紅眼修正','',()=>({nocommit:true,result:(need().s.re||[]).map((o,i)=>({index:i,...o}))}));
  /* autoEnhance 會重設很多欄位：紅眼要留著 */
  if(typeof autoEnhance==='function'){const _ae=autoEnhance;autoEnhance=function(p){const re=p&&p.s&&p.s.re;const r=_ae.apply(this,arguments);if(re&&p.s)p.s.re=re;return r;};}
  /* 面板：放在「去除雜物」後面 */
  const P=$('#panel'),h=el('h4','','紅眼修正'),box=el('div','reBox');const hb=document.querySelector('#panel .hlBox');if(hb){hb.after(h);h.after(box);}else{P.append(h,box);}
  const tg=el('button','','開始紅眼修正');tg.id='bRedEye';tg.style.cssText='width:100%;margin:2px 0 6px';tg.onclick=()=>toggle();box.append(tg);
  const kr=el('div','');kr.style.cssText='display:flex;gap:6px;align-items:center;margin:4px 0';const ks=el('select','');ks.id='reKind';[['red','人的紅眼'],['pet','寵物眼（綠、黃、白光）']].forEach(([v,t])=>{const op=el('option','',t);op.value=v;ks.append(op);});ks.value=ST.k;
  ks.onchange=()=>{ST.k=ks.value;localStorage.setItem('raby_lr_rek',ST.k);if(ST.sel!=null&&cur()&&(cur().s.re||[])[ST.sel])act('redeye.set',{kind:ST.k});ks.blur();};kr.append(el('span','','種類'),ks);box.append(kr);
  const pu=slider('瞳孔大小',0,100,()=>{const o=cur()&&(cur().s.re||[])[ST.sel];return o?o.sz:50;},v=>{if(ST.sel!=null)set({pupil:v});});box.append(pu.r);
  const dkS=slider('變暗',0,100,()=>{const o=cur()&&(cur().s.re||[])[ST.sel];return o?o.dk:50;},v=>{if(ST.sel!=null)set({darken:v});});box.append(dkS.r);
  box.append(el('p','hint','打開後點眼睛（瞳孔），會自動找紅色的範圍；點到的圓圈可以調瞳孔大小和變暗，按 Delete 刪。寵物眼會把發亮的瞳孔變暗並補一個小反光。是照顏色判斷，不是 AI：紅色衣服、紅燈在眼睛旁邊時圈小一點。'));
  const clr=el('button','','全部拿掉');clr.onclick=()=>act('redeye.clear',{});box.append(clr);
  const NS='http://www.w3.org/2000/svg',ov=document.createElementNS(NS,'svg');ov.id='reOv';ov.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible';stage.append(ov);
  function vpos(p,x,y){const r=view.getBoundingClientRect(),s=stage.getBoundingClientRect(),g=geomM(p,p.s,1800),pt=g.M.transformPoint(new DOMPoint(x*p.w-p.w/2,y*p.h-p.h/2));return[r.left-s.left+pt.x/g.w*r.width,r.top-s.top+pt.y/g.h*r.height,r.width/g.w*Math.hypot(g.M.a,g.M.b)];}
  function upd(){ov.textContent='';const p=cur();if(!ST.on||!p||!p.s.re||L.before)return;p.s.re.forEach((o,i)=>{const[x,y,k]=vpos(p,o.x,o.y),R=o.r*Math.max(p.w,p.h)*k*(.6+o.sz/100*.8);const c=document.createElementNS(NS,'circle');
      c.setAttribute('cx',x);c.setAttribute('cy',y);c.setAttribute('r',Math.max(4,R));c.setAttribute('fill','none');c.setAttribute('stroke',i===ST.sel?'#e0a040':'#fff');c.setAttribute('stroke-width',i===ST.sel?2.5:1.5);c.style.cssText='pointer-events:all;cursor:pointer;filter:drop-shadow(0 0 1.5px #000)';c.dataset.i=i;
      c.addEventListener('pointerdown',e=>{e.stopPropagation();e.preventDefault();ST.sel=i;syncSl();upd();});ov.append(c);});}
  function syncSl(){try{pu.r.querySelector('input').value=pu.get?pu.get():50;}catch(e){}try{const o=cur()&&(cur().s.re||[])[ST.sel];if(o){pu.r.querySelector('input').value=o.sz;dkS.r.querySelector('input').value=o.dk;pu.r.querySelector('.val').textContent=o.sz;dkS.r.querySelector('.val').textContent=o.dk;ks.value=o.k;}}catch(e){}}
  function toggle(on){ST.on=on==null?!ST.on:on;if(ST.on&&!cur()){ST.on=false;return toast('請先加入照片');}if(ST.on&&L.heal&&L.heal.on){try{document.querySelector('#panel .hlBox button').click();}catch(e){}}tg.classList.toggle('pri',ST.on);tg.textContent=ST.on?'完成紅眼修正':'開始紅眼修正';view.classList.toggle('picking',ST.on);upd();}
  stage.addEventListener('pointerdown',e=>{if(!ST.on||e.button!==0||e.target.closest&&e.target.closest('#reOv circle'))return;const r=view.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)return;e.stopPropagation();e.preventDefault();
    const res=act('redeye.add',{x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height});if(res&&!res.found)toast(ST.k==='pet'?'附近沒找到發亮的瞳孔，照點的位置和預設大小修正':'附近沒找到紅色，照點的位置和預設大小修正');syncSl();upd();},true);
  addEventListener('keydown',e=>{if(!ST.on)return;if(/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)&&document.activeElement.type!=='range')return;if((e.key==='Delete'||e.key==='Backspace')&&ST.sel!=null){e.preventDefault();e.stopImmediatePropagation();act('redeye.clear',{index:ST.sel});upd();}else if(e.key==='Escape'){toggle(false);}},true);
  const _r=render;render=function(){const x=_r.apply(this,arguments);try{upd();}catch(e){}return x;};
  return{add,set,detect,fix1,toggle,state:ST};
})();
/* v320 堆疊（像相片管理的「堆疊」：連拍、同一場景好幾張收成一疊，底片條只看到最上面那張）。
   localStorage raby-lr-stack＝{m:{「檔名|大小」:[堆疊id,順序]},open:{堆疊id:true}}（跟旗標星等一樣不放進調整，重開還在）。
   收起來時 lrVisible() 和底片條只留第一張（封面），封面右上角「▤ N」點一下＝展開／收起；自動堆疊＝照拍攝時間，相差幾秒內的接成一疊。 */
(function(){
  const idOf=p=>(window.lrMeta?lrMeta.idOf(p):p.name+'|'+(p.file&&p.file.size||''));
  const SK='raby-lr-stack';let ST={m:{},open:{}};try{ST=Object.assign(ST,JSON.parse(localStorage.getItem(SK)||'{}'));}catch(e){}
  const save=()=>{try{localStorage.setItem(SK,JSON.stringify(ST));}catch(e){toast('瀏覽器存不下了，堆疊可能沒存到');}};
  const sidOf=p=>(ST.m[idOf(p)]||[])[0]||null,ordOf=p=>(ST.m[idOf(p)]||[0,0])[1];
  const members=sid=>L.photos.filter(p=>sidOf(p)===sid).sort((a,b)=>ordOf(a)-ordOf(b)||L.photos.indexOf(a)-L.photos.indexOf(b));
  const coverOf=sid=>members(sid)[0]||null;
  const hidden=p=>{const s=sidOf(p);if(!s||ST.open[s])return false;const ms=members(s);return ms.length>1&&ms[0]!==p;};
  const _v=window.lrVisible||(()=>L.photos);window.lrVisible=()=>_v().filter(p=>!hidden(p));
  function clean(){const live=new Set(L.photos.map(idOf));const cnt={};for(const[k,v]of Object.entries(ST.m))if(live.has(k))cnt[v[0]]=(cnt[v[0]]||0)+1;
    for(const[k,v]of Object.entries(ST.m))if(live.has(k)&&cnt[v[0]]<2)delete ST.m[k];}
  function stack(ps,cover){ps=[...new Set(ps)].filter(Boolean);if(ps.length<2)throw new Error('堆疊至少要 2 張照片（先多選）');
    ps.forEach(p=>delete ST.m[idOf(p)]);clean();const sid='s'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);
    const c=cover&&ps.includes(cover)?cover:ps[0];const ord=[c,...ps.filter(p=>p!==c).sort((a,b)=>L.photos.indexOf(a)-L.photos.indexOf(b))];
    // 把成員排在封面後面連在一起（底片條、匯出順序也照這樣）
    const at=Math.min(...ord.map(p=>L.photos.indexOf(p)));const rest=L.photos.filter(p=>!ord.includes(p));rest.splice(Math.min(at,rest.length),0,...ord);L.photos=rest;
    ord.forEach((p,i)=>ST.m[idOf(p)]=[sid,i]);delete ST.open[sid];save();after();return{stack:sid,count:ord.length,cover:c.id};}
  function unstack(ps){let n=0;const sids=new Set(ps.map(sidOf).filter(Boolean));for(const s of sids)for(const p of members(s)){delete ST.m[idOf(p)];n++;}sids.forEach(s=>delete ST.open[s]);save();after();return{unstacked:sids.size,photos:n};}
  function toggle(p,v){const s=sidOf(p);if(!s)throw new Error('這張不在堆疊裡');ST.open[s]=v==null?!ST.open[s]:!!v;if(!ST.open[s])delete ST.open[s];save();
    if(!ST.open[s]&&hidden(L.photos.find(q=>q.id===L.cur)||{})){const c=coverOf(s);if(c){L.cur=c.id;syncUI();render();}}after();return{stack:s,open:!!ST.open[s],count:members(s).length};}
  function setCover(p){const s=sidOf(p);if(!s)throw new Error('這張不在堆疊裡');const ms=members(s).filter(q=>q!==p);[p,...ms].forEach((q,i)=>ST.m[idOf(q)]=[s,i]);
    const at=Math.min(...[p,...ms].map(q=>L.photos.indexOf(q)));const rest=L.photos.filter(q=>q!==p&&!ms.includes(q));rest.splice(Math.min(at,rest.length),0,p,...ms);L.photos=rest;save();after();return{stack:s,cover:p.id};}
  async function timeOf(p){if(p._tm!=null&&p._tm)return p._tm;let t=0;try{if(p.exif===undefined&&p.file&&window.lrExif)p.exif=await lrExif.readExif(p.file);const s=p.exif&&(p.exif.DateTimeOriginal||p.exif.time||p.exif.date);
      if(s){const m=String(s).match(/(\d{4})[:\-/](\d\d)[:\-/](\d\d)[ T](\d\d):(\d\d):(\d\d)/);if(m)t=Date.UTC(+m[1],m[2]-1,+m[3],+m[4],+m[5],+m[6]);}}catch(e){}
    if(!t&&p.file&&p.file.lastModified)t=p.file.lastModified;p._tm=t;return t;}
  async function auto(sec,ps){sec=Math.max(.5,Math.min(3600,+sec||5));ps=(ps||L.photos).filter(p=>!sidOf(p));const arr=[];for(const p of ps){const t=await timeOf(p);if(t)arr.push([t,p]);}
    arr.sort((a,b)=>a[0]-b[0]);const groups=[];let g=[];for(const x of arr){if(g.length&&x[0]-g[g.length-1][0]>sec*1000){if(g.length>1)groups.push(g);g=[];}g.push(x);}if(g.length>1)groups.push(g);
    groups.forEach(gr=>stack(gr.map(x=>x[1])));return{stacks:groups.length,photos:groups.reduce((s,g)=>s+g.length,0),seconds:sec};}
  const after=()=>{buildStrip();const v=lrVisible();if(v.length&&!v.some(p=>p.id===L.cur)){const p=L.photos.find(q=>q.id===L.cur);const c=p&&sidOf(p)?coverOf(sidOf(p)):v[0];L.cur=(c||v[0]).id;syncUI();render();}};
  const _bs=buildStrip;buildStrip=function(){_bs.apply(this,arguments);clean();document.querySelectorAll('#strip .th').forEach(d=>{const p=L.photos.find(q=>q.id===+d.dataset.id);if(!p)return;const s=sidOf(p);if(!s)return;
      if(hidden(p)){d.style.display='none';return;}const ms=members(s),first=ms[0]===p;d.classList.add('stk');d.style.boxShadow=ST.open[s]?'inset 0 -3px 0 #f59f00':'';
      if(first){const b=el('button','stkN',(ST.open[s]?'▾ ':'▤ ')+ms.length);b.title=ST.open[s]?'收起這一疊（S）':'展開這一疊（S）';b.style.cssText='position:absolute;right:2px;bottom:2px;font-size:10px;padding:0 4px;line-height:15px;border-radius:5px;background:#f59f00;color:#111;border:0;z-index:2;cursor:pointer';
        b.onclick=e=>{e.stopPropagation();toggle(p);};if(getComputedStyle(d).position==='static')d.style.position='relative';d.append(b);}});};
  const targets=()=>L.sel&&L.sel.size>1?L.photos.filter(p=>L.sel.has(p.id)):L.photos.filter(p=>p.id===L.cur);
  const cur=()=>L.photos.find(p=>p.id===L.cur);
  const byIds=ids=>ids?ids.map(i=>L.photos.find(p=>p.id===+i)).filter(Boolean):targets();
  window.lrStack={stack,unstack,toggle,setCover,auto,members:sid=>members(sid).map(p=>p.id),sidOf,hidden,state:()=>ST};
  reg('photo.stack','把照片收成一疊（底片條只看到第一張）','ids（照片 id 陣列，不給＝選取的）, cover（當封面的照片 id）',a=>{a=a||{};const ps=byIds(a.ids);return{nocommit:true,result:stack(ps,a.cover!=null?L.photos.find(p=>p.id===+a.cover):cur())};});
  reg('photo.unstack','拆開堆疊','ids（不給＝目前這張所在的那疊）',a=>({nocommit:true,result:unstack(byIds(a&&a.ids))}));
  reg('stack.toggle','展開／收起堆疊','id（這疊裡任一張的 id，不給＝目前這張）, open（true／false，不給＝切換）',a=>{a=a||{};const p=a.id!=null?L.photos.find(q=>q.id===+a.id):cur();if(!p)throw new Error('找不到照片');return{nocommit:true,result:toggle(p,a.open)};});
  reg('stack.cover','把這張設成這一疊的封面','id',a=>{const p=a&&a.id!=null?L.photos.find(q=>q.id===+a.id):cur();if(!p)throw new Error('找不到照片');return{nocommit:true,result:setCover(p)};});
  reg('stack.auto','照拍攝時間自動堆疊（連拍）','seconds（相差幾秒內算同一疊，預設 5）, ids',async a=>({nocommit:true,result:await auto(a&&a.seconds,a&&a.ids?byIds(a.ids):null)}));
  reg('stack.expandAll','全部展開或收起','open（true＝全部展開）',a=>{const o=!!(a&&a.open);const s=new Set(L.photos.map(sidOf).filter(Boolean));ST.open={};if(o)s.forEach(x=>ST.open[x]=true);save();after();return{nocommit:true,result:{stacks:s.size,open:o}};});
  reg('stack.list','列出堆疊','',()=>{const s=[...new Set(L.photos.map(sidOf).filter(Boolean))];return{nocommit:true,result:s.map(x=>({stack:x,open:!!ST.open[x],photos:members(x).map(p=>p.id)}))};});
  // 快捷鍵：Ctrl+G 收成一疊、Ctrl+Shift+G 拆開、S 展開收起
  addEventListener('keydown',e=>{const ae=document.activeElement;if(ae&&/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox')return;if(document.querySelector('dialog[open]'))return;
    if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.code==='KeyG'){e.preventDefault();e.stopImmediatePropagation();try{if(e.shiftKey){const r=unstack(targets());toast(r.unstacked?'已拆開堆疊':'這張不在堆疊裡');}else{const r=stack(targets(),cur());toast(`已收成一疊（${r.count} 張），按 S 展開`);}}catch(er){toast(er.message);}return;}
    if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey&&(e.key==='s'||e.key==='S')){const p=cur();if(p&&sidOf(p)){e.preventDefault();e.stopImmediatePropagation();const r=toggle(p);toast(r.open?'已展開這一疊':'已收起這一疊');}}},true);
  // 介面：相簿那列後面加「堆疊…」
  const b=el('button','','堆疊…');b.id='lrStackBtn';b.title='連拍、同一場景收成一疊（Ctrl+G 收、Ctrl+Shift+G 拆、S 展開收起）';b.style.cssText='font-size:12px;flex:1';
  b.onclick=async()=>{const t=targets(),c=cur(),inS=c&&sidOf(c);const opts=[];if(t.length>1)opts.push(['stack','把選的 '+t.length+' 張收成一疊','Ctrl+G，目前這張當封面']);
    if(inS)opts.push(['toggle',ST.open[inS]?'收起這一疊':'展開這一疊','S'],['cover','把目前這張設成封面',''],['unstack','拆開這一疊','Ctrl+Shift+G']);
    opts.push(['auto','照拍攝時間自動堆疊…','連拍、幾秒內拍的收在一起'],['open','全部展開',''],['close','全部收起','']);
    const v=await rabyChoose('堆疊',opts);if(!v)return;try{if(v==='stack'){const r=stack(t,c);toast(`已收成一疊（${r.count} 張）`);}else if(v==='toggle')toggle(c);else if(v==='cover'){setCover(c);toast('已設成封面');}else if(v==='unstack'){unstack([c]);toast('已拆開');}
      else if(v==='auto'){const s=await rabyAsk('相差幾秒內拍的算同一疊？','5');if(s==null)return;const r=await auto(+s);toast(r.stacks?`收成 ${r.stacks} 疊（共 ${r.photos} 張）`:'沒有找到幾秒內連續拍的照片');}
      else CMDS['stack.expandAll'].run({open:v==='open'});}catch(er){toast(er.message);}};
  const row=$('#lrCollRow');if(row)row.append(b);
})();
/* v326 單一滑桿自動（像修圖軟體按住 Shift 點兩下滑桿＝只自動那一個）：Shift＋點兩下 曝光／對比／亮部／陰影／白色／黑色／色溫／色調／鮮豔度 的滑桿，只把那一個設成自動算的值，其他不動。
   做法：照目前的調整畫一張長邊 200 的小圖（GX），在滑桿範圍內二分搜尋（每次只改那一個）：
   曝光＝中間亮度到 118；對比＝5%～95% 亮度差到 200；亮部＝最亮 1% 降到 242（本來不爆就 0）；陰影＝最暗 5% 拉到 24（本來不暗就 0）；
   白色＝剛好 0.3% 的點有一色到 253；黑色＝剛好 0.3% 的點有一色到 2；色溫／色調＝接近灰色的地方 b*／a* 歸零；鮮豔度＝平均彩度到 24（只加不減）。 */
(function(){
  const AUTO={exp:'曝光',con:'對比',hi:'亮部',sh:'陰影',wh:'白色',bl:'黑色',temp:'色溫',tint:'色調',vib:'鮮豔度'};
  const RANGE={exp:[-300,300],con:[-100,100],hi:[-100,0],sh:[0,100],wh:[-100,100],bl:[-100,100],temp:[-100,100],tint:[-100,100],vib:[0,100]};
  const lab=(r,g,b)=>{const f=v=>{v/=255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);};const R=f(r),G=f(g),B=f(b);let X=(R*.4124+G*.3576+B*.1805)/.95047,Y=R*.2126+G*.7152+B*.0722,Z=(R*.0193+G*.1192+B*.9505)/1.08883;
    const h=t=>t>.008856?Math.cbrt(t):7.787*t+16/116;X=h(X);Y=h(Y);Z=h(Z);return[116*Y-16,500*(X-Y),200*(Y-Z)];};
  async function pix(p,s){if(window.brushPreload)await brushPreload(s);if(!GX)GX=makeGL(document.createElement('canvas'));if(!GX)throw new Error('這台電腦的瀏覽器不能做調色預覽');
    const src=geom(p,s,200);GX.upload(src);GX.draw(s,false);const c=document.createElement('canvas');c.width=src.width;c.height=src.height;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(GX.canvas,0,0,c.width,c.height);return x.getImageData(0,0,c.width,c.height).data;}
  function stats(d){const Y=[];let clipW=0,clipB=0,sa=0,sb=0,nn=0,ch=0,n=0;for(let i=0;i<d.length;i+=4){const r=d[i],g=d[i+1],b=d[i+2];Y.push(.2126*r+.7152*g+.0722*b);n++;if(Math.max(r,g,b)>=253)clipW++;if(Math.min(r,g,b)<=2)clipB++;
      if((i>>2)%2===0){const L=lab(r,g,b),C=Math.hypot(L[1],L[2]);ch+=C;if(C<14&&L[0]>18&&L[0]<92){sa+=L[1];sb+=L[2];nn++;}}}
    Y.sort((a,b)=>a-b);const q=p=>Y[Math.min(Y.length-1,Math.floor(Y.length*p))];return{med:q(.5),p5:q(.05),p95:q(.95),p99:q(.99),clipW:clipW/n,clipB:clipB/n,a:nn?sa/nn:0,b:nn?sb/nn:0,neutral:nn/(n/2),chroma:ch/(n/2)};}
  /* 每個滑桿：量什麼、目標、滑桿往上時量的數字是變大（+1）還是變小（−1） */
  const SPEC={exp:[s=>s.med,118,1],con:[s=>s.p95-s.p5,200,1],hi:[s=>s.p99,242,1],sh:[s=>s.p5,24,1],wh:[s=>s.clipW,.003,1],bl:[s=>s.clipB,.003,-1],temp:[s=>s.b,0,1],tint:[s=>s.a,0,1],vib:[s=>s.chroma,24,1]};
  async function autoKey(p,k){const sp=SPEC[k];if(!sp)throw new Error('這個滑桿沒有自動：可以用 '+Object.values(AUTO).join('、'));const s={...cps(p.s)};const[lo0,hi0]=RANGE[k],[m,tgt,dir]=sp;
    const val=async v=>{s[k]=v;return m(stats(await pix(p,s)));};
    if(k==='hi'){s[k]=0;if(m(stats(await pix(p,s)))<=tgt)return 0;}if(k==='sh'){s[k]=0;if(m(stats(await pix(p,s)))>=tgt)return 0;}if(k==='vib'){s[k]=0;if(m(stats(await pix(p,s)))>=tgt)return 0;}
    if((k==='temp'||k==='tint')){s[k]=p.s[k]??0;const st=stats(await pix(p,s));if(st.neutral<.02)throw new Error('照片裡找不到接近灰色的地方，沒辦法自動'+AUTO[k]);}
    let lo=lo0,hi=hi0;const vlo=await val(lo),vhi=await val(hi);if((vlo-tgt)*dir>=0)return lo;if((vhi-tgt)*dir<=0)return hi;
    for(let i=0;i<10;i++){const mid=(lo+hi)/2,v=await val(mid);if((v-tgt)*dir<0)lo=mid;else hi=mid;}return Math.round((lo+hi)/2);}
  async function run(a){a=a||{};const p=a.id!=null?L.photos.find(x=>x.id===+a.id):cur();if(!p)throw new Error('先打開一張照片');let keys=a.keys||(a.key?[a.key]:null);if(!keys)throw new Error('key 要是 '+Object.keys(AUTO).join('、'));
    keys=keys.map(k=>Object.keys(AUTO).find(x=>x===k||AUTO[x]===k)||k);const out={};for(const k of keys){const v=await autoKey(p,k);p.s={...p.s,[k]:v};out[k]=v;}
    commit();if(window.rabyHist){try{const H=RABY_HIST.list();if(H[H.length-1])H[H.length-1].label='自動'+keys.map(k=>AUTO[k]).join('、');rabyHist.refresh();}catch(e){}}geoKey='';syncUI();render();return out;}
  window.lrAutoSlider={run,autoKey,AUTO};
  reg('develop.autoSlider','單一滑桿自動（像 Shift＋點兩下滑桿）：只自動算這一個，其他不動','key（exp／con／hi／sh／wh／bl／temp／tint／vib 或中文名）, keys（陣列，照順序一個一個算）, id（照片，不給＝目前這張）',a=>run(a).then(r=>({nocommit:true,result:r})));
  const keyOf=inp=>Object.keys(AUTO).find(k=>ctl[k]&&ctl[k].r.contains(inp));
  document.addEventListener('dblclick',e=>{if(!e.shiftKey)return;const t=e.target;if(!t||t.type!=='range')return;const k=keyOf(t);if(!k)return;e.preventDefault();e.stopImmediatePropagation();
    run({key:k}).then(r=>toast('已自動'+AUTO[k]+'：'+r[k])).catch(er=>toast(er.message));},true);
  const tip=()=>{Object.keys(AUTO).forEach(k=>{if(ctl[k]){const i=ctl[k].r.querySelector('input');if(i&&!i.title)i.title='點兩下＝歸零，Shift＋點兩下＝只自動這一個';}});};tip();setTimeout(tip,500);
})();
/* v332 構圖線＋疊上版面圖（像修圖軟體的裁切疊加和「放大鏡疊加：版面配置圖」，做法自己寫）：
   `#goOv`（fixed 的 SVG，pointer-events:none）在裁切模式時蓋在裁切框上（框原本的三分線藏起來），平常（勾「平常也顯示」）蓋在 #view 上。
   種類 GT：三分線、格線、黃金比例（0.382／0.618）、黃金螺旋、對角線（四角 45°）、三角形、中心十字。Shift+O 換方向（螺旋、三角形）。
   黃金螺旋在 φ×1 的長方形上算（每次切掉一個正方形畫四分之一圓），再拉到框的大小、照方向翻轉、直的照片轉置。
   版面圖：`#goImg` 一張 PNG（例如雜誌封面、IG 版型）照比例放進照片範圍，可調透明，只在這台電腦這次使用（不存檔）。設定存 localStorage `raby_lr_guides`。只是看的，匯出不會有。 */
(function(){
  const GT=[['none','不要'],['thirds','三分線'],['grid','格線'],['golden','黃金比例'],['spiral','黃金螺旋'],['diag','對角線'],['tri','三角形'],['center','中心十字']];
  let G={t:'thirds',o:0,always:false,c:'#ffffff',lo:.5};try{Object.assign(G,JSON.parse(localStorage.getItem('raby_lr_guides')||'{}'));}catch(e){}
  const save=()=>{try{localStorage.setItem('raby_lr_guides',JSON.stringify(G));}catch(e){}};
  const NS='http://www.w3.org/2000/svg',sv=document.createElementNS(NS,'svg');sv.id='goOv';sv.style.cssText='position:fixed;pointer-events:none;z-index:31;display:none;overflow:visible';document.body.append(sv);
  const img=document.createElement('img');img.id='goImg';img.style.cssText='position:fixed;pointer-events:none;z-index:6;display:none;object-fit:contain';document.body.append(img);let layoutUrl='';
  const PHI=(1+Math.sqrt(5))/2;
  function spiralPts(){/* φ×1 的長方形，回傳 0-1 座標 */const pts=[];let x=0,y=0,w=PHI,h=1;const arc=(cx,cy,r,a0)=>{for(let k=0;k<=12;k++){const a=(a0+k/12*90)*Math.PI/180;pts.push([(cx+Math.cos(a)*r)/PHI,cy+Math.sin(a)*r]);}};
    for(let i=0;i<10;i++){const d=i%4;if(d===0){const s=h;arc(x+s,y+s,s,180);x+=s;w-=s;}else if(d===1){const s=w;arc(x,y+s,s,270);y+=s;h-=s;}else if(d===2){const s=h;arc(x+w-s,y,s,0);w-=s;}else{const s=w;arc(x+w,y+h-s,s,90);h-=s;}}return pts;}
  function lines(W,H){const L=[],add=(a,b,c,d)=>L.push([a,b,c,d]),o=G.o|0,fx=o&1,fy=o&2;
    const F=(x,y)=>[fx?W-x:x,fy?H-y:y];
    if(G.t==='thirds'){for(const k of [1/3,2/3]){add(W*k,0,W*k,H);add(0,H*k,W,H*k);}}
    else if(G.t==='grid'){const n=Math.max(4,Math.round(Math.max(W,H)/60));const st=Math.max(W,H)/n;for(let x=st;x<W-1;x+=st)add(x,0,x,H);for(let y=st;y<H-1;y+=st)add(0,y,W,y);}
    else if(G.t==='golden'){for(const k of [1/PHI/PHI,1/PHI]){add(W*k,0,W*k,H);add(0,H*k,W,H*k);}}
    else if(G.t==='center'){add(W/2,0,W/2,H);add(0,H/2,W,H/2);}
    else if(G.t==='diag'){const m=Math.min(W,H);for(const [x0,y0,sx,sy] of [[0,0,1,1],[W,0,-1,1],[0,H,1,-1],[W,H,-1,-1]])add(x0,y0,x0+sx*m,y0+sy*m);}
    else if(G.t==='tri'){const [ax,ay]=F(0,0),[bx,by]=F(W,H);add(ax,ay,bx,by);const dx=bx-ax,dy=by-ay,l2=dx*dx+dy*dy;for(const [px,py] of [F(W,0),F(0,H)]){const t=((px-ax)*dx+(py-ay)*dy)/l2;add(px,py,ax+dx*t,ay+dy*t);}}
    return L;}
  function rectNow(){if(L.cropMode){const ov=$('#cropOv'),bx=ov&&ov.firstElementChild;if(bx&&ov.style.display!=='none')return bx.getBoundingClientRect();}const v=$('#view');if(!v)return null;const r=v.getBoundingClientRect();return r.width?r:null;}
  function place(){const p=cur(),on=p&&G.t!=='none'&&(L.cropMode||G.always);const ov=$('#cropOv'),bx=ov&&ov.firstElementChild;
    if(bx){if(bx.dataset.bg0==null)bx.dataset.bg0=bx.style.backgroundImage;bx.style.backgroundImage=L.cropMode&&G.t!=='thirds'?'none':bx.dataset.bg0;}
    const r=on&&rectNow();sv.textContent='';if(!r){sv.style.display='none';}else{Object.assign(sv.style,{display:'block',left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});sv.setAttribute('viewBox',`0 0 ${r.width} ${r.height}`);
      if(!(L.cropMode&&G.t==='thirds')){const W=r.width,H=r.height,c=G.c,mk=(d)=>{for(const [col,w] of [['rgba(0,0,0,.45)',2.2],[c,1]]){const e=document.createElementNS(NS,'path');e.setAttribute('d',d);e.setAttribute('fill','none');e.setAttribute('stroke',col);e.setAttribute('stroke-width',w);if(col===c)e.setAttribute('stroke-opacity','.85');sv.append(e);}};
        if(G.t==='spiral'){const port=H>W,fx=G.o&1,fy=G.o&2;const d=spiralPts().map(([u,v],i)=>{let a=u,b=v;if(port){a=v;b=u;}if(fx)a=1-a;if(fy)b=1-b;return(i?'L':'M')+(a*W).toFixed(1)+' '+(b*H).toFixed(1);}).join('');mk(d);
          /* 螺旋外框的正方形分割線 */let x=0,y=0,w=PHI,h=1,seg=[];for(let i=0;i<6;i++){const k=i%4;if(k===0){seg.push([x+h,y,x+h,y+h]);x+=h;w-=h;}else if(k===1){seg.push([x,y+w,x+w,y+w]);y+=w;h-=w;}else if(k===2){seg.push([x+w-h,y,x+w-h,y+h]);w-=h;}else{seg.push([x,y+h-w,x+w,y+h-w]);h-=w;}}
          mk(seg.map(([a,b,c2,d2])=>{const T=(u,v)=>{let A=u/PHI,B=v;if(port){[A,B]=[B,A];}if(fx)A=1-A;if(fy)B=1-B;return(A*W).toFixed(1)+' '+(B*H).toFixed(1);};return'M'+T(a,b)+'L'+T(c2,d2);}).join(''));}
        else mk(lines(W,H).map(([a,b,c2,d2])=>`M${a.toFixed(1)} ${b.toFixed(1)}L${c2.toFixed(1)} ${d2.toFixed(1)}`).join(''));}}
    const v=$('#view'),vr=v&&v.getBoundingClientRect();if(layoutUrl&&p&&vr&&vr.width&&!L.cropMode){Object.assign(img.style,{display:'block',left:vr.left+'px',top:vr.top+'px',width:vr.width+'px',height:vr.height+'px',opacity:G.lo});}else img.style.display='none';}
  let pend=0;const _r=render;render=function(){const x=_r.apply(this,arguments);if(!pend)pend=requestAnimationFrame(()=>{pend=0;place();});return x;};addEventListener('resize',place);addEventListener('scroll',place,true);
  const _lc=window.lrCrop;if(_lc)window.lrCrop=function(){const r=_lc.apply(this,arguments);place();return r;};
  function set(a){if(a.type!=null){if(!GT.some(x=>x[0]===a.type))throw new Error('type 只能是 '+GT.map(x=>x[0]).join('、'));G.t=a.type;}
    if(a.orient!=null)G.o=((+a.orient|0)%4+4)%4;if(a.rotate)G.o=(G.o+1)%4;if(a.always!=null)G.always=!!a.always;if(a.color)G.c=/^#[0-9a-f]{6}$/i.test(a.color)?a.color:G.c;if(a.opacity!=null)G.lo=clamp(+a.opacity,.05,1);save();place();return{...G,layout:!!layoutUrl};}
  async function setLayout(a){if(a.off){layoutUrl='';img.removeAttribute('src');place();return{layout:false};}let u=a.url||'';if(a.file)u=await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(a.file);});
    if(!u)throw new Error('要給 url 或 file');await new Promise((ok,no)=>{img.onload=ok;img.onerror=()=>no(new Error('讀不到這張版面圖'));img.src=u;});layoutUrl=u;if(a.opacity!=null)G.lo=clamp(+a.opacity,.05,1);save();place();return{layout:true,w:img.naturalWidth,h:img.naturalHeight};}
  reg('view.overlay','構圖線（三分線、黃金比例、黃金螺旋、對角線、三角形）','type（'+GT.map(x=>x[0]).join('、')+'）, orient（0-3 方向）, rotate（true＝換下一個方向）, always（平常也顯示，不只裁切時）, color',a=>({nocommit:true,result:set(a||{})}));
  reg('view.layoutImage','疊上版面圖（雜誌封面、IG 版型的透明 PNG，看照片放不放得下）','url 或 file, opacity（0.05-1）, off',async a=>({nocommit:true,result:await setLayout(a||{})}));
  window.lrGuides={set,setLayout,get:()=>({...G,layout:!!layoutUrl}),spiralPts};
  /* 快捷鍵：裁切時 O 換種類、Shift+O 換方向；Ctrl+Alt+O 版面圖開關 */
  addEventListener('keydown',e=>{const ae=document.activeElement;if(ae&&/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox')return;if(document.querySelector('dialog[open]'))return;const k=(e.key||'').toLowerCase();
    if(k==='o'&&L.cropMode&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();e.stopImmediatePropagation();if(e.shiftKey)set({rotate:true});else{const i=GT.findIndex(x=>x[0]===G.t);set({type:GT[(i+1)%GT.length][0]});}toast('構圖線：'+GT.find(x=>x[0]===G.t)[1]+(e.shiftKey?'（換方向）':''));}
    else if(k==='o'&&(e.ctrlKey||e.metaKey)&&e.altKey){e.preventDefault();e.stopImmediatePropagation();if(layoutUrl){img.style.display=img.style.display==='none'?'block':'none';}else pick();}},true);
  function pick(){const i=document.createElement('input');i.type='file';i.accept='image/*';i.onchange=()=>{const f=i.files[0];if(f)setLayout({file:f}).then(()=>toast('已疊上版面圖（Ctrl+Alt+O 開關）')).catch(e=>toast(e.message));};i.click();}
  /* 面板 */
  function panel(){let pn=document.querySelector('.goPan');if(pn){pn.remove();return;}pn=el('div','goPan');pn.style.cssText='position:fixed;top:56px;right:300px;z-index:60;background:var(--panel,#222);border:1px solid var(--line,#444);border-radius:12px;padding:10px 12px;width:250px;box-shadow:var(--sh2,0 8px 24px #0008);font-size:13px';
    const h=el('div','','構圖線、版面圖');h.style.cssText='font-weight:700;margin-bottom:6px';const s=el('select');s.id='goType';GT.forEach(([v,t])=>s.append(new Option(t,v)));s.value=G.t;s.onchange=()=>{set({type:s.value});s.blur();};
    const rot=el('button','','換方向');rot.id='goRot';rot.onclick=()=>set({rotate:true});
    const al=el('label');al.style.cssText='display:flex;gap:6px;align-items:center;margin:6px 0';const ck=el('input');ck.type='checkbox';ck.id='goAlways';ck.checked=G.always;ck.onchange=()=>set({always:ck.checked});al.append(ck,document.createTextNode('平常也顯示（不只裁切時）'));
    const r1=el('div');r1.style.cssText='display:flex;gap:6px;align-items:center';r1.append(s,rot);
    const lb=el('button','',layoutUrl?'換版面圖…':'疊上版面圖（PNG）…');lb.id='goLay';lb.onclick=pick;const off=el('button','','拿掉');off.onclick=()=>{setLayout({off:true});pn.remove();};
    const op=el('input');op.type='range';op.min=5;op.max=100;op.value=Math.round(G.lo*100);op.id='goOp';op.oninput=()=>set({opacity:op.value/100});
    const r2=el('div');r2.style.cssText='display:flex;gap:6px;align-items:center;margin-top:6px';r2.append(lb);if(layoutUrl)r2.append(off);
    const r3=el('div');r3.style.cssText='display:flex;gap:6px;align-items:center;margin-top:4px';r3.append(document.createTextNode('版面圖透明'),op);
    const tip=el('div','hint','裁切時按 O 換種類、Shift+O 換方向；Ctrl+Alt+O 版面圖開關。只是看的，匯出不會有。');tip.style.cssText='font-size:11px;color:var(--mut);margin-top:6px';
    const x=el('button','','關閉');x.style.marginTop='6px';x.onclick=()=>pn.remove();pn.append(h,r1,al,r2,r3,tip,x);document.body.append(pn);}
  const tryBtn=()=>{const cb=$('#bCropOn');if(!cb||$('#bGuideOv'))return;const b=el('button','','構圖線…');b.id='bGuideOv';b.title='三分線、黃金螺旋、對角線，和疊上版面圖';b.onclick=panel;cb.after(b);};tryBtn();setTimeout(tryBtn,0);setTimeout(tryBtn,500);
})();
/* v338 快速調整（像相片管理「圖庫」模組的快速修改：一次對很多張「加一點、減一點」，每張保留自己原本的數值，跟「同步」把數字抄成一樣不同）：
   `nudge(ids,key,delta)`：每張的 key 加 delta（照 NUM 範圍夾住），一次 commit，步驟名稱「快速調整 曝光 +1/3（N 張）」。曝光 33＝1/3 格、100＝1 格。
   面板 `.qdPan`（上方「快速調整」`#bQuickDev`，在並排比較後面，可能在「更多」裡）：每一項 ◀◀ ◀ ▶ ▶▶，作用在多選的照片（沒有多選＝目前這張），「每張各自自動」＝每張跑一鍵變好看。 */
(function(){
  const KS=[['exp','曝光',33,100],['con','對比',5,20],['hi','亮部',5,20],['sh','陰影',5,20],['wh','白色',5,20],['bl','黑色',5,20],['temp','色溫',5,20],['tint','色調',5,20],['tex','紋理',5,20],['clar','清晰度',5,20],['dz','去除霧氣',5,20],['vib','鮮豔度',5,20],['sat','飽和度',5,20]];
  const KN=Object.fromEntries(KS.map(k=>[k[0],k[1]]));
  const targets=ids=>{let list=ids&&ids.length?ids.map(Number):(L.sel&&[...L.sel].length>1?[...L.sel]:[L.cur]);return list.map(id=>L.photos.find(p=>p.id===id)).filter(Boolean);};
  const dtxt=(k,d)=>k==='exp'?(d>0?'+':'−')+({33:'1/3',100:'1',67:'2/3'}[Math.abs(d)]||(Math.abs(d)/100).toFixed(2))+' 格':(d>0?'+':'')+d;
  function label(t){if(window.rabyHist){try{const H=RABY_HIST.list();if(H[H.length-1])H[H.length-1].label=t;rabyHist.refresh();}catch(e){}}}
  function noSync(f){const A=window.lrAutoSync,on=A&&A.get();if(on)A.set(false);try{return f();}finally{if(on)A.set(true);}}
  function nudge(ids,key,delta){return noSync(()=>nudge0(ids,key,delta));}
  function nudge0(ids,key,delta){if(!KN[key])throw new Error('沒有這一項：'+key+'（可用 '+Object.keys(KN).join('、')+'）');delta=+delta;if(!isFinite(delta)||!delta)throw new Error('delta 要是不是 0 的數字');
    const ps=targets(ids);if(!ps.length)throw new Error('沒有照片');const r=NUM[key]||[-100,100],out=[];
    for(const p of ps){const from=+(p.s[key]||0),to=Math.max(r[0],Math.min(r[1],Math.round(from+delta)));p.s[key]=to;out.push({id:p.id,name:p.name,from,to});}
    commit();label('快速調整 '+KN[key]+' '+dtxt(key,delta)+(ps.length>1?'（'+ps.length+' 張）':''));geoKey='';buildStrip();syncUI();render();return{key,delta,photos:out};}
  function autoEach(ids){return noSync(()=>autoEach0(ids));}
  function autoEach0(ids){const ps=targets(ids);if(!ps.length)throw new Error('沒有照片');const keep=L.cur;const out=[];
    for(const p of ps){L.cur=p.id;geoKey='';try{autoEnhance(p);out.push(p.name);}catch(e){}}L.cur=keep;commit();label('快速調整 自動'+(ps.length>1?'（'+ps.length+' 張）':''));geoKey='';buildStrip();syncUI();render();return{photos:out};}
  let pan=null;function open(){if(pan){pan.remove();pan=null;return;}pan=el('div','qdPan');pan.style.cssText='position:fixed;right:330px;top:110px;z-index:40;background:var(--panel,#1c1c22);border:1px solid var(--line,#333);border-radius:14px;padding:10px 12px;box-shadow:0 10px 40px #0008;font-size:12px;min-width:270px';
    const hd=el('div');hd.style.cssText='display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;cursor:move;font-weight:600';const who=el('span');const x=el('button','','✕');x.onclick=open;hd.append(who,x);pan.append(hd);
    const upd=()=>{const n=targets().length;who.textContent='快速調整（'+(n>1?n+' 張':'目前這張')+'）';};upd();
    const tip=el('p','hint','每張照自己原本的數值加減（不會變成一樣），要整組抄一樣請用「同步」。');tip.style.margin='0 0 6px';pan.append(tip);
    KS.forEach(([k,n,s,b])=>{const r=el('div');r.style.cssText='display:grid;grid-template-columns:64px repeat(4,1fr);gap:4px;margin:3px 0;align-items:center';r.append(el('span','',n));
      [[-b,'◀◀'],[-s,'◀'],[s,'▶'],[b,'▶▶']].forEach(([d,t])=>{const bt=el('button','',t);bt.dataset.k=k;bt.dataset.d=d;bt.title=n+' '+dtxt(k,d);bt.onclick=()=>{try{nudge(null,k,d);upd();}catch(e){toast(e.message);}};r.append(bt);});pan.append(r);});
    const ab=el('button','pri','每張各自自動');ab.id='qdAuto';ab.style.cssText='width:100%;margin-top:6px';ab.onclick=()=>{try{const r=autoEach();toast('已各自自動 '+r.photos.length+' 張');upd();}catch(e){toast(e.message);}};pan.append(ab);
    let dr=null;hd.onpointerdown=e=>{if(e.target.tagName==='BUTTON')return;dr={x:e.clientX,y:e.clientY,l:pan.offsetLeft,t:pan.offsetTop};hd.setPointerCapture(e.pointerId);};hd.onpointermove=e=>{if(!dr)return;pan.style.left=(dr.l+e.clientX-dr.x)+'px';pan.style.top=(dr.t+e.clientY-dr.y)+'px';pan.style.right='auto';};hd.onpointerup=()=>{dr=null;};
    document.body.append(pan);pan._upd=upd;}
  const _bs=buildStrip;buildStrip=function(){const r=_bs.apply(this,arguments);if(pan&&pan._upd)pan._upd();return r;};
  const ref=document.getElementById('bSurvey')||document.getElementById('bSync');if(ref){const b=el('button','','快速調整');b.id='bQuickDev';b.title='多選幾張，一次每張曝光、對比、色溫…各自加減一點（不會變成一樣）';b.onclick=open;ref.after(b);}
  reg('develop.nudge','快速調整：每張照自己原本的數值加減一點','key（exp 曝光、con、hi、sh、wh、bl、temp、tint、tex、clar、dz、vib、sat）, delta（曝光 33＝1/3 格、100＝1 格；其他直接加減）, ids（不給＝多選的，沒多選＝目前這張）',a=>({nocommit:true,result:nudge(a.ids,a.key,a.delta)}));
  reg('develop.autoEach','每張照片各自跑一鍵變好看','ids（不給＝多選的）',a=>({nocommit:true,result:autoEach(a&&a.ids)}));
  window.lrQuickDev={nudge,autoEach,open};
})();

/* v344 沖印版面（像相片軟體列印模組的「照片組合／自訂套件」，做法自己寫）：一張照片照實際公分印在相紙上，
   單張滿版、指定尺寸、或同一個尺寸排滿一整張（證件照 1 吋／2 吋放在 4×6 相紙）。每張照片一頁，匯出 PDF（紙張照毫米）或 JPG（照 dpi）。 */
(function(){
  const PAPER={'4x6':[101.6,152.4],'5x7':[127,177.8],'6x8':[152.4,203.2],a5:[148,210],a4:[210,297],letter:[215.9,279.4]};
  const PN={'4x6':'4×6 吋相紙','5x7':'5×7 吋相紙','6x8':'6×8 吋相紙',a5:'A5',a4:'A4',letter:'Letter'};
  const SIZES={'1in':[28,35,'1 吋（2.8×3.5 公分）'],'2in':[35,45,'2 吋／護照（3.5×4.5 公分）'],'2inb':[42,47,'2 吋大頭（4.2×4.7 公分）'],sq5:[50,50,'5×5 公分（簽證方形）'],
    card:[90,54,'名片 9×5.4 公分'],'3x5':[88.9,127,'3×5 吋'],'4x6':[101.6,152.4,'4×6 吋'],'5x7':[127,177.8,'5×7 吋']};
  const KEY='raby_lr_printlay';const D={mode:'package',paper:'4x6',orient:'auto',size:'2in',w:35,h:45,fill:true,count:0,gap:2,margin:3,cut:true,dpi:300,fmt:'pdf',ax:.5,ay:.45,bg:'#ffffff'};
  const cfg=()=>{try{return Object.assign({},D,JSON.parse(localStorage.getItem(KEY)||'{}'));}catch(e){return Object.assign({},D);}};
  const save=o=>{try{localStorage.setItem(KEY,JSON.stringify(o));}catch(e){}};
  function cellMM(o){if(o.size==='custom')return[+o.w||35,+o.h||45];const s=SIZES[o.size];if(!s)throw new Error('沒有這個尺寸：'+o.size);return[s[0],s[1]];}
  /* 算版面：回傳紙張（毫米）和每格的位置（毫米） */
  function plan(o,photoAR){const pp=PAPER[o.paper];if(!pp)throw new Error('沒有這種紙：'+o.paper);const m=Math.max(0,+o.margin||0),g=Math.max(0,+o.gap||0);
    const tries=o.orient==='p'?[[pp[0],pp[1]]]:o.orient==='l'?[[pp[1],pp[0]]]:[[pp[0],pp[1]],[pp[1],pp[0]]];let best=null;
    for(const [PW,PH] of tries){let cells=[];
      if(o.mode==='single'){const w=PW-2*m,h=PH-2*m;let cw=w,ch=h;if(!o.fill&&photoAR){if(w/h>photoAR)cw=h*photoAR;else ch=w/photoAR;}cells=[{x:(PW-cw)/2,y:(PH-ch)/2,w:cw,h:ch}];
        const sc=o.fill?1:cw*ch/(w*h);if(!best||sc>best.score+1e-6)best={PW,PH,cells,score:sc};continue;}
      let [cw,ch]=cellMM(o);
      if(o.mode==='size'){if(cw>PW-2*m+1e-6||ch>PH-2*m+1e-6){[cw,ch]=[ch,cw];if(cw>PW-2*m+1e-6||ch>PH-2*m+1e-6)continue;}cells=[{x:(PW-cw)/2,y:(PH-ch)/2,w:cw,h:ch}];if(!best)best={PW,PH,cells,score:1};continue;}
      for(const rot of [0,1]){const a=rot?ch:cw,b=rot?cw:ch;const cols=Math.floor((PW-2*m+g+1e-6)/(a+g)),rows=Math.floor((PH-2*m+g+1e-6)/(b+g));let n=cols*rows;if(n<1)continue;
        const lim=o.count>0?Math.min(n,o.count|0):n;const gw=cols*a+(cols-1)*g,gh=rows*b+(rows-1)*g,x0=(PW-gw)/2,y0=(PH-gh)/2;const cs=[];
        for(let i=0;i<lim;i++)cs.push({x:x0+(i%cols)*(a+g),y:y0+Math.floor(i/cols)*(b+g),w:a,h:b,rot:!!rot});
        const sc=lim+(rot?-.01:0)+(PW<=PH?.001:0);if(!best||sc>best.score)best={PW,PH,cells:cs,score:sc,cols,rows};}}
    if(!best)throw new Error('這個尺寸比紙張（扣掉留白）還大，放不下');return best;}
  async function render(p,side){if(window.brushPreload)await brushPreload(p.s);await lrBm.ensure(p,side);if(!GX)GX=makeGL(document.createElement('canvas'));const src=geom(p,p.s,side);GX.upload(src);GX.draw(p.s,false);
    const c=document.createElement('canvas');c.width=src.width;c.height=src.height;c.getContext('2d').drawImage(GX.canvas,0,0,c.width,c.height);return c;}
  function put(x,im,X,Y,W,H,o,rot){x.save();x.beginPath();x.rect(X,Y,W,H);x.clip();
    let w=W,h=H;if(rot){x.translate(X+W/2,Y+H/2);x.rotate(-Math.PI/2);w=H;h=W;x.translate(-w/2,-h/2);}else x.translate(X,Y);
    const iw=im.width,ih=im.height;const s=o.fill?Math.max(w/iw,h/ih):Math.min(w/iw,h/ih),dw=iw*s,dh=ih*s;
    const ox=o.fill?(w-dw)*Math.min(1,Math.max(0,o.ax)):(w-dw)/2,oy=o.fill?(h-dh)*Math.min(1,Math.max(0,o.ay)):(h-dh)/2;x.imageSmoothingQuality='high';x.drawImage(im,ox,oy,dw,dh);x.restore();}
  async function pages(list,o,onP){const out=[];
    for(let i=0;i<list.length;i++){const p=list[i];if(onP)onP(i,list.length);
      const ar=(()=>{const g=geomM(p,p.s,400);return g.w/g.h;})();const pl=plan(o,ar);const k=o.dpi/25.4,W=Math.round(pl.PW*k),H=Math.round(pl.PH*k);
      if(W*H>9e7)throw new Error('紙張太大或解析度太高（超過 9000 萬像素），請降低 dpi');
      const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');x.fillStyle=o.bg;x.fillRect(0,0,W,H);
      const big=pl.cells.reduce((a,q)=>Math.max(a,q.w,q.h),0)*k;let im=await render(p,Math.min(8192,Math.ceil(big*1.05)));
      for(const q of pl.cells)put(x,im,q.x*k,q.y*k,q.w*k,q.h*k,o,q.rot);
      if(o.cut&&pl.cells.length>1||o.cut&&o.mode==='size'){x.strokeStyle='rgba(0,0,0,.28)';x.lineWidth=Math.max(1,.12*k);
        for(const q of pl.cells)x.strokeRect(q.x*k+.5,q.y*k+.5,q.w*k-1,q.h*k-1);}
      out.push({c,mmW:pl.PW,mmH:pl.PH,n:pl.cells.length});await new Promise(r=>setTimeout(r,0));}
    return out;}
  function listOf(w,ids){if(Array.isArray(ids))return L.photos.filter(p=>ids.includes(p.id));const vis=window.lrVisible?lrVisible():L.photos;const sel=vis.filter(p=>L.sel.has(p.id));
    if(w==='all')return vis;if(w==='cur')return L.photos.filter(p=>p.id===L.cur);return sel.length>1?sel:L.photos.filter(p=>p.id===L.cur);}
  async function make(a){const o=Object.assign(cfg(),a||{});if(o.size&&o.size!=='custom'&&!SIZES[o.size])throw new Error('沒有這個尺寸：'+o.size);
    const list=listOf(o.which,a&&a.ids);if(!list.length)throw new Error('沒有照片');const pgs=await pages(list,o,a&&a.onProgress);
    const base=(o.name||('沖印-'+(o.mode==='single'?PN[o.paper]:o.mode==='size'?'單張':'組合'))).replace(/[\\/:*?"<>|]/g,'_');let blob,name;
    if(o.fmt==='jpg'){const one=async c=>{const bl=await new Promise(r=>c.toBlob(r,'image/jpeg',.95));const u=new Uint8Array(await bl.arrayBuffer());if(u[2]===0xFF&&u[3]===0xE0&&u[6]===0x4A&&u[7]===0x46){const d=o.dpi|0;u[13]=1;u[14]=d>>8&255;u[15]=d&255;u[16]=d>>8&255;u[17]=d&255;}return new Blob([u],{type:'image/jpeg'});};/* JFIF 寫進 dpi，沖印店照尺寸印 */
      if(pgs.length===1){blob=await one(pgs[0].c);name=base+'.jpg';}else{const fs=[];for(let i=0;i<pgs.length;i++)fs.push({name:`${base}-${i+1}.jpg`,blob:await one(pgs[i].c)});blob=await rabyZip(fs);name=base+'.zip';}}
    else{blob=await lrSheet.pdfOf(pgs);name=base+'.pdf';}
    if(!(a&&a.noDownload))download(blob,name);
    return{pages:pgs.length,perPage:pgs.map(q=>q.n),paperMM:[pgs[0].mmW,pgs[0].mmH],px:[pgs[0].c.width,pgs[0].c.height],bytes:blob.size,name,blob:a&&a.noDownload?blob:undefined};}
  function info(o){try{const p=L.photos.find(q=>q.id===L.cur);const ar=p?(()=>{const g=geomM(p,p.s,400);return g.w/g.h;})():1.5;const pl=plan(o,ar);
      const t=o.mode==='single'?'一張照片放滿':o.mode==='size'?'一張':`${pl.cells.length} 張`;return{pl,text:`${PN[o.paper]}（${pl.PW>pl.PH?'橫':'直'}）放 ${t}，每張照片一頁。`};}catch(e){return{err:e.message};}}
  function ui(){const o=cfg();const dl=document.createElement('dialog');dl.className='plDlg';dl.style.cssText='background:var(--panel,#222);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:14px;padding:16px;min-width:380px';
    const sel=(k,opts)=>`<select data-k="${k}">${opts.map(([v,t])=>`<option value="${v}"${String(o[k])===String(v)?' selected':''}>${t}</option>`).join('')}</select>`;
    const num=(k,mn,mx,st)=>`<input type="number" data-k="${k}" min="${mn}" max="${mx}" step="${st||1}" value="${o[k]}" style="width:64px">`;
    const vis=window.lrVisible?lrVisible():L.photos,ns=vis.filter(p=>L.sel.has(p.id)).length;
    dl.innerHTML=`<h3 style="margin:0 0 10px">沖印版面（照實際尺寸印）</h3><div style="display:flex;gap:14px"><div style="display:grid;grid-template-columns:auto 1fr;gap:8px 10px;align-items:center;flex:1">
      <span>照片</span>${sel('which',[['auto',ns>1?`選取的 ${ns} 張（每張一頁）`:'目前這張'],['all',`目前看得到的 ${vis.length} 張`]])}
      <span>方式</span>${sel('mode',[['package','同一個尺寸排滿一張（證件照）'],['size','指定尺寸印一張'],['single','放滿整張紙']])}
      <span>紙張</span><span>${sel('paper',Object.keys(PAPER).map(k=>[k,PN[k]]))} ${sel('orient',[['auto','自動直橫'],['p','直'],['l','橫']])}</span>
      <span class="plSz">尺寸</span><span class="plSz">${sel('size',[...Object.keys(SIZES).map(k=>[k,SIZES[k][2]]),['custom','自訂…']])}</span>
      <span class="plCu">自訂</span><span class="plCu">寬 ${num('w',5,400,.5)} 高 ${num('h',5,400,.5)} 公釐</span>
      <span class="plPk">最多幾張</span><span class="plPk">${num('count',0,99)} （0＝排滿）間距 ${num('gap',0,20,.5)} 公釐</span>
      <span>留白</span><span>${num('margin',0,40,.5)} 公釐</span>
      <span>照片放法</span><span><label><input type="checkbox" data-k="fill"${o.fill?' checked':''}> 裁切填滿格子</label> <label class="plPk"><input type="checkbox" data-k="cut"${o.cut?' checked':''}> 裁切線</label></span>
      <span>上下位置</span><span><input type="range" data-k="ay" min="0" max="1" step=".05" value="${o.ay}" style="width:120px"> <small style="opacity:.7">填滿時臉要多一點就往上</small></span>
      <span>格式</span><span>${sel('fmt',[['pdf','PDF（照紙張實際大小）'],['jpg','JPG']])} ${sel('dpi',[['300','300dpi'],['350','350dpi'],['400','400dpi'],['200','200dpi']])}</span></div>
      <canvas class="plPrev" width="170" height="230" style="background:#0002;border-radius:8px;align-self:flex-start"></canvas></div>
      <p class="plInfo" style="opacity:.8;font-size:12px;margin:10px 0"></p><div style="display:flex;gap:8px;justify-content:flex-end"><button data-x>取消</button><button data-ok class="pri">匯出</button></div>`;
    document.body.append(dl);const rd=()=>{const r=Object.assign({},o);dl.querySelectorAll('[data-k]').forEach(e=>{const k=e.dataset.k;r[k]=e.type==='checkbox'?e.checked:(e.type==='number'||e.type==='range'||k==='dpi')?+e.value:e.value;});return r;};
    const upd=()=>{const r=rd();dl.querySelectorAll('.plSz').forEach(e=>e.style.display=r.mode==='single'?'none':'');dl.querySelectorAll('.plCu').forEach(e=>e.style.display=r.mode!=='single'&&r.size==='custom'?'':'none');
      dl.querySelectorAll('.plPk').forEach(e=>e.style.display=r.mode==='package'?'':'none');const f=info(r),cv=dl.querySelector('.plPrev'),x=cv.getContext('2d');x.clearRect(0,0,cv.width,cv.height);
      dl.querySelector('.plInfo').textContent=f.err||f.text;if(f.err)return;const pl=f.pl,s=Math.min(150/pl.PW,210/pl.PH),X0=(cv.width-pl.PW*s)/2,Y0=(cv.height-pl.PH*s)/2;
      x.fillStyle='#fff';x.fillRect(X0,Y0,pl.PW*s,pl.PH*s);x.fillStyle='#8aa4c8';x.strokeStyle='#355';for(const q of pl.cells){x.fillRect(X0+q.x*s,Y0+q.y*s,q.w*s,q.h*s);x.strokeRect(X0+q.x*s+.5,Y0+q.y*s+.5,q.w*s-1,q.h*s-1);}};
    dl.addEventListener('input',upd);dl.addEventListener('change',upd);upd();dl.querySelector('[data-x]').onclick=()=>{dl.close();dl.remove();};
    dl.querySelector('[data-ok]').onclick=async()=>{const r=rd();save(Object.assign({},r,{which:undefined}));const b=dl.querySelector('[data-ok]');b.disabled=true;
      try{const res=await make(Object.assign({},r,{onProgress:(i,n)=>{b.textContent=`做版面 ${i+1}/${n}`;}}));toast(`沖印版面完成：${res.pages} 頁，每頁 ${res.perPage[0]} 張`);}catch(e){toast(e.message);}dl.close();dl.remove();};
    dl.addEventListener('keydown',e=>e.stopPropagation());dl.showModal();}
  const ref=document.getElementById('bSheet')||document.getElementById('bSurvey');if(ref){const b=el('button','','沖印版面');b.id='bPrintLay';b.title='照實際公分印：證件照排滿一張相紙、指定尺寸、放滿整張紙，匯出 PDF／JPG';b.onclick=()=>{if(!L.photos.length)return toast('請先加入照片');ui();};ref.after(b);}
  reg('export.printLayout','照實際尺寸排沖印版面（證件照、指定尺寸、滿版）','mode（package／size／single）、paper（4x6／5x7／6x8／a5／a4／letter）、orient（auto／p／l）、size（1in／2in／2inb／sq5／card／3x5／4x6／5x7／custom）、w、h（公釐）、count、gap、margin、fill、cut、ax、ay（0-1）、dpi、fmt（pdf／jpg）、which（auto／all／cur）、ids、name、noDownload',a=>make(a||{}));
  reg('export.printLayoutPlan','只算沖印版面會放幾張（不畫）','同 export.printLayout',a=>{const o=Object.assign(cfg(),a||{});const pl=plan(o,a&&a.ar||1.5);return{nocommit:true,result:{paperMM:[pl.PW,pl.PH],count:pl.cells.length,cols:pl.cols,rows:pl.rows,cells:pl.cells}};});
  window.lrPrintLay={make,plan,ui,SIZES,PAPER};
})();
/* ---------- v350 變形：轉動、長寬比、縮放、左右上下位移（在「鏡頭校正」群組，跟透視一起） ---------- */
(function(){
  const K={rotate:['trr',v=>v*10],aspect:['tra',v=>v],scale:['trs',v=>v-100],x:['trx',v=>v],y:['trY',v=>v]};
  reg('develop.transform','變形：轉動、長寬比、縮放、位移（像 Lightroom 變形面板的下半部）','rotate（度，-10～10，正＝順時針）, aspect（-100～100，正＝拉寬）, scale（50～150 %，100＝原本）, x, y（-100～100 位移）, reset（true＝全部歸零）',a=>{const p=cur();if(!p)throw new Error('先選一張照片');
    if(a.reset){for(const k of['trr','tra','trs','trx','trY'])p.s[k]=0;}
    let n=0;for(const name in K)if(a[name]!=null){const[k,f]=K[name],v=+a[name];if(isNaN(v))throw new Error(name+' 要是數字');p.s[k]=clamp(Math.round(f(v)),NUM[k][0],NUM[k][1]);n++;}
    if(!n&&!a.reset)throw new Error('要給 rotate、aspect、scale、x、y 其中一個');commit();render();syncUI();return{nocommit:true,result:{rotate:p.s.trr/10,aspect:p.s.tra,scale:100+p.s.trs,x:p.s.trx,y:p.s.trY}};});
})();
/* v356 景深合成（像修圖軟體「自動混合圖層＞堆疊影像」，做法自己寫）：同一個構圖、對焦在不同距離拍的 2-15 張（商品、微距、風景前後都要清楚），
   每一點挑最清楚的那張（亮度拉普拉斯能量、附近平均），權重稍微柔和、往外擴一點蓋住接縫，合成一張全部清楚的新照片加在底片條最後（原本的照片不動）。
   對齊用 v117 的中間值門檻圖找整張平移（手持輕微晃動可以）。對焦遠近造成的畫面大小變化（呼吸效應）不會修，邊緣可能有一點重影。 */
(function(){
  const T=window.__lrMergeTools;if(!T)return;
  function box(a,W,H,r){if(r<1)return a;const t=new Float32Array(W*H),o=new Float32Array(W*H),n=2*r+1;
    for(let y=0;y<H;y++){const row=y*W;let s=0;for(let x=-r;x<=r;x++)s+=a[row+Math.min(W-1,Math.max(0,x))];for(let x=0;x<W;x++){t[row+x]=s/n;s+=a[row+Math.min(W-1,x+r+1)]-a[row+Math.max(0,x-r)];}}
    for(let x=0;x<W;x++){let s=0;for(let y=-r;y<=r;y++)s+=t[Math.min(H-1,Math.max(0,y))*W+x];for(let y=0;y<H;y++){o[y*W+x]=s/n;s+=t[Math.min(H-1,y+r+1)*W+x]-t[Math.max(0,y-r)*W+x];}}return o;}
  const tick=()=>new Promise(r=>setTimeout(r));
  async function mergeFocus(ids,o={}){const ps=(ids||[]).map(id=>L.photos.find(p=>p.id===id)).filter(Boolean);if(ps.length<2)throw new Error('先在底片條按住 Ctrl 選 2 張以上同一個構圖、對焦在不同地方的照片');if(ps.length>15)throw new Error('最多 15 張');
    const r0=(ps[0].ow||ps[0].w)/(ps[0].oh||ps[0].h);if(ps.some(p=>Math.abs((p.ow||p.w)/(p.oh||p.h)-r0)>.02))throw new Error('照片的長寬比例不一樣，不能合成（要同一台相機、同一個構圖）');
    const lg=Math.min(+o.max||3000,Math.max(ps[0].ow||ps[0].w,ps[0].oh||ps[0].h)),W=Math.round(r0>=1?lg:lg*r0),H=Math.round(r0>=1?lg/r0:lg),N=W*H,prog=o.onProgress||(()=>{});
    const D=[];for(const p of ps){D.push(await T.loadAt(p,W,H));prog('讀取 '+D.length+'/'+ps.length);await tick();}
    let G=D.map(d=>T.lum(d,N));const ref=ps.length>>1,shifts=[];
    if(o.align!==false){const k=Math.min(1,1200/Math.max(W,H)),w=Math.round(W*k),h=Math.round(H*k);
      const sm=g=>{const out=new Float32Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)out[y*w+x]=g[Math.min(H-1,Math.floor(y/k))*W+Math.min(W-1,Math.floor(x/k))];return out;};
      const sref=sm(G[ref]);for(let i=0;i<D.length;i++){if(i===ref){shifts.push([0,0]);continue;}const[dx,dy]=T.mtb(sref,sm(G[i]),w,h);shifts.push([Math.round(dx/k),Math.round(dy/k)]);}
      for(let i=0;i<D.length;i++){const[dx,dy]=shifts[i];if(!dx&&!dy)continue;const s=D[i],t=new Uint8ClampedArray(s.length);for(let y=0;y<H;y++){const sy=Math.min(H-1,Math.max(0,y-dy));for(let x=0;x<W;x++){const sx=Math.min(W-1,Math.max(0,x-dx)),a=(y*W+x)*4,b=(sy*W+sx)*4;t[a]=s[b];t[a+1]=s[b+1];t[a+2]=s[b+2];t[a+3]=255;}}D[i]=t;G[i]=T.lum(t,N);}}
    /* 清楚程度：拉普拉斯平方，附近平均（半徑約長邊 0.4%） */
    const R=Math.max(2,Math.round(Math.max(W,H)*(+o.radius||.004)));const E=[];
    for(let n=0;n<D.length;n++){prog('找清楚的地方 '+(n+1)+'/'+D.length);await tick();const g=G[n],e=new Float32Array(N);
      for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x,c=4*g[i]-g[i-1]-g[i+1]-g[i-W]-g[i+W];e[i]=c*c;}E.push(box(box(e,W,H,R),W,H,R));}
    G=null;
    /* 每一點：最清楚那張權重大（次方讓它接近「挑一張」），整張很平（沒紋理）的地方各張差不多，自然平均 */
    const P=+o.sharpness||6,Wt=E.map(()=>new Float32Array(N));
    for(let i=0;i<N;i++){let m=0;for(const e of E)if(e[i]>m)m=e[i];let s=0;for(let n=0;n<E.length;n++){const v=Math.pow((E[n][i]+1e-9)/(m+1e-9),P);Wt[n][i]=v;s+=v;}for(const w of Wt)w[i]/=s;}
    const rs=Math.max(1,Math.round(R*.6));for(let n=0;n<Wt.length;n++)Wt[n]=box(Wt[n],W,H,rs);
    prog('合成');await tick();
    const out=new Uint8ClampedArray(N*4),used=new Float32Array(D.length);
    for(let i=0;i<N;i++){let s=0,r=0,g=0,b=0;for(let n=0;n<D.length;n++){const w=Wt[n][i],d=D[n];s+=w;r+=d[i*4]*w;g+=d[i*4+1]*w;b+=d[i*4+2]*w;used[n]+=w;}out[i*4]=r/s;out[i*4+1]=g/s;out[i*4+2]=b/s;out[i*4+3]=255;}
    const cv=document.createElement('canvas');cv.width=W;cv.height=H;cv.getContext('2d').putImageData(new ImageData(out,W,H),0,0);
    const blob=await new Promise(r=>cv.toBlob(r,'image/jpeg',.95)),name=(ps[0].name||'照片').replace(/\.[^.]+$/,'')+'_景深合成.jpg',file=new File([blob],name,{type:'image/jpeg'});
    const before=L.photos.length;await addFiles([file]);const np=L.photos[before];if(np){L.cur=np.id;if(typeof render==='function')render();}
    if(typeof commit==='function')commit();return{id:np&&np.id,w:W,h:H,shifts,share:[...used].map(v=>Math.round(v/N*1000)/10)};}
  window.lrFocusStack={merge:mergeFocus};
  reg('photo.mergeFocus','景深合成：把對焦在不同地方的照片合成一張全部清楚的照片','ids（照片 id 陣列，2-15 張；不給＝底片條選取的）, align（false＝不自動對齊）, max（長邊上限，預設 3000）, radius（看清楚程度的範圍，長邊比例，預設 .004）, sharpness（挑選的果斷程度，預設 6）',a=>mergeFocus(a.ids||[...(L.sel||[])],a));
  const ui=async()=>{const ids=L.sel?[...L.sel]:[];if(ids.length<2)return toast('先在底片條按住 Ctrl 點選 2 張以上同一個構圖、對焦在不同地方的照片（腳架拍最好）');
    toast('景深合成中…（'+ids.length+' 張）');try{const r=await mergeFocus(ids,{onProgress:m=>toast('景深合成：'+m)});const moved=r.shifts.some(s=>s[0]||s[1]);toast('已合成一張新照片加在最後（'+r.w+'×'+r.h+'）'+(moved?'，已自動對齊晃動':'')+'。對焦遠近讓畫面大小變了的話，邊緣可能有一點重影');}catch(e){toast(e.message);}};
  const ref=document.getElementById('bPano')||document.getElementById('bHdr');if(ref){const b=el('button','','景深合成');b.id='bFocus';b.title='選 2 張以上同一個構圖、對焦在前中後不同地方的照片，合成一張全部清楚的（商品、微距）';b.onclick=ui;ref.after(b);}
})();
/* v361 Logo 浮水印（像匯出視窗的「圖片浮水印」）：除了文字，也可以放自己的 Logo（PNG 透明背景最好）。圖存在 localStorage `raby_lr_wmlogo`（長邊縮到 1024 的 PNG dataURL，
   只在這台電腦），設定放在匯出設定的 X.wm.lg={on,pos 九宮格,size（Logo 寬＝照片短邊 %）,op,m 邊距 %,tint none/white/black}，所以匯出預設也會帶著開關。
   包 window.lrPost：原本的銳利化、文字浮水印做完再畫 Logo；tint＝把 Logo 變成單色（深色照片用白、淺色用黑）。匯出設定視窗「更多…」多一塊 Logo 區。 */
(function(){
  const KEY='raby_lr_wmlogo';let IMG=null,SRC=null;
  const cfg=()=>{try{const o=JSON.parse(localStorage.getItem('raby_lr_exp')||'{}');return{on:false,pos:'br',size:18,op:85,m:3,tint:'none',...((o.wm||{}).lg||{})};}catch(e){return{on:false,pos:'br',size:18,op:85,m:3,tint:'none'};}};
  function loadImg(src){return new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('Logo 圖片讀不出來'));i.src=src;});}
  async function ensure(){const s=localStorage.getItem(KEY);if(!s){IMG=null;SRC=null;return null;}if(s!==SRC){IMG=await loadImg(s);SRC=s;}return IMG;}
  async function setImage(src){const im=await loadImg(src);const k=Math.min(1,1024/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.naturalWidth*k));c.height=Math.max(1,Math.round(im.naturalHeight*k));
    c.getContext('2d').drawImage(im,0,0,c.width,c.height);const u=c.toDataURL('image/png');try{localStorage.setItem(KEY,u);}catch(e){throw new Error('Logo 太大存不下，請換小一點的圖');}await ensure();return{w:c.width,h:c.height};}
  const clampN=(v,a,b)=>Math.max(a,Math.min(b,+v));
  function tinted(im,t){if(!t||t==='none')return im;const c=document.createElement('canvas');c.width=im.naturalWidth||im.width;c.height=im.naturalHeight||im.height;const x=c.getContext('2d');x.drawImage(im,0,0);x.globalCompositeOperation='source-in';x.fillStyle=t==='black'?'#000':'#fff';x.fillRect(0,0,c.width,c.height);return c;}
  function draw(c,g,im){const x=c.getContext('2d'),S0=Math.min(c.width,c.height),iw=im.naturalWidth||im.width,ih=im.naturalHeight||im.height,w=S0*clampN(g.size??18,2,80)/100,h=w*ih/iw,m=S0*clampN(g.m??3,0,20)/100,ps=g.pos||'br';
    const X0=ps[1]==='l'?m:ps[1]==='r'?c.width-m-w:(c.width-w)/2,Y0=ps[0]==='t'?m:ps[0]==='b'?c.height-m-h:(c.height-h)/2;x.save();x.globalAlpha=clampN(g.op??85,5,100)/100;x.imageSmoothingQuality='high';x.drawImage(tinted(im,g.tint),X0,Y0,w,h);x.restore();return{x:X0,y:Y0,w,h};}
  const _post=window.lrPost;window.lrPost=async function(c){const r=_post?await _post.apply(this,arguments):undefined;const g=cfg();if(g.on){const im=await ensure().catch(()=>null);if(im)window.__lrLogoLast=draw(c,g,im);}return r;};
  function saveCfg(g){const o=JSON.parse(localStorage.getItem('raby_lr_exp')||'{}');o.wm={...(o.wm||{}),lg:g};localStorage.setItem('raby_lr_exp',JSON.stringify(o));
    try{runCmd('export.settings',{watermark:{lg:g}});}catch(e){}}
  async function setLogo(a){a=a||{};if(a.remove){localStorage.removeItem(KEY);IMG=null;SRC=null;const g={...cfg(),on:false};saveCfg(g);return{removed:true};}
    let info=null;if(a.url||a.dataUrl)info=await setImage(a.url||a.dataUrl);else if(a.file)info=await setImage(URL.createObjectURL(a.file));
    const g=cfg();if(a.on!=null)g.on=!!a.on;else if(info)g.on=true;if(a.pos){if(!/^[tmb][lcr]$/.test(a.pos))throw new Error('pos 要是 tl tc tr ml mc mr bl bc br');g.pos=a.pos;}
    if(a.size!=null)g.size=clampN(a.size,2,80);if(a.opacity!=null)g.op=clampN(a.opacity,5,100);if(a.margin!=null)g.m=clampN(a.margin,0,20);if(a.tint){if(!['none','white','black'].includes(a.tint))throw new Error('tint 要是 none、white、black');g.tint=a.tint;}
    if(g.on&&!localStorage.getItem(KEY))throw new Error('還沒有選 Logo 圖片（給 url 或 file）');saveCfg(g);return{...g,hasImage:!!localStorage.getItem(KEY),...(info||{})};}
  reg('export.logo','匯出時加上自己的 Logo 浮水印（PNG 透明背景最好）','url／file（Logo 圖）, on, pos（tl tc tr ml mc mr bl bc br）, size（Logo 寬＝短邊 %）, opacity, margin（邊距 %）, tint（none／white／black）, remove',
    a=>setLogo(a).then(r=>({nocommit:true,result:r})));
  window.lrLogo={setLogo,cfg,draw,ensure};
  // 匯出設定視窗加一塊
  new MutationObserver(()=>{const d=document.getElementById('lrExpDlg');if(!d||d.querySelector('.lgBox'))return;const hint=[...d.querySelectorAll('div')].find(x=>x.textContent.startsWith('設定會記住'));if(!hint)return;
    const g=cfg(),has=!!localStorage.getItem(KEY);const P9=[['tl','左上'],['tc','上中'],['tr','右上'],['ml','左中'],['mc','正中'],['mr','右中'],['bl','左下'],['bc','下中'],['br','右下']].map(([v,t])=>`<option value="${v}">${t}</option>`).join('');
    const b=document.createElement('div');b.className='lgBox';b.style.cssText='border-top:1px solid var(--line,#333);margin-top:8px;padding-top:8px';
    b.innerHTML=`<div class="srow"><label><input type="checkbox" id="xlg"> Logo 浮水印</label><img id="xlgPrev" style="max-height:28px;max-width:90px;background:repeating-conic-gradient(#555 0 25%,#333 0 50%) 0/10px 10px;border-radius:4px;${has?'':'display:none'}"><button id="xlgPick">${has?'換 Logo…':'選 Logo 圖…'}</button><input type="file" id="xlgFile" accept="image/png,image/*" hidden></div>
      <div class="srow"><label>位置</label><select id="xlgPos">${P9}</select><label>寬</label><input type="range" id="xlgSize" min="2" max="60" style="width:80px"></div>
      <div class="srow"><label>透明度</label><input type="range" id="xlgOp" min="10" max="100" style="width:90px"><select id="xlgTint"><option value="none">原本顏色</option><option value="white">變白色</option><option value="black">變黑色</option></select></div>`;
    hint.parentNode.insertBefore(b,hint);const q=s=>b.querySelector(s);q('#xlg').checked=g.on;q('#xlgPos').value=g.pos;q('#xlgSize').value=g.size;q('#xlgOp').value=g.op;q('#xlgTint').value=g.tint;if(has)q('#xlgPrev').src=localStorage.getItem(KEY);
    q('#xlgPick').onclick=()=>q('#xlgFile').click();q('#xlgFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{await setLogo({file:f,on:true});q('#xlg').checked=true;q('#xlgPrev').src=localStorage.getItem(KEY);q('#xlgPrev').style.display='';q('#xlgPick').textContent='換 Logo…';}catch(er){toast(er.message);}};
    const ok=d.querySelector('#xok');if(ok)ok.addEventListener('click',()=>{try{setLogo({on:q('#xlg').checked&&!!localStorage.getItem(KEY),pos:q('#xlgPos').value,size:+q('#xlgSize').value,opacity:+q('#xlgOp').value,tint:q('#xlgTint').value});}catch(er){toast(er.message);}});
  }).observe(document.body,{childList:true});
})();

/* v367 相片書（像相片軟體的「書籍」模組，做法自己寫）：選的照片照順序自動排版成一本書：封面（滿版照片＋書名）、內頁版型輪流變化
   （滿版、一張留白、兩張、三張一大二小、四格、六格），兩張以上時照照片直橫挑最不會被裁到的版型；每頁可以點一下換版型。匯出多頁 PDF（照實際尺寸）或 JPG。 */
(function(){
  const SIZES={sq20:[200,200,'方形 20×20 公分'],sq30:[300,300,'方形 30×30 公分'],a4l:[297,210,'A4 橫式'],a4p:[210,297,'A4 直式'],l10x8:[254,203.2,'橫式 10×8 吋'],p8x10:[203.2,254,'直式 8×10 吋'],sq8:[203.2,203.2,'方形 8×8 吋']};
  /* 版型：格子在內容框裡的 0-1 位置 */
  const T={full:{n:1,name:'滿版',bleed:1,c:[[0,0,1,1]]},one:{n:1,name:'一張留白',c:[[0,0,1,1]]},
    twoH:{n:2,name:'兩張左右',c:[[0,0,.5,1],[.5,0,.5,1]]},twoV:{n:2,name:'兩張上下',c:[[0,0,1,.5],[0,.5,1,.5]]},
    threeL:{n:3,name:'一大二小（左大）',c:[[0,0,.62,1],[.62,0,.38,.5],[.62,.5,.38,.5]]},threeT:{n:3,name:'一大二小（上大）',c:[[0,0,1,.62],[0,.62,.5,.38],[.5,.62,.5,.38]]},
    threeR:{n:3,name:'三張並排',c:[[0,0,1/3,1],[1/3,0,1/3,1],[2/3,0,1/3,1]]},
    four:{n:4,name:'四格',c:[[0,0,.5,.5],[.5,0,.5,.5],[0,.5,.5,.5],[.5,.5,.5,.5]]},
    sixA:{n:6,name:'六格（3×2）',c:[0,1,2,3,4,5].map(i=>[(i%3)/3,Math.floor(i/3)/2,1/3,.5])},sixB:{n:6,name:'六格（2×3）',c:[0,1,2,3,4,5].map(i=>[(i%2)/2,Math.floor(i/2)/3,.5,1/3])}};
  const BYN=n=>Object.keys(T).filter(k=>T[k].n===n);
  const RHY={auto:['full','two','one','three','four','two','one','three'],1:['one'],full:['full'],2:['two'],3:['three'],4:['four'],6:['six']};
  const KEY='raby_lr_book';const D={size:'sq20',rhythm:'auto',cover:true,title:'',sub:'',caption:'none',pn:true,margin:12,gap:4,bg:'#ffffff',fill:true,dpi:200,fmt:'pdf',which:'auto'};
  const cfg=()=>{try{return Object.assign({},D,JSON.parse(localStorage.getItem(KEY)||'{}'));}catch(e){return Object.assign({},D);}};
  const save=o=>{try{const{ids,layouts,noDownload,onProgress,...r}=o;localStorage.setItem(KEY,JSON.stringify(r));}catch(e){}};
  const arOf=p=>{try{const g=geomM(p,p.s,400);return g.w/g.h;}catch(e){return 1.5;}};
  function listOf(w,ids){if(Array.isArray(ids))return ids.map(i=>L.photos.find(p=>p.id===i)).filter(Boolean);const vis=window.lrVisible?lrVisible():L.photos;const sel=vis.filter(p=>L.sel.has(p.id));
    if(w==='all')return vis;return sel.length>1?sel:vis;}
  /* 版型裡每格的實際位置（毫米） */
  function cellsOf(tk,o,PW,PH,capH){const t=T[tk];const m=t.bleed?0:o.margin,g=t.bleed?0:o.gap,W=PW-2*m,H=PH-2*m-(o.pn&&!t.bleed?6:0);
    return t.c.map(([x,y,w,h])=>{let X=m+x*W,Y=m+y*H,X2=m+(x+w)*W,Y2=m+(y+h)*H;if(x>1e-6)X+=g/2;if(x+w<1-1e-6)X2-=g/2;if(y>1e-6)Y+=g/2;if(y+h<1-1e-6)Y2-=g/2;
      return{x:X,y:Y,w:X2-X,h:Math.max(1,Y2-Y-(t.bleed?0:capH))};});}
  const loss=(cells,ars)=>cells.reduce((a,c,i)=>a+Math.abs(Math.log((c.w/c.h)/(ars[i]||1.5))),0);
  function pick(n,o,PW,PH,ars,capH){const ks=BYN(n);let best=null;for(const k of ks){const l=loss(cellsOf(k,o,PW,PH,capH),ars);if(!best||l<best.l-1e-9)best={k,l};}return best&&best.k;}
  function plan(a){const o=Object.assign(cfg(),a||{});const sz=SIZES[o.size];if(!sz)throw new Error('沒有這個尺寸：'+o.size);const [PW,PH]=sz;
    o.margin=Math.max(0,Math.min(60,+o.margin||0));o.gap=Math.max(0,Math.min(40,+o.gap||0));const capH=o.caption==='none'?0:6;
    const list=listOf(o.which,o.ids);if(!list.length)throw new Error('沒有照片可以做成書');if(list.length>400)throw new Error('一本最多 400 張');
    const pages=[];let i=0;if(o.cover){pages.push({t:'cover',ids:[list[0].id]});i=list.length>1?1:0;if(list.length===1)i=1;}
    const rh=RHY[o.rhythm]||RHY.auto,over=Array.isArray(o.layouts)?o.layouts:[];let pi=0;
    while(i<list.length){const ov=over[pi];let n;
      if(ov&&T[ov])n=T[ov].n;else{const r=rh[pi%rh.length];n=r==='full'||r==='one'?1:r==='two'?2:r==='three'?3:r==='four'?4:r==='six'?6:1;}
      n=Math.min(n,list.length-i);const ps=list.slice(i,i+n),ars=ps.map(arOf);
      let k=ov&&T[ov]&&T[ov].n===n?ov:null;if(!k){const r=rh[pi%rh.length];k=n===1?(r==='full'?'full':'one'):pick(n,o,PW,PH,ars,capH);}
      if(!k){k='one';}const cs=cellsOf(k,o,PW,PH,capH);if(k==='one'&&cs[0]){const q=cs[0],ar=ars[0];if(q.w/q.h>ar){const w=q.h*ar;q.x+=(q.w-w)/2;q.w=w;}else{const h=q.w/ar;q.y+=(q.h-h)*.42;q.h=h;}}/* 一張留白＝照片原本比例放在中間，不裁 */pages.push({t:k,ids:ps.map(p=>p.id),cells:cs});i+=n;pi++;}
    return{o,PW,PH,pages,list,capH};}
  async function photoCv(p,side){if(window.brushPreload)await brushPreload(p.s);await lrBm.ensure(p,side);if(!GX)GX=makeGL(document.createElement('canvas'));const src=geom(p,p.s,side);GX.upload(src);GX.draw(p.s,false);
    const c=document.createElement('canvas');c.width=src.width;c.height=src.height;c.getContext('2d').drawImage(GX.canvas,0,0,c.width,c.height);return c;}
  function put(x,im,X,Y,W,H,fill){x.save();x.beginPath();x.rect(X,Y,W,H);x.clip();const s=fill?Math.max(W/im.width,H/im.height):Math.min(W/im.width,H/im.height),dw=im.width*s,dh=im.height*s;
    x.imageSmoothingQuality='high';x.drawImage(im,X+(W-dw)/2,Y+(H-dh)/2,dw,dh);x.restore();}
  const dark=bg=>{const h=bg.replace('#','');const v=h.length>=6?[0,2,4].map(i=>parseInt(h.substr(i,2),16)):[255,255,255];return .299*v[0]+.587*v[1]+.114*v[2]<128;};
  const capOf=(p,o)=>{if(o.caption==='name')return String(p.name||'').replace(/\.[^.]+$/,'');if(o.caption==='title'){const m=window.lrMeta?lrMeta.get(p):{};return m.t||'';}return '';};
  async function render(P,onP){const {o,PW,PH,pages}=P,k=o.dpi/25.4,W=Math.round(PW*k),H=Math.round(PH*k);if(W*H>9e7)throw new Error('頁面太大或解析度太高，請降低 dpi');
    const byId=new Map(P.list.map(p=>[p.id,p]));const out=[];const tc=dark(o.bg)?'#e8e8e8':'#333';
    for(let pi=0;pi<pages.length;pi++){const pg=pages[pi];if(onP)onP(pi,pages.length);const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');x.fillStyle=o.bg;x.fillRect(0,0,W,H);
      if(pg.t==='cover'){const p=byId.get(pg.ids[0]);if(p){const im=await photoCv(p,Math.ceil(Math.max(W,H)*1.02));put(x,im,0,0,W,H,true);}
        if(o.title||o.sub){const g=x.createLinearGradient(0,H*.55,0,H);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.55)');x.fillStyle=g;x.fillRect(0,H*.55,W,H*.45);
          x.fillStyle='#fff';x.textBaseline='alphabetic';x.shadowColor='rgba(0,0,0,.35)';x.shadowBlur=Math.round(1.2*k);const m=Math.max(10,o.margin)*k;
          const fs=Math.round(Math.min(PW,PH)*.075*k),fs2=Math.round(fs*.42);x.font=`600 ${fs}px "Noto Serif TC","Songti TC",Georgia,serif`;
          let t=o.title||'';while(t.length>1&&x.measureText(t).width>W-2*m)t=t.slice(0,-1);x.fillText(t,m,H-m-(o.sub?fs2*1.6:0));
          if(o.sub){x.font=`${fs2}px system-ui,sans-serif`;x.globalAlpha=.9;x.fillText(o.sub,m,H-m);x.globalAlpha=1;}x.shadowBlur=0;}}
      else{const big=pg.cells.reduce((a,q)=>Math.max(a,q.w,q.h),0)*k;
        for(let j=0;j<pg.ids.length;j++){const p=byId.get(pg.ids[j]),q=pg.cells[j];if(!p||!q)continue;const im=await photoCv(p,Math.min(8192,Math.ceil(Math.max(q.w,q.h)*k*1.03)));
          put(x,im,q.x*k,q.y*k,q.w*k,q.h*k,o.fill);const cp=capOf(p,o);
          if(cp&&P.capH){x.fillStyle=tc;x.font=`${Math.round(2.6*k)}px system-ui,sans-serif`;x.textBaseline='middle';let s=cp;while(s.length>2&&x.measureText(s).width>q.w*k)s=s.slice(0,-2)+'…';x.fillText(s,q.x*k,(q.y+q.h+P.capH*.5)*k);}}
        if(o.pn&&pg.t!=='full'){const num=o.cover?pi:pi+1;x.fillStyle=dark(o.bg)?'#999':'#888';x.font=`${Math.round(2.6*k)}px system-ui,sans-serif`;x.textAlign='center';x.textBaseline='middle';x.fillText(String(num),W/2,H-Math.max(4,o.margin*.55)*k);x.textAlign='left';}}
      out.push({c,mmW:PW,mmH:PH});await new Promise(r=>setTimeout(r,0));}
    return out;}
  async function make(a){const P=plan(a);const pgs=await render(P,a&&a.onProgress);const o=P.o;const base=(o.title||'相片書').replace(/[\\/:*?"<>|]/g,'_');let blob,name;
    if(o.fmt==='jpg'){const fs=[];for(let i=0;i<pgs.length;i++)fs.push({name:`${base}-${String(i+1).padStart(3,'0')}.jpg`,blob:await new Promise(r=>pgs[i].c.toBlob(r,'image/jpeg',.92))});blob=fs.length===1?fs[0].blob:await rabyZip(fs);name=base+(fs.length===1?'.jpg':'.zip');}
    else{blob=await lrSheet.pdfOf(pgs);name=base+'.pdf';}
    if(!(a&&a.noDownload))download(blob,name);
    return{pages:pgs.length,photos:P.list.length,layouts:P.pages.map(p=>p.t),sizeMM:[P.PW,P.PH],px:[pgs[0].c.width,pgs[0].c.height],bytes:blob.size,name,blob:a&&a.noDownload?blob:undefined};}
  /* 介面 */
  function ui(){const o=cfg();let over=[];const dl=document.createElement('dialog');dl.className='bkDlg';dl.style.cssText='background:var(--panel,#222);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:14px;padding:16px;width:min(920px,94vw)';
    const vis=window.lrVisible?lrVisible():L.photos,ns=vis.filter(p=>L.sel.has(p.id)).length;
    const sel=(k,opts)=>`<select data-k="${k}">${opts.map(([v,t])=>`<option value="${v}"${String(o[k])===String(v)?' selected':''}>${t}</option>`).join('')}</select>`;
    const num=(k,mn,mx)=>`<input type="number" data-k="${k}" min="${mn}" max="${mx}" value="${o[k]}" style="width:56px">`;
    dl.innerHTML=`<h3 style="margin:0 0 10px">相片書</h3><div style="display:grid;grid-template-columns:auto 1fr auto 1fr;gap:8px 10px;align-items:center">
      <span>照片</span>${sel('which',[['auto',ns>1?`選取的 ${ns} 張`:`看得到的 ${vis.length} 張`],['all',`看得到的 ${vis.length} 張`]])}
      <span>大小</span>${sel('size',Object.keys(SIZES).map(k=>[k,SIZES[k][2]]))}
      <span>每頁幾張</span>${sel('rhythm',[['auto','自動變化（有滿版、有多張）'],['full','每頁一張滿版'],['1','每頁一張留白'],['2','每頁兩張'],['3','每頁三張'],['4','每頁四張'],['6','每頁六張']])}
      <span>照片放法</span><label><input type="checkbox" data-k="fill"${o.fill?' checked':''}> 裁切填滿格子</label>
      <span>封面</span><label><input type="checkbox" data-k="cover"${o.cover?' checked':''}> 第一張當封面</label>
      <span>書名</span><input data-k="title" value="${String(o.title).replace(/"/g,'&quot;')}" placeholder="例如：2026 夏天">
      <span>副標</span><input data-k="sub" value="${String(o.sub).replace(/"/g,'&quot;')}" placeholder="攝影／日期">
      <span>照片說明</span>${sel('caption',[['none','不要'],['name','檔名'],['title','照片標題（資訊…裡打的）']])}
      <span>留白／間距</span><span>${num('margin',0,60)} ${num('gap',0,40)} 公釐</span>
      <span>底色</span><span><input type="color" data-k="bg" value="${o.bg}"> <label><input type="checkbox" data-k="pn"${o.pn?' checked':''}> 頁碼</label></span>
      <span>格式</span><span>${sel('fmt',[['pdf','PDF（照實際尺寸）'],['jpg','JPG（每頁一張）']])} ${sel('dpi',[['150','150dpi'],['200','200dpi'],['300','300dpi']])}</span></div>
      <p class="bkInfo" style="opacity:.8;font-size:12px;margin:10px 0 6px"></p><div class="bkPages" style="display:flex;flex-wrap:wrap;gap:8px;max-height:46vh;overflow:auto;padding:4px"></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px"><button data-reset>版型全部自動</button><span style="flex:1"></span><button data-x>取消</button><button data-ok class="pri">匯出</button></div>`;
    document.body.append(dl);
    const rd=()=>{const r=Object.assign({},o);dl.querySelectorAll('[data-k]').forEach(e=>{const k=e.dataset.k;r[k]=e.type==='checkbox'?e.checked:(e.type==='number'||k==='dpi')?+e.value:e.value;});r.layouts=over;return r;};
    let P=null;const upd=()=>{const r=rd();const box=dl.querySelector('.bkPages');box.innerHTML='';try{P=plan(r);}catch(e){dl.querySelector('.bkInfo').textContent=e.message;P=null;return;}
      dl.querySelector('.bkInfo').textContent=`${P.pages.length} 頁、${P.list.length} 張照片、${SIZES[r.size][2]}。點一頁可以換那一頁的版型（照片數一樣的版型輪流換）。`;
      const s=Math.min(118/P.PW,118/P.PH);const byId=new Map(P.list.map(p=>[p.id,p]));
      P.pages.forEach((pg,pi)=>{const cv=document.createElement('canvas');cv.width=Math.round(P.PW*s);cv.height=Math.round(P.PH*s);cv.className='bkPg';cv.dataset.i=pi;cv.style.cssText='cursor:pointer;border-radius:3px;box-shadow:0 1px 4px #0008';
        const x=cv.getContext('2d');x.fillStyle=r.bg;x.fillRect(0,0,cv.width,cv.height);const cs=pg.t==='cover'?[{x:0,y:0,w:P.PW,h:P.PH}]:pg.cells;
        cs.forEach((q,j)=>{const p=byId.get(pg.ids[j]);const th=p&&(p.ethumb||p.thumb);x.fillStyle='#8aa4c8';x.fillRect(q.x*s,q.y*s,q.w*s,q.h*s);
          if(th&&th.width){const k2=r.fill?Math.max(q.w*s/th.width,q.h*s/th.height):Math.min(q.w*s/th.width,q.h*s/th.height),dw=th.width*k2,dh=th.height*k2;x.save();x.beginPath();x.rect(q.x*s,q.y*s,q.w*s,q.h*s);x.clip();x.drawImage(th,q.x*s+(q.w*s-dw)/2,q.y*s+(q.h*s-dh)/2,dw,dh);x.restore();}});
        if(pg.t==='cover'&&r.title){x.fillStyle='#fff';x.font='600 11px serif';x.fillText(r.title.slice(0,14),6,cv.height-8);}
        const w=document.createElement('div');w.style.cssText='display:flex;flex-direction:column;align-items:center;font-size:11px;gap:2px';const lb=document.createElement('span');lb.style.opacity=.75;
        lb.textContent=pg.t==='cover'?'封面':`${r.cover?pi:pi+1}．${T[pg.t].name}`;w.append(cv,lb);box.append(w);});};
    dl.querySelector('.bkPages').addEventListener('click',e=>{const cv=e.target.closest('.bkPg');if(!cv||!P)return;const pi=+cv.dataset.i,pg=P.pages[pi];if(pg.t==='cover')return;
      const ix=pi-(P.o.cover?1:0);const ks=BYN(T[pg.t].n);if(ks.length<2&&T[pg.t].n!==1)return;const opts=T[pg.t].n===1?['full','one']:ks;const nk=opts[(opts.indexOf(pg.t)+1)%opts.length];
      for(let i=0;i<ix;i++)if(!over[i])over[i]=P.pages[i+(P.o.cover?1:0)].t;over[ix]=nk;upd();});
    dl.addEventListener('input',e=>{if(e.target.dataset.k&&e.target.dataset.k!=='title'&&e.target.dataset.k!=='sub')over=[];upd();});dl.addEventListener('change',upd);upd();
    dl.querySelector('[data-reset]').onclick=()=>{over=[];upd();};dl.querySelector('[data-x]').onclick=()=>{dl.close();dl.remove();};
    dl.querySelector('[data-ok]').onclick=async()=>{const r=rd();const b=dl.querySelector('[data-ok]');b.disabled=true;
      save(r);try{const res=await make(Object.assign({},r,{onProgress:(i,n)=>{b.textContent=`做第 ${i+1}/${n} 頁`;}}));toast(`相片書完成：${res.pages} 頁、${res.photos} 張照片`);}catch(e){toast(e.message);}dl.close();dl.remove();};
    dl.addEventListener('keydown',e=>e.stopPropagation());dl.showModal();}
  const ref=document.getElementById('bPrintLay')||document.getElementById('bSheet');if(ref){const b=el('button','','相片書');b.id='bBook';b.title='選的照片自動排成一本書（封面、滿版、多張版型），匯出 PDF 拿去印刷';b.onclick=()=>{if(!L.photos.length)return toast('請先加入照片');ui();};ref.after(b);}
  reg('export.book','把照片自動排成相片書，匯出 PDF／JPG','size（sq20／sq30／a4l／a4p／l10x8／p8x10／sq8）、rhythm（auto／full／1／2／3／4／6）、layouts（內頁版型名稱陣列：full one twoH twoV threeL threeT threeR four sixA sixB）、cover、title、sub、caption（none／name／title）、pn、margin、gap、bg、fill、dpi、fmt、which、ids、name、noDownload',a=>make(a||{}));
  reg('export.bookPlan','只算相片書會排幾頁、每頁什麼版型（不畫）','同 export.book',a=>{const P=plan(a||{});return{nocommit:true,result:{pages:P.pages.length,sizeMM:[P.PW,P.PH],layouts:P.pages.map(p=>p.t),ids:P.pages.map(p=>p.ids),cells:P.pages.map(p=>p.cells||null)}};});
  window.lrBook={plan,make,ui,T,SIZES};
})();
/* v373 攝影師挑片流程：套用上一張（Ctrl+Alt+V，把上一張看過的照片的全部調整搬過來）、快速相簿（B 放進／拿出）、匯入時自動套風格。 */
(function(){
  if(typeof reg!=='function')return;
  let last=L.cur,prev=null;
  const track=()=>{if(L.cur!==last){if(last!=null&&L.photos.some(p=>p.id===last))prev=last;last=L.cur;}};
  const _r=window.render;if(typeof render==='function'){const r0=render;render=function(){track();return r0.apply(this,arguments);};}
  if(typeof syncUI==='function'){const s0=syncUI;syncUI=function(){track();return s0.apply(this,arguments);};}
  const KEEP=['sp','re','asp','rot','flip','str','zoom','cx','cy','far'];
  const tg=()=>L.sel&&L.sel.size>1?L.photos.filter(p=>L.sel.has(p.id)):L.photos.filter(p=>p.id===L.cur);
  function previous(o){o=o||{};track();const srcId=o.from!=null?+o.from:prev;const src=L.photos.find(p=>p.id===srcId);if(!src)throw new Error('還沒有上一張：先看別張照片，再回到要套的這張');
    let list=Array.isArray(o.ids)?L.photos.filter(p=>o.ids.includes(p.id)):tg();list=list.filter(p=>p!==src);if(!list.length)throw new Error('要套用的就是上一張本身');
    const crop=!!o.crop;list.forEach(p=>{const g={};(crop?['sp','re']:KEEP).forEach(k=>{if(p.s[k]!==undefined)g[k]=p.s[k];});const s=cps(src.s);KEEP.forEach(k=>{if(!(k in g)&&!crop)delete s[k];});p.s=Object.assign(s,g);});
    const A=window.lrAutoSync,on=A&&A.get();if(on)A.set(false);try{commit();}finally{if(on)A.set(true);}geoKey='';render();syncUI();buildStrip();return{from:src.id,to:list.map(p=>p.id)};}
  const QN='快速相簿';
  const idOf=p=>(window.lrMeta?lrMeta.idOf(p):p.name+'|'+(p.file&&p.file.size||''));
  const inQ=p=>{try{return(JSON.parse(localStorage.getItem('raby-lr-coll')||'{}')[QN]||[]).includes(idOf(p));}catch(e){return false;}};
  function quick(o){o=o||{};const list=Array.isArray(o.ids)?L.photos.filter(p=>o.ids.includes(p.id)):tg();if(!list.length)throw new Error('先選照片');
    const on=o.on!=null?!!o.on:!list.every(inQ);const ids=list.map(p=>p.id);
    if(on)CMDS['collection.add'].run({name:QN,ids});else CMDS['collection.remove'].run({name:QN,ids});
    buildStrip();return{on,count:list.length,total:(JSON.parse(localStorage.getItem('raby-lr-coll')||'{}')[QN]||[]).length};}
  /* 匯入時套風格 */
  const IK='raby_lr_imppre';const getImp=()=>{try{return JSON.parse(localStorage.getItem(IK)||'null');}catch(e){return null;}};
  if(typeof addFiles==='function'){const a0=addFiles;addFiles=async function(files){const n0=L.photos.length;const r=await a0.apply(this,arguments);const imp=getImp();
    if(imp&&imp.name){const pr=PRESETS.find(x=>x[0]===imp.name);const nw=L.photos.slice(n0);if(pr&&nw.length){nw.forEach(p=>{p.s=presetState(pr,rawDet(p),clamp(imp.k==null?100:+imp.k,0,150)/100);});geoKey='';commit();render();syncUI();buildStrip();toast(`已套用匯入風格「${imp.name}」到 ${nw.length} 張`);}}return r;};}
  function setImp(o){o=o||{};if(o.off||!o.name){localStorage.removeItem(IK);return{on:false};}if(!PRESETS.some(x=>x[0]===o.name))throw new Error('沒有這個風格：'+o.name);const v={name:o.name,k:o.strength==null?100:clamp(+o.strength,0,150)};localStorage.setItem(IK,JSON.stringify(v));upd();return Object.assign({on:true},v);}
  reg('develop.previous','套用上一張：把上一張看過的照片的全部調整搬到目前這張（或選取的）（裁切、去除雜物、紅眼保留自己的）','from（來源 id，預設上一張）、ids、crop（true＝連裁切也套）',a=>previous(a||{}));
  reg('collection.quick','快速相簿：把目前（或選取的）照片放進／拿出「快速相簿」（B）','ids、on（true 放進、false 拿出，不給＝切換）',a=>quick(a||{}));
  reg('import.preset','匯入照片時自動套用一個風格','name（風格名稱）、strength（0-150）、off',a=>setImp(a||{}));
  document.addEventListener('keydown',e=>{const t=e.target;if(t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.tagName==='SELECT'||t.isContentEditable))return;
    if(e.ctrlKey&&e.altKey&&!e.shiftKey&&e.key.toLowerCase()==='v'){e.preventDefault();e.stopPropagation();try{const r=previous();toast(`已套用上一張的調整到 ${r.to.length} 張`);}catch(er){toast(er.message);}}
    else if(!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.shiftKey&&e.key.toLowerCase()==='b'&&!L.cropMode&&L.photos.length){e.preventDefault();e.stopPropagation();try{const r=quick();toast(r.on?`已放進快速相簿（共 ${r.total} 張）`:`已從快速相簿拿出（剩 ${r.total} 張）`);}catch(er){toast(er.message);}}},true);
  /* 介面 */
  const bp=$('#bPaste');let bPrev=null;if(bp){bPrev=el('button','','套用上一張');bPrev.id='bPrev';bPrev.title='把上一張看過的照片的調整全部搬過來（Ctrl+Alt+V）';bPrev.onclick=()=>{try{const r=previous();toast(`已套用上一張的調整到 ${r.to.length} 張`);}catch(er){toast(er.message);}};bp.after(bPrev);}
  const ib=el('button','','匯入風格…');ib.id='lrImpPre';ib.style.cssText='font-size:12px;flex:1';
  function upd(){const v=getImp();ib.textContent=v?'匯入：'+v.name:'匯入風格…';ib.title=v?`新加的照片會自動套「${v.name}」強度 ${v.k}（點一下更改或關掉）`:'新加進來的照片自動套用一個風格（像匯入時套用預設集）';}
  ib.onclick=async()=>{const opts=[['__off','不要自動套','新照片保持原樣']].concat(PRESETS.map(p=>[p[0],p[0],p[2]||'']));const v=await rabyChoose('匯入照片時自動套用哪個風格？',opts);if(!v)return;try{if(v==='__off'){setImp({off:true});toast('已關掉匯入風格');}else{setImp({name:v});toast(`之後新加的照片會自動套「${v}」`);}upd();}catch(er){toast(er.message);}};
  upd();const row=$('#lrCollRow');if(row)row.append(ib);
  window.lrPrevious={previous,quick,setImp,prev:()=>{track();return prev;}};
})();
/* v379 局部調整預設集：內建（柔膚、牙齒美白、眼睛提亮…）＋自己存的（localStorage raby-lr-mkpre），套到目前選的遮罩 */
(()=>{const KEY='raby-lr-mkpre',K=lrMkKeys;
  const BUILT=[['柔膚（皮膚變柔和）',{tex:-55,clar:-15,nr:15,sh:6,exp:5}],['牙齒美白',{exp:22,sat:-55,temp:-8}],['眼睛提亮',{exp:30,clar:20,sat:8}],['虹膜加強',{exp:18,clar:40,sat:25,con:10}],['加亮（局部打光）',{exp:40}],['加深（局部壓暗）',{exp:-40}],['天空加深',{exp:-45,hi:-40,sat:15,temp:-10},{range:[50,100]}],['天空變藍',{exp:-35,hi:-30,temp:-18,sat:18},{range:[45,100]}],['清晰去霧',{dz:35,con:8,clar:15}],['暖色陽光',{exp:22,temp:35,tint:5}],['冷色陰影',{temp:-30,sh:-12}],['背景壓暗',{exp:-70,sat:-20},{invert:true}],['背景降飽和',{sat:-70,clar:-20},{invert:true}],['頭髮光澤',{hi:25,clar:25,con:12}]];
  const mine=()=>{try{const v=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(v)?v:[];}catch(e){return [];}};
  const save=v=>localStorage.setItem(KEY,JSON.stringify(v));
  const all=()=>[...BUILT.map(([n,a,o])=>({name:n,a,range:o&&o.range,invert:!!(o&&o.invert),built:true})),...mine().map(x=>({...x,built:false}))];
  const find=n=>{n=String(n||'').trim();const A=all();return A.find(x=>x.name===n)||A.find(x=>x.name.startsWith(n))||A.find(x=>x.name.includes(n));};
  const selMask=()=>{const p=cur();const mk=p&&p.s.mk;if(!mk||!mk.length)return null;const i=L.mkSel!=null&&mk[L.mkSel]?L.mkSel:mk.length-1;return {p,i,m:mk[i]};};
  function apply(name,amt){const pr=find(name);if(!pr)throw new Error('找不到局部預設「'+name+'」');const s=selMask();if(!s)throw new Error('先加一個遮罩（漸層、放射、筆刷、主體…），再套局部預設');
    const k=amt==null?1:Math.max(0,Math.min(2,(+amt)/100));const a={index:s.i};K.forEach(x=>a[x]=Math.round((pr.a[x]||0)*k));if(pr.range)a.range=pr.range;else a.range=[0,100];a.invert=!!pr.invert;
    raby.run('mask.set',a);return {name:pr.name,index:s.i,adjust:K.reduce((o,x)=>(a[x]&&(o[x]=a[x]),o),{})};}
  function store(name){const s=selMask();if(!s)throw new Error('先選一個遮罩');name=String(name||'').trim();if(!name)throw new Error('要有名字');if(BUILT.some(b=>b[0]===name))throw new Error('不能跟內建的同名');
    const a={};K.forEach(x=>{if(s.m.a&&s.m.a[x])a[x]=s.m.a[x];});if(!Object.keys(a).length)throw new Error('這個遮罩還沒調任何數值');
    const v=mine().filter(x=>x.name!==name);v.push({name,a,range:s.m.rg&&(s.m.rg[0]>0||s.m.rg[1]<100)?s.m.rg.slice():undefined,invert:!!s.m.inv});save(v);refresh();return {name,adjust:a};}
  function del(name){const v=mine();const i=v.findIndex(x=>x.name===name);if(i<0)throw new Error('只能刪自己存的局部預設');v.splice(i,1);save(v);refresh();return true;}
  reg('mask.preset','局部調整預設集（像 Lightroom 的局部預設：柔膚、牙齒美白、眼睛提亮…），套到目前選的遮罩','action（apply 預設／save／delete／list）, name, amount（強度 %，預設 100，0-200）',a=>{const ac=a.action||'apply';
    if(ac==='list')return {nocommit:true,result:all().map(x=>({name:x.name,built:x.built,adjust:x.a,range:x.range||null,invert:x.invert}))};
    if(ac==='save')return {nocommit:true,result:store(a.name)};if(ac==='delete')return {nocommit:true,result:del(a.name)};
    const r=apply(a.name,a.amount);return {nocommit:true,result:r};});
  /* 介面：遮罩面板快速按鈕下面一列 */
  let row=null;
  function build(){const box=document.getElementById('mkBox');if(!box)return;const q=box.querySelector('.mkQuick');if(!q){row=null;return;}if(box.querySelector('.mkPreRow'))return;
    row=el('div','srow mkPreRow');const sel=el('select');sel.id='mkPre';const amt=el('input');amt.type='number';amt.id='mkPreAmt';amt.min=0;amt.max=200;amt.step=10;amt.value=localStorage.getItem('raby_lr_mkpreamt')||100;amt.title='強度 %';amt.style.width='52px';
    const fill=()=>{sel.textContent='';sel.append(new Option('局部預設…',''));const g1=document.createElement('optgroup');g1.label='內建';BUILT.forEach(b=>g1.append(new Option(b[0],b[0])));sel.append(g1);const m=mine();if(m.length){const g2=document.createElement('optgroup');g2.label='我的';m.forEach(x=>g2.append(new Option(x.name,x.name)));sel.append(g2);}};fill();
    sel.onchange=()=>{const v=sel.value;sel.blur();if(!v)return;localStorage.setItem('raby_lr_mkpreamt',amt.value);try{raby.run('mask.preset',{name:v,amount:+amt.value});toast('已套用「'+v+'」，可以再用滑桿微調');}catch(e){toast(e.message);}sel.value='';};
    const sv=el('button','','存');sv.id='mkPreSave';sv.title='把目前這個遮罩的調整存成局部預設（在這台電腦，所有照片都能用）';sv.onclick=async()=>{const n=await rabyAsk('局部預設的名字','我的局部 '+(mine().length+1));if(!n)return;try{raby.run('mask.preset',{action:'save',name:n});toast('已存「'+n+'」');}catch(e){toast(e.message);}};
    const dl=el('button','','刪');dl.id='mkPreDel';dl.title='刪掉自己存的局部預設';dl.onclick=async()=>{const m=mine();if(!m.length)return toast('還沒有自己存的局部預設');const r=await rabyChoose('刪掉哪一個？',m.map(x=>[x.name,x.name]));if(r==null)return;const n=typeof r==='object'?r.value:r;try{raby.run('mask.preset',{action:'delete',name:n});toast('已刪掉「'+n+'」');}catch(e){toast(e.message);}};
    row.append(el('label','','局部預設'),sel,amt,sv,dl);q.after(row);row._fill=fill;}
  function refresh(){const r=document.querySelector('.mkPreRow');if(r&&r._fill)r._fill();}
  const box=document.getElementById('mkBox');if(box)new MutationObserver(()=>build()).observe(box,{childList:true});build();
  window.lrMaskPreset={apply,save:store,del,list:all};
})();

/* v385 銳利化半徑和細節（像 Lightroom 細節面板的「半徑」「細節」）：s.shr 0-100（0.5-3 像素，預設 20＝1 像素）、s.shd 0-100（預設 25＝以前的樣子；低＝大的亮暗差少加，光暈少；高＝小的紋理差多加）。著色器在銳利那段算；指令 develop.sharpen。 */
(function(){
  reg('develop.sharpen','銳利化（量、半徑、細節、只銳利邊緣）','amount（0-100）, radius（0.5-3 像素）, detail（0-100）, masking（0-100）, ids',a=>{a=a||{};const ps=a.ids?L.photos.filter(p=>a.ids.includes(p.id)):[cur()];if(!ps.length||!ps[0])throw new Error('沒有照片');
    const cl=(v,x,y)=>Math.max(x,Math.min(y,v));if(a.radius!=null&&!(+a.radius>=.5&&+a.radius<=3))throw new Error('radius 要在 0.5 到 3 之間');
    ps.forEach(p=>{const s={...p.s};if(a.amount!=null)s.sharp=Math.round(cl(+a.amount,0,100));if(a.radius!=null)s.shr=Math.round((+a.radius-.5)/2.5*100);if(a.detail!=null)s.shd=Math.round(cl(+a.detail,0,100));if(a.masking!=null)s.smask=Math.round(cl(+a.masking,0,100));p.s=s;});
    const s=ps[0].s;return{amount:s.sharp||0,radius:+(.5+(s.shr??20)/100*2.5).toFixed(2),detail:s.shd??25,masking:s.smask||0,count:ps.length};});
})();
/* v391 智慧挑片（像相片軟體的「輔助挑片」）：每張照片算清楚程度（亮度拉普拉斯平方，16×16 一格，取最清楚的 10% 格子平均，
   所以背景虛化、主體清楚的照片不會被當成糊掉）、曝光問題（太亮沒細節／太暗）、相似程度（9×8 差異雜湊，連拍、同一個構圖），
   照底片條順序把相鄰又相似的接成一組。每組最清楚那張＝最佳，比最佳（單張時比全部的中位數）差很多的＝模糊。
   結果放在 p._cull（不存檔），底片條縮圖左下角綠「最佳」、紅「模糊」、黃「過曝／太暗」。可以一次標旗標（最佳留用、模糊不要）、
   選出模糊的、或把每組收成堆疊（v320）。不是 AI：閉眼、表情、構圖好不好看不出來。 */
(function(){
  const N=512;
  function feats(p){const src=p.bm;if(!src)return null;const k=Math.min(1,N/Math.max(p.w,p.h)),w=Math.max(16,Math.round(p.w*k)),h=Math.max(16,Math.round(p.h*k));
    const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(src,0,0,w,h);const d=x.getImageData(0,0,w,h).data;
    const g=new Float32Array(w*h);let hi=0,lo=0,sum=0;for(let i=0,j=0;i<g.length;i++,j+=4){const v=.2126*d[j]+.7152*d[j+1]+.0722*d[j+2];g[i]=v;sum+=v;if(d[j]>=250&&d[j+1]>=250&&d[j+2]>=250)hi++;else if(v<=6)lo++;}
    const B=16,bw=Math.floor(w/B),bh=Math.floor(h/B),bl=[];
    for(let by=0;by<bh;by++)for(let bx=0;bx<bw;bx++){let s=0,n=0;for(let y=Math.max(1,by*B);y<Math.min(h-1,(by+1)*B);y++)for(let x2=Math.max(1,bx*B);x2<Math.min(w-1,(bx+1)*B);x2++){const i=y*w+x2,l=4*g[i]-g[i-1]-g[i+1]-g[i-w]-g[i+w];s+=l*l;n++;}if(n)bl.push(s/n);}
    bl.sort((a,b)=>b-a);const top=Math.max(1,Math.round(bl.length*.1));let sh=0;for(let i=0;i<top;i++)sh+=bl[i];sh/=top;
    /* 差異雜湊：9×8 灰階，左右比 */
    const hc=document.createElement('canvas');hc.width=9;hc.height=8;const hx=hc.getContext('2d',{willReadFrequently:true});hx.imageSmoothingQuality='high';hx.drawImage(c,0,0,9,8);const hd=hx.getImageData(0,0,9,8).data,hash=[];
    for(let y=0;y<8;y++)for(let x2=0;x2<8;x2++){const a=(y*9+x2)*4,b=a+4;hash.push(hd[a]+hd[a+1]+hd[a+2]>hd[b]+hd[b+1]+hd[b+2]?1:0);}
    let cr=0,cg=0,cb=0;for(let j=0;j<d.length;j+=4){cr+=d[j];cg+=d[j+1];cb+=d[j+2];}const n=d.length/4;
    return{sharp:sh,mean:sum/n,hi:hi/n,lo:lo/n,hash,col:[cr/n,cg/n,cb/n]};}
  const ham=(a,b)=>{let s=0;for(let i=0;i<64;i++)s+=a[i]!==b[i];return s;};
  const LEV={loose:18,normal:12,strict:7};
  async function analyze(o={}){const ids=o.ids&&o.ids.length?o.ids:(L.sel&&L.sel.size>1?[...L.sel]:(window.lrVisible?lrVisible():L.photos).map(p=>p.id));
    const ps=L.photos.filter(p=>ids.includes(p.id));if(ps.length<1)throw new Error('沒有照片');if(ps.length>2000)throw new Error('一次最多 2000 張');
    if(o.similar!=null&&typeof o.similar!=='number'&&LEV[o.similar]==null)throw new Error('similar 要是 strict、normal、loose 或 0-64 的數字');
    const th=typeof o.similar==='number'?o.similar:(LEV[o.similar]??12),bt=o.blur!=null?+o.blur:.4,F=[];
    if(!(bt>0&&bt<1))throw new Error('blur 要在 0 到 1 之間');
    for(let i=0;i<ps.length;i++){F.push(feats(ps[i]));if(o.onProgress&&i%8===7){o.onProgress(i+1,ps.length);await new Promise(r=>setTimeout(r));}}
    /* 分組：照順序，跟上一張相似（雜湊差 ≤ 門檻、平均顏色差不多）就接下去 */
    const grp=[];let g=-1;for(let i=0;i<ps.length;i++){const f=F[i];if(!f){grp.push(-1);continue;}
      const pf=i>0?F[i-1]:null,same=pf&&ham(pf.hash,f.hash)<=th&&Math.hypot(pf.col[0]-f.col[0],pf.col[1]-f.col[1],pf.col[2]-f.col[2])<40;grp.push(same?g:++g);}
    const sv=F.filter(Boolean).map(f=>f.sharp).sort((a,b)=>a-b),med=sv.length?sv[sv.length>>1]:1,mx=sv.length?sv[sv.length-1]:1;
    L.photos.forEach(p=>delete p._cull);
    const res=[];const groups={};ps.forEach((p,i)=>{if(grp[i]>=0)(groups[grp[i]]=groups[grp[i]]||[]).push(i);});
    for(const k in groups){const m=groups[k],best=m.reduce((a,b)=>F[b].sharp>F[a].sharp?b:a,m[0]),ref=m.length>1?F[best].sharp:med;
      for(const i of m){const f=F[i],p=ps[i],r={id:p.id,name:p.name,group:+k,size:m.length,sharp:Math.round(100*Math.log1p(f.sharp)/Math.log1p(mx)),
        rel:Math.round(f.sharp/ref*100)/100,best:m.length>1&&i===best,blurry:f.sharp<bt*ref&&!(m.length>1&&i===best),
        exp:f.hi>.12?'over':f.lo>.25||f.mean<35?'under':''};p._cull=r;res.push(r);}}
    if(typeof buildStrip==='function')buildStrip();
    const nG=Object.values(groups).filter(m=>m.length>1).length;
    return{photos:res.length,groups:nG,best:res.filter(r=>r.best).map(r=>r.id),blurry:res.filter(r=>r.blurry).map(r=>r.id),
      over:res.filter(r=>r.exp==='over').map(r=>r.id),under:res.filter(r=>r.exp==='under').map(r=>r.id),list:res};}
  const run=(id,a)=>CMDS[id].run(a);
  function last(){return L.photos.filter(p=>p._cull).map(p=>p._cull);}
  function apply(how,o={}){const R=last();if(how!=='clear'&&!R.length)throw new Error('先按「分析」（photo.cull）');
    if(how==='flags'){const b=R.filter(r=>r.best).map(r=>r.id),z=R.filter(r=>r.blurry).map(r=>r.id),ex=o.exposure?R.filter(r=>r.exp&&!r.best).map(r=>r.id):[];
      if(b.length)run('photo.rate',{ids:b,flag:1});const rej=[...new Set([...z,...ex])];if(rej.length)run('photo.rate',{ids:rej,flag:-1});return{picked:b.length,rejected:rej.length};}
    if(how==='select'){const which=o.which||'blurry',ids=R.filter(r=>which==='best'?r.best:which==='exposure'?!!r.exp:r.blurry).map(r=>r.id);L.sel=new Set(ids);if(ids.length)L.cur=ids[0];buildStrip();if(typeof syncUI==='function')syncUI();render();return{selected:ids.length};}
    if(how==='stack'){if(!window.lrStack)throw new Error('沒有堆疊功能');const G={};R.forEach(r=>{if(r.size>1)(G[r.group]=G[r.group]||[]).push(r);});let n=0;
      for(const k in G){const ps=G[k].map(r=>L.photos.find(p=>p.id===r.id)).filter(Boolean),b=G[k].find(r=>r.best);if(ps.length>1){lrStack.stack(ps,b?L.photos.find(p=>p.id===b.id):ps[0]);n++;}}buildStrip();return{stacks:n};}
    if(how==='clear'){L.photos.forEach(p=>delete p._cull);buildStrip();return{cleared:true};}
    throw new Error('how 要是 flags、select、stack 或 clear');}
  /* 底片條小標 */
  const _bs=buildStrip;buildStrip=function(){const x=_bs.apply(this,arguments);document.querySelectorAll('#strip .th').forEach(d=>{const p=L.photos.find(q=>q.id===+d.dataset.id);const old=d.querySelector('.cullTag');if(old)old.remove();if(!p||!p._cull)return;const r=p._cull;
      const t=r.best?['最佳','#2fb26a']:r.blurry?['模糊','#e5484d']:r.exp==='over'?['過曝','#e0a800']:r.exp==='under'?['太暗','#e0a800']:null;if(!t)return;
      const s=el('span','cullTag',t[0]);s.style.cssText=`position:absolute;left:3px;bottom:2px;font-size:10px;line-height:1;padding:2px 4px;border-radius:6px;background:${t[1]};color:#fff`;s.title=`清楚程度 ${r.sharp}（是比較對象的 ${Math.round(r.rel*100)}%）${r.size>1?'，同一組 '+r.size+' 張':''}`;d.append(s);});return x;};
  /* 對話框 */
  let dlg=null;
  function ui(){if(!L.photos.length)return toast('請先加入照片');if(!dlg){dlg=el('dialog','cullDlg');dlg.style.cssText='min-width:380px;max-width:520px';
      dlg.innerHTML=`<h3 style="margin:0 0 8px">智慧挑片</h3><p style="font-size:12px;opacity:.75;margin:0 0 10px">照清楚程度、曝光、相似程度幫你初篩：連拍、同一個構圖的會分成一組，挑出最清楚的那張，標出比較糊的。不是 AI，閉眼、表情、構圖要自己看。</p>
      <label style="display:flex;gap:8px;align-items:center;margin:6px 0">照片 <select class="cw"><option value="vis">目前看得到的全部</option><option value="sel">選取的</option></select></label>
      <label style="display:flex;gap:8px;align-items:center;margin:6px 0">相似的算一組 <select class="cs"><option value="strict">嚴格（幾乎一樣）</option><option value="normal" selected>一般（連拍）</option><option value="loose">寬鬆（同一個場景）</option></select></label>
      <label style="display:flex;gap:8px;align-items:center;margin:6px 0">模糊門檻 <input class="cb" type="range" min="20" max="70" value="40"><span class="cbv">40%</span></label>
      <div class="cr" style="font-size:13px;margin:10px 0;min-height:40px"></div>
      <div style="display:flex;flex-wrap:wrap;gap:6px"><button class="ca">分析</button><button class="cf" disabled>標旗標（最佳留用、模糊不要）</button><button class="csel" disabled>選出模糊的</button><button class="cst" disabled>每組收成堆疊</button><button class="cc">關閉</button></div>`;document.body.append(dlg);
      const q=s=>dlg.querySelector(s);q('.cb').oninput=()=>q('.cbv').textContent=q('.cb').value+'%';q('.cc').onclick=()=>dlg.close();
      q('.ca').onclick=async()=>{const ids=q('.cw').value==='sel'&&L.sel&&L.sel.size?[...L.sel]:(window.lrVisible?lrVisible():L.photos).map(p=>p.id);q('.cr').textContent='分析中…';
        try{const r=await analyze({ids,similar:q('.cs').value,blur:q('.cb').value/100,onProgress:(i,n)=>q('.cr').textContent=`分析中 ${i}/${n}`});
          q('.cr').innerHTML=`${r.photos} 張：相似的 <b>${r.groups}</b> 組（每組挑出 1 張最佳）、模糊 <b>${r.blurry.length}</b> 張、過曝 ${r.over.length}、太暗 ${r.under.length}。<br><span style="opacity:.7">縮圖左下角有標記，滑上去看清楚程度。</span>`;['.cf','.csel','.cst'].forEach(s=>q(s).disabled=false);}catch(e){q('.cr').textContent=e.message;}};
      q('.cf').onclick=()=>{const r=apply('flags');toast(`已標旗標：${r.picked} 張留用、${r.rejected} 張不要（只是旗標，照片沒刪）`);};
      q('.csel').onclick=()=>{const r=apply('select');toast(r.selected?'已選取 '+r.selected+' 張模糊的':'沒有模糊的照片');};
      q('.cst').onclick=()=>{const r=apply('stack');toast(r.stacks?'已收成 '+r.stacks+' 疊（封面＝最佳）':'沒有 2 張以上的組');};}
    dlg.showModal();}
  window.lrCull={analyze,apply,feats};
  reg('photo.cull','智慧挑片：分析清楚程度、曝光、相似照片分組','ids（不給＝選取的或看得到的全部）, similar（strict/normal/loose 或雜湊差 0-64）, blur（模糊門檻 0-1，預設 0.4）',async a=>({nocommit:true,result:await analyze(a||{})}));
  reg('photo.cullApply','套用智慧挑片的結果','how（flags＝最佳留用、模糊不要；select＝選出 which blurry/best/exposure；stack＝每組收成堆疊；clear＝拿掉標記）, exposure（flags 時連過曝太暗也標不要）, which',a=>({nocommit:true,result:apply(String((a||{}).how||'flags'),a||{})}));
  reg('photo.cullPanel','打開智慧挑片視窗','',()=>({nocommit:true,result:(ui(),true)}));
  const ref=document.getElementById('bSurvey');if(ref){const b=el('button','','智慧挑片');b.id='bCull';b.title='幫你初篩：連拍分組挑最清楚的、標出模糊和過曝的';b.onclick=ui;ref.after(b);}
})();

/* v397 放大照片（像「增強：超級解析度」的做法，但不是 AI）：Lanczos-3 插值放大 1.5-4 倍＋細的銳利化（差異 2 以下不動，不放大雜訊），
   結果存成新照片加在底片條最後（原照片不動），調整照抄過去（座標都是 0-1，所以裁切、遮罩、去除雜物位置照樣對）。 */
(function(){
  const sinc=x=>{if(x===0)return 1;const a=Math.PI*x;return Math.sin(a)/a;},lz=x=>(x<=-3||x>=3)?0:sinc(x)*sinc(x/3);
  function taps(n,m){const k=n/m,W=[];for(let o=0;o<m;o++){const c=(o+.5)*k-.5,i0=Math.floor(c)-2,w=[];let s=0;for(let j=0;j<6;j++){const v=lz(c-(i0+j));w.push(v);s+=v;}W.push({i0,w:w.map(v=>v/s)});}return W;}
  const tick=()=>new Promise(r=>setTimeout(r));
  async function resize(src,W,H,W2,H2,prog){const tx=taps(W,W2),ty=taps(H,H2),mid=new Uint8ClampedArray(W2*H*4),out=new Uint8ClampedArray(W2*H2*4);
    for(let y=0;y<H;y++){const ro=y*W*4,mo=y*W2*4;for(let x=0;x<W2;x++){const t=tx[x];let r=0,g=0,b=0,a=0;for(let j=0;j<6;j++){let i=t.i0+j;if(i<0)i=0;else if(i>=W)i=W-1;const p=ro+i*4,w=t.w[j];r+=src[p]*w;g+=src[p+1]*w;b+=src[p+2]*w;a+=src[p+3]*w;}const q=mo+x*4;mid[q]=r;mid[q+1]=g;mid[q+2]=b;mid[q+3]=a;}
      if(y%300===299){prog&&prog(Math.round(y/H*45));await tick();}}
    for(let y=0;y<H2;y++){const t=ty[y],qo=y*W2*4,rows=t.w.map((w,j)=>{let i=t.i0+j;if(i<0)i=0;else if(i>=H)i=H-1;return i*W2*4;});
      for(let x=0;x<W2*4;x++){let v=0;for(let j=0;j<6;j++)v+=mid[rows[j]+x]*t.w[j];out[qo+x]=v;}
      if(y%300===299){prog&&prog(45+Math.round(y/H2*45));await tick();}}
    return out;}
  function sharpenData(d,W,H,amt,rad){if(!amt)return;const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d',{willReadFrequently:true});x.putImageData(new ImageData(d,W,H),0,0);
    const b=document.createElement('canvas');b.width=W;b.height=H;const y=b.getContext('2d',{willReadFrequently:true});y.filter='blur('+rad.toFixed(2)+'px)';y.drawImage(c,0,0);const bd=y.getImageData(0,0,W,H).data,k=amt/100*1.6;
    for(let i=0;i<d.length;i+=4){for(let ch=0;ch<3;ch++){const df=d[i+ch]-bd[i+ch];if(df>2||df<-2)d[i+ch]=d[i+ch]+df*k;}}}
  async function enlarge(ids,o){o=o||{};let s=+(o.scale||2);if(!(s>=1.1&&s<=4))throw new Error('放大倍數要在 1.1 到 4 倍之間');const sh=o.sharpen==null?30:+o.sharpen,max=+(o.max||60e6);
    const list=(ids&&ids.length?ids:[L.cur]).map(id=>L.photos.find(p=>p.id===id)).filter(Boolean);if(!list.length)throw new Error('先選要放大的照片');
    const done=[];for(const p of list){let bm;try{bm=await lrBmp(p);}catch(e){bm=p.bm;}if(!bm)throw new Error('讀不到照片「'+p.name+'」');
      const W=bm.width,H=bm.height;let k=s;if(W*H*k*k>max)k=Math.sqrt(max/(W*H));const W2=Math.round(W*k),H2=Math.round(H*k);if(k<1.05)throw new Error('「'+p.name+'」已經很大了（'+W+'×'+H+'），再放大會超過 '+Math.round(max/1e6)+'00 萬像素');
      const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(bm,0,0);const src=x.getImageData(0,0,W,H).data;
      const prog=v=>{if(!o.quiet)toast('放大「'+p.name+'」 '+v+'%');};
      const out=await resize(src,W,H,W2,H2,prog);sharpenData(out,W2,H2,sh,Math.max(.6,k*.45));
      const oc=document.createElement('canvas');oc.width=W2;oc.height=H2;oc.getContext('2d').putImageData(new ImageData(out,W2,H2),0,0);
      const blob=await new Promise(r=>oc.toBlob(r,'image/jpeg',.95)),base=(p.name||'照片').replace(/\.(jpe?g|png|webp|tiff?|heic|avif|gif|bmp)$/i,''),file=new File([blob],base+'_放大'+(Math.round(k*10)/10)+'x.jpg',{type:'image/jpeg'});
      const before=L.photos.length;await addFiles([file]);const np=L.photos[before];if(np){np.s=JSON.parse(JSON.stringify(p.s));np.s.pre=p.s.pre?JSON.parse(JSON.stringify(p.s.pre)):p.s.pre;done.push({id:np.id,from:p.id,w:W2,h:H2,scale:Math.round(k*100)/100,capped:k<s});}}
    if(done.length){L.cur=done[done.length-1].id;if(typeof render==='function')render();if(typeof buildStrip==='function')buildStrip();if(typeof syncUI==='function')syncUI();if(typeof commit==='function')commit();if(window.rabyHist){try{const H=RABY_HIST.list();if(H[H.length-1])H[H.length-1].label='放大照片';rabyHist.refresh();}catch(e){}}}
    return done;}
  reg('photo.enlarge','放大照片：Lanczos 插值＋細銳利化，存成新照片（不是 AI 超級解析度）','ids（不給＝目前這張）, scale（1.1-4，預設 2）, sharpen（0-100，預設 30）, max（最多幾像素，預設 6000 萬）',a=>enlarge(a.ids||(L.sel&&L.sel.size>1?[...L.sel]:null),a));
  async function ui(){if(!L.photos.length)return toast('請先加照片');const r=await rabyChoose('放大照片（存成新的一張，原照片不動）',[['2','2 倍（印大張、裁很多時）'],['1.5','1.5 倍'],['3','3 倍'],['4','4 倍（只適合小照片）']],{check:['放大後稍微銳利一點',true]});if(!r||!r.value)return;
    try{const d=await enlarge(L.sel&&L.sel.size>1?[...L.sel]:null,{scale:+r.value,sharpen:r.checked?30:0});toast('完成：'+d.map(q=>q.w+'×'+q.h+(q.capped?'（太大，只放到 '+q.scale+' 倍）':'')).join('、')+'。是插值放大，不會長出原本沒有的細節');}catch(e){toast(e.message);}}
  const ref=document.getElementById('bFocus')||document.getElementById('bPano')||document.getElementById('bHdr');if(ref){const b=el('button','','放大照片');b.id='bEnlarge';b.title='把照片放大 1.5-4 倍存成新的一張（印大尺寸、裁切太多時用；是插值放大，不是 AI 生成細節）';b.onclick=ui;ref.after(b);}
  window.lrEnlarge={enlarge};
})();

/* v403 畫一條線拉正（像相片軟體裁切裡的「角度尺」）：上方「拉正」那列的「畫線」或裁切模式（R）裡按住 Ctrl 拖曳，沿著地平線、建築邊畫一條線，
   放開就照那條線轉正（離水平近＝轉成水平，離垂直近＝轉成垂直）。改的是 s.str（拉正 ±15°），一步復原。 */
(function(){
  const NS='http://www.w3.org/2000/svg',ov=document.createElementNS(NS,'svg');ov.id='strOv';ov.style.cssText='position:fixed;display:none;z-index:45;cursor:crosshair;touch-action:none';
  const ln=document.createElementNS(NS,'line'),ln2=document.createElementNS(NS,'line'),tx=document.createElementNS(NS,'text');
  ln2.setAttribute('stroke','rgba(0,0,0,.55)');ln2.setAttribute('stroke-width','3.5');ln.setAttribute('stroke','#ffd400');ln.setAttribute('stroke-width','1.6');ln.setAttribute('stroke-dasharray','6 4');
  tx.setAttribute('fill','#ffd400');tx.setAttribute('font-size','13');tx.setAttribute('paint-order','stroke');tx.setAttribute('stroke','#000');tx.setAttribute('stroke-width','3');
  const tip=document.createElement('div');tip.style.cssText='position:fixed;display:none;z-index:46;background:rgba(0,0,0,.75);color:#fff;font-size:12px;padding:4px 10px;border-radius:10px;pointer-events:none;white-space:nowrap';
  tip.textContent='沿著應該是水平或垂直的線（地平線、牆邊、柱子）拖一條線；Esc 取消';ov.append(ln2,ln,tx);document.body.append(ov,tip);
  let mode=false,drag=null;
  const area=()=>{if(L.cropMode){const o=$('#cropOv');if(o&&o.style.display!=='none')return o.getBoundingClientRect();}const v=$('#view');return v?v.getBoundingClientRect():null;};
  function show(r){ov.style.display='block';Object.assign(ov.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});ov.setAttribute('width',r.width);ov.setAttribute('height',r.height);
    tip.style.display='block';tip.style.left=(r.left+r.width/2)+'px';tip.style.top=(r.top+8)+'px';tip.style.transform='translateX(-50%)';}
  function hide(){ov.style.display='none';tip.style.display='none';[ln,ln2].forEach(e=>{e.setAttribute('x1',0);e.setAttribute('x2',0);e.setAttribute('y1',0);e.setAttribute('y2',0);});tx.textContent='';}
  /* 線在畫面上的角度（度，y 往下）→ 要再轉幾度：離最近的水平／垂直差多少 */
  function devOf(dx,dy){const a=Math.atan2(dy,dx)*180/Math.PI;let d=a-Math.round(a/90)*90;return{dev:d,axis:Math.abs(Math.round(a/90))%2?'v':'h'};}
  function apply(x1,y1,x2,y2,W,H){const p=cur();if(!p)throw new Error('先選一張照片');const dx=(x2-x1)*W,dy=(y2-y1)*H;if(Math.hypot(dx,dy)<8)throw new Error('線太短了，拖長一點');
    const {dev,axis}=devOf(dx,dy),old=p.s.str||0;let v=old-dev;const clipped=Math.abs(v)>15;v=Math.max(-15,Math.min(15,v));v=Math.round(v*10)/10;
    p.s.str=v;geoKey='';commit();render();syncUI();return{straighten:v,before:old,lineAngle:Math.round(dev*100)/100,axis,clipped};}
  function msg(r){toast(Math.abs(r.lineAngle)<.05?'這條線已經是'+(r.axis==='h'?'水平':'垂直')+'的了':('已照那條線轉成'+(r.axis==='h'?'水平':'垂直')+'：拉正 '+(r.straighten>0?'+':'')+r.straighten+'°'+(r.clipped?'（拉正最多 ±15°，還差一點）':'')));}
  function start(){const p=cur();if(!p)return toast('先加入照片');if(window.lrGuided&&lrGuided.state)lrGuided.stop(true);if(L.pick&&window.stopPick)try{stopPick();}catch(_){}const r=area();if(!r||!r.width)return;mode=true;show(r);const b=$('#bStrLine');if(b)b.classList.add('pri');}
  function stop(){mode=false;drag=null;hide();const b=$('#bStrLine');if(b)b.classList.remove('pri');}
  function setLine(a,b,r){for(const e of [ln,ln2]){e.setAttribute('x1',a[0]);e.setAttribute('y1',a[1]);e.setAttribute('x2',b[0]);e.setAttribute('y2',b[1]);}
    const {dev}=devOf(b[0]-a[0],b[1]-a[1]);tx.setAttribute('x',b[0]+8);tx.setAttribute('y',b[1]-8);tx.textContent=(dev>0?'+':'')+dev.toFixed(1)+'°';}
  function begin(e,r,temp){drag={r,a:[e.clientX-r.left,e.clientY-r.top],temp};if(temp)show(r);setLine(drag.a,drag.a,r);ov.setPointerCapture&&ov.setPointerCapture(e.pointerId);}
  ov.addEventListener('pointerdown',e=>{if(e.button||!mode)return;e.preventDefault();e.stopPropagation();begin(e,ov.getBoundingClientRect(),false);});
  /* 裁切模式：按住 Ctrl 拖曳＝角度尺（不用先按按鈕）*/
  addEventListener('pointerdown',e=>{if(e.button||mode||!L.cropMode||!(e.ctrlKey||e.metaKey))return;const r=area();if(!r||e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)return;
    e.preventDefault();e.stopImmediatePropagation();begin(e,r,true);},true);
  addEventListener('pointermove',e=>{if(!drag)return;e.preventDefault();setLine(drag.a,[e.clientX-drag.r.left,e.clientY-drag.r.top],drag.r);},true);
  addEventListener('pointerup',e=>{if(!drag)return;const d=drag,b=[e.clientX-d.r.left,e.clientY-d.r.top];drag=null;const W=d.r.width,H=d.r.height;
    try{const r=apply(d.a[0]/W,d.a[1]/H,b[0]/W,b[1]/H,W,H);msg(r);stop();}catch(er){toast(er.message);if(d.temp)hide();else setLine([0,0],[0,0],d.r);}},true);
  addEventListener('keydown',e=>{if(mode&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();stop();}},true);
  const lab=[...document.querySelectorAll('#panel label,.srow label,label')].find(x=>x.textContent==='拉正');const row=lab&&lab.parentElement;
  if(row){const b=el('button','','畫線');b.id='bStrLine';b.title='沿著地平線或牆邊在照片上畫一條線，照那條線轉正（裁切模式裡按住 Ctrl 拖曳也可以）';b.style.marginLeft='4px';b.onclick=()=>mode?stop():start();row.append(b);}
  reg('crop.straightenLine','照一條線拉正：給畫面上的兩點（照片畫面的 0-1），這條線會被轉成水平或垂直（看它比較接近哪個）','x1, y1, x2, y2（目前畫面上照片範圍的 0-1）',a=>{const r=area();if(!r||!r.width)throw new Error('先選一張照片');
    const v=[a.x1,a.y1,a.x2,a.y2].map(Number);if(v.some(x=>!isFinite(x)))throw new Error('x1、y1、x2、y2 要是數字');return apply(v[0],v[1],v[2],v[3],r.width,r.height);});
  reg('crop.straightenTool','打開或關掉「畫線拉正」','on',a=>{const on=a&&a.on!=null?!!a.on:!mode;on?start():stop();return{on:mode};});
  window.lrStraightenLine={apply,start,stop,devOf};
})();

/* v409 重複的照片（像相片管理軟體匯入時「不要匯入可能重複的照片」＋找重複）：
   加入照片時，檔名、大小、修改時間都一樣的（同一張卡讀兩次）自動略過（可以關，localStorage raby_lr_dupskip）；
   「找重複照片」：完全一樣的檔案＋畫面幾乎一樣的（另存過、縮小過、轉檔過的：9×8 差異雜湊差 3 以內、比例差 2% 以內），
   每組留解析度最大的（一樣大就留星等高、先加的），其他的可以選出來、移除或收成堆疊。複本（虛擬複本）不算重複。 */
(function(){
  const keyOf=f=>f?[f.name,f.size,f.lastModified].join('|'):'';
  let skip=localStorage.getItem('raby_lr_dupskip')!=='0';
  const _af=addFiles;addFiles=async function(files){if(!skip||!files)return _af.apply(this,arguments);const have=new Set(L.photos.filter(p=>!p.vc&&p.file).map(p=>keyOf(p.file)));const keep=[],seen=new Set();let n=0;
    for(const f of Array.from(files)){const k=keyOf(f);if(f&&f.name&&(have.has(k)||seen.has(k))){n++;continue;}seen.add(k);keep.push(f);}
    if(n)setTimeout(()=>toast('已略過 '+n+' 張重複的照片（檔名、大小、時間都一樣）'),keep.length?1600:0);if(!keep.length)return;return _af.call(this,keep);};
  const HC=new WeakMap();
  function dhash(p){if(HC.has(p))return HC.get(p);const c=document.createElement('canvas');c.width=9;c.height=8;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(p.bm,0,0,9,8);const d=g.getImageData(0,0,9,8).data,bits=[];
    for(let y=0;y<8;y++)for(let x=0;x<8;x++){const i=(y*9+x)*4,j=i+4;bits.push((.299*d[i]+.587*d[i+1]+.114*d[i+2])>(.299*d[j]+.587*d[j+1]+.114*d[j+2])?1:0);}
    /* 再加平均顏色（黑白版和彩色版不要當成重複）*/let r=0,gg=0,b=0;for(let i=0;i<d.length;i+=4){r+=d[i];gg+=d[i+1];b+=d[i+2];}const n=d.length/4,h={bits,col:[r/n,gg/n,b/n]};HC.set(p,h);return h;}
  const ham=(a,b)=>{let s=0;for(let i=0;i<64;i++)s+=a[i]!==b[i];return s;};
  const rate=p=>{try{const m=JSON.parse(localStorage.getItem('raby-lr-rate')||'{}')[p.name+'|'+(p.file?p.file.size:0)];return m&&m.st||0;}catch(_){return 0;}};
  function find(o={}){const tol=o.tolerance==null?3:Math.max(0,Math.min(12,+o.tolerance)),sim=o.similar!==false;const ps=L.photos.filter(p=>!p.vc&&p.bm);if(ps.length<2)return{groups:[],extra:0};
    const par=ps.map((_,i)=>i),f=i=>par[i]===i?i:(par[i]=f(par[i])),U=(a,b)=>{a=f(a);b=f(b);if(a!==b)par[b]=a;},why=new Map();
    for(let i=0;i<ps.length;i++)for(let j=i+1;j<ps.length;j++){const a=ps[i],b=ps[j];if(a.file&&b.file&&keyOf(a.file)===keyOf(b.file)&&a.file.size){U(i,j);why.set(f(i),'same');continue;}
      if(!sim)continue;const ra=a.ow/a.oh,rb=b.ow/b.oh;if(Math.abs(ra-rb)/Math.max(ra,rb)>.02)continue;const ha=dhash(a),hb=dhash(b);if(ham(ha.bits,hb.bits)>tol)continue;
      if(Math.hypot(ha.col[0]-hb.col[0],ha.col[1]-hb.col[1],ha.col[2]-hb.col[2])>25)continue;U(i,j);}
    const G=new Map();ps.forEach((p,i)=>{const r=f(i);if(!G.has(r))G.set(r,[]);G.get(r).push(p);});const groups=[];let extra=0;
    for(const[,list]of G){if(list.length<2)continue;const sorted=list.slice().sort((a,b)=>(b.ow*b.oh)-(a.ow*a.oh)||rate(b)-rate(a)||L.photos.indexOf(a)-L.photos.indexOf(b));
      const same=list.every(p=>p.file&&keyOf(p.file)===keyOf(list[0].file));groups.push({keep:sorted[0].id,ids:sorted.map(p=>p.id),names:sorted.map(p=>p.name),sizes:sorted.map(p=>p.ow+'×'+p.oh),kind:same?'same':'similar'});extra+=list.length-1;}
    return{groups,extra};}
  let last=null;
  /* 移除的照片留著，Ctrl+Z 可以放回來（原本的復原只記調整，不記照片本身）*/
  const GRAVE=new Map();const _rs=restore;restore=function(i){const h=hist[i];if(h&&GRAVE.size){const ids=new Set(h.ids);const list=h.ids.map(id=>L.photos.find(p=>p.id===id)||GRAVE.get(id)).filter(Boolean);
      L.photos.forEach(p=>{if(!ids.has(p.id)&&!GRAVE.has(p.id))list.push(p);});L.photos.forEach(p=>{if(!ids.has(p.id)&&GRAVE.has(p.id)&&L.sel)L.sel.delete(p.id);});L.photos=list;geoKey='';}return _rs.apply(this,arguments);};
  function apply(how,res){if(!['select','remove','stack'].includes(how))throw new Error('how 要是 select、remove、stack');res=res||last||find();const extras=res.groups.flatMap(g=>g.ids.filter(id=>id!==g.keep));if(!res.groups.length)throw new Error('沒有找到重複的照片');
    if(how==='select'){L.sel=new Set(extras);if(extras.length)L.cur=extras[0];buildStrip();syncUI();render();return{selected:extras.length};}
    if(how==='remove'){const rm=new Set(extras);L.photos.forEach(p=>{if(rm.has(p.id))GRAVE.set(p.id,p);});L.photos=L.photos.filter(p=>!rm.has(p.id));if(L.sel)extras.forEach(id=>L.sel.delete(id));if(!L.photos.some(p=>p.id===L.cur))L.cur=L.photos[0]?L.photos[0].id:null;geoKey='';commit();buildStrip();syncUI();render();last=null;return{removed:extras.length};}
    if(how==='stack'){if(!window.lrStack)throw new Error('這個版本沒有堆疊功能');let n=0;for(const g of res.groups){try{CMDS['photo.stack'].run({ids:g.ids,cover:g.keep});n++;}catch(_){}}buildStrip();return{stacks:n};}
    throw new Error('how 要是 select、remove、stack');}
  function ui(){const res=last=find();let d=document.querySelector('dialog.dupDlg');if(!d){d=document.createElement('dialog');d.className='dupDlg';d.style.cssText='width:min(640px,94vw);max-height:86vh;overflow:auto';document.body.append(d);}
    const thumb=id=>{const p=L.photos.find(x=>x.id===id);return p?'<img src="'+p.thumb+'" style="height:54px;border-radius:4px;vertical-align:middle">':'';},esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    d.innerHTML='<h3 style="margin:0 0 6px">重複的照片</h3><label style="display:flex;gap:6px;align-items:center;font-size:12px;margin-bottom:8px"><input type="checkbox" class="dupSkip"'+(skip?' checked':'')+'>加入照片時略過重複的（檔名、大小、時間都一樣）</label>'+
      (res.groups.length?'<div style="font-size:13px;margin-bottom:6px">找到 '+res.groups.length+' 組、多出來 '+res.extra+' 張（綠框＝留下：解析度最大的）</div>'+res.groups.map(g=>'<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:6px 0;padding:6px;border:1px solid var(--line,#333);border-radius:8px"><span style="font-size:11px;width:64px;opacity:.7">'+(g.kind==='same'?'同一個檔':'幾乎一樣')+'</span>'+
        g.ids.map((id,i)=>'<span style="display:inline-flex;flex-direction:column;align-items:center;font-size:10px;padding:2px;border-radius:6px;border:2px solid '+(id===g.keep?'#40c057':'transparent')+'">'+thumb(id)+'<span>'+esc(g.names[i]).slice(0,18)+'</span><span style="opacity:.6">'+g.sizes[i]+'</span></span>').join('')+'</div>').join('')
        :'<div style="font-size:13px;opacity:.8">沒有找到重複的照片。</div>')+
      '<div style="font-size:11px;opacity:.6;margin-top:6px">「幾乎一樣」是比畫面縮小後的樣子：另存、縮小、轉檔過的同一張會找到；連拍的相似照片請用「智慧挑片」。</div>'+
      '<div style="display:flex;gap:6px;justify-content:flex-end;margin-top:10px;flex-wrap:wrap">'+(res.groups.length?'<button class="dS">選出多的</button><button class="dK">收成堆疊</button><button class="dR">移除多的</button>':'')+'<button class="dX pri">關閉</button></div>';
    d.querySelector('.dupSkip').onchange=e=>{skip=e.target.checked;localStorage.setItem('raby_lr_dupskip',skip?'1':'0');};
    const b=(c,f)=>{const x=d.querySelector(c);if(x)x.onclick=f;};b('.dX',()=>d.close());
    b('.dS',()=>{const r=apply('select',res);d.close();toast('已選出 '+r.selected+' 張多出來的照片');});
    b('.dK',()=>{const r=apply('stack',res);d.close();toast('已收成 '+r.stacks+' 疊（封面＝留下的那張）');});
    b('.dR',async()=>{if(!(await rabyConfirm('從底片條移除 '+res.extra+' 張多出來的照片？（不會刪電腦裡的檔案，可以 Ctrl+Z）')))return;const r=apply('remove',res);d.close();toast('已移除 '+r.removed+' 張');});
    if(!d.open)d.showModal();}
  window.lrDup={find,apply,ui,keyOf};
  reg('photo.findDuplicates','找重複的照片（同一個檔，或另存、縮小過的同一張）','similar（false＝只找同一個檔）, tolerance（相似門檻 0-12，預設 3）, show',a=>{a=a||{};const r=last=find(a);if(a.show)ui();return{nocommit:true,result:r};});
  reg('photo.duplicatesApply','處理找到的重複照片','how（select 選出多的、remove 移除多的、stack 收成堆疊）',a=>{const r=apply((a&&a.how)||'select');return a&&a.how==='remove'?{nocommit:true,result:r}:{nocommit:true,result:r};});
  reg('import.skipDuplicates','加入照片時略過重複的（檔名、大小、時間都一樣）','on',a=>{skip=!(a&&a.on===false);localStorage.setItem('raby_lr_dupskip',skip?'1':'0');return{on:skip};});
  const ref=document.getElementById('bCull')||document.getElementById('bSurvey');if(ref){const b=document.createElement('button');b.id='bDup';b.textContent='找重複照片';b.title='同一張卡讀兩次、另存過、縮小過的同一張照片';b.onclick=()=>{try{ui();}catch(e){toast(e.message);}};ref.after(b);}
})();
/* v426 精簡介面（跟 PS、AI、PR、PDF、AE 同一套，共用做法在 shared/compact.js；分類對照 RA 桌面上的照片軟體）：
   - 上方選單 lrMenus()：檔案、編輯、照片、調整、工具、檢視、視窗、AI。功能只有一份：id() 按原本有 id 的按鈕（搬進看不見的 #menuBox，事件不變），pb() 按右邊面板裡的按鈕，cmd() 跑指令，key() 送快捷鍵。
   - 最右邊一排圖示 #rail＝換右邊面板的內容（編輯、風格、裁切、修復、遮罩、快照）；按匯出＝換成匯出設定。每個段落屬於哪一頁寫在 LR_SEC。
   - 下面整條底片 #stripWrap，上面一列 #sBar：檢視方式、挑片（旗標、星等）、對照、篩選、排序、相簿。
   新功能：動作放進 lrMenus()；新的段落照舊用 h4 開頭，再到 LR_SEC 加一行（標題開頭、哪一頁、新標題、一開始要不要打開）；沒寫的會放在「編輯」最下面。不要往上面加文字按鈕。 */
var LR_SEC=[['描述檔','edit'],['光線','edit','亮度',1],['曲線','edit'],['色彩','edit','顏色',1],['顏色混合','edit'],['自選顏色','edit'],['分區上色','edit'],['質感','edit','效果'],['細節','edit'],['鏡頭校正','edit','光學'],['鏡頭模糊','edit'],
  ['風格','preset','',1],['LUT','preset','',1],['裁切與轉正','crop','裁切',1],['透視與變形','crop','',1],['去除雜物','heal','',1],['紅眼修正','heal','',1],['局部調整','mask','',1],['快照','snap','',1],['匯出設定','export','',1]];
function lrMenus(K,before,A){
  const X=i=>document.getElementById(i),err=e=>toast((e&&e.message)||String(e)),no=(ok,why)=>ok?{}:{on:false,why},n=()=>L.photos.length,T=()=>A.targets();
  const NP=()=>no(!!cur(),'先加入照片'),N2=()=>no(L.sel&&L.sel.size>1,'先在下面底片 Ctrl 點選 2 張以上'),NA=()=>no(n()>1,'要有 2 張以上照片'),NM=()=>no(cur()&&(cur().s.mk||[]).length,'還沒有遮罩');
  const id=(t,i,k,o)=>Object.assign({n:t,k,on:!!X(i),f:()=>X(i).click()},o||{});
  const cmd=(t,q,a,k,o)=>Object.assign({n:t,k,f:()=>{const r=act(q,typeof a==='function'?a():a||{});if(r&&r.catch)r.catch(()=>{});}},o||{});
  const press=(k,m,code)=>{m=m||'';if(document.activeElement&&document.activeElement!==document.body)document.activeElement.blur();document.body.dispatchEvent(new KeyboardEvent('keydown',{key:k,code:code||(/^[a-z]$/i.test(k)?'Key'+k.toUpperCase():k),ctrlKey:m.includes('c'),shiftKey:m.includes('s'),altKey:m.includes('a'),bubbles:true,cancelable:true}));};
  const key=(t,q,m,k,o,code)=>Object.assign({n:t,k,f:()=>press(q,m,code)},o||{});
  const pb=(t,m,q,k,o)=>Object.assign({n:t,k,f:()=>{if(m)A.mode(m,true);const b=A.find(q);b?b.click():toast('找不到「'+t+'」');}},NP(),o||{});
  const show=(t,m,s,o)=>Object.assign({n:t,ck:!s&&A.now()===m,f:()=>s?A.show(s):A.mode(m,true)},o||{});
  const sub=(t,o,s)=>Object.assign({n:t,sub:s},o||{}),p=cur(),r=p?A.rate(p):{f:0,st:0},lab=p&&window.lrMeta?lrMeta.get(p).c||'':'';
  const flag=(t,v,k)=>({...cmd(t,'photo.rate',{flag:v},k),ck:!!p&&r.f===v}),star=v=>({...cmd(v?'★'.repeat(v):'沒有星等','photo.rate',{stars:v},String(v)),ck:!!p&&r.st===v}),lb=(t,v,k)=>({...cmd(t,'photo.label',{color:v||'none'},k),ck:!!p&&lab===v});
  const prof=()=>{const b=document.querySelectorAll('.profBox>div:first-child>button');return[...b].map(q=>({n:q.textContent.trim()||q.title,ck:q.classList.contains('on'),f:()=>q.click()}));};
  const V=()=>window.__lrMode||'loupe',defs={
    檔案:()=>[id('加入照片…','bAdd','Ctrl+Shift+I'),id('加入時自動套風格…','lrImpPre'),'-',id('匯出這張','bExport','Ctrl+Shift+E',NP()),id(L.sel&&L.sel.size>1?'匯出選取的、全部…':'匯出全部','bExportAll','Ctrl+Alt+E',NP()),show('匯出設定','export'),pb('一次匯出好幾種大小…','export','#expPreMulti'),'-',sub('做成',NP(),[id('印樣…','bSheet'),id('沖印版面、證件照…','bPrintLay'),id('相片書…','bBook'),'-',id('網頁相簿（客戶挑片）…','bWebGal'),id('幻燈片影片…','bSlides')])],
    編輯:()=>[id('復原','bUndo','Ctrl+Z'),id('重做','bRedo','Ctrl+Shift+Z'),id('步驟記錄','bHist'),'-',id('複製調色','bCopy','Ctrl+Shift+C',NP()),id('貼上調色','bPaste','Ctrl+Shift+V',no(p&&L.clip,p?'還沒有複製調色':'先加入照片')),id('套用上一張','bPrev','Ctrl+Alt+V',NA()),'-',key('全選','a','c','Ctrl+A',NP()),{n:'取消選取',...N2(),f:()=>{L.sel=new Set();buildStrip();}},'-',{n:'從底片移除這張',...NP(),f:()=>{const x=document.querySelector(`#strip .th[data-id="${L.cur}"] .x`);if(x)x.click();}}],
    照片:()=>[sub('旗標',NP(),[flag('留用',1,'P'),flag('不要',-1,'X'),flag('取消旗標',0,'U')]),sub('星等',NP(),[5,4,3,2,1,0].map(star)),sub('顏色標籤',NP(),[lb('紅','red','6'),lb('黃','yellow','7'),lb('綠','green','8'),lb('藍','blue','9'),lb('紫','purple'),lb('沒有','')]),id('關鍵字…','lrKwB','',NP()),id('標題、版權、檔名…','lrInfoEd','Ctrl+Alt+Shift+I',NP()),'-',
      id('建立複本','bVirtual',"Ctrl+'",NP()),key('放進／拿出快速相簿','b','','B',NP()),id('加入相簿…','lrCollAdd','',NP()),sub('堆疊',NP(),[key('收成一疊','g','c','Ctrl+G',N2()),key('拆開','g','cs','Ctrl+Shift+G'),'-',id('更多堆疊選項…','lrStackBtn')]),'-',
      cmd('向右轉 90°','crop.set',{rotate:90},'',NP()),cmd('左右翻轉','crop.set',()=>({flip:!cur().s.flip}),'',NP()),'-',id('智慧挑片…','bCull','',NA()),id('找重複照片…','bDup','',NA()),sub('合併照片',N2(),[id('HDR（不同曝光）','bHdr'),id('全景','bPano'),id('景深合成（不同對焦）','bFocus')]),id('放大照片…','bEnlarge','',NP())],
    調整:()=>[id('自動','bAutoFix','Ctrl+U',NP()),{n:'黑白',ck:!!(p&&p.s.bw),...NP(),f:()=>$('#bw').click()},id('全部還原','bReset','Ctrl+Shift+R',NP()),'-',sub('描述檔',NP(),prof()),show('風格…','preset'),pb('把目前的存成風格…','preset','＋ 存目前',''),sub('Lightroom 預設集',{},[pb('讀入 .xmp…','preset','#bXmpIn','',{on:true}),pb('存成 .xmp…','preset','#bXmpOut')]),pb('載入 LUT…','preset','載入 .cube','',{on:true}),'-',
      id('套用到其他照片…','bSync','Ctrl+Shift+S',NA()),id('自動同步','bAutoSync','',Object.assign({ck:!!(window.lrAutoSync&&lrAutoSync.get())},NA())),id('每張各加減一點…','bQuickDev','',NP()),id('曝光調成跟這張一樣','bMatchExp','Ctrl+Alt+Shift+M',N2()),'-',pb('存成快照…','snap','＋ 存成快照')],
    工具:()=>[show('裁切','crop',null,{k:'R'}),{n:'拉正',...NP(),sub:[cmd('自動拉正','crop.autoStraighten'),pb('沿一條線拉正','crop','#bStrLine'),'-',cmd('自動垂直（建築）','develop.upright'),pb('畫參考線拉正','crop','參考線','Shift+T')]},id('構圖線…','bGuideOv','',NP()),'-',show('去除雜物','heal',null,{k:'Q'}),pb('紅眼修正','heal','#bRedEye'),'-',
      sub('加遮罩',NP(),[pb('漸層','mask','＋ 漸層','M'),pb('放射','mask','＋ 放射','Shift+M'),pb('筆刷','mask','＋ 筆刷','K'),'-',pb('主體','mask','＋ 主體'),pb('天空','mask','＋ 天空'),pb('顏色範圍','mask','＋ 顏色範圍')]),key('顯示遮罩範圍','o','','O',Object.assign({ck:!!L.mkShow},no(L.mkSel!=null,'先選一個遮罩'))),cmd('刪除全部遮罩','mask.delete',{all:true},'',NM()),'-',pb('白平衡吸管','edit','#bWb'),pb('在照片上拖曳改顏色','edit','在照片上拖曳'),pb('從照片挑一個顏色改','edit','#bPcPick')],
    檢視:()=>[{n:'單張',k:'E',ck:V()==='loupe',...NP(),f:()=>lrView('loupe')},{n:'格狀',k:'G',ck:V()==='grid',...NP(),f:()=>lrView('grid')},{n:'並排比較',k:'N',ck:V()==='survey',...N2(),f:()=>lrView('survey')},'-',key('放大看細節','z','','Z',NP()),id('調整前後對照','bBA','Y',NP()),{n:'只看原圖',ck:L.before,...NP(),f:()=>{L.before=!L.before;render();if(L.before)toast('目前是原圖，再按一次選單回到調整後');}},id('參考照片','bRef','Shift+R',NP()),'-',cmd('過曝、死黑警告','view.clipping',{},'J',NP()),id('印刷預覽','bProof','Shift+S',NP()),'-',{n:'顯示文字說明',ck:K.text.get(),f:()=>{K.text.set(!K.text.get());if(window.rabyTopFit)rabyTopFit();}},{n:'快捷鍵',k:'?',f:()=>rabyShowKeys()}],
    視窗:()=>[...rabyDock.items(),'-',...A.MODES.map(m=>show(m[1],m[0],null,{k:''})),show('匯出','export',null,{k:''}),'-',...['曲線','顏色混合','自選顏色','分區上色','效果','細節','光學','鏡頭模糊'].map(s=>show(s,'edit',s)),'-',id('步驟記錄','bHist'),{n:'右邊的面板',k:'Tab',ck:!document.body.classList.contains('noPanels'),f:()=>A.panels()},{n:'下面的底片',ck:!document.body.classList.contains('noStrip'),f:()=>A.strip()}],
    AI:()=>[{n:'打字叫 AI 調',k:'/',ck:$('#top').classList.contains('aiOn'),f:A.ai},id('連接 AI…','bAI')]};
  return K.bar(['檔案','編輯','照片','調整','工具','檢視','視窗','AI'].map(t=>[t,defs[t]]),{before});
}
(function(){const K=window.rabyCompact;if(!K)return;
  Object.assign(K.icons,{rEdit:'M4 6h7M14.500 6H16M4 14h2M9.500 14H16M12.700 4.200a1.800 1.800 0 100 3.600 1.800 1.800 0 000-3.600zM7.700 12.200a1.800 1.800 0 100 3.600 1.800 1.800 0 000-3.600zM4 10h12',rPre:'<circle cx="7.600" cy="8" r="4"/><circle cx="12.400" cy="8" r="4"/><circle cx="10" cy="12.300" r="4"/>',rCrop:'M6 3v11h11M3 6h11v11',rHeal:'<path d="M5.200 14.800a2.900 2.900 0 010-4.100l5.500-5.500a2.900 2.900 0 014.100 4.100l-5.500 5.500a2.900 2.900 0 01-4.100 0zM7.800 8.100l4.100 4.100"/><path d="M9 10h.01M10 11h.01M10 9h.01M11 10h.01" stroke-width="1.800"/>',rMask:'<circle cx="10" cy="10" r="6.500"/><path d="M10 6.500a3.500 3.500 0 010 7z" fill="currentColor"/>',rSnap:'M10 4a6 6 0 11-5.700 4.200M4 4.500v4h4M10 7v3.300l2.300 1.400',
    vOne:'M3.500 4.500h13v11h-13z',vGrid:'M3.500 3.500h5.500v5.500H3.500zM11 3.500h5.500v5.500H11zM3.500 11h5.500v5.500H3.500zM11 11h5.500v5.500H11z',vCmp:'M3 5h6v10H3zM11 5h6v10h-6z',flag:'M5.500 17V3.500M5.500 4h9l-2.300 3.300L14.500 10.500h-9',flagX:'M5.500 5.500l9 9M14.500 5.500l-9 9',ba:'<path d="M3.500 4.500h13v11h-13zM10 3v14"/><path d="M10 5h6v10h-6z" fill="currentColor" stroke="none" opacity=".55"/>',funnel:'M3.500 4.500h13L11.700 10.500v5l-3.400-1.700v-3.300z',copy:'M7 7h9v9H7zM13 7V4H4v9h3',paste:'M6 5H4.500v11.500h11V5H14M7.500 3.500h5v3h-5zM10 9v5M8 12l2 2 2-2',sort:'M6 4v12M6 16l-2.500-2.500M6 16l2.500-2.500M11 5h6M11 9h4.500M11 13h3',drop:'M12.800 3.800a2.100 2.100 0 013 0 2.100 2.100 0 010 3l-1.600 1.600.7.700-1.400 1.400-4.700-4.700L10.200 4.400l.7.700zM10 7.500l-5.500 5.500-.8 3.300 3.300-.8 5.500-5.500'});
  const X=i=>document.getElementById(i),G=(t,c,x)=>{const b=el(t,c||'',x);if(t==='button')b.type='button';return b;},top=$('#top'),app=$('#app'),stage=$('#stage'),P=$('#panel'),SW=$('#stripWrap'),side=$('#side');
  const box=G('div');box.id='menuBox';document.body.append(box);const base=t=>(t||'').split('（')[0].trim();
  const byT=(root,t)=>[...root.querySelectorAll('button')].find(b=>b.textContent.trim().startsWith(t));{const a=byT(document,'前後對照'),b=byT(document,'建立複本'),c=byT(SW,'關鍵字');if(a)a.id='bBA';if(b)b.id='bVirtual';if(c)c.id='lrKwB';}
  /* ---- 右邊面板：攤平成一段一個 div.lrS，再分到各頁 ---- */
  const lab=r=>{const q=r.querySelector(':scope>label');return q?q.textContent.trim():'';};
  const secs=[];{let s=null;[...P.children].forEach(k=>{if(k.tagName==='H4'){s=G('div','lrS');s.append(k);secs.push(s);}else if(k.firstElementChild&&k.firstElementChild.tagName==='H4'){k.classList.add('lrS');secs.push(k);s=null;}else if(s)s.append(k);else{const d=G('div','lrS');d.append(G('h4','','其他'),k);secs.push(d);}});}
  const S=t=>secs.find(e=>e.firstElementChild&&(e.firstElementChild._full||e.firstElementChild.textContent).startsWith(t))||null,row=(s,n)=>s&&[...s.querySelectorAll('.srow')].find(r=>lab(r).startsWith(n));
  const add=(t,els)=>{const d=G('div','lrS');d.append(G('h4','',t),...els.filter(Boolean));secs.push(d);return d;};
  let folds={};try{folds=JSON.parse(localStorage.getItem('raby_lr_folds')||'{}');}catch(e){}
  function fold(k,title,els){els=els.filter(Boolean);if(!els.length)return;const b=G('button','cmpAdvB'),set=v=>{els.forEach(e=>e.classList.toggle('fHide',!v));b.textContent=(v?'▾ ':'▸ ')+title;b.dataset.open=v?'1':'';};b.dataset.fold=k;els[0].before(b);b.after(...els);b.onclick=()=>{const v=!b.dataset.open;folds[k]=v;try{localStorage.setItem('raby_lr_folds',JSON.stringify(folds));}catch(e){}set(v);};set(!!folds[k]);}
  /* 標題太長的縮短，完整說明放進滑過提示 */
  const SHORT={'暗角範圍（中點）':'範圍','暗角邊緣柔和':'柔和','暗角形狀（圓↔方）':'形狀','暗角保留亮部':'留亮部','顆粒大小':'顆粒大小','顆粒粗糙':'顆粒粗糙','銳利半徑（20＝1 像素）':'半徑','銳利細節（低＝少光暈、高＝細紋理）':'細節','只銳利邊緣':'只銳利邊','減少雜訊':'雜訊','減少顏色雜訊':'顏色雜訊','變形（桶狀／枕狀）':'變形','紫邊綠邊（色差）':'色差','去紫邊（亮暗交界）':'去紫邊','去綠邊（亮暗交界）':'去綠邊','垂直透視（往上拍變梯形）':'垂直','水平透視':'水平','轉動（±10°）':'轉動','長寬比（拉寬／拉高）':'長寬比','左右位移':'左右','上下位移':'上下','清楚的地方':'清楚處'};
  secs.forEach(s=>s.querySelectorAll('.srow>label:first-child').forEach(l=>{const t=l.textContent.trim(),v=SHORT[t];if(v){l._long=t;l.textContent=v;if(v!==t){if(!l.title)l.title=t.replace(/（/,'：').replace(/）$/,'');}}}));
  {const g=S('光線'),c=g&&g.querySelector('.curve');if(c){const d=add('曲線',[c]);c.querySelector('.cvLab').remove();const v=d.querySelector('.pcvBox');if(v){v.querySelector('.cvLab').remove();fold('pcv','分區調（亮部、暗部）',[v]);}}
    const m=S('質感'),x=S('暗角與顆粒');if(m&&x){m.append(...[...x.children].slice(1));secs.splice(secs.indexOf(x),1);x.remove();fold('vig','暗角、顆粒細項',[...m.querySelectorAll('.srow')].slice(6));}
    const d=S('細節');if(d)fold('shp','銳利細項',['半徑','細節','只銳利邊'].map(n=>row(d,n)));
    const o=S('鏡頭校正');if(o)add('透視與變形',[...o.querySelectorAll('.srow')].slice(4));
    const w=S('色彩'),wb=w&&w.querySelector('#bWb');if(w&&wb){const r=G('div','srow');wb.style.cssText='';wb.title='白平衡吸管：點照片上本來應該是白色或灰色的地方';wb.textContent='';K.icon(wb,'drop');wb.title='白平衡吸管：點照片上本來應該是白色或灰色的地方';wb.setAttribute('aria-label','白平衡吸管');r.append(G('label','','白平衡'),G('span','grow'),wb);w.firstElementChild.after(r);box.append(w.querySelector('#bw').closest('.srow'));
      [['色溫','#3f6fd0,#8a8a8a,#d8b13c'],['色調','#4c9a4c,#8a8a8a,#b455b4'],['鮮豔度','#777,#7a8f6a,#c0504a'],['飽和度','#777,#6a8fb0,#5fa85f,#d0a03c,#d0504a']].forEach(([t,c])=>{const q=row(w,t);if(q){q.classList.add('mix');q.style.setProperty('--trk','linear-gradient(90deg,'+c+')');}});}
    const z=S('分區上色'),cd=z&&z.querySelector('.calBox');if(cd){const s=[...cd.querySelectorAll('.srow')],k=G('div');k.append(...s);cd.replaceWith(k);fold('cal','原色校正',[k]);}
    const cr=S('裁切與轉正');if(cr){fold('cpos','用數字調位置',['放大','左右','上下'].map(n=>row(cr,n)));}
    const ex=S('匯出設定');if(ex){const q=G('div','lrExpB'),a=G('button','pri','匯出這張'),b=G('button','','匯出全部');a.id='xOne';b.id='xAll';a.onclick=()=>X('bExport').click();b.onclick=()=>X('bExportAll').click();q.append(a,b);ex.append(q);}
    const sn=S('快照');if(sn)sn.querySelectorAll('button').forEach(b=>b.style.width='100%');}
  const known=s=>{const n=base(s.firstElementChild.textContent);return LR_SEC.findIndex(q=>n.startsWith(q[0]));};
  secs.map((s,i)=>[known(s),i,s]).sort((a,b)=>(a[0]<0?10.5:a[0])-(b[0]<0?10.5:b[0])||a[1]-b[1]).forEach(([k,,s])=>{const q=LR_SEC[k];s.dataset.m=q?q[1]:'edit';s.style.cssText='';if(q&&q[2])s.firstElementChild.textContent=q[2];P.append(s);});
  secs.forEach(s=>{const n=base(s.firstElementChild.textContent);s.dataset.n=n;const h=s.querySelectorAll('p.hint');h.forEach(q=>{if(q.parentNode!==s)s.append(q);});});
  const openN=LR_SEC.filter(q=>q[3]).map(q=>(q[2]?'=':'')+(q[2]||q[0]));K.sections(P,{key:'raby_lr_secs',kind:()=>'lr',main:()=>openN,more:[]});secs.forEach((s,i)=>s.style.order='');
  /* 面板最上面：這一頁的名稱和最常用的動作 */
  const MODES=[['edit','編輯','rEdit','調亮度、顏色、質感'],['preset','風格','rPre','一鍵套風格、LUT'],['snap','快照','rSnap','存下不同版本，隨時回來'],['crop','裁切','rCrop','裁切、拉正、透視（R）'],['heal','修復','rHeal','去除雜物、紅眼（Q）'],['mask','遮罩','rMask','只調照片的一塊（M、K）']];
  const head=G('div');head.id='pHead';const hN=G('b'),mk=(t,tip,f)=>{const b=G('button','hB',t);b.title=tip;b.onclick=f;return b;};
  const hA=mk('自動','自動（Ctrl+U）：把亮度、對比、顏色調到順眼',()=>X('bAutoFix').click()),hBW=mk('黑白','轉成黑白',()=>{if(!cur())return toast('請先加入照片');X('bw').click();setTimeout(sync,0);}),hR=mk('還原','全部還原（Ctrl+Shift+R）：這張的調色全部歸零',()=>X('bReset').click()),hX=mk('完成','回到編輯',()=>setMode('edit'));
  [hA,hBW,hR].forEach(b=>b.dataset.m='edit');hA.id='hAuto';hBW.id='hBW';hR.id='hReset';hX.id='hDone';head.append(hN,G('span','grow'),hA,hBW,hR,hX);P.before(head);
  const rail=G('div');rail.id='rail';MODES.forEach(([m,n,ic,tip])=>{const b=G('button');b.dataset.m=m;b.title=n+'：'+tip;b.setAttribute('aria-label',n);b.innerHTML=K.svg(ic,21);b.append(G('span','',n));b.onclick=()=>setMode(mode===m?'edit':m);if(m==='crop')rail.append(G('i'));rail.append(b);});side.after(rail);
  let mode='edit',busy=0;const healB=()=>P.querySelector('.hlBox>button'),redB=()=>X('bRedEye'),lit=b=>!!(b&&b.classList.contains('pri'));
  function paint(){P.dataset.m=mode;rail.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.m===mode));const q=MODES.find(x=>x[0]===mode);hN.textContent=q?q[1]:'匯出';head.querySelectorAll('.hB').forEach(b=>b.style.display=(b.dataset.m||'x')===mode||(b===hX&&mode!=='edit')?'':'none');X('bGoExp').classList.toggle('on',mode==='export');sync();}
  function setMode(m,keep){if(document.body.classList.contains('noPanels'))A.panels(false);if(m===mode){if(!keep)paint();return;}const was=mode;mode=m;busy++;
    try{if(was==='crop'&&L.cropMode)lrCrop(false);if(was==='crop'&&X('bStrLine')&&X('bStrLine').classList.contains('on'))X('bStrLine').click();if(was==='heal'){if(L.heal.on)healB().click();if(lit(redB()))redB().click();}
      if(was==='mask'){if(L.mkNew)document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));L.mkSel=null;L.mkShow=false;__lr.buildMk();render();}if(L.pick&&was==='edit')stopPick();
      if(cur()&&!keep){if(m==='crop'&&!L.cropMode)lrCrop(true);if(m==='heal'&&!L.heal.on)healB().click();}
      else if(cur()&&m==='crop'&&!L.cropMode&&keep===true)lrCrop(true);}finally{busy--;}
    P.scrollTop=0;paint();}
  const watch=(b,f)=>{if(b)new MutationObserver(f).observe(b,{attributes:true,attributeFilter:['class']});};
  watch(X('bCropOn'),()=>{if(busy)return;if(L.cropMode&&mode!=='crop')setMode('crop',1);else if(!L.cropMode&&mode==='crop')setMode('edit');});
  const hw=()=>{if(busy)return;const on=L.heal.on||lit(redB());if(on&&mode!=='heal')setMode('heal',1);else if(!on&&mode==='heal'&&hw.was)setMode('edit');hw.was=on;};watch(healB(),hw);watch(redB(),hw);
  new MutationObserver(()=>{if(!busy&&mode!=='mask'&&mode!=='export'&&(L.mkNew||L.mkSel!=null))setMode('mask',1);}).observe(X('mkBox'),{childList:true});
  const A={MODES,now:()=>mode,mode:setMode,sec:S,targets:()=>L.sel&&L.sel.size>1?L.photos.filter(p=>L.sel.has(p.id)):L.photos.filter(p=>p.id===L.cur),
    rate:p=>p.rt||{f:0,st:0},find:q=>q[0]==='#'?X(q.slice(1)):[...P.querySelectorAll('button')].find(b=>b.textContent.trim().startsWith(q))||null,
    show:t=>{const s=S(t)||secs.find(e=>e.dataset.n.startsWith(t));if(!s)return;setMode(s.dataset.m,1);const h=s.querySelector('.cmpH');if(h&&h._open)h._open(true);s.scrollIntoView({block:'nearest'});const a=P.getBoundingClientRect(),r=s.getBoundingClientRect();if(r.bottom>a.bottom)P.scrollTop+=Math.min(r.bottom-a.bottom+8,r.top-a.top-6);},
    panels:v=>{document.body.classList.toggle('noPanels',v);after();},strip:v=>{document.body.classList.toggle('noStrip',v);after();},
    ai:()=>{const on=top.classList.toggle('aiOn');if(on)$('#aiCmd').focus();if(window.rabyTopFit)rabyTopFit();}};
  const after=()=>{dispatchEvent(new Event('resize'));render();};
  /* ---- 上方 ---- */
  const go=G('button','pri','匯出');go.id='bGoExp';go.title='匯出：大小、格式、浮水印，匯出這張或全部';go.onclick=()=>setMode(mode==='export'?'edit':'export');
  const mb=lrMenus(K,$('#bUndo'),A),g=G('span','grow');g.style.alignSelf='stretch';mb.buttons[mb.buttons.length-1].after(g);K.icon($('#bUndo'),'undo');K.icon($('#bRedo'),'redo');
  const ad=G('button','','加入照片');ad.id='bGoAdd';ad.title='加入照片（Ctrl+Shift+I）：也可以直接把照片拖進來';ad.onclick=()=>X('bAdd').click();
  g.after($('#aiCmd'),$('#aiCmdGo'),$('#bUndo'),$('#bRedo'),ad,go);$('#aiCmdGo').childNodes[0].textContent='執行';$('#aiCmd').placeholder='例如：日系清新一點，膚色不要太黃';['bUndo','bRedo','bGoAdd','bGoExp'].forEach(i=>X(i).dataset.keep='1');top.querySelectorAll('.sep').forEach(s=>s.remove());
  const MB=['bAdd','bExport','bExportAll','bBefore','bAutoFix','bReset','bCopy','bPaste','bPrev','bSync','bAI','bBA','bVirtual','bHist','bGrid','bSurvey','bCull','bDup','bQuickDev','bSheet','bPrintLay','bBook','bWebGal','bProof','bSlides','bHdr','bPano','bFocus','bEnlarge','bAutoSync','bMatchExp','bRef'],stow=()=>MB.forEach(i=>{const e=X(i);if(e&&e.parentNode!==box)box.append(e);});stow();
  let tk=0;new MutationObserver(()=>{if(!tk&&MB.some(i=>{const e=X(i);return e&&e.parentNode===top;}))tk=setTimeout(()=>{tk=0;stow();},0);}).observe(top,{childList:true});
  /* ---- 底片上面那一列 ---- */
  const bar=G('div');bar.id='sBar';SW.prepend(bar);const ib=(t,ic,tip,f)=>{const b=G('button','',t);b.title=tip;K.icon(b,ic);b.title=tip;if(f)b.onclick=f;return b;},sp=()=>G('span','sep'),need=f=>()=>cur()?f():toast('請先加入照片');
  const v1=ib('單張','vOne','單張（E）',()=>lrView('loupe')),v2=ib('格狀','vGrid','格狀（G）：所有照片大縮圖，挑片用',()=>lrView('grid')),v3=ib('並排比較','vCmp','並排比較（N）：Ctrl 點選 2 張以上再按',()=>lrView('survey'));
  const f1=ib('留用','flag','留用（P）',need(()=>act('photo.rate',{flag:A.rate(cur()).f===1?0:1}))),f2=ib('不要','flagX','不要（X）',need(()=>act('photo.rate',{flag:A.rate(cur()).f===-1?0:-1}))),st=G('span');st.id='sStars';for(let i=1;i<=5;i++){const b=G('button','','★');b.title=i+' 顆星（'+i+'）：再按一次拿掉';b.dataset.s=i;b.onclick=need(()=>act('photo.rate',{stars:A.rate(cur()).st===i?0:i}));st.append(b);}
  const ba=ib('前後對照','ba','調整前後對照（Y）：拖中間的線',()=>X('bBA').click()),be=$('#bBefore');be.title='按住看原圖（\\）';
  const pop=(b,cls,els)=>{const p=K.mkPop(true);p.classList.add('sPop',cls);els.filter(Boolean).forEach(e=>{if(e.style)e.style.cssText=e.style.display==='none'?'display:none':'';p.append(e);});K.opener(b,p,'up');return p;},line=(t,...e)=>{const r=G('label','pr');r.append(G('span','',t),...e.filter(Boolean));return r;};
  const bF=ib('篩選','funnel','篩選照片：旗標、星等、顏色、關鍵字、相簿'),bS=ib('排序','sort','排序：拍攝時間、檔名、星等…');[bF,bS].forEach(b=>b.classList.add('icB'));bF.id='sFilt';bS.id='sSort';
  const fl=X('lrFilter'),fc=X('lrLab'),fk=X('lrKw'),so=X('lrSort'),sr=X('lrSortRev'),cs=X('lrColl'),cd=X('lrCollDel'),sm=X('lrSmart'),clr=G('button','','清掉篩選');clr.id='sClear';
  clr.onclick=()=>{if(fl.value!=='all'){fl.value='all';fl.onchange();}act('photo.find',{label:'',keyword:''});if(L.coll)act('collection.show',{name:''});if(L.smart)act('smartCollection.show',{name:''});K.closePop();sync();};
  pop(bF,'fil',[line('旗標、星等',fl),line('顏色標籤',fc),line('關鍵字、檔名',fk),line('相簿',cs),line('智慧型相簿',sm),cd,clr]);pop(bS,'srt',[line('排序',so),line('順序',sr)]);
  sr.title='反過來排';['lrCollRow','lrMetaRow'].forEach(i=>{const e=X(i);if(e)box.append(e);});
  const nm=$('#info');const cp=ib('複製調色','copy','複製調色（Ctrl+Shift+C）',()=>X('bCopy').click()),pa=ib('貼上調色','paste','貼上調色（Ctrl+Shift+V）',()=>X('bPaste').click()),zm=G('button','','100%');zm.id='sZoom';zm.title='放大看細節（Z）：再按一次回到整張';zm.onclick=need(()=>lrZoom());
  bar.append(v1,v2,v3,sp(),bF,bS,sp(),f1,f2,st,sp(),cp,pa,G('span','grow'),$('#count'),nm,G('span','grow'),zm,ba);
  function sync(){const p=cur(),r=p?A.rate(p):{f:0,st:0},m=window.__lrMode||'loupe',n=L.sel?L.sel.size:0;v1.classList.toggle('on',m==='loupe');v2.classList.toggle('on',m==='grid');v3.classList.toggle('on',m==='survey');v3.classList.toggle('dim',n<2);f1.classList.toggle('on',r.f===1);f2.classList.toggle('on',r.f===-1);st.querySelectorAll('button').forEach(b=>b.classList.toggle('on',+b.dataset.s<=r.st));
    hBW.classList.toggle('on',!!(p&&p.s.bw));[hA,hBW,hR].forEach(b=>b.disabled=!p);const f=!!(fl.value!=='all'||L.lab||L.kw||L.coll||L.smart);bF.classList.toggle('on',f);clr.disabled=!f;
    const a=X('xOne'),b=X('xAll');if(a){a.disabled=!p;b.disabled=!L.photos.length;b.textContent=n>1?'選取的 '+n+' 張／全部…':'匯出全部'+(L.photos.length?'（'+(window.lrVisible?lrVisible().length:L.photos.length)+' 張）':'');}
    const h=S('描述檔');if(h&&h.querySelector('.cmpH')){let v=h.querySelector('.cmpH .cv');if(!v){v=G('span','cv');const i=h.querySelector('.cmpH .inf');i?i.before(v):h.querySelector('.cmpH').append(v);}const o=h.querySelector('.profBox button.on');v.textContent=p&&o?(o.textContent||'').trim():'';}
    const e=document.querySelector('.exifBox');if(e)e.style.display=/^沒有/.test(e.textContent.trim())||!e.textContent.trim()?'none':'';}
  new MutationObserver(()=>{const z=!!$('#view').style.transform;zm.classList.toggle('on',z);zm.textContent=z?'符合':'100%';}).observe($('#view'),{attributes:true,attributeFilter:['style']});
  const _vw=window.lrView;window.lrView=v=>{const r=_vw(v);setTimeout(sync,0);return r;};
  let lastC=null;const _bs=buildStrip;buildStrip=function(){const s=$('#strip'),x0=s.scrollLeft,r=_bs.apply(this,arguments);s.scrollLeft=x0;const d=s.querySelector('.th.on');if(d&&lastC!==L.cur){const a=s.getBoundingClientRect(),q=d.getBoundingClientRect();if(q.left<a.left+8)s.scrollLeft+=q.left-a.left-40;else if(q.right>a.right-8)s.scrollLeft+=q.right-a.right+40;}lastC=L.cur;sync();return r;};
  const _su=syncUI;syncUI=function(){const r=_su.apply(this,arguments);sync();return r;};
  $('#strip').addEventListener('wheel',e=>{if(e.ctrlKey||Math.abs(e.deltaX)>Math.abs(e.deltaY)||innerWidth<=820)return;e.preventDefault();e.currentTarget.scrollLeft+=e.deltaY;},{passive:false});
  new MutationObserver(sync).observe(document.querySelector('.exifBox')||nm,{childList:true,subtree:true,characterData:true});
  /* 點數字直接打（跟滑桿同一個值） */
  P.addEventListener('click',e=>{const v=e.target.closest('.srow>.val');if(!v||v.querySelector('input')||!cur())return;const i=v.parentNode.querySelector('input[type=range]');if(!i||i.disabled)return;const q=G('input','valIn');q.type='text';q.inputMode='decimal';q.value=i.value;v.textContent='';v.append(q);q.focus();q.select();let done=false;
    const end=ok=>{if(done)return;done=true;const n=parseFloat(q.value);q.remove();v.textContent=i.value;if(ok&&isFinite(n)&&n!==+i.value){i.value=n;i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}));}};q.onkeydown=k=>{k.stopPropagation();if(k.key==='Enter')end(true);else if(k.key==='Escape')end(false);};q.onblur=()=>end(true);});
  /* ---- 快捷鍵 ---- */
  window.RABY_BTNKEYS=(window.RABY_BTNKEYS||[]).filter(k=>!(k[0]==='#aiCmdGo'||k[0]==='#bReset'&&k[1]==='Shift+R'));
  addEventListener('keydown',e=>{const ae=document.activeElement;if(ae&&(ae.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)&&!/^(range|checkbox|color)$/.test(ae.type))||document.querySelector('dialog[open]')||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;const eat=()=>{e.preventDefault();e.stopImmediatePropagation();};
    if(e.key==='Tab'){eat();A.panels();}else if(rabyKey(e)==='/'){eat();if(!top.classList.contains('aiOn'))A.ai();else $('#aiCmd').focus();}},true);
  $('#aiCmd').addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();top.classList.remove('aiOn');$('#aiCmd').blur();}});
  {const q=window.RABY_KEYS||[],i=q.findIndex(k=>k[0]==='/');if(i>=0)q[i]=['/','打字叫 AI 調'];const j=q.findIndex(k=>/^Ctrl\+Shift\+R/.test(k[0]));if(j>=0)q[j]=['Ctrl+Shift+R','還原這張（如果瀏覽器跳出重新整理，改按右邊的「還原」）'];q.push(['Tab','藏起／打開右邊的面板']);}
  document.body.classList.add('cmpUI');paint();buildStrip();if(window.rabyTopFit)rabyTopFit();dispatchEvent(new Event('resize'));window.lrCompact=A;
})();

/* v448 面板浮動、拉大小、存工作區（shared/dock.js） */
if(window.rabyDock)rabyDock.init({tool:'lr',flex:0,col:1,panels:[['props','#side','調整',{h:640}]],cls:[['body','noPanels'],['body','noStrip']],toast,reg});

/* v639 補上 Lightroom 常用快捷鍵：Ctrl+] ／ Ctrl+[ 照片往右／往左轉 90 度、F 全螢幕 */
addEventListener('keydown',e=>{const ae=document.activeElement;if(ae&&(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox'||ae.isContentEditable))return;if(document.querySelector('dialog[open]'))return;
  const k=rabyKey(e),mod=e.ctrlKey||e.metaKey;
  if(mod&&!e.altKey&&!e.shiftKey&&(k===']'||k==='['||e.code==='BracketRight'||e.code==='BracketLeft')){e.preventDefault();e.stopImmediatePropagation();const cw=k===']'||e.code==='BracketRight';try{window.raby.run('crop.set',{rotate:cw?90:-90});toast(cw?'往右轉 90 度':'往左轉 90 度');}catch(er){toast(er.message);}return;}
  if(!mod&&!e.altKey&&!e.shiftKey&&k==='f'){e.preventDefault();e.stopImmediatePropagation();try{if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen();}catch(er){toast('這個瀏覽器不能全螢幕');}}},true);
if(window.RABY_KEYS)RABY_KEYS.push(['Ctrl+] ／ Ctrl+[','照片往右／往左轉 90 度（跟 Lightroom 一樣）'],['F','全螢幕（再按一次回來）']);
/* v640：L 關燈（跟 Lightroom 一樣）：按一次周圍變暗、再按全黑只留照片、第三次回來 */
(function(){let lv=0;const st=document.createElement('style');st.textContent='body.lrDim1 #stage,body.lrDim2 #stage{position:relative;z-index:50;outline:9999px solid rgba(0,0,0,.72)}body.lrDim2 #stage{outline-color:#000;background:#000}';document.head.append(st);
  addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.repeat)return;const ae=document.activeElement;if(ae&&(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox'||ae.isContentEditable))return;if(document.querySelector('dialog[open]')||rabyKey(e)!=='l')return;
    e.preventDefault();e.stopImmediatePropagation();lv=(lv+1)%3;document.body.classList.toggle('lrDim1',lv===1);document.body.classList.toggle('lrDim2',lv===2);toast(['開燈','關燈：周圍變暗（再按 L 全黑）','全黑只看照片（再按 L 開燈）'][lv]);},true);
  if(window.RABY_KEYS)RABY_KEYS.push(['L','關燈：周圍變暗 → 全黑 → 回來（跟 Lightroom 一樣）']);})();
