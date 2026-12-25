/* v602 摺頁、包裝盒刀模（window.aiFold，ai.html 載入）
   build(種類,參數) 回傳 {ps, creases, holes, w, h, ox, oy, sides}，單位公釐：
   - ps：一片一片的板子 {n 名稱, q 頂點 [[x,y,圓角]], par 接在哪一片, hg 摺線兩端, ang 摺幾度, st 開始到結束（0-1，先摺誰）}。
     印刷面朝外，ang 正的＝往背面摺；180 度的留 2～4 度，立體看才不會兩片疊在同一個平面閃爍。
   - 刀模線＝每片的邊扣掉摺線和 creases；兩片共用、又不是摺線的邊只割一刀。
   文件裡記在 S.doc.dl=[{b 畫板 id, k 種類, p 參數, face}]；線是一般路徑（o.dl＝畫板 id），用 aiSpot 的刀模線、壓線兩版。
   板子名稱、出血帶只畫在畫面上，匯出不會有。立體是 WebGL，把畫板現在的畫面當貼圖。 */
window.aiFold=(function(){
  const E=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e;},r2=v=>Math.round(v*100)/100;
  const F=(k,n,v,lo,hi,tip)=>({k,n,v,lo,hi,tip});
  /* ---------- 一片一片的板子 ---------- */
  const MAP={t:(x,y,u,v)=>[x+u,y-v],b:(x,y,u,v)=>[x+u,y+v],l:(x,y,u,v)=>[x-v,y+u],r:(x,y,u,v)=>[x+v,y+u]};
  /* 從一條邊長出去的一片：side 往哪邊、(x,y) 這條邊的起點、len 邊長、dep 深度；a/b＝外側兩端縮進去、g＝摺線兩端縮進去、r 圓角 */
  function flap(n,par,side,x,y,len,dep,o){o=o||{};const g=o.g||0,a=o.a||0,b=o.b!=null?o.b:a,m=MAP[side],r=Math.min(o.r||0,dep*.95,(len-2*g-a-b)/2),P=(u,v,q)=>[...m(x,y,u,v),q||0];
    return{n,par,q:[P(g,0),P(len-g,0),P(len-g-b,dep,r),P(g+a,dep,r)],hg:[m(x,y,g,0),m(x,y,len-g,0)],ang:o.ang!=null?o.ang:90,st:o.st||[0,1],mute:o.mute,turn:o.turn};}
  const rect=(n,x,y,w,h,o)=>({n,q:[[x,y,0],[x+w,y,0],[x+w,y+h,0],[x,y+h,0]],...(o||{})});
  const circ=(x,y,r)=>({c:[x,y],r});
  const need=(c,m)=>{if(!c)throw new Error(m);};

  const T={
    half:{n:'對摺',g:'摺頁',tip:'一張紙摺一半，四面',yaw:-35,f:[F('W','攤開寬',297,40,1200),F('H','攤開高',210,40,1000)],mk:p=>{const a=p.W/2;return{leaf:1,ps:[rect('封面',a,0,a,p.H),flap('封底',0,'l',a,0,p.H,a,{ang:176})],back:['內頁右','內頁左']};}},
    tri:{n:'三折（包摺）',g:'摺頁',tip:'最常見的三折 DM，包在裡面那頁會自動短一點',yaw:-35,f:[F('W','攤開寬',297,60,1200),F('H','攤開高',210,40,1000),F('s','內摺短',2,0,10,'包在裡面的那一頁要短一點，不然會頂到、翹起來')],
      mk:p=>{const a=Math.round((p.W+p.s)/3*2)/2,c=r2(p.W-2*a);need(c>10,'寬度太小，摺不成三折');return{leaf:1,ps:[rect('封面',c+a,0,a,p.H),flap('封底',0,'l',c+a,0,p.H,a,{ang:175,st:[.5,1]}),flap('包進去的那頁',1,'l',c,0,p.H,c,{ang:177,st:[0,.5]})],back:['內頁右','內頁中','內頁左']};}},
    zig:{n:'風琴折（Z 折）',g:'摺頁',tip:'像扇子一樣來回摺，每一頁一樣寬',yaw:25,f:[F('W','攤開寬',297,60,2400),F('H','攤開高',210,40,1000),F('n','幾頁',3,3,8,'一面摺成幾頁')],
      mk:p=>{const n=Math.round(p.n),a=p.W/n,ps=[rect('封面',0,0,a,p.H)];for(let i=1;i<n;i++)ps.push(flap(i===n-1&&n%2===0?'封底':'第 '+(i+1)+' 頁',i-1,'r',a*i,0,p.H,a,{ang:i%2?176:-176}));return{leaf:1,ps,back:ps.map((_,i)=>i===n-1&&n%2?'封底':'背面 '+(n-i))};}},
    gate:{n:'關門折',g:'摺頁',tip:'左右兩扇門往中間關起來，適合發表會、開幕',yaw:180,f:[F('W','攤開寬',420,80,1600),F('H','攤開高',297,40,1000)],
      mk:p=>{const c=p.W/2+1,d=(p.W-c)/2;return{leaf:1,ps:[rect('封底',d,0,c,p.H),flap('封面右半',0,'l',d,0,p.H,d,{ang:178}),flap('封面左半',0,'r',d+c,0,p.H,d,{ang:178})],back:['內頁中','內頁右門','內頁左門']};}},
    tuck:{n:'插蓋盒',g:'盒子',tip:'保養品、藥盒最常用，上下都是插進去的蓋子',yaw:-32,f:[F('L','寬',60,15,600,'正面的寬'),F('W','深',40,12,400),F('H','高',120,15,900),F('t','紙厚',.5,.2,3,'350g 卡紙大約 0.5'),F('g','糊邊',15,8,30)],
      o:{k:'bot',n:'盒底',v:'rev',L:[['rev','上下反向插（最省紙）'],['str','上下同向插（正面沒有切口）'],['glue','黏底（比較重的東西）']]},
      mk:p=>{const{L,W,H,t,g}=p,X=[g,g+L,g+L+W,g+2*L+W],c=2*t,lid=W-t,tk=Math.max(8,Math.min(18,W*.4)),du=Math.min(W*.75,L/2-1),ps=[rect('正面',X[2],0,L,H)];
        const w1=[0,.45],dd=[.45,.6],in1=[.4,.7],in2=[.65,1];
        ps.push(flap('左側',0,'l',X[2],0,H,W,{st:w1}),flap('背面',1,'l',X[1],0,H,L,{st:w1}),flap('糊邊',2,'l',X[0],0,H,g,{ang:92,a:Math.min(8,g*.6),st:[0,.3],mute:1}),flap('右側',0,'r',X[3],0,H,W-t,{st:w1}));
        const dust=(par,s,x,y,len)=>flap('防塵片',par,s,x,y,len,du,{a:Math.min(6,W*.12),g:t,r:5,ang:92,st:dd,mute:1}),cap=(par,s,x,y,nm)=>{ps.push(flap(nm,par,s,x,y,L,lid,{g:t,st:in2,turn:s==='t'}));const i=ps.length-1,yy=s==='t'?y-lid:y+lid;ps.push(flap('插舌',i,s,x+t,yy,L-2*t,tk,{r:tk*.8,ang:90,st:in1,mute:1}));};
        ps.push(dust(1,'t',X[1],0,W),dust(4,'t',X[3],0,W-t));cap(2,'t',X[0],0,'上蓋');
        ps.push(dust(1,'b',X[1],H,W),dust(4,'b',X[3],H,W-t));
        if(p.bot==='glue')ps.push(flap('底（內）',2,'b',X[0],H,L,W*.8,{a:2,g:t,ang:91,st:[.6,.8],mute:1}),flap('底（外）',0,'b',X[2],H,L,W-c,{a:1,g:t,st:in2,mute:1}));else cap(p.bot==='str'?2:0,'b',p.bot==='str'?X[0]:X[2],H,'下蓋');
        return{ps};}},
    mail:{n:'飛機盒',g:'盒子',tip:'電商寄件、禮盒，不用膠水就能組起來',yaw:-28,pit:26,f:[F('L','寬',220,60,700),F('W','深',160,50,600),F('H','高',60,20,250),F('t','紙厚',1.5,.4,7,'E 浪紙板約 1.5，B 浪約 3')],
      mk:p=>{const{L,W,H,t}=p,s=2*t+.5,ear=Math.min(H*.95,W/2-4),ps=[rect('盒底',0,0,L,W)],holes=[];need(W>H*.8,'深度要比高度大一點，左右的耳朵才放得下');
        const w=[0,.35],e=[.02,.3];
        ps.push(flap('前面',0,'b',0,W,L,H,{st:w,turn:1}),flap('後面',0,'t',0,0,L,H,{st:w}));
        for(const[i,s1]of[[1,'b'],[2,'t']]){const y=s1==='b'?W:-H;ps.push(flap('耳朵',i,'l',0,y,H-t,ear,{ang:90.5,a:3,g:t/2,r:4,st:e,mute:1}),flap('耳朵',i,'r',L,y,H-t,ear,{ang:90.5,a:3,g:t/2,r:4,st:e,mute:1}));}
        for(const[sd,x]of[['l',0],['r',L]]){const d=sd==='l'?-1:1;ps.push(flap(sd==='l'?'右側':'左側',0,sd,x,0,W,H,{g:t/2,st:[.3,.5]}));let i=ps.length-1;ps.push(flap('摺邊',i,sd,x+d*H,0,W,s,{g:t/2,st:[.45,.65],mute:1}));i++;ps.push(flap('內側',i,sd,x+d*(H+s),0,W,H-t,{g:t,st:[.45,.65],mute:1}));i++;
          const tl=Math.min(30,W/5);for(const v of[W*.25,W*.75]){ps.push(flap('卡榫',i,sd,x+d*(H+s+H-t),v-tl/2,tl,t+1,{ang:0,a:1,mute:1}));const cx=x-d*s,h=t+.6;holes.push({q:[[cx-h/2,v-tl/2-.5],[cx+h/2,v-tl/2-.5],[cx+h/2,v+tl/2+.5],[cx-h/2,v+tl/2+.5]]});}}
        ps.push(flap('上蓋',2,'t',0,-H,L,W-t,{g:t/2,st:[.7,1],turn:1}));const i=ps.length-1;ps.push(flap('蓋子插舌',i,'t',0,-H-W+t,L,H-2*t,{g:s+t,a:2,r:8,st:[.6,.8],mute:1}));
        return{ps,holes};}},
    tray:{n:'天地盒',g:'盒子',tip:'上蓋、下盒分開的禮盒，兩張一起畫好',yaw:-28,pit:26,f:[F('L','寬',150,30,600),F('W','深',100,30,500),F('H','下盒高',40,10,250),F('H2','上蓋高',30,10,250),F('t','紙厚',.6,.2,4),F('g','糊邊',15,8,30)],two:['下盒','上蓋'],
      mk:(p,face)=>{const e=face?2*p.t+1:0,L=p.L+e,W=p.W+e,H=face?p.H2:p.H,g=Math.min(p.g,H*.9),nm=face?'上蓋':'盒底',ps=[rect(nm,0,0,L,W)];ps.push(flap('前面',0,'b',0,W,L,H,{st:[.4,1],turn:!face}),flap('後面',0,'t',0,0,L,H,{st:[.4,1],turn:!!face}),flap(face?'左側':'右側',0,'l',0,0,W,H,{st:[.4,1]}),flap(face?'右側':'左側',0,'r',L,0,W,H,{st:[.4,1]}));
        for(const[i,x]of[[3,0],[4,L]]){const sd=i===3?-1:1,x0=i===3?-H:L;ps.push(flap('糊邊',i,'t',x0,0,H,g,{ang:92,a:sd<0?2:Math.min(6,H/4),b:sd<0?Math.min(6,H/4):2,g:.4,st:[.1,.4],mute:1}),flap('糊邊',i,'b',x0,W,H,g,{ang:92,a:sd<0?2:Math.min(6,H/4),b:sd<0?Math.min(6,H/4):2,g:.4,st:[.1,.4],mute:1}));}
        return{ps};}},
    bag:{n:'手提袋',g:'盒子',tip:'紙袋，提繩的洞也開好了',yaw:-28,f:[F('L','寬',220,80,700),F('W','側寬',90,30,300),F('H','高',280,80,800),F('m','袋口內摺',40,20,80,'袋口往裡面摺，提繩的地方比較牢'),F('g','糊邊',20,10,30)],
      mk:p=>{const{L,W,H,m,g}=p,X=[g,g+L,g+L+W,g+2*L+W,g+2*L+2*W-.5],B=Math.min(W/2+20,L*.8),ps=[rect('正面',X[0],0,L,H)],cr=[],holes=[],w=[0,.45];
        ps.push(flap('糊邊',0,'l',X[0],0,H,g,{ang:92,a:Math.min(8,g*.5),st:[0,.3],mute:1}),flap('右側',0,'r',X[1],0,H,W,{st:w}),flap('背面',2,'r',X[2],0,H,L,{st:w}),flap('左側',3,'r',X[3],0,H,W-.5,{st:w}));
        const at=[[0,X[0],L],[2,X[1],W],[3,X[2],L],[4,X[3],W-.5]];for(const[i,x,l]of at)ps.push(flap('內摺',i,'t',x,0,l,m,{ang:178,st:[.45,.65],g:0,mute:1}));
        for(const[i,x,l]of at)ps.push(flap('袋底',i,'b',x,H,l,B,{ang:l===L?90:92,st:l===L?[.8,1]:[.65,.85],mute:1}));
        for(const x of X.slice(1,4))cr.push([[x,-m],[x,0]],[[x,H],[x,H+B]]);
        for(const[x,l]of[[X[1],W],[X[3],W-.5]]){const c=x+l/2,h=l/2;cr.push([[c,-m],[c,H+B]],[[x,H],[c,H-h]],[[x+l,H],[c,H-h]]);const k=Math.min(B,h);cr.push([[x,H],[x+k,H+k]],[[x+l,H],[x+l-k,H+k]]);}
        const sp=Math.max(40,L*.38)/2,hy=Math.min(20,m/2);for(const x of[X[0]+L/2,X[2]+L/2])for(const d of[-sp,sp])holes.push(circ(x+d,hy,3),circ(x+d,-hy,3));
        return{ps,creases:cr,holes};}},
    folder:{n:'資料夾',g:'盒子',tip:'A4 資料夾，左右都有口袋',yaw:-55,f:[F('W','寬',220,100,400),F('H','高',310,100,500),F('K','口袋高',75,30,200),F('sp','書背',0,0,15,'放比較多紙就給 3～5')],
      mk:p=>{const{W,H,K,sp}=p,ps=[rect('封面',W+sp,0,W,H)],op=[.55,1],pk=[.25,.55];let b=1;if(sp>0){ps.push(flap('書背',0,'l',W+sp,0,H,sp,{ang:65,st:op}));ps.push(flap('封底',1,'l',W,0,H,W,{ang:65,st:op}));b=2;}else ps.push(flap('封底',0,'l',W,0,H,W,{ang:130,st:op}));
        ps.push(flap('左口袋',0,'b',W+sp,H,W,K,{ang:178,a:3,b:0,r:0,st:pk,mute:0,turn:1}));const i=ps.length-1;ps.push(flap('右口袋',b,'b',0,H,W,K,{ang:178,a:0,b:3,st:pk,turn:1}));
        ps.push(flap('糊邊',i,'r',2*W+sp,H,K,15,{ang:178,a:6,g:1,st:[0,.25],mute:1}),flap('糊邊',i+1,'l',0,H,K,15,{ang:178,a:6,g:1,st:[0,.25],mute:1}));return{ps};}},
    tent:{n:'三角立牌',g:'盒子',tip:'桌上立牌、桌曆架，兩面都看得到',yaw:-30,pit:12,f:[F('L','寬',150,40,500),F('H','高',100,30,400),F('D','底寬',60,20,300),F('g','糊邊',15,8,30)],
      mk:p=>{const{L,H,D,g}=p;need(D<H*1.9,'底太寬，立不起來，把底寬改小');const ap=2*Math.asin(D/2/H)*180/Math.PI,ba=(180-ap)/2;return{ps:[rect('正面',0,0,L,H),flap('背面',0,'t',0,0,L,H,{ang:180-ap,turn:1}),flap('底',0,'b',0,H,L,D,{ang:180-ba,mute:0}),flap('糊邊',2,'b',0,H+D,L,g,{a:6,ang:180-ba+1.5,st:[0,.5],mute:1})]};}}
  };
  const KINDS=Object.keys(T);
  function params(k,a){const t=T[k];if(!t)throw new Error('沒有這種：'+k+'。可以用：'+KINDS.map(x=>x+' '+T[x].n).join('、'));const p={};for(const f of t.f){const v=a&&a[f.k]!=null&&a[f.k]!==''?+a[f.k]:f.v;if(!isFinite(v))throw new Error('「'+f.n+'」要填數字');if(v<f.lo||v>f.hi)throw new Error(`「${f.n}」要在 ${f.lo}～${f.hi} 之間`);p[f.k]=v;}if(t.o)p[t.o.k]=a&&t.o.L.some(x=>x[0]===a[t.o.k])?a[t.o.k]:t.o.v;return p;}
  /* ---------- 線 ---------- */
  const CK=.5523;
  /* 頂點加圓角 → 一段一段：直線 [p,q]、曲線 [p,c1,c2,q] */
  function segs(q){const n=q.length,out=[],cut=q.map((p,i)=>{if(!p[2])return null;const a=q[(i+n-1)%n],b=q[(i+1)%n],la=Math.hypot(a[0]-p[0],a[1]-p[1]),lb=Math.hypot(b[0]-p[0],b[1]-p[1]),r=Math.min(p[2],la*.98,lb*.98);const A=[p[0]+(a[0]-p[0])/la*r,p[1]+(a[1]-p[1])/la*r],B=[p[0]+(b[0]-p[0])/lb*r,p[1]+(b[1]-p[1])/lb*r];return{A,B,p};});
    for(let i=0;i<n;i++){const j=(i+1)%n,c=cut[i],d=cut[j];if(c)out.push([c.A,[c.A[0]+(c.p[0]-c.A[0])*CK,c.A[1]+(c.p[1]-c.A[1])*CK],[c.B[0]+(c.p[0]-c.B[0])*CK,c.B[1]+(c.p[1]-c.B[1])*CK],c.B]);const a=c?c.B:q[i].slice(0,2),b=d?d.A:q[j].slice(0,2);if(Math.hypot(a[0]-b[0],a[1]-b[1])>1e-4)out.push([a,b]);}return out;}
  const bz=(s,t)=>{const u=1-t;return[0,1].map(i=>u*u*u*s[0][i]+3*u*u*t*s[1][i]+3*u*t*t*s[2][i]+t*t*t*s[3][i]);};
  const poly=q=>segs(q).flatMap(s=>s.length===2?[s[0]]:[0,.2,.4,.6,.8].map(t=>bz(s,t)));
  /* 線段 s 扣掉同一條直線上的 c */
  function minus(L,c){const dx=c[1][0]-c[0][0],dy=c[1][1]-c[0][1],l=Math.hypot(dx,dy);if(l<1e-6)return L;const ux=dx/l,uy=dy/l,out=[];for(const s of L){const d=p=>Math.abs((p[0]-c[0][0])*uy-(p[1]-c[0][1])*ux);if(d(s[0])>.01||d(s[1])>.01){out.push(s);continue;}const T1=p=>(p[0]-c[0][0])*ux+(p[1]-c[0][1])*uy,a=T1(s[0]),b=T1(s[1]),lo=Math.max(0,Math.min(a,b)),hi=Math.min(l,Math.max(a,b));if(hi-lo<.01){out.push(s);continue;}
      const at=t=>[s[0][0]+(s[1][0]-s[0][0])*(t-a)/(b-a),s[0][1]+(s[1][1]-s[0][1])*(t-a)/(b-a)],[f,g]=a<b?[lo,hi]:[hi,lo];if(Math.abs(f-a)>.01)out.push([s[0],at(f)]);if(Math.abs(b-g)>.01)out.push([at(g),s[1]]);}return out;}
  /* 頭尾相接的接成一條 */
  function chain(L){L=L.slice();const near=(a,b)=>Math.abs(a[0]-b[0])<.02&&Math.abs(a[1]-b[1])<.02,rev=s=>s.slice().reverse(),out=[];while(L.length){const c=[L.shift()];for(let go=true;go;){go=false;for(let i=0;i<L.length;i++){const s=L[i],e=c.at(-1).at(-1),h=c[0][0];if(near(s[0],e))c.push(s);else if(near(s.at(-1),e))c.push(rev(s));else if(near(s.at(-1),h))c.unshift(s);else if(near(s[0],h))c.unshift(rev(s));else continue;L.splice(i,1);go=true;break;}if(c.length>2&&near(c[0][0],c.at(-1).at(-1)))break;}out.push({s:c,closed:c.length>2&&near(c[0][0],c.at(-1).at(-1))});}return out;}
  function build(k,a,face){const p=params(k,a),r=T[k].mk(p,face||0),ps=r.ps.map(x=>({...x})),sub=[...ps.filter(x=>x.hg&&x.ang).map(x=>x.hg),...(r.creases||[])];
    let L=[],C=[];const cur=[];for(const x of ps)for(const s of segs(x.q)){if(s.length>2){cur.push(s);continue;}let one=[s];for(const c of sub)one=minus(one,c);for(const x2 of ps)if(x2.hg&&!x2.ang)one=minus(one,x2.hg);for(const c of L)one=minus(one,c);L.push(...one);}
    for(const s of sub){let one=[s];for(const c of C)one=minus(one,c);C.push(...one);}
    let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const x of ps)for(const q of x.q){x0=Math.min(x0,q[0]);x1=Math.max(x1,q[0]);y0=Math.min(y0,q[1]);y1=Math.max(y1,q[1]);}
    const m=r.leaf?0:10,w=r2(x1-x0+2*m),h=r2(y1-y0+2*m),ox=m-x0,oy=m-y0,mv=q=>[q[0]+ox,q[1]+oy];
    for(const x of ps){x.q=x.q.map(q=>[q[0]+ox,q[1]+oy,q[2]]);if(x.hg)x.hg=x.hg.map(mv);}
    const cuts=chain([...L,...cur].map(s=>s.map(mv))),creases=C.map(s=>s.map(mv));
    const holes=(r.holes||[]).map(o=>o.c?{c:mv(o.c),r:o.r}:{q:o.q.map(mv)});
    return{k,p,leaf:!!r.leaf,ps,cuts,creases,holes,back:r.back||null,w,h,fw:r2(x1-x0),fh:r2(y1-y0),m};}
  const sidesOf=k=>T[k].two||(T[k].g==='摺頁'?['外面','裡面']:[T[k].n]);
  /* 要多大的紙才放得下 */
  const SHEET=[['A4',297,210],['A3',420,297],['A2',594,420],['A1',841,594],['A0',1189,841]];
  const sheet=(w,h)=>{const a=Math.max(w,h),b=Math.min(w,h),s=SHEET.find(x=>a<=x[1]+.5&&b<=x[2]+.5);return s?s[0]:'比 A0 大';};
  /* 裡面那一面左右相反 */
  const flipX=(d,on)=>on?q=>[d.w-q[0],q[1]]:q=>q;

  /* ---------- 放進文件 ---------- */
  const subs=(c,f)=>{const N=c.s.map((s,i)=>{const pv=c.s[i-1]||(c.closed?c.s.at(-1):null),a=f(s[0]),o=s.length>2?f(s[1]):a,q=pv&&pv.length>2?f(pv[2]):a;return{x:a[0],y:a[1],ix:q[0],iy:q[1],ox:o[0],oy:o[1]};});if(!c.closed){const l=c.s.at(-1),e=f(l.at(-1)),q=l.length>2?f(l[2]):e;N.push({x:e[0],y:e[1],ix:q[0],iy:q[1],ox:e[0],oy:e[1]});}return{closed:c.closed,nodes:N};};
  const line=(a,b)=>({closed:false,nodes:[a,b].map(q=>({x:q[0],y:q[1],ix:q[0],iy:q[1],ox:q[0],oy:q[1]}))});
  const holeSub=(h,f)=>{if(h.q)return{closed:true,nodes:h.q.map(q=>{const a=f(q);return{x:a[0],y:a[1],ix:a[0],iy:a[1],ox:a[0],oy:a[1]};})};const[x,y]=h.c,r=h.r,k=r*CK;return{closed:true,nodes:[[x+r,y,0,-k,0,k],[x,y+r,k,0,-k,0],[x-r,y,0,k,0,-k],[x,y-r,-k,0,k,0]].map(q=>{const a=f([q[0],q[1]]),i=f([q[0]+q[2],q[1]+q[3]]),o=f([q[0]+q[4],q[1]+q[5]]);return{x:a[0],y:a[1],ix:i[0],iy:i[1],ox:o[0],oy:o[1]};})};};
  const boardOf=id=>boardsAll().find(b=>b.id===id),recs=()=>(S.doc.dl||[]).filter(r=>boardOf(r.b)&&T[r.k]),recOf=id=>recs().find(r=>r.b===(id!=null?id:curBoard().id));
  function layerFor(nm){let l=S.doc.layers.find(x=>x.name===nm);if(!l){const c=S.curL;l=addLayer(nm);S.curL=S.doc.layers.some(x=>x.id===c)?c:S.doc.layers[0].id;}l.lock=true;return l.id;}
  /* 畫一個畫板的線（先拿掉舊的） */
  function draw(rec){normLayers();const d=build(rec.k,rec.p,T[rec.k].two?rec.face:0),b=boardOf(rec.b),k=boardPpi(b)/25.4,fx=flipX(d,d.leaf&&rec.face===1),f=q=>{const v=fx(q);return[b.x+v[0]*k,b.y+v[1]*k];};
    S.objs=S.objs.filter(o=>o.dl!==rec.b);const L=layerFor(d.leaf?'摺線':'刀模'),keep=S.sel,put=(sb,spot,nm)=>{if(!sb.length)return;const o=newObj('path',{subs:sb,name:nm,L,dl:rec.b});S.objs.push(o);S.sel=[o.id];aiSpot.apply(aiSpot.add({name:spot}));o.name=nm;};
    if(!d.leaf)put([...d.cuts.map(c=>subs(c,f)),...d.holes.map(h=>holeSub(h,f))],'刀模線','刀模線');put(d.creases.map(c=>line(f(c[0]),f(c[1]))),'壓線',d.leaf?'摺線':'壓線');S.sel=keep.filter(byId);return d;}
  function make(k,a,o){o=o||{};const p=params(k,a),sd=sidesOf(k),n=o.one?1:sd.length,ds=sd.slice(0,n).map((_,i)=>build(k,p,T[k].two?i:0)),nm=T[k].n,fresh=!S.objs.length&&!recs().length,K=300/25.4,ids=[];
    const big=Math.max(...ds.map(d=>Math.max(d.w,d.h)))*K;need(big<=20000,'攤開超過 169 公分，畫板放不下，尺寸改小一點');
    if(fresh){S.noWelcome=true;S.curB=0;const d=ds[0];S.doc={...S.doc,w:Math.round(d.w*K),h:Math.round(d.h*K),unit:'mm',bg:'#ffffff',bgOn:true,ppi:300,name0:sd[0],boards:[],guides:[],fname:nm};delete S.doc.pf;S.sel=[];S.edit=S.node=S.pen=null;ids.push(0);}
    for(let i=ids.length;i<n;i++){const d=ds[i],q=curBoard(),b=addBoard({w:d.w*K,h:d.h*K,name:fresh?sd[i]:n>1?nm+' '+sd[i]:nm,...(i?{y:q.y,x:q.x+q.w+Math.round(15*K)}:{})});b.ppi=300;ids.push(b.id);}
    S.doc.dl=[...recs(),...ids.map((b,i)=>({b,k,p,face:i}))];S.doc.dlHide=false;for(const r of S.doc.dl)if(ids.includes(r.b))draw(r);
    if(ds[0].leaf&&fresh)S.doc.pf={shop:'自訂',item:nm,w:ds[0].w,h:ds[0].h,b:3,s:3,line:.25,ink:0};
    S.curB=ids[0];if(S.doc.layers.length>1){const u=S.doc.layers.find(l=>!l.lock);if(u)S.curL=u.id;else{const l=addLayer('設計');S.curL=l.id;}}else addLayer('設計');
    {/* 線永遠在最上面 */const a=S.doc.layers,t=a.filter(l=>/^(摺線|刀模)$/.test(l.name)&&l.lock);S.doc.layers=[...a.filter(l=>!t.includes(l)),...t];}
    S._lbl='做'+nm;return{boards:ids,flat:ds.map(d=>[d.fw,d.fh])};}
  /* 改尺寸：線重畫、畫板跟著變大小；已經畫好的圖不會自動跟著變 */
  function resize(id,a){const r=recOf(id);need(r,'這個畫板不是用刀模做的');const p=params(r.k,{...r.p,...a}),same=recs().filter(x=>x.k===r.k&&JSON.stringify(x.p)===JSON.stringify(r.p)).map(x=>x.b),out=[],old=build(r.k,r.p,0);
    S.doc.dl=S.doc.dl.map(x=>same.includes(x.b)?{...x,p}:x);for(const x of recs())if(same.includes(x.b)){const b=boardOf(x.b),d=build(x.k,p,T[x.k].two?x.face:0),k=boardPpi(b)/25.4;setBoard(x.b,{w:d.w*k,h:d.h*k});draw(x);out.push([d.fw,d.fh]);}
    /* 並排的另一面不要疊到 */const B=same.map(boardOf).sort((a,b)=>a.x-b.x);for(let i=1;i<B.length;i++){const q=boardOf(B[i-1].id),c=boardOf(B[i].id),k=boardPpi(c)/25.4,x=q.x+q.w+Math.round(15*k);if(c.id&&Math.abs(c.y-q.y)<5&&c.x!==x)moveBoard(c.id,x-c.x,0,true);}
    if(S.doc.pf&&old.leaf&&Math.abs(S.doc.pf.w-old.w)<.1){const d=build(r.k,p);S.doc.pf={...S.doc.pf,w:d.w,h:d.h};}
    S._lbl='改刀模尺寸';return out;}

  /* ---------- 畫面上的說明（匯出不會有） ---------- */
  const NSs='http://www.w3.org/2000/svg',dStr=(c,f)=>c.s.map((s,i)=>(i?'':'M'+f(s[0]).map(r2).join(' '))+(s.length>2?'C'+s.slice(1).map(q=>f(q).map(r2).join(' ')).join(' '):'L'+f(s[1]).map(r2).join(' '))).join('')+(c.closed?'Z':'');
  const mid=q=>{const P=poly(q);let A=0,X=0,Y=0;P.forEach((a,i)=>{const b=P[(i+1)%P.length],c=a[0]*b[1]-b[0]*a[1];A+=c;X+=(a[0]+b[0])*c;Y+=(a[1]+b[1])*c;});return[X/3/A,Y/3/A];};
  const _do=drawOverlay;drawOverlay=function(){_do.apply(this,arguments);const L=recs();if(!L.length||S.doc.dlHide)return;const u=1/S.zoom;for(const r of L){let d;try{d=build(r.k,r.p,T[r.k].two?r.face:0);}catch(e){continue;}const b=boardOf(r.b),k=boardPpi(b)/25.4,inn=d.leaf&&r.face===1,fx=flipX(d,inn),f=q=>{const v=fx(q);return[b.x+v[0]*k,b.y+v[1]*k];},g=document.createElementNS(NSs,'g');g.setAttribute('pointer-events','none');g.dataset.dl=r.b;
      if(!d.leaf)for(const c of d.cuts){if(!c.closed)continue;const p=document.createElementNS(NSs,'path');for(const[a,v]of Object.entries({d:dStr(c,f),fill:'none',stroke:'#ff4d4d','stroke-opacity':.13,'stroke-width':6*k,'stroke-linejoin':'round'}))p.setAttribute(a,v);g.append(p);}
      d.ps.forEach((x,i)=>{if(x.mute)return;const nm=inn&&d.back?d.back[i]:x.n,c=f(mid(x.q)),t=document.createElementNS(NSs,'text'),xs=x.q.map(q=>q[0]),w=(Math.max(...xs)-Math.min(...xs))*k;const fs=Math.min(13*u,w/(nm.length+1));if(fs<6*u)return;const top=Math.min(...x.q.map(q=>f(q)[1]));for(const[a,v]of Object.entries({x:c[0],y:x.turn?c[1]:Math.min(c[1],top+fs*1.9),'font-size':fs,'text-anchor':'middle','font-family':'sans-serif',fill:'#0b7fd6','paint-order':'stroke',stroke:'#fff','stroke-opacity':.85,'stroke-width':3*u}))t.setAttribute(a,v);if(x.turn)t.setAttribute('transform',`rotate(180 ${c[0]} ${c[1]})`);t.textContent=nm;g.append(t);});
      overlay.append(g);}};

  /* ---------- 立體 ---------- */
  const mul=(a,b)=>{const o=new Array(16).fill(0);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o;},ap=(m,p)=>[0,1,2].map(i=>m[i]*p[0]+m[4+i]*p[1]+m[8+i]*p[2]+m[12+i]);
  const I4=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],tr=(x,y,z)=>[1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1];
  function rotAx(p,u,a){const c=Math.cos(a),s=Math.sin(a),t=1-c,[x,y,z]=u;return mul(mul(tr(...p),[t*x*x+c,t*x*y+s*z,t*x*z-s*y,0,t*x*y-s*z,t*y*y+c,t*y*z+s*x,0,t*x*z+s*y,t*y*z-s*x,t*z*z+c,0,0,0,0,1]),tr(-p[0],-p[1],-p[2]));}
  /* 每一片的位置矩陣；座標 y 往上、印刷面朝 +z */
  function pose(d,t,root){const M=[];d.ps.forEach((x,i)=>{if(x.par==null||!x.hg){M[i]=root||I4;return;}const s=x.st,v=Math.max(0,Math.min(1,(t-s[0])/(s[1]-s[0]))),e=v*v*(3-2*v),a=[x.hg[0][0],-x.hg[0][1],0],b=[x.hg[1][0],-x.hg[1][1],0],l=Math.hypot(b[0]-a[0],b[1]-a[1]),u=[(b[0]-a[0])/l,(b[1]-a[1])/l,0],c=mid(x.q),n=[c[0]-a[0],-c[1]-a[1]],sg=u[0]*n[1]-u[1]*n[0]>0?-1:1;M[i]=mul(M[x.par],rotAx(a,u,sg*x.ang*e*Math.PI/180));});return M;}
  function tris(P){/* 切耳朵 */P=P.map((p,i)=>[p[0],-p[1],i]);let A=0;P.forEach((a,i)=>{const b=P[(i+1)%P.length];A+=a[0]*b[1]-b[0]*a[1];});let L=P.slice();if(A<0)L.reverse();const o=[],cr=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);let g=0;while(L.length>3&&g++<500){let ok=false;for(let i=0;i<L.length;i++){const a=L[(i+L.length-1)%L.length],b=L[i],c=L[(i+1)%L.length];if(cr(a,b,c)<=1e-9){if(Math.abs(cr(a,b,c))<1e-7){L.splice(i,1);ok=true;break;}continue;}if(L.some(q=>q!==a&&q!==b&&q!==c&&cr(a,b,q)>=0&&cr(b,c,q)>=0&&cr(c,a,q)>=0))continue;o.push(a[2],b[2],c[2]);L.splice(i,1);ok=true;break;}if(!ok)break;}if(L.length===3)o.push(L[0][2],L[1][2],L[2][2]);return o;}
  /* 畫板現在的樣子（拿掉刀模線、壓線） */
  async function shot(id,max){const b=boardOf(id),hid=S.objs.filter(o=>V(o)&&(o.dl!=null||aiSpot.only(o)));hid.forEach(o=>o.visible=false);let s;try{s=toSVG(b);}finally{hid.forEach(o=>o.visible=true);}
    const k=Math.min(1,max/Math.max(b.w,b.h)),c=document.createElement('canvas');c.width=Math.max(2,Math.round(b.w*k));c.height=Math.max(2,Math.round(b.h*k));const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);const u=URL.createObjectURL(new Blob([s.replace(/<svg /,`<svg preserveAspectRatio="none" `)],{type:'image/svg+xml'})),im=new Image();im.src=u;try{await im.decode();g.drawImage(im,0,0,c.width,c.height);}finally{URL.revokeObjectURL(u);}return c;}
  function scene(cv,parts,o){/* parts：[{d,tex,texB,root}] */const gl=cv.getContext('webgl',{antialias:true,alpha:true,preserveDrawingBuffer:true});if(!gl)return null;
    const sh=(t,s)=>{const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);return x;},pr=gl.createProgram();
    gl.attachShader(pr,sh(gl.VERTEX_SHADER,'attribute vec3 p;attribute vec3 n;attribute vec2 uv;uniform mat4 mv,pj;varying vec3 vn,vp;varying vec2 t;void main(){vec4 q=mv*vec4(p,1.);vn=mat3(mv)*n;vp=q.xyz;t=uv;gl_Position=pj*q;}'));
    gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,'precision highp float;varying vec3 vn,vp;varying vec2 t;uniform sampler2D A,B;uniform float hasB,shd;void main(){if(shd>.5){gl_FragColor=vec4(0.,0.,0.,.16);return;}vec3 n=normalize(vn);float f=dot(n,-normalize(vp));vec3 c;if(f>=0.)c=texture2D(A,t).rgb;else{n=-n;c=hasB>.5?texture2D(B,vec2(1.-t.x,t.y)).rgb:vec3(.96,.95,.93);}float l=.62+.42*max(0.,dot(n,normalize(vec3(-.45,.75,.7))));gl_FragColor=vec4(min(c*l,1.),1.);}'));gl.linkProgram(pr);gl.useProgram(pr);
    const U=n=>gl.getUniformLocation(pr,n),tex=c=>{const x=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,x);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,c);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);const an=gl.getExtension('EXT_texture_filter_anisotropic');if(an)gl.texParameteri(gl.TEXTURE_2D,an.TEXTURE_MAX_ANISOTROPY_EXT,8);return x;};
    for(const q of parts){q.P=q.d.ps.map(x=>poly(x.q));q.I=q.P.map(tris);q.tA=tex(q.tex);q.tB=q.texB?tex(q.texB):null;}
    const vb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vb);['p','n','uv'].forEach((n,i)=>{const l=gl.getAttribLocation(pr,n);gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,i===2?2:3,gl.FLOAT,false,32,[0,12,24][i]);});gl.enable(gl.DEPTH_TEST);
    /* 摺好時的中心當旋轉中心，大小用攤開和摺好兩個一起算 */
    const box=t=>{let lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(const q of parts){const M=pose(q.d,t,q.root&&q.root(t));q.P.forEach((P,i)=>P.forEach(v=>{const w=ap(M[i],[v[0],-v[1],0]);for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],w[j]);hi[j]=Math.max(hi[j],w[j]);}}));}return{c:lo.map((v,j)=>(v+hi[j])/2),r:Math.hypot(...lo.map((v,j)=>hi[j]-v))/2};};const BX=new Map(),bx=t=>{const k=Math.round(t*50);if(!BX.has(k))BX.set(k,box(k/50));return BX.get(k);};
    return{draw(t,yaw,pit,zm){const W=cv.width,H=cv.height,b=bx(t),b0=bx(0),b1=bx(1),R=b0.r+(b1.r-b0.r)*t,D=Math.max(R,b.r)*3.4/zm,n=D*.05,f=D*4,tn=Math.tan(17*Math.PI/180),as=W/H,k=as<1?1/as:1;
        gl.viewport(0,0,W,H);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        const pj=[1/(tn*as*k),0,0,0,0,1/(tn*k),0,0,0,0,-(f+n)/(f-n),-1,0,0,-2*f*n/(f-n),0],mv=mul(tr(0,0,-D),mul(rotAx([0,0,0],[1,0,0],pit),mul(rotAx([0,0,0],[0,1,0],yaw),tr(...b.c.map(v=>-v)))));gl.uniformMatrix4fv(U('mv'),false,mv);gl.uniformMatrix4fv(U('pj'),false,pj);gl.uniform1i(U('A'),0);gl.uniform1i(U('B'),1);gl.uniform1f(U('shd'),0);
        for(const q of parts){const M=pose(q.d,t,q.root&&q.root(t)),v=[];q.I.forEach((ix,i)=>{const n3=[M[i][8],M[i][9],M[i][10]];for(const j of ix){const a=q.P[i][j],w=ap(M[i],[a[0],-a[1],0]);v.push(...w,...n3,a[0]/q.d.w,a[1]/q.d.h);}});gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,q.tA);gl.uniform1f(U('hasB'),q.tB?1:0);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,q.tB||q.tA);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(v),gl.DYNAMIC_DRAW);gl.drawArrays(gl.TRIANGLES,0,v.length/8);}},
      end(){const x=gl.getExtension('WEBGL_lose_context');if(x)x.loseContext();}};}
  async function partsOf(id,max){const r=recOf(id);need(r,'這個畫板不是刀模或摺頁，先用「檔案 → 摺頁、包裝盒刀模」做一個');await fontsFor(S.objs.filter(o=>o.type==='text'&&V(o)),false);const mates=recs().filter(x=>x.k===r.k&&JSON.stringify(x.p)===JSON.stringify(r.p)),t=T[r.k];
    if(t.two){const out=[];for(const x of[mates.find(q=>q.face===0),mates.find(q=>q.face===1)])if(x)out.push({d:build(x.k,x.p,x.face),tex:await shot(x.b,max),face:x.face});return{r,parts:out};}
    const A=mates.find(q=>!q.face)||r,B=mates.find(q=>q.face===1),d=build(r.k,r.p);return{r,parts:[{d,tex:await shot(A.b,max),texB:B?await shot(B.b,max):null}]};}
  /* 站起來的方向：飛機盒底朝下、正面朝人；天地盒下盒開口朝上，上蓋疊在上面 */
  const RX=a=>rotAx([0,0,0],[1,0,0],a),RY=a=>rotAx([0,0,0],[0,1,0],a),RZ=a=>rotAx([0,0,0],[0,0,1],a);
  function stand(k,parts){if(k==='mail'){const m=mul(RX(Math.PI/2),RZ(Math.PI));parts[0].root=()=>m;}
    else if(parts.length>1){const[a,b]=parts,up=RX(-Math.PI/2),gap=Math.max(a.d.w,a.d.h)*.5,c=q=>tr(-q.d.w/2,q.d.h/2,0),A=mul(up,mul(RY(Math.PI),c(a)));a.root=()=>A;b.root=t=>mul(up,mul(tr(0,0,a.d.p.H+1+(1-t)*gap),c(b)));}
    else if(k==='tray')parts[0].root=()=>parts[0].face?RX(-Math.PI/2):mul(RX(-Math.PI/2),RY(Math.PI));return parts;}
  async function render3d(cv,id){const{r,parts}=await partsOf(id,2048);stand(r.k,parts);const s=scene(cv,parts);need(s,'這台電腦的瀏覽器不能畫立體（要開硬體加速）');return{s,r};}
  async function view(id){const r=recOf(id);need(r,'這個畫板不是刀模或摺頁，先用「檔案 → 摺頁、包裝盒刀模」做一個');css();let d=document.getElementById('dFold3');if(d)d.remove();d=E('dialog','fold3');d.id='dFold3';d.onkeydown=e=>{e.stopPropagation();if(e.key===' '){e.preventDefault();bt.click();}};document.body.append(d);
    const cv=E('canvas'),bar=E('div','f3b'),sl=E('input'),bt=E('button','','攤開'),sv=E('button','','存成 PNG'),x=E('button','pri','完成'),hint=E('span','sub','拖一下可以轉，滾輪放大');sl.type='range';sl.min=0;sl.max=100;sl.value=r.k==='zig'?72:T[r.k].g==='摺頁'?70:100;sl.title='攤開 ↔ 摺好';sl.setAttribute('aria-label','攤開到摺好');bar.append(bt,sl,hint,sv,x);d.append(E('h3','',T[r.k].n+'摺起來的樣子'),cv,bar);d.showModal();
    const dp=Math.min(2,devicePixelRatio||1),bx=cv.getBoundingClientRect();cv.width=Math.round(bx.width*dp);cv.height=Math.round(bx.height*dp);let H;try{H=await render3d(cv,r.b);}catch(e){d.remove();throw e;}
    const t=T[r.k];let yaw=t.yaw*Math.PI/180,pit=(t.pit!=null?t.pit:18)*Math.PI/180,zm=1,q=0,an=0;const paint=()=>{if(!q)q=requestAnimationFrame(()=>{q=0;if(d.isConnected)H.s.draw(sl.value/100,yaw,pit,zm);});},lab=()=>bt.textContent=+sl.value>50?'攤開':'摺起來';
    sl.oninput=()=>{an=0;lab();paint();};bt.onclick=()=>{const a=+sl.value,b=a>50?0:100,k=++an,t0=performance.now();const go=n=>{if(k!==an)return;const u=Math.min(1,(n-t0)/1100);sl.value=a+(b-a)*u;paint();if(u<1)requestAnimationFrame(go);else lab();};an=k;requestAnimationFrame(go);};
    cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);let px=e.clientX,py=e.clientY;cv.onpointermove=v=>{yaw+=(v.clientX-px)*.009;pit=Math.max(-1.55,Math.min(1.55,pit+(v.clientY-py)*.009));px=v.clientX;py=v.clientY;paint();};cv.onpointerup=cv.onpointercancel=()=>{cv.onpointermove=null;};};cv.onwheel=e=>{e.preventDefault();zm=Math.max(.4,Math.min(5,zm*Math.exp(-e.deltaY*.0012)));paint();};
    sv.onclick=()=>{H.s.draw(sl.value/100,yaw,pit,zm);cv.toBlob(b=>{download(b,(S.doc.fname||T[r.k].n)+'-立體.png');toast('立體圖存好了（背景透明）');});};x.onclick=()=>d.close();d.addEventListener('close',()=>{H.s.end();d.remove();});lab();paint();d.__f3={H,get yaw(){return yaw;},set(o){if(o.yaw!=null)yaw=o.yaw*Math.PI/180;if(o.pitch!=null)pit=o.pitch*Math.PI/180;if(o.fold!=null)sl.value=o.fold*100;paint();}};return true;}

  /* ---------- 選單視窗 ---------- */
  let cssOn=0;function css(){if(cssOn)return;cssOn=1;const s=E('style');s.textContent='#dFold{width:min(940px,95vw);max-height:92vh;overflow:auto}#dFold h3,#dFold3 h3{margin:0 0 10px}#dFold .sub,#dFold3 .sub{color:var(--mut);font-size:12px;line-height:1.6}#dFold .fw{display:grid;grid-template-columns:252px 1fr;gap:16px}#dFold .gh{font-size:12px;color:var(--mut);margin:0 0 6px}#dFold .ks{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:12px}#dFold .ks button{display:flex;flex-direction:column;align-items:center;gap:4px;height:auto;padding:7px 2px;font-size:11.5px;line-height:1.25;white-space:normal}#dFold .ks svg{width:46px;height:34px}#dFold .ks button.on{outline:2px solid var(--acc);outline-offset:-1px}'
    +'#dFold .pv{background:#fff;border-radius:12px;height:min(360px,42vh);display:grid;place-items:center;overflow:hidden}#dFold .pv svg{width:100%;height:100%}#dFold .fs{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:8px;margin:12px 0 6px}#dFold .fs label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--mut)}#dFold .fs label.wide{grid-column:span 2}#dFold .fs input,#dFold .fs select{width:100%;box-sizing:border-box}#dFold .bad{color:#ff7a7a}#dFold .foot{position:sticky;bottom:0}'
    +'#dFold3{width:min(960px,95vw)}#dFold3 canvas{display:block;width:100%;height:min(560px,64vh);border-radius:12px;background:radial-gradient(circle at 50% 40%,#f3f1ee,#cfcac4);touch-action:none;cursor:grab}#dFold3 .f3b{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-top:12px}#dFold3 .f3b input{flex:1 1 160px}@media(max-width:700px){#dFold .fw{grid-template-columns:1fr}#dFold .ks{grid-template-columns:repeat(4,1fr)}#dFold .pv{height:34vh}}';document.head.append(s);}
  function flatSVG(d,dim){const m=dim?Math.max(d.w,d.h)*.09:Math.max(d.w,d.h)*.05,sw=dim?0:Math.max(d.w,d.h)/36,f=q=>q,P=(s,c,w,da,fl)=>`<path d="${s}" fill="${fl||'none'}" stroke="${c}" stroke-width="${w}"${da?` stroke-dasharray="${da}"`:''}${dim?' vector-effect="non-scaling-stroke"':''}/>`,w=dim?1.4:sw;let o='';
    o+=d.ps.map(x=>`<path d="${dStr({s:segs(x.q),closed:true},f)}" fill="${dim?(x.mute?'#f0efec':'#e4eefb'):'currentColor'}" ${dim?'':`fill-opacity="${x.mute?.12:.28}"`}/>`).join('');
    o+=d.leaf?P(`M0 0H${d.w}V${d.h}H0Z`,dim?'#888':'currentColor',w):d.cuts.map(c=>P(dStr(c,f),dim?'#ff00aa':'currentColor',w)).join('')+(dim?d.holes.map(h=>h.q?P('M'+h.q.map(q=>q.join(' ')).join('L')+'Z','#ff00aa',w):`<circle cx="${h.c[0]}" cy="${h.c[1]}" r="${h.r}" fill="#fff" stroke="#ff00aa" vector-effect="non-scaling-stroke"/>`).join(''):'');
    o+=d.creases.map(c=>P(`M${c[0].join(' ')}L${c[1].join(' ')}`,dim?'#0096ff':'currentColor',dim?1.2:sw*.7,dim?'5 3':`${sw*1.6} ${sw*1.6}`)).join('');
    if(dim){const fs=Math.max(d.w,d.h)*.026;o+=d.ps.filter(x=>!x.mute).map(x=>{const c=mid(x.q),xs=x.q.map(q=>q[0]),z=Math.min(fs,(Math.max(...xs)-Math.min(...xs))/(x.n.length+.6));return`<text x="${c[0]}" y="${c[1]}" font-size="${z}" text-anchor="middle" fill="#345" font-family="sans-serif"${x.turn?` transform="rotate(180 ${c[0]} ${c[1]})"`:''}>${x.n}</text>`;}).join('');
      o+=`<g fill="#666" stroke="none" font-family="sans-serif" font-size="${fs}"><text x="${d.w/2}" y="${d.h+m*.6}" text-anchor="middle">攤開 ${d.fw} mm</text><text transform="translate(${-m*.35} ${d.h/2}) rotate(-90)" text-anchor="middle">${d.fh} mm</text></g>`;}
    return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-m} ${-m} ${d.w+2*m} ${d.h+2*m}">${o}</svg>`;}
  function ui(o){o=o||{};css();const ed=o.edit?recOf(o.board):null;let k=ed?ed.k:o.kind||'tuck',val={};if(ed)val={...ed.p};let d=document.getElementById('dFold');if(d)d.remove();d=E('dialog');d.id='dFold';d.onkeydown=e=>e.stopPropagation();d.addEventListener('close',()=>d.remove());
    const wr=E('div','fw'),lf=E('div'),rt=E('div'),pv=E('div','pv'),fs=E('div','fs'),nt=E('p','sub'),ft=E('div','foot'),no=E('button','','取消'),ok=E('button','pri',ed?'改成這個尺寸':'畫出來');no.type=ok.type='button';
    if(!ed)for(const g of['摺頁','盒子']){lf.append(E('div','gh',g));const ks=E('div','ks');for(const q of KINDS.filter(x=>T[x].g===g)){const b=E('button');b.type='button';b.dataset.k=q;b.innerHTML=flatSVG(build(q,{}));b.append(E('span','',T[q].n));b.title=T[q].tip;b.onclick=()=>{k=q;val={};form();};ks.append(b);}lf.append(ks);}
    const chk=()=>{try{const b=build(k,val);pv.innerHTML=flatSVG(b,1);const s=sidesOf(k);nt.className='sub';nt.textContent=T[k].g==='摺頁'?`要 ${sheet(b.fw,b.fh)} 的紙。會做「外面、裡面」兩個畫板，左右已經對好；摺線不會印出來。`:`一個要 ${sheet(b.fw,b.fh)} 以上的紙。${s.length>1?'下盒、上蓋各一個畫板。':''}粉紅線裁切、藍虛線摺。大量印之前先請印刷廠打一個白樣。`;ok.disabled=false;}catch(e){nt.className='sub bad';nt.textContent=e.message;ok.disabled=true;}};
    const form=()=>{lf.querySelectorAll('.ks button').forEach(b=>b.classList.toggle('on',b.dataset.k===k));fs.textContent='';for(const f of T[k].f){const l=E('label','',f.n+(f.k==='n'?'':'（mm）')),i=E('input');i.type='number';i.min=f.lo;i.max=f.hi;i.step=f.k==='n'?1:'any';i.value=val[f.k]!=null?val[f.k]:f.v;i.dataset.f=f.k;if(f.tip)l.title=f.tip;i.oninput=()=>{val[f.k]=i.value;chk();};i.onfocus=()=>i.select();i.addEventListener('keydown',e=>{if(e.key==='Enter'&&!ok.disabled){e.preventDefault();ok.click();}});l.append(i);fs.append(l);}
      const q=T[k].o;if(q){const l=E('label','wide',q.n),s=E('select');q.L.forEach(([v,n])=>{const p=E('option','',n);p.value=v;s.append(p);});s.value=val[q.k]||q.v;s.onchange=()=>{val[q.k]=s.value;chk();};l.append(s);fs.append(l);}chk();};
    no.onclick=()=>d.close();ok.onclick=()=>{try{const r=ed?{r:resize(ed.b,val)}:make(k,val);commit();fit();d.close();toast(ed?'線改好了，畫好的圖要自己對一下位置':S.doc.dl.length&&r.boards.length>1&&T[k].g==='摺頁'?'兩面都畫好了，直接開始放圖和字':'刀模畫好了，直接開始放圖。紅色帶子的外緣＝底色要畫到的地方');}catch(e){toast(e.message);}};
    if(ed){wr.style.gridTemplateColumns='1fr';}else wr.append(lf);rt.append(pv,fs,nt);wr.append(rt);ft.append(no,ok);d.append(E('h3','',ed?'改「'+T[k].n+'」的尺寸':'摺頁、包裝盒刀模'),wr,ft);document.body.append(d);form();d.showModal();const i=fs.querySelector('input');if(i&&matchMedia('(pointer:fine)').matches)i.focus();}
  const go=f=>()=>{try{const r=f();if(r&&r.catch)r.catch(e=>toast(e.message));}catch(e){toast(e.message);}};
  /* 沒選東西時，屬性面板最上面 */
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);try{const P=document.querySelector('#props'),r=recOf();if(!P||S.sel.length||!r)return;const b=E('div','btns');b.id='dlBox';b.style.cssText='margin:0 0 10px';b.append(uiBtn('摺起來看',go(()=>view()),'把這個畫板摺成立體的樣子'),uiBtn('改尺寸…',go(()=>ui({edit:true})),'線會重畫'),uiBtn(S.doc.dlHide?'顯示說明':'隱藏說明',()=>{S.doc={...S.doc,dlHide:!S.doc.dlHide};render();buildProps();},'每一片的名稱和紅色出血帶；本來就不會印出來'));P.prepend(b);}catch(e){console.warn(e);}};

  const HELP=KINDS.map(x=>`${x} ${T[x].n}（${T[x].f.map(f=>f.k+' '+f.n).join('、')}${T[x].o?'、'+T[x].o.k+' '+T[x].o.L.map(q=>q[0]).join('／'):''}）`).join('；');
  reg('dieline.add','做摺頁或包裝盒的刀模（公釐）','kind：'+HELP+'；one（true＝摺頁只要外面那一面）',a=>{const r=make(String(a.kind||''),a,{one:!!a.one});setTimeout(fit,0);return r;});
  reg('dieline.set','改刀模尺寸，線重畫','board（不給＝目前畫板）＋要改的尺寸',a=>resize(a.board,a));
  reg('dieline.list','列出文件裡的刀模','',()=>({nocommit:true,result:recs().map(r=>{const d=build(r.k,r.p,T[r.k].two?r.face:0);return{board:r.b,kind:r.k,side:sidesOf(r.k)[r.face]||'',...r.p,flat:[d.fw,d.fh],sheet:sheet(d.fw,d.fh)};})}));
  reg('dieline.preview','把畫板摺成立體看','board',async a=>{await view(a.board);return{nocommit:true,result:true};});
  reg('dieline.panel','打開摺頁、包裝盒刀模視窗','kind',a=>{ui({kind:T[a.kind]?a.kind:null});return{nocommit:true,result:true};});
  return{T,KINDS,build,make,resize,ui,view,pose,recOf,flatSVG,render3d,poly,ap,tris};
})();

