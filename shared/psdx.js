/* PSD 進階內容（v478，零套件）：文字的排版資料、向量路徑、圖層樣式、參考線這些「還能再改」的東西。
   給 psd.js 用，全部掛在 window.rabyPsdX：
     engine(位元組)      文字排版資料（Photoshop 的 EngineData，長得像 PDF 的 << /Key 值 >>）→ 物件
     text(描述,矩陣)      → {text,ps 字型的 PostScript 名稱,size,color,ls,lead,bold,italic,align,box,vt,m,mixed}
     path(位元組,W,H)    向量遮色片、路徑 → {subs:[{c 封閉,op,p:[{x,y,i,o}]}],inv,off}（文件像素）
     trace(ctx,subs)     把路徑接到畫布；mask(subs,W,H,inv) → 照 Photoshop 的合併／減去／交集／排除畫成遮罩
     effects(描述,光角度)  → {sh,ol,fx,lost:[帶不過來的名字]}，數值直接是我們圖層樣式的格式 */
(function(){
'use strict';
function engine(u){let p=0;const n=u.length,ws=c=>c===32||c===10||c===13||c===9||c===0,skip=()=>{while(p<n&&ws(u[p]))p++;};
  function str(){p++;const b=[];while(p<n&&u[p]!==41){if(u[p]===92)p++;b.push(u[p++]);}p++;
    if(b[0]===254&&b[1]===255){let s='';for(let i=2;i+1<b.length;i+=2)s+=String.fromCharCode(b[i]<<8|b[i+1]);return s;}return String.fromCharCode(...b.slice(0,60000));}
  const word=()=>{let s='';while(p<n&&!ws(u[p])&&u[p]!==47&&u[p]!==93&&u[p]!==91&&u[p]!==62&&u[p]!==60&&u[p]!==40)s+=String.fromCharCode(u[p++]);return s;};
  function val(d){skip();const c=u[p];if(p>=n||d>60)return null;
    if(c===60&&u[p+1]===60){p+=2;const o={};for(;;){skip();if(p>=n)break;if(u[p]===62){p+=2;break;}if(u[p]!==47){p++;continue;}p++;const k=word();o[k]=val(d+1);}return o;}
    if(c===91){p++;const a=[];for(;;){skip();if(p>=n||u[p]===93){p++;break;}a.push(val(d+1));}return a;}
    if(c===40)return str();if(c===47){p++;return'/'+word();}
    const w=word();if(!w){p++;return null;}if(w==='true')return true;if(w==='false')return false;const v=parseFloat(w);return isNaN(v)?w:v;}
  return val(0)||{};}
const hx=v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0'),rgb=(r,g,b)=>'#'+hx(r)+hx(g)+hx(b);
/* 描述裡的顏色（RGB、HSB、CMYK、灰階）→ #rrggbb */
/* 32 位元檔的顏色是線性的（LIN.on 由 psd.js 設） */const LIN={on:false},lg=v=>{if(!LIN.on)return v;v/=255;return 255*(v<=.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055);};
function color(c){if(!c)return'#000000';if(c['Rd  ']!=null)return rgb(lg(c['Rd  ']),lg(c['Grn ']),lg(c['Bl  ']));if(c.redFloat!=null)return rgb(c.redFloat*255,c.greenFloat*255,c.blueFloat*255);
  if(c['Gry ']!=null){const v=255*(1-c['Gry ']/100);return rgb(v,v,v);}
  if(c['Cyn ']!=null){const k=1-(c['Blck']||0)/100;return rgb(255*(1-c['Cyn ']/100)*k,255*(1-c['Mgnt']/100)*k,255*(1-c['Ylw ']/100)*k);}
  if(c['Strt']!=null){const h=((c['H   ']||0)%360+360)%360/60,s=c['Strt']/100,v=(c['Brgh']||0)/100,f=k=>{const q=(k+h)%6;return 255*(v-v*s*Math.max(0,Math.min(q,4-q,1)));};return rgb(f(5),f(3),f(1));}
  if(c['Lmnc']!=null&&window.rabyPsdX.lab)return rgb(...rabyPsdX.lab(c['Lmnc'],c['A   '],c['B   ']));
  return'#000000';}
function eColor(f){const v=f&&f.Values;if(!v)return'#000000';if(v.length===4)return rgb(v[1]*255,v[2]*255,v[3]*255);if(v.length===2)return rgb(v[1]*255,v[1]*255,v[1]*255);if(v.length===5){const k=1-v[4];return rgb(255*(1-v[1])*k,255*(1-v[2])*k,255*(1-v[3])*k);}return'#000000';}
function text(d,m){const E=engine(d.EngineData||new Uint8Array(0)),ed=E.EngineDict||{},rs=E.ResourceDict||E.DocumentResources||{};let t=(ed.Editor&&ed.Editor.Text)||d['Txt ']||'';
  t=String(t).replace(/\r$/,'').replace(/\r\n?|\x03/g,'\n');
  const g=(o,...k)=>k.reduce((a,x)=>a==null?a:a[x],o),base=g(rs,'StyleSheetSet',rs.TheNormalStyleSheet||0,'StyleSheetData')||{},runs=g(ed,'StyleRun','RunArray')||[],lens=g(ed,'StyleRun','RunLengthArray')||[];
  const S=runs.map((r,i)=>({n:lens[i]||0,s:Object.assign({},base,g(r,'StyleSheet','StyleSheetData')||{})}));if(!S.length)S.push({n:t.length,s:base});
  const main=S.slice().sort((a,b)=>b.n-a.n)[0].s,fonts=rs.FontSet||[],ps=s=>g(fonts,s.Font||0,'Name')||'';
  const pbase=g(rs,'ParagraphSheetSet',rs.TheNormalParagraphSheet||0,'Properties')||{},pr=Object.assign({},pbase,g(ed,'ParagraphRun','RunArray',0,'ParagraphSheet','Properties')||{});
  const sc=Math.hypot(m[2],m[3])||1,size=(main.FontSize||12)*sc,auto=main.AutoLeading!==false&&!(main.AutoLeading===undefined&&main.Leading),sig=s=>[ps(s),Math.round((s.FontSize||12)*10),eColor(s.FillColor),!!s.FauxBold,!!s.FauxItalic].join();
  const cook=g(ed,'Rendered','Shapes','Children',0),pho=g(cook,'Cookie','Photoshop')||{},bb=cook&&cook.ShapeType===1&&pho.BoxBounds;
  const vis=S.filter(x=>x.n>0);
  return{text:t,ps:ps(main),size,color:eColor(main.FillColor),ls:(main.Tracking||0)/1000*size,lead:auto?size*(pr.AutoLeading||1.2):(main.Leading||0)*sc,bold:!!main.FauxBold,italic:!!main.FauxItalic,
    align:['left','right','center'][pr.Justification||0]||(pr.Justification===4?'right':pr.Justification===5?'center':'left'),box:bb?{x:bb[0],y:bb[1],w:(bb[2]-bb[0]),h:(bb[3]-bb[1])}:null,
    vt:g(ed,'Rendered','Shapes','WritingDirection')===2||(d.Ornt==='Vrtc'),m,fonts:[...new Set(vis.map(x=>ps(x.s)))],mixed:new Set(vis.map(x=>sig(x.s))).size>1,runs:new Set(vis.map(x=>sig(x.s))).size>1?S.map(x=>({n:x.n,ps:ps(x.s),size:(x.s.FontSize||12)*sc,color:eColor(x.s.FillColor),bold:!!x.s.FauxBold,italic:!!x.s.FauxItalic,ls:(x.s.Tracking||0)/1000*(x.s.FontSize||12)*sc})):null,caps:main.FontCaps||0};}
/* ---------- 向量路徑 ---------- */
function path(u,W,H,head){const d=new DataView(u.buffer,u.byteOffset,u.byteLength),fl=head===0?0:d.getUint32(4),subs=[];let o=head==null?8:head,cur=null,fill0=false;
  for(;o+26<=u.length;o+=26){const t=d.getUint16(o);
    if(t===0||t===3){cur={c:t===0,op:d.getInt16(o+4),p:[]};subs.push(cur);}
    else if(t===8)fill0=!!d.getUint16(o+2);
    else if((t===1||t===2||t===4||t===5)&&cur){const f=k=>d.getInt32(o+2+k*4)/16777216,q=(k)=>({x:f(k+1)*W,y:f(k)*H}),i=q(0),a=q(2),z=q(4),far=(b)=>Math.abs(b.x-a.x)+Math.abs(b.y-a.y)>.01;
      cur.p.push({x:a.x,y:a.y,i:far(i)?i:null,o:far(z)?z:null});}}
  return{subs:subs.filter(s=>s.p.length),inv:!!(fl&1),off:!!(fl&4),fill0};}
function trace(x,subs){for(const s of subs){const P=s.p,n=P.length;if(!n)continue;x.moveTo(P[0].x,P[0].y);const seg=(a,b)=>{if(!a.o&&!b.i)x.lineTo(b.x,b.y);else{const c=a.o||a,e=b.i||b;x.bezierCurveTo(c.x,c.y,e.x,e.y,b.x,b.y);}};for(let k=1;k<n;k++)seg(P[k-1],P[k]);if(s.c){seg(P[n-1],P[0]);x.closePath();}}}
/* op：-1 跟上一條同一組、0 排除重疊、1 合併、2 減去、3 交集 */
function groups(subs){const G=[];for(const s of subs){if(s.op===-1&&G.length)G[G.length-1].s.push(s);else G.push({op:s.op,s:[s]});}return G;}
function mask(P,W,H,ox,oy,w,h){const c=document.createElement('canvas');c.width=Math.max(1,w||W);c.height=Math.max(1,h||H);const x=c.getContext('2d');const subs=P.subs,G=groups(subs);x.fillStyle='#fff';
  if(!subs.length||(G[0].op===2&&!P.inv)||P.fill0)if(P.fill0||!subs.length||G[0].op===2)x.fillRect(0,0,c.width,c.height);
  x.translate(-(ox||0),-(oy||0));for(const g of G){x.globalCompositeOperation=g.op===2?'destination-out':g.op===3?'destination-in':g.op===0?'xor':'source-over';x.beginPath();trace(x,g.s);x.fill('evenodd');}
  if(P.inv){x.setTransform(1,0,0,1,0,0);x.globalCompositeOperation='xor';x.fillRect(0,0,c.width,c.height);}
  return c;}
/* 我們的向量形狀一律用「重疊挖空」填色；有合併、減去、交集而且真的重疊時不能直接用 */
function simple(P,W,H){if(P.inv)return false;const G=groups(P.subs);if(P.subs.length===1)return G[0].op!==2;const k=Math.min(1,400/Math.max(W,H)),w=Math.ceil(W*k),h=Math.ceil(H*k),S={...P,subs:P.subs.map(s=>({...s,p:s.p.map(q=>({x:q.x*k,y:q.y*k,i:q.i&&{x:q.i.x*k,y:q.i.y*k},o:q.o&&{x:q.o.x*k,y:q.o.y*k}}))}))};
  const a=mask(S,w,h).getContext('2d').getImageData(0,0,w,h).data,c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.beginPath();trace(x,S.subs);x.fill('evenodd');const b=x.getImageData(0,0,w,h).data;let bad=0;for(let i=3;i<a.length;i+=4)if(Math.abs(a[i]-b[i])>160)bad++;return bad<4;}
/* 認出矩形、圓角矩形、橢圓：回傳 {k,x,y,w,h,r}（x,y 是左上角），不是就 null */
function basic(subs){if(subs.length!==1||!subs[0].c)return null;const P=subs[0].p,n=P.length,xs=P.map(q=>q.x),ys=P.map(q=>q.y),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),w=x1-x0,h=y1-y0,E=Math.max(.6,Math.max(w,h)*.002),eq=(a,b)=>Math.abs(a-b)<=E;if(w<.5||h<.5)return null;const o={x:x0,y:y0,w,h,r:0};
  if(n===4&&P.every(q=>!q.i&&!q.o&&(eq(q.x,x0)||eq(q.x,x1))&&(eq(q.y,y0)||eq(q.y,y1))))return{k:'rect',...o};
  if(n===4&&P.every(q=>q.i&&q.o&&((eq(q.x,x0+w/2)&&(eq(q.y,y0)||eq(q.y,y1)))||(eq(q.y,y0+h/2)&&(eq(q.x,x0)||eq(q.x,x1)))))){const q=P.find(q=>eq(q.x,x0+w/2)),r=Math.abs(q.o.x-q.x)/(w/2);if(Math.abs(r-.5523)<.02)return{k:'ellipse',...o};}
  if(n===8&&P.every(q=>eq(q.x,x0)||eq(q.x,x1)||eq(q.y,y0)||eq(q.y,y1))){const a=P.filter(q=>eq(q.y,y0)).map(q=>q.x).sort((a,b)=>a-b),b=P.filter(q=>eq(q.x,x0)).map(q=>q.y).sort((a,b)=>a-b);if(a.length===2&&b.length===2){const r=a[0]-x0;if(eq(x1-a[1],r)&&eq(b[0]-y0,r)&&eq(y1-b[1],r))return{k:'rect',...o,r};}}
  return null;}
/* ---------- 圖層樣式 ---------- */
const MD={Nrml:'source-over',Mltp:'multiply',Scrn:'screen',Ovrl:'overlay',Drkn:'darken',Lghn:'lighten',CDdg:'color-dodge',CBrn:'color-burn',HrdL:'hard-light',SftL:'soft-light',Dfrn:'difference',Xclu:'exclusion','H   ':'hue',Strt:'saturation','Clr ':'color',Lmns:'luminosity',linearDodge:'lighter',linearBurn:'linear-burn',linearLight:'linear-light',vividLight:'vivid-light',pinLight:'pin-light',hardMix:'hard-mix',darkerColor:'darker-color',lighterColor:'lighter-color',Dslv:'dissolve',blendSubtraction:'subtract',blendDivide:'divide'};
const NAME={DrSh:'陰影',IrSh:'內陰影',OrGl:'外光暈',IrGl:'內光暈',ebbl:'斜角和浮雕',ChFX:'緞面',SoFi:'顏色覆蓋',GrFl:'漸層覆蓋',patternFill:'圖樣覆蓋',FrFX:'描邊'};
/* 漸層的色標：[[位置 0-1,#色碼,不透明 0-1]…]，中點也算進去（多放一個色標） */
function stops(G,rv){const cs=(G.Clrs||[]).slice().sort((a,b)=>(a.Lctn||0)-(b.Lctn||0)),ts=(G.Trns||[]).slice().sort((a,b)=>(a.Lctn||0)-(b.Lctn||0));if(!cs.length)return null;const C=[],O=[];
  const mid=(L,f,o,mix)=>L.forEach((q,i)=>{const t=(q.Lctn||0)/4096,v=f(q);if(i){const p=o[o.length-1],m=(q.Mdpn==null?50:q.Mdpn)/100;if(Math.abs(m-.5)>.02&&t>p[0])o.push([p[0]+(t-p[0])*m,mix(p[1],v)]);}o.push([t,v]);});
  const h=c=>{const n=parseInt(c.slice(1),16);return[n>>16,n>>8&255,n&255];};mid(cs,q=>h(color(q['Clr '])),C,(a,b)=>a.map((v,i)=>(v+b[i])/2));mid(ts,q=>(q.Opct==null?100:q.Opct)/100,O,(a,b)=>(a+b)/2);
  const at=(L,t,mx)=>{if(!L.length)return null;if(t<=L[0][0])return L[0][1];for(let i=1;i<L.length;i++)if(t<=L[i][0]){const a=L[i-1],b=L[i];return mx(a[1],b[1],(t-a[0])/Math.max(1e-6,b[0]-a[0]));}return L[L.length-1][1];};
  const T=[...new Set([...C.map(q=>q[0]),...O.map(q=>q[0])].map(v=>Math.round(v*1e4)/1e4))].sort((a,b)=>a-b),r=T.map(t=>{const c=at(C,t,(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k)),o=at(O,t,(a,b,k)=>a+(b-a)*k);return[t,rgb(...c),o==null?1:Math.round(o*1000)/1000];});
  if(r.length===1)r.push([1,r[0][1],r[0][2]]);return rv?r.map(q=>[Math.round((1-q[0])*1e4)/1e4,q[1],q[2]]).reverse():r;}
/* 圖樣（Patt／Pat2／Pat3）：u＝整塊資料 → [{id,name,w,h,cv}]。pal＝索引色的色票在圖樣裡自己帶 */
function patterns(u){const d=new DataView(u.buffer,u.byteOffset,u.byteLength),out=[];let p=0;while(p+20<u.length){const n=d.getUint32(p),e=p+4+n;let q=p+4;p=e+(4-n%4)%4;if(!n||e>u.length)break;try{
    if(d.getUint32(q)!==1)continue;const mode=d.getUint32(q+4);q+=12;let c=d.getUint32(q),nm='';q+=4;for(let i=0;i<c;i++){const k=d.getUint16(q+i*2);if(k)nm+=String.fromCharCode(k);}q+=c*2;c=u[q++];let id='';for(let i=0;i<c;i++)id+=String.fromCharCode(u[q+i]);q+=c;id=id.replace(/\0/g,'');
    let pal=null;if(mode===2){pal=u.subarray(q,q+768);q+=768;if(d.getUint32(q)!==3)q+=4;}if(d.getUint32(q)!==3)continue;q+=8;const T=d.getUint32(q),F=d.getUint32(q+4),H=d.getUint32(q+8)-T,W=d.getUint32(q+12)-F,nc=d.getUint32(q+16);q+=20;if(!(W>0&&H>0)||W*H>36e6||nc>64)continue;
    const need=mode===3||mode===9?3:mode===4?4:1,ch=[];for(let i=0;i<nc+2&&q+4<=e;i++){const has=d.getUint32(q);q+=4;if(!has)continue;const len=d.getUint32(q);q+=4;if(!len)continue;const z=q+len,t=d.getUint32(q+4)-T,l=d.getUint32(q+8)-F,b=d.getUint32(q+12)-T,r=d.getUint32(q+16)-F,dep=d.getUint16(q+20),cp=u[q+22],w=r-l,h=b-t,bp=dep/8,rb=w*bp,o=new Uint8Array(W*H);let a=q+23;q=z;let raw;
      if(cp===0)raw=u.subarray(a,a+rb*h);else{raw=new Uint8Array(rb*h);let s=a+h*2;for(let y=0;y<h;y++){const m=d.getUint16(a+y*2);let i=s,j=y*rb;const J=j+rb;s+=m;while(i<s&&j<J){const v=u[i++];if(v<128)for(let k=0;k<=v&&j<J;k++)raw[j++]=u[i++];else if(v>128){const g=u[i++];for(let k=257-v;k>0&&j<J;k--)raw[j++]=g;}}}}
      if(raw.length<rb*h)continue;const f=dep===32?new DataView(raw.buffer,raw.byteOffset,raw.byteLength):null;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const k=(y*w+x);let v;if(f){v=f.getFloat32(k*4);v=ch.length<need?255*(v<=.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055):v*255;v=v<0?0:v>255?255:v;}else v=raw[k*bp];o[(y+t)*W+x+l]=v;}ch.push(o);}
    if(ch.length<need)continue;const c2=document.createElement('canvas');c2.width=W;c2.height=H;const x=c2.getContext('2d'),I=x.createImageData(W,H),D=I.data,A=ch[need];for(let i=0,j=0;i<W*H;i++,j+=4){let r,g,b;if(mode===3){r=ch[0][i];g=ch[1][i];b=ch[2][i];}else if(mode===2){const k=ch[0][i];r=pal[k*3];g=pal[k*3+1];b=pal[k*3+2];}else if(mode===4){const k=ch[3][i]/255;r=ch[0][i]*k;g=ch[1][i]*k;b=ch[2][i]*k;}else if(mode===9)[r,g,b]=lab(ch[0][i]/2.55,ch[1][i]-128,ch[2][i]-128);else r=g=b=ch[0][i];D[j]=r;D[j+1]=g;D[j+2]=b;D[j+3]=A?A[i]:255;}x.putImageData(I,0,0);out.push({id,name:nm||'圖樣',w:W,h:H,cv:c2});}catch(x){}}return out;}
