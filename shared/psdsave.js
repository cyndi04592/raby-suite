/* 芮比 PSD 寫檔器：零套件。rabyPsd.write({w,h,ppi,layers,merged}) → Promise<Blob>
   目標是 2012 年的 Photoshop CS6 也開得起來：版本 1（超過 30000 像素或 2GB 才用版本 2＝PSB）、8 位元 RGB、只用 RLE 壓縮，只寫 CS6 就有的圖層資料，不寫任何新版才有的區塊。
   layers 由下往上：{kind:'pixel',name,left,top,canvas,opacity,blend,visible,clip,mask:{left,top,canvas,def},range}
     {kind:'group',…,pass:true＝穿透,kids:[…]}、{kind:'adjust',…,adj:[[鍵,位元組]…]}。遮罩的不透明＝顯示。
   rabyPsd.adj(k,p)：把芮比的調整設定換成 Photoshop 的調整圖層；不能換的回傳 null（呼叫的人要改畫成圖片）。 */
(function(){
'use strict';
const KEY={'source-over':'norm','multiply':'mul ','screen':'scrn','overlay':'over','darken':'dark','lighten':'lite','color-dodge':'div ','color-burn':'idiv','hard-light':'hLit','soft-light':'sLit','difference':'diff','exclusion':'smud','hue':'hue ','saturation':'sat ','color':'colr','luminosity':'lum ','linear-light':'lLit','dissolve':'diss','linear-burn':'lbrn','vivid-light':'vLit','pin-light':'pLit','hard-mix':'hMix','darker-color':'dkCl','lighter-color':'lgCl','subtract':'fsub','divide':'fdiv','lighter':'lddg'};
/* 會自己長大的位元組 */
function W(n){let b=new Uint8Array(n||256),v=new DataView(b.buffer),p=0;
  const need=k=>{if(p+k<=b.length)return;const c=new Uint8Array(Math.max(b.length*2,p+k));c.set(b);b=c;v=new DataView(b.buffer);};
  const o={u8:x=>{need(1);b[p++]=x;return o;},i16:x=>{need(2);v.setInt16(p,x);p+=2;return o;},u16:x=>{need(2);v.setUint16(p,x);p+=2;return o;},i32:x=>{need(4);v.setInt32(p,x);p+=4;return o;},u32:x=>{need(4);v.setUint32(p,x);p+=4;return o;},
    f32:x=>{need(4);v.setFloat32(p,x);p+=4;return o;},f64:x=>{need(8);v.setFloat64(p,x);p+=8;return o;},s:x=>{for(let i=0;i<x.length;i++)o.u8(x.charCodeAt(i));return o;},raw:a=>{need(a.length);b.set(a,p);p+=a.length;return o;},
    uni:x=>{o.u32(x.length);for(let i=0;i<x.length;i++)o.u16(x.charCodeAt(i));return o;},pad:k=>{while(p%k)o.u8(0);return o;},len:()=>p,out:()=>b.slice(0,p)};
  return o;}
/* PackBits：一列一列壓，列長度表放前面 */
function rle(src,w,h){const cnt=new Uint8Array(h*2),row=w+Math.ceil(w/128)+2;let b=new Uint8Array(Math.max(1024,Math.ceil(w*h/4)+row)),p=0;
  for(let y=0;y<h;y++){if(p+row>b.length){const c=new Uint8Array(Math.max(b.length*2,p+row));c.set(b);b=c;}
    const s0=p,e=(y+1)*w;let i=y*w;
    while(i<e){const c=src[i];let j=i+1;const m=Math.min(e,i+128);while(j<m&&src[j]===c)j++;
      if(j-i>=3||(j-i===2&&j===e)){b[p++]=(257-(j-i))&255;b[p++]=c;i=j;continue;}
      j=i;while(j<m&&!(j+2<e&&src[j]===src[j+1]&&src[j]===src[j+2]))j++;
      b[p++]=j-i-1;for(;i<j;i++)b[p++]=src[i];}
    const n=p-s0;cnt[y*2]=n>>8;cnt[y*2+1]=n&255;}
  return{cnt,data:b.slice(0,p)};}
const planes=cv=>{const w=cv.width,h=cv.height,d=cv.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data,n=w*h,P=[0,1,2,3].map(()=>new Uint8Array(n));for(let i=0,j=0;i<n;i++,j+=4){P[0][i]=d[j];P[1][i]=d[j+1];P[2][i]=d[j+2];P[3][i]=d[j+3];}return P;};
const alphaOf=cv=>{const w=cv.width,h=cv.height,d=cv.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data,a=new Uint8Array(w*h);for(let i=0;i<a.length;i++)a[i]=d[i*4+3];return a;};
/* 圖層名稱以 luni（萬國碼）為準；舊欄位只放英數，中文放進去在別的語系會變亂碼 */
const ascii=(s,i)=>{const t=String(s).replace(/[^\x20-\x7e]/g,'').trim().slice(0,60);return t||'Layer '+i;};
/* ---------- 描述格式（黑白、自然飽和度、亮度對比用） ---------- */
function desc(items,cls){const o=W();const id=k=>{if(k.length===4)o.u32(0).s(k);else o.u32(k.length).s(k);};
  const obj=(it,c)=>{o.uni('\0');id(c);o.u32(it.length);for(const[k,t,v]of it){id(k);o.s(t);if(t==='long')o.i32(v);else if(t==='doub')o.f64(v);else if(t==='bool')o.u8(v?1:0);else if(t==='TEXT')o.uni(v+'\0');else if(t==='Objc')obj(v[1],v[0]);}};
  o.u32(16);obj(items,cls||'null');return o.pad(4).out();}
const R=Math.round,cl=(v,a,b)=>Math.max(a,Math.min(b,R(+v||0)));
const hex=h=>{h=String(h||'#000').replace('#','');if(h.length===3)h=h.split('').map(c=>c+c).join('');const n=parseInt(h,16)||0;return[n>>16&255,n>>8&255,n&255];};
const BANDS=[[315,345,15,45],[15,45,75,105],[75,105,135,165],[135,165,195,225],[195,225,255,285],[255,285,315,345]];
function levels(p,chs){const o=W();o.u16(2);const rec=q=>o.i16(cl(q.bk,0,253)).i16(cl(q.wh??255,2,255)).i16(cl(q.ol,0,255)).i16(cl(q.oh??255,0,255)).i16(cl(q.ga??100,10,999)),I={};rec(p);for(let i=0;i<28;i++)rec(chs&&i<3?chs[i]:I);return o.pad(4).out();}
function curves(pts){const ks=Object.keys(pts).map(Number).sort((a,b)=>a-b),o=W();if(!ks.length){ks.push(0);pts={0:[[0,0],[255,255]]};}
  const put=k=>{const a=pts[k].slice().sort((x,y)=>x[0]-y[0]).slice(0,19);o.u16(a.length);a.forEach(q=>o.u16(cl(q[1],0,255)).u16(cl(q[0],0,255)));};
  let m=0;ks.forEach(k=>m|=1<<k);o.u8(0).u16(1).u32(m);ks.forEach(put);o.s('Crv ').u16(4).u32(ks.length);ks.forEach(k=>{o.u16(k);put(k);});return o.pad(4).out();}
/* 自然飽和度、色彩平衡、相片濾鏡故意不寫：我們的算法跟 Photoshop 差很多（實測平均差 18～35），寫成調整圖層打開顏色會跑掉 */
function adj(k,p,lut){
  const z=()=>new Uint8Array(0);
  switch(k){
    case'inv':return[['nvrt',z()]];
    case'po':return[['post',W().u16(cl(p.n,2,255)).u16(0).out()]];
    case'th':return[['thrs',W().u16(cl(p.v,1,255)).u16(0).out()]];
    case'bc':{const old=W().i16(cl(p.br,-150,150)).i16(cl(p.ct,-100,100)).i16(127).u8(0).u8(0).out();
      return[['brit',old],['CgEd',desc([['Vrsn','long',1],['Brgh','long',cl(p.br,-150,150)],['Cntr','long',cl(p.ct,-100,100)],['means','long',127],['Lab ','bool',false],['useLegacy','bool',!!p.legacy],['Auto','bool',false]])]];}
    case'ex':return[['expA',W().u16(1).f32(+p.ev||0).f32(+p.of||0).f32(+p.gm||1).pad(4).out()]];
    case'lv':return[['levl',levels(p,p.chs)]];
    case'tm':{/* 色溫＝每個顏色整條往上或往下平移，用色階寫得一模一樣 */
      const t=+p.t||0,n=+p.n||0,sh=v=>{v=R(v);return v>=0?{bk:0,wh:255-v,ol:v,oh:255}:{bk:-v,wh:255,ol:0,oh:255+v};};return[['levl',levels({},[sh(t*.5+n*.2),sh(-n*.4),sh(-t*.5+n*.2)])]];}
    case'cv':{if(p.pts&&Object.keys(p.pts).length){for(const q of Object.values(p.pts))if(q.length<2)return null;return[['curv',curves(p.pts)]];}
      /* 我們的五點曲線彎法跟 Photoshop 不同：多取幾個點，畫出來才一樣 */
      if(!lut)return null;const a=[];for(let i=0;i<=15;i++)a.push([i*17,lut[i*17]]);return[['curv',curves({0:a})]];}
    case'hs':{const o=W(),b=p.bands||[],h0=R(+p.hue||0),hue=((h0+180)%360+360)%360-180,ck=!!p.cz;o.u16(2).u8(ck?1:0).u8(0);
      o.i16(ck?(hue+360)%360:0).i16(ck?cl(p.sa,0,100):25).i16(ck?cl(p.li,-100,100):0);o.i16(ck?0:hue).i16(ck?0:cl(p.sa,-100,100)).i16(ck?0:cl(p.li,-100,100));
      if(b.length>6)return null;const slot=BANDS.map(r=>[...r,0,0,0]),used=new Set(),rest=[];
      for(const q of b){const i=BANDS.findIndex((r,j)=>!used.has(j)&&r.every((v,c)=>v===q[c]));if(i>=0){slot[i]=q;used.add(i);}else rest.push(q);}
      for(const q of rest){let i=0;while(used.has(i))i++;slot[i]=q;used.add(i);}
      slot.forEach(q=>q.forEach(v=>o.i16(R(v))));return[['hue2',o.pad(4).out()]];}
    case'bw':{if(p.re==null&&p.r!=null)return null;const D={re:40,ye:60,gr:40,cy:60,bl:20,ma:80},g=n=>cl(p[n]??D[n],-200,300);
      return[['blwh',desc([['Rd  ','long',g('re')],['Yllw','long',g('ye')],['Grn ','long',g('gr')],['Cyn ','long',g('cy')],['Bl  ','long',g('bl')],['Mgnt','long',g('ma')],['useTint','bool',false],['tintColor','Objc',['RGBC',[['Rd  ','doub',225],['Grn ','doub',211],['Bl  ','doub',179]]]],['bwPresetKind','long',1],['blackAndWhitePresetFileName','TEXT','']])]];}
    case'sc':{const o=W();o.u16(1).u16(p.abs?1:0);for(let i=0;i<4;i++)o.i16(0);['re','ye','gr','cy','bl','ma','wh','ne','bk'].forEach(n=>{const v=(p.v||{})[n]||[0,0,0,0];for(let i=0;i<4;i++)o.i16(cl(v[i],-100,100));});return[['selc',o.pad(4).out()]];}
    case'cm':{const o=W(),m=p.mono?1:0;o.u16(1).u16(m);const row=(a,b,c)=>o.i16(cl(a,-200,200)).i16(cl(b,-200,200)).i16(cl(c,-200,200)).i16(0).i16(0);if(m){row(p.rr,p.rg,p.rb);row(0,100,0);row(0,0,100);}else{row(p.rr,p.rg,p.rb);row(p.gr,p.gg,p.gb);row(p.br,p.bg,p.bb);}row(0,0,0);return[['mixr',o.pad(4).out()]];}
    case'gm':{const st=(p.st&&p.st.length>=2?p.st:[[0,p.lo||'#1b1464'],[.5,p.mid||'#ff4d8d'],[1,p.hi||'#fff3b0']]).map(s=>[+s[0],s[1]]).sort((a,b)=>a[0]-b[0]);if(p.sm)return null;
      const o=W();o.u16(1).u8(p.rev?1:0).u8(0).uni('Raby\0').u16(st.length);st.forEach(s=>{const c=hex(s[1]);o.u32(R(s[0]*4096)).u32(50).u16(0).u16(c[0]*257).u16(c[1]*257).u16(c[2]*257).u16(0).u16(0);});
      o.u16(2);[0,4096].forEach(x=>o.u32(x).u32(50).u16(100));o.u16(2).u16(0).u16(32).u16(0).u32(0).u16(0).u16(0).u32(2048).u16(3);for(let i=0;i<4;i++)o.u16(0);for(let i=0;i<4;i++)o.u16(32768);o.u16(0);return[['grdm',o.pad(4).out()]];}
  }
  return null;}
/* sRGB 色彩描述檔（自己產生）：公司的 Photoshop 工作色域不是 sRGB 時，顏色才不會跑 */
function icc(){const be=(a,v,n)=>{for(let i=n-1;i>=0;i--)a.push((v>>>(i*8))&255);},st=(a,s)=>{for(const c of s)a.push(c.charCodeAt(0));},fx=(a,v)=>be(a,R(v*65536)|0,4);
  const xyz=(x,y,z)=>{const a=[];st(a,'XYZ ');be(a,0,4);fx(a,x);fx(a,y);fx(a,z);return a;},name='sRGB IEC61966-2.1',ds=[];st(ds,'desc');be(ds,0,4);be(ds,name.length+1,4);st(ds,name);for(let i=0;i<79;i++)ds.push(0);
  const cp=[];st(cp,'text');be(cp,0,4);st(cp,'No copyright, use freely');cp.push(0);
  const tr=[];st(tr,'curv');be(tr,0,4);be(tr,1024,4);for(let i=0;i<1024;i++){const v=i/1023;be(tr,R((v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4))*65535),2);}
  const T=[['desc',ds],['cprt',cp],['wtpt',xyz(.9642,1,.8249)],['rXYZ',xyz(.4361,.2225,.0139)],['gXYZ',xyz(.3851,.7169,.0971)],['bXYZ',xyz(.1431,.0606,.7141)],['rTRC',tr]],base=132+12*9,data=[],ent=[];
  for(const[s,b]of T){while(data.length%4)data.push(0);ent.push([s,base+data.length,b.length]);for(const x of b)data.push(x);}const t=ent[ent.length-1];ent.push(['gTRC',t[1],t[2]],['bTRC',t[1],t[2]]);while(data.length%4)data.push(0);
  const h=[];be(h,base+data.length,4);be(h,0,4);be(h,0x02100000,4);st(h,'mntrRGB XYZ ');[2026,1,1,0,0,0].forEach(v=>be(h,v,2));st(h,'acsp');for(let i=0;i<28;i++)h.push(0);fx(h,.9642);fx(h,1);fx(h,.8249);while(h.length<128)h.push(0);be(h,ent.length,4);
  for(const[s,o,n]of ent){st(h,s);be(h,o,4);be(h,n,4);}return Uint8Array.from(h.concat(data));}
function resources(ppi,more){const o=W(),add=(id,b)=>{o.s('8BIM').u16(id).u16(0).u32(b.length).raw(b);if(b.length%2)o.u8(0);},fx=R(ppi*65536);
  add(1005,W().u32(fx).u16(1).u16(2).u32(fx).u16(1).u16(2).out());add(1039,icc());add(1057,W().u32(1).u8(1).uni('Raby PS').uni('Raby PS').u32(1).out());
  (more||[]).forEach(([id,b,name])=>{if(!name)return add(id,b);const u=unescape(encodeURIComponent(name)).slice(0,250);o.s('8BIM').u16(id).u8(u.length).s(u);if(u.length%2===0)o.u8(0);o.u32(b.length).raw(b);if(b.length%2)o.u8(0);});return o.out();}

async function write(o){
  const{w,h}=o,psb=!!o.psb||w>30000||h>30000;/* 超過 PSD 上限（30000 像素、2GB）自動改成大型文件格式 PSB：長度欄位變 8 個位元組 */if(!(w>0&&h>0))throw new Error('畫布大小不對');const big=(q,n)=>{if(psb)q.u32(Math.floor(n/4294967296));return q.u32(n);},wide=b=>{const o=new Uint8Array(b.length*2);for(let i=0,j=0;i<b.length;i+=2,j+=4){o[j+2]=b[i];o[j+3]=b[i+1];}return o;},
    chan=(src,w,h)=>{if(!w||!h)return new Uint8Array(2);const r=rle(src,w,h),c=psb?wide(r.cnt):r.cnt,o=new Uint8Array(2+c.length+r.data.length);o[1]=1;o.set(c,2);o.set(r.data,2+c.length);return o;};
  const recs=[];/* 由下往上：群組＝底線記錄、裡面的圖層、群組本身 */
  (function walk(L){for(const l of L){if(l.kind==='group'){recs.push({end:true});walk(l.kids);}recs.push(l);}})(o.layers);
  const head=W(),data=[];let id=0,n=0;head.i16(0);
  for(const l of recs){
    if(o.step)await o.step(++n,recs.length);
    let x=l.left|0,y=l.top|0,cw=0,ch=0,c;
    if(l.kind==='pixel'&&l.canvas){cw=l.canvas.width;ch=l.canvas.height;const P=planes(l.canvas);c=[[-1,chan(P[3],cw,ch)],[0,chan(P[0],cw,ch)],[1,chan(P[1],cw,ch)],[2,chan(P[2],cw,ch)]];}
    else{x=y=0;c=[-1,0,1,2].map(i=>[i,new Uint8Array(2)]);}
    const m=l.mask;if(m)c.push([-2,chan(alphaOf(m.canvas),m.canvas.width,m.canvas.height)]);
    head.i32(y).i32(x).i32(y+ch).i32(x+cw).u16(c.length);c.forEach(([i,b])=>{head.i16(i);big(head,b.length);data.push(b);});
    const bk=l.end?'norm':KEY[l.blend]||'norm',key=l.kind==='group'&&l.pass?'pass':bk,add=l.kind==='pixel'&&bk==='lddg';
    head.s('8BIM').s(key).u8(l.end||add?255:cl((l.opacity??1)*255,0,255)).u8(l.clip?1:0).u8((l.visible===false?2:0)|8|(l.kind==='pixel'?0:16)).u8(0);
    const e=W();
    if(m)e.u32(20).i32(m.top|0).i32(m.left|0).i32((m.top|0)+m.canvas.height).i32((m.left|0)+m.canvas.width).u8(m.def===0?0:255).u8(m.flags||0).u16(0);else e.u32(0);
    e.u32(40);const r=l.range||[0,0,255,255,0,0,255,255];r.forEach(v=>e.u8(cl(v,0,255)));for(let i=0;i<8;i++)e.u8(0).u8(0).u8(255).u8(255);
    const nm=l.end?'</Layer group>':String(l.name||'圖層').slice(0,200),a=ascii(nm,n);e.u8(a.length).s(a).pad(4);
    const blk=(k,b)=>e.s('8BIM').s(k).u32(b.length).raw(b);
    if(l.sep)blk('clbl',new Uint8Array(4));if(l.adj)l.adj.forEach(([k,b])=>blk(k,b));if(l.tags)l.tags.forEach(([k,b])=>blk(k,b));
    /* 半透明的算法要跟瀏覽器一樣（Photoshop 27 實測）：這三種模式要關掉「透明度形成圖層形狀」，線性加亮要改用填滿不透明度 */
    if(l.kind==='pixel'&&(bk==='idiv'||bk==='div '||bk==='diff'))blk('tsly',new Uint8Array(4));
    if(add||l.fill!=null&&l.fill<1)blk('iOpa',new Uint8Array([cl((l.fill??1)*(add?l.opacity??1:1)*255,0,255),0,0,0]));
    blk('luni',W().uni(nm).pad(4).out());blk('lyid',W().u32(++id).out());
    if(l.end)blk('lsct',W().u32(3).out());else if(l.kind==='group')blk('lsct',W().u32(1).s('8BIM').s(key).out());
    const eb=e.out();head.u32(eb.length).raw(eb);}
  /* 合併後的整張圖：沒有圖層功能的軟體、縮圖、舊程式都看這張；有透明的地方墊白底，另外存透明度 */
  const P=planes(o.merged),nPix=w*h;let clear=false;for(let i=0;i<nPix;i++)if(P[3][i]!==255){clear=true;break;}
  if(clear)for(let i=0;i<nPix;i++){const a=P[3][i];if(a!==255)for(let c=0;c<3;c++)P[c][i]=R((P[c][i]*a+255*(255-a))/255);}
  const mc=(clear?[0,1,2,3]:[0,1,2]).map(i=>rle(P[i],w,h));
  const hb=head.out();new DataView(hb.buffer).setInt16(0,clear?-recs.length:recs.length);
  let li=hb.length;data.forEach(b=>li+=b.length);const odd=li%4?4-li%4:0,none=!recs.length;
  const top=W();top.s('8BPS').u16(psb?2:1).u32(0).u16(0).u16(clear?4:3).u32(h).u32(w).u16(8).u16(3).u32(0);const rs=resources(o.ppi||72,o.res);top.u32(rs.length).raw(rs);
  const pt=!none&&o.patt&&o.patt.length?W().s('8BIM').s('Patt').u32(o.patt.length).raw(o.patt).pad(4).out():new Uint8Array(0);/* 智慧型物件的原檔 */const lk=!none&&o.links||[],ln=lk.reduce((s,b)=>s+b.length,0),lh=ln?(q=>big(q.s('8BIM').s('lnk2'),ln).out())(W()):new Uint8Array(0);
  if(none)big(top,0);else big(big(top,(psb?8:4)+li+odd+4+pt.length+lh.length+ln),li+odd);
  const parts=[top.out()];if(!none)parts.push(hb,...data,new Uint8Array(odd+4),pt,lh,...lk);
  parts.push(new Uint8Array([0,1]),...mc.map(q=>psb?wide(q.cnt):q.cnt),...mc.map(q=>q.data));
  const total=parts.reduce((s,b)=>s+b.length,0);if(total>2e9&&!psb)return write({...o,psb:true});
  const out=new Blob(parts,{type:'image/vnd.adobe.photoshop'});out.psb=psb;return out;}
window.rabyPsd=Object.assign(window.rabyPsd||{},{write,adj});
})();