/* ---------- 形狀變參考線、鎖定、欄位參考線（v602） ----------
   物件參考線存在 S.doc.og（整個物件的複本，放開時原樣回來）；畫面上只畫青色外框、點不到、不匯出；拖東西時會靠齊它的邊和中心。 */
window.aiGuide=(function(){
  const E=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e;},og=()=>S.doc.og||[];
  function make(){const l=selObjs().filter(o=>!Lk(o));if(!l.length)throw new Error('先選要變成參考線的形狀');const ok=l.filter(o=>o.type!=='text'&&o.type!=='image');if(!ok.length)throw new Error('文字和照片不能變成參考線，請選形狀或線');const ids=new Set(ok.map(o=>o.id));S.doc={...S.doc,og:[...og(),...ok.map(o=>clone(o))]};S.objs=S.objs.filter(o=>!ids.has(o.id));S.sel=[];S.edit=S.node=null;if(window.rabyRulers&&!rabyRulers.guidesShown)rabyRulers.toggleGuides(true);S._lbl='變成參考線';return ok.length;}
  function release(){const l=og();if(!l.length)throw new Error('沒有用形狀做的參考線');const c=l.map(o=>clone(o));S.objs.push(...c);S.doc={...S.doc,og:[]};S.sel=c.map(o=>o.id);S._lbl='放開參考線';return c.length;}
  const _do=drawOverlay;drawOverlay=function(){_do.apply(this,arguments);if(!og().length||window.rabyRulers&&!rabyRulers.guidesShown)return;const g=sv('g',{'pointer-events':'none','data-og':1});for(const o of og()){const{tag,a}=spec(o),b={};for(const k of['x','y','width','height','rx','ry','cx','cy','d','transform'])if(a[k]!=null)b[k]=a[k];g.append(sv(tag,{...b,fill:'none',stroke:'#29d3ff','stroke-width':1,'vector-effect':'non-scaling-stroke'}));}overlay.prepend(g);};
  const _st=snapTargets;snapTargets=function(){const r=_st.apply(this,arguments);if(!window.rabyRulers||rabyRulers.guidesShown)for(const o of og()){const b=aabb([o]);r.xs.push(b.x,b.x+b.w/2,b.x+b.w);r.ys.push(b.y,b.y+b.h/2,b.y+b.h);}return r;};
  const lock=v=>{S.doc={...S.doc,gLock:v==null?!S.doc.gLock:!!v};S._lbl=S.doc.gLock?'鎖定參考線':'解鎖參考線';toast(S.doc.gLock?'參考線鎖定了，不會不小心拖到（Ctrl+Alt+; 解鎖）':'參考線可以拖了');return S.doc.gLock;};
  /* 欄、列、留白：單位跟著文件；只畫在目前畫板的位置 */
  function layout(a){const b=curBoard(),u=unitK(unitOf()),n=(k,d)=>{const v=a[k]==null||a[k]===''?d:+a[k];if(!isFinite(v)||v<0)throw new Error('數字要是 0 以上');return v;},m=n('margin',0)*u,t=n('top',m/u)*u,bt=n('bottom',m/u)*u,l=n('left',m/u)*u,r=n('right',m/u)*u,c=Math.round(n('columns',0)),rw=Math.round(n('rows',0)),g=n('gutter',0)*u,rg=n('rowGutter',g/u)*u,out=[],W=b.w-l-r,H=b.h-t-bt;if(c>60||rw>60)throw new Error('最多 60 欄');if(W<=0||H<=0)throw new Error('留白太大，中間沒有位置了');
    const add=(o,p)=>{p=Math.round(p*100)/100;if(!out.some(q=>q.o===o&&Math.abs(q.p-p)<.01))out.push({o,p});};if(c||l||r){add('v',b.x+l);add('v',b.x+b.w-r);}if(rw||t||bt){add('h',b.y+t);add('h',b.y+b.h-bt);}
    const run=(o,s,L,k,gp)=>{const w=(L-gp*(k-1))/k;if(w<=0)throw new Error('間距太大，放不下這麼多格');for(let i=0;i<k;i++){add(o,s+i*(w+gp));add(o,s+i*(w+gp)+w);}};if(c)run('v',b.x+l,W,c,g);if(rw)run('h',b.y+t,H,rw,rg);if(a.center){add('v',b.x+b.w/2);add('h',b.y+b.h/2);}if(!out.length)throw new Error('要給欄數、列數或留白');
    S.doc={...S.doc,guides:[...(a.keep?S.doc.guides||[]:[]),...out]};if(!rabyRulers.guidesShown)rabyRulers.toggleGuides(true);S._lbl='參考線版面';return out.length;}
  function ui(){let d=document.getElementById('dGl');if(d)d.remove();d=E('dialog');d.id='dGl';d.style.width='min(400px,94vw)';d.onkeydown=e=>e.stopPropagation();const keep=S.doc.guides||[],nm=(UNITS.find(q=>q[0]===unitOf())||[0,''])[1],F=[['columns','直的分幾欄',3],['rows','橫的分幾列',0],['gutter','欄和欄的間距',unitOf()==='px'?20:5],['margin','四邊留白',unitOf()==='px'?40:10]],box=E('div');box.style.cssText='display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:12px 0';const I={},ms=E('div','sub');ms.style.cssText='min-height:18px;font-size:12px;color:#ff7a7a';let done=0;
    const val=()=>Object.fromEntries(F.map(f=>[f[0],I[f[0]].value])),pv=()=>{try{layout(val());S._lbl=null;ms.textContent='';ok.disabled=false;}catch(e){S.doc={...S.doc,guides:keep};ms.textContent=e.message;ok.disabled=true;}render();};
    const ok=E('button','pri','好'),no=E('button','','取消'),ft=E('div','foot');for(const[k,n,v]of F){const l=E('label','',n+(k==='gutter'||k==='margin'?`（${nm}）`:''));l.style.cssText='display:flex;flex-direction:column;gap:4px;font-size:12px';const i=E('input');i.type='number';i.min=0;i.value=v;i.dataset.k=k;i.style.cssText='width:100%;box-sizing:border-box';i.oninput=pv;i.onfocus=()=>i.select();i.onkeydown=e=>{if(e.key==='Enter'&&!ok.disabled)ok.click();};l.append(i);box.append(l);I[k]=i;}
    ok.onclick=()=>{done=1;S._lbl='參考線版面';commit();d.close();};no.onclick=()=>d.close();d.addEventListener('close',()=>{if(!done){S.doc={...S.doc,guides:keep};render();}d.remove();});ft.append(no,ok);d.append(E('h3','','參考線版面'),box,ms,ft);document.body.append(d);d.showModal();pv();I.columns.focus();}
  const act=f=>{try{const r=f();commit();return r;}catch(e){toast(e.message);}};
  addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))||document.querySelector('dialog[open]'))return;if(!(e.ctrlKey||e.metaKey)||e.shiftKey)return;
    if(e.code==='Digit5'){e.preventDefault();e.stopImmediatePropagation();if(e.altKey)act(release);else act(()=>{const n=make();toast('變成參考線了（Ctrl+Alt+5 放開）');return n;});}
    else if(e.altKey&&e.code==='Semicolon'){e.preventDefault();e.stopImmediatePropagation();act(()=>lock());}},true);
  reg('guide.fromObjects','選取的形狀變成參考線（不會印出來）','objects（不給＝選取的）',a=>{if(a.objects)S.sel=a.objects.filter(byId);return make();});
  reg('guide.release','把形狀參考線變回形狀','',()=>release());
  reg('guide.lock','鎖定／解鎖參考線','on（不給＝切換）',a=>lock(a.on));
  reg('guide.layout','參考線版面（欄、列、留白；用文件的單位、目前畫板）','columns, rows, gutter, rowGutter, margin 或 top/bottom/left/right, center, keep（true＝保留原本的）',a=>layout(a));
  return{make,release,lock,layout,ui,act};
})();