/* 把圖樣鋪滿 w×h：(ox,oy)＝第一格的左上角 */
function tile(P,sc,w,h,ox,oy,ang){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d'),q=x.createPattern(P.cv,'repeat');q.setTransform(new DOMMatrix().translate(ox,oy).rotate(-(ang||0)).scale(sc));x.fillStyle=q;x.fillRect(0,0,w,h);return c;}
const GT={'Lnr ':'lin','Rdl ':'rad','Angl':'ang','Rflc':'ref','Dmnd':'dia'},WP={warpArc:'arc',warpArcLower:'arcL',warpArcUpper:'arcU',warpArch:'arch',warpBulge:'bulge',warpShellLower:'shellL',warpShellUpper:'shellU',warpFlag:'flag',warpWave:'wave',warpFish:'fish',warpRise:'rise',warpFisheye:'eye',warpInflate:'inflate',warpSqueeze:'squeeze',warpTwist:'twist'};
/* P＝{pat(id) → 圖樣,left,top 這層的位置} */
function effects(d,light,Q){Q=Q||{};const out={sh:null,ol:null,fx:{},lost:[]};if(!d||d.masterFXSwitch===false)return out;const k=(d['Scl ']==null?100:d['Scl '])/100||1,lost=(n)=>{if(!out.lost.includes(n))out.lost.push(n);};
  /* 新版可以有好幾個同種效果：只帶第一個打開的 */
  const first=(key,multi)=>{const L=[];if(d[multi]&&d[multi].length)L.push(...d[multi]);else if(d[key])L.push(d[key]);const on=L.filter(e=>e&&e.enab!==false&&e.present!==false);if(on.length>1)lost('第二個以上的'+NAME[key]);return on[0];};
  const md=(e,q)=>MD[e[q||'Md  ']]||'source-over',op=(e,q)=>(e[q||'Opct']==null?100:e[q||'Opct'])/100,ang=e=>e.uglg?light.a:(e.lagl||0),off=e=>{const a=ang(e)*Math.PI/180,r=(e.Dstn||0)*k;return{x:+(-Math.cos(a)*r).toFixed(2),y:+(Math.sin(a)*r).toFixed(2)};};
  let e=first('DrSh','dropShadowMulti');if(e){const q=off(e);out.sh={on:true,raw:true,color:color(e['Clr ']),alpha:op(e),blur:(e.blur||0)*k,x:q.x,y:q.y};if(e.Ckmt>0)out.sh.sp=Math.round(Math.min(100,e.Ckmt));const m=md(e);if(m!=='source-over'&&!(m==='multiply'&&out.sh.color==='#000000'))out.sh.mode=m;}
  if((e=first('IrSh','innerShadowMulti'))){const q=off(e);out.fx.is={on:true,color:color(e['Clr ']),alpha:op(e),blur:(e.blur||0)*k/2,x:q.x,y:q.y,mode:md(e)};}
  if((e=first('OrGl'))){out.fx.og={on:true,color:color(e['Clr ']||(e.Grad&&e.Grad.Clrs&&e.Grad.Clrs[0]&&e.Grad.Clrs[0]['Clr '])),alpha:op(e),size:(e.blur||0)*k,mode:md(e)};if(e.Ckmt>0)out.fx.og.sp=Math.round(Math.min(100,e.Ckmt));if(e.Grad)lost('光暈的漸層顏色');}
  if((e=first('IrGl'))){out.fx.ig={on:true,color:color(e['Clr ']||(e.Grad&&e.Grad.Clrs&&e.Grad.Clrs[0]&&e.Grad.Clrs[0]['Clr '])),alpha:op(e),blur:(e.blur||0)*k/2,mode:md(e)};if(e.glwS==='SrcC')lost('從中間發光的內光暈');}
  if((e=first('SoFi','solidFillMulti')))out.fx.co={on:true,color:color(e['Clr ']),alpha:op(e),mode:md(e)};
  if((e=first('GrFl','gradientFillMulti'))){const G=e.Grad||{},st=stops(G,e.Rvrs),ty=GT[e.Type];if(!st)lost('雜訊漸層');else{const z=st.length-1;
      out.fx.go={on:true,c1:st[0][1],c2:st[z][1],angle:((360-(e.Angl==null?90:+e.Angl))%360+360)%360,alpha:op(e),mode:md(e),type:ty||'lin',scale:e['Scl ']==null?100:e['Scl ']};const o=e.Ofst;if(o&&(o.Hrzn||o.Vrtc))Object.assign(out.fx.go,{ox:o.Hrzn||0,oy:o.Vrtc||0});
      if(e.Algn!==false)out.fx.go.tight=true;if(z>1||st[0][0]>0||st[z][0]<1||st.some(q=>q[2]<1))out.fx.go.st=st;}}
  if((e=first('FrFX','frameFXMulti'))){const w=(e['Sz  ']||0)*k,c=color(e['Clr ']||(e.Grad&&e.Grad.Clrs&&e.Grad.Clrs[0]&&e.Grad.Clrs[0]['Clr ']));
    out.ol={on:true,color:c,w,pos:{InsF:'in',CtrF:'mid'}[e.Styl]||'out',op:op(e)};
    if(e.PntT==='GrFl'&&GT[e.Type]&&stops(e.Grad||{},e.Rvrs)){const st=stops(e.Grad,e.Rvrs);out.ol.g={on:true,c1:st[0][1],c2:st[st.length-1][1],st,type:GT[e.Type],angle:((360-(e.Angl==null?90:+e.Angl))%360+360)%360,scale:e['Scl ']==null?100:e['Scl ']};}
    else if(e.PntT&&e.PntT!=='SClr'){lost('描邊的圖樣');out.ol.odd=1;}}
  if((e=first('ebbl'))){const st={InrB:'inner',OtrB:'outer',Embs:'emboss',PlEb:'pillow'}[e.bvlS];if(!st)lost('描邊浮雕');else out.fx.bv={on:true,style:st,tech:e.bvlT==='SfBL'?'smooth':'hard',dir:e.bvlD==='Out '?'down':'up',depth:Math.min(300,e.srgR||100),size:(e.blur||0)*k,soften:(e.Sftn||0)*k,angle:e.uglg?light.a:(e.lagl||0),alt:e.uglg?light.h:(e.Lald||30),hc:color(e.hglC),hm:md(e,'hglM'),ho:op(e,'hglO'),sc:color(e.sdwC),sm:md(e,'sdwM'),so:op(e,'sdwO')};if(e.useTexture)lost('浮雕的紋理');}
  if((e=first('ChFX')))out.fx.sa={on:true,color:color(e['Clr ']),mode:md(e),alpha:op(e),angle:+(e.lagl||0),dist:(e.Dstn||0)*k,size:(e.blur||0)*k,inv:!!e.Invr};
  if((e=first('patternFill'))){const id=e.Ptrn&&String(e.Ptrn.Idnt||'').replace(/\0/g,''),p=id&&Q.pat&&Q.pat(id);if(!p)lost('圖樣覆蓋');else{p.used=true;const f=e.phase||{},al=e.Algn!==false;
      out.fx.po={on:true,pat:'u'+id,scale:(e['Scl ']==null?100:e['Scl '])*k,angle:((360-(+e.Angl||0))%360+360)%360,alpha:op(e),mode:md(e),tight:true,ox:(f.Hrzn||0)-(al?0:Q.left||0),oy:(f.Vrtc||0)-(al?0:Q.top||0)};}}
  return out;}
/* 漸層（填滿圖層用）：照 Photoshop 的角度、縮放畫成整張 */
function gradient(o,W,H,b){const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d'),G=o.Grad||{},cs=(G.Clrs||[]).slice().sort((a,b)=>a.Lctn-b.Lctn),ts=(G.Trns||[]).slice().sort((a,b)=>a.Lctn-b.Lctn);if(!cs.length)return null;
  const N=4096,at=(L,t,f)=>{if(t<=L[0].Lctn)return f(L[0]);for(let i=1;i<L.length;i++)if(t<=L[i].Lctn){const p=L[i-1],q=L[i];let k=(t-p.Lctn)/Math.max(1,q.Lctn-p.Lctn);const m=(q.Mdpn==null?50:q.Mdpn)/100;k=k<m?k/m*.5:.5+(k-m)/(1-m)*.5;const u=f(p),v=f(q);return u.map((z,j)=>z+(v[j]-z)*k);}return f(L[L.length-1]);};
  const li=LIN.on,cc=s=>{LIN.on=false;const h=parseInt(color(s['Clr ']).slice(1),16);LIN.on=li;return[h>>16,h>>8&255,h&255];},ca=s=>[s.Opct==null?100:s.Opct],st=[];for(let i=0;i<=32;i++){let t=i/32;const q=o.Rvrs?1-t:t,r=at(cs,q*N,cc),a=ts.length?at(ts,q*N,ca)[0]/100:1;st.push([t,`rgba(${r.map(v=>Math.round(lg(v))).join()},${a})`]);}
  b=b||{x:0,y:0,w:W,h:H};const off=o.Ofst||{},cx=b.x+b.w/2+b.w*(off.Hrzn||0)/100,cy=b.y+b.h/2+b.h*(off.Vrtc||0)/100,a=(o.Angl==null?90:o.Angl)*Math.PI/180,sc=(o['Scl ']==null?100:o['Scl '])/100,co=Math.cos(a),si=Math.sin(a),half=Math.min(Math.abs(b.w/2/(co||1e-9)),Math.abs(b.h/2/(si||1e-9)))*sc,ty=o.Type;let g;
  if(ty==='Rdl ')g=x.createRadialGradient(cx,cy,0,cx,cy,Math.max(1,half));else if(ty==='Angl')g=x.createConicGradient(-a,cx,cy);else g=x.createLinearGradient(cx-co*half,cy+si*half,cx+co*half,cy-si*half);
  if(ty==='Rflc'){for(const[t,s]of st){g.addColorStop(.5+t/2,s);g.addColorStop(.5-t/2,s);}}else for(const[t,s]of ty==='Angl'?st.map(([t,s])=>[1-t,s]).reverse():st)g.addColorStop(t,s);
  if(ty==='Dmnd')return null;x.fillStyle=g;x.fillRect(0,0,W,H);return c;}
const lab=(L,a,b)=>{const fy=(L+16)/116,fx=fy+a/500,fz=fy-b/200,f=t=>t>6/29?t*t*t:(t-4/29)*108/841,X=.9642*f(fx),Y=f(fy),Z=.8249*f(fz),g=v=>255*(v<=.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055);
  return[g(3.1338561*X-1.6168667*Y-.4906146*Z),g(-.9787684*X+1.9161415*Y+.033454*Z),g(.0719453*X-.2289914*Y+1.4052427*Z)].map(v=>v>0?Math.min(255,v):0);};
window.rabyPsdX={LIN,stops,patterns,tile,WP,basic,engine,text,path,trace,mask,simple,effects,gradient,color,lab};
})();
