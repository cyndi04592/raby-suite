'use strict';
/* AI 從頭設計的版面（v463 起；v564 重做成範本那套風格）：AI 只負責想文案和挑風格，位置、大小、字型、字距由這裡算，所以用哪一家的 AI 都不會跑版。
   rabyLayout.sys、ask(要求)＝問 AI 的話；parse(回答)→設計單；clean(設計單, 要求)＝拿掉 AI 自己編的數字、補好欄位；
   compose(設計單, 寬, 高, 量字寬)→步驟（bg、add，跟 AI 自己下的一樣，一步一步做給使用者看）。
   畫面跟修圖的 12 款範本同一套：滿版的示範畫面（shared/scenes，自己算的 3D 靜物，點兩下可以換成自己的照片），字排在上面的留白；
   一個主色加一個點綴色，字只用襯線＋無襯線。使用者說要放自己的照片時，改成一塊照片位置，字都在外面。 */
(function(){
/* 風格：fam＝字的排法（mono 襯線斜體、dark 黑金、wa 直排明體、candy 粗黑體）；scene＝示範畫面；
   bg 底色、ink 主要的字、ac 小標和點綴、soft 小字、hero 大標（沒寫就用 ink）、btn 按鈕上的字；
   z＝畫面上方到第幾成是空的（方形、直式、橫式三張圖各一個），字只能排在這裡面；g＝連做兩張時可以互換的同類 */
const LOOK={
 mono1:['奶油黃。保養品、精華、乳液、瓶裝商品',{fam:'mono',al:'l',bg:'#f0d684',ink:'#5d4208',ac:'#6b4d0c',soft:'#6b4d0c',btn:'#fff6d8',z:[.37,.51,.37],g:'beauty'}],
 mono2:['霧綠。乳霜、面霜、有機、清新、天然',{fam:'mono',bg:'#b0c4a8',ink:'#2a4227',ac:'#2f4a2c',soft:'#2f4a2c',btn:'#eef4ea',z:[.33,.49,.33],g:'beauty'}],
 mono3:['粉紅。唇膏、彩妝、美妝、母親節、情人節',{fam:'mono',bg:'#ecc4c0',ink:'#7a1f33',ac:'#7a1f33',soft:'#6a1a2c',btn:'#fdeeee',z:[.37,.51,.44],g:'beauty'}],
 cafe:['拿鐵色。咖啡、下午茶、烘焙、早午餐、甜點店',{fam:'mono',bg:'#e6d1a4',ink:'#3f2413',ac:'#5a3519',soft:'#5a3519',btn:'#fbf1e4',z:[.42,.54,.42],g:'cafe'}],
 sky:['淡藍。夏天、旅遊、科技、清爽、徵才、公告、診所',{fam:'mono',bg:'#e2e9ef',ink:'#16324a',ac:'#1d4263',soft:'#1d4263',btn:'#f1f7fc',z:[.4,.53,.44],g:'plain'}],
 festive:['大紅配金。過年、春節、喜慶、年終、開幕',{fam:'mono',bg:'#e23024',ink:'#fff3d6',ac:'#ffe3a6',soft:'#ffecc4',btn:'#b3201a',z:[.38,.52,.37],g:'red'}],
 dark1:['黑底配紅金。香水、香氛、精品',{fam:'dark',bg:'#0c0a09',ink:'#e6c98f',ac:'#d9b97c',soft:'#cdb690',btn:'#0c0a09',z:[.46,.56,.46],g:'luxe'}],
 dark2:['墨綠黑。酒、威士忌、典藏、酒吧',{fam:'dark',bg:'#07100c',ink:'#e6c98f',ac:'#d9b97c',soft:'#cdb690',btn:'#07100c',z:[.33,.48,.33],g:'bar'}],
 dark3:['黑金。會員、尾牙、高級、珠寶、頂級保養',{fam:'dark',bg:'#0b0a09',ink:'#e6c98f',ac:'#d9b97c',soft:'#cdb690',btn:'#0b0a09',z:[.27,.44,.39],g:'luxe'}],
 moon:['深藍配金。中秋、月亮、夜晚、禮盒、星空',{fam:'dark',bg:'#060609',ink:'#ecd29a',ac:'#dcbc7c',soft:'#d2c3a0',btn:'#060609',z:[.34,.5,.34],g:'moon'}],
 wa1:['和風留白、窗光。選物、茶、冬季、質感生活、花藝',{fam:'wa',bg:'#d9d5cd',ink:'#28231f',ac:'#28231f',soft:'#3a342e',hero:'#28231f',seal:'#bf2a1c',btn:'#f6efe6',z:[.42,.56,.46],zr:[.56,.6,.9],g:'wa'}],
 wa2:['白底紅日。新年、公告、餐廳、拉麵、日式料理、休假通知',{fam:'wa',flat:1,bg:'#efede8',ink:'#28231f',ac:'#28231f',soft:'#3a342e',seal:'#c63a22',btn:'#f6efe6',z:[.27,.44,.41],g:'wa2'}],
 wa3:['禪、石頭。療癒、瑜珈、SPA、引言、靜心、按摩',{fam:'wa',bg:'#d6d2ca',ink:'#28231f',ac:'#28231f',soft:'#3a342e',seal:'#bf2a1c',btn:'#f6efe6',z:[.5,.56,.48],zr:[.5,.56,.5],side:'l',g:'wa'}],
 candy1:['糖果粉。新色、夏日、可愛、親子、玩具、兒童',{fam:'candy',bg:'#f3d9d6',ink:'#8f2233',ac:'#b3364a',soft:'#8f2233',hero:'#d81f3a',btn:'#ffffff',z:[.4,.54,.41],g:'pop'}],
 candy2:['薄荷綠配櫻桃紅。快閃、水果、飲料、冰品、季節限定',{fam:'candy',bg:'#b9e4d4',ink:'#14503f',ac:'#14503f',soft:'#14503f',hero:'#c81e3c',btn:'#ffffff',z:[.41,.54,.42],g:'pop'}],
 candy3:['淡紫階梯。市集、活動、徵才、課程、講座、比賽',{fam:'candy',bg:'#d2cbee',ink:'#4b2f8f',ac:'#4b2f8f',soft:'#4b2f8f',hero:'#4b2f8f',btn:'#ffffff',z:[.44,.56,.46],g:'pop'}],
 gift:['粉底紅禮物盒。特賣、週年慶、買一送一、優惠、折扣、會員禮、抽獎、聖誕',{fam:'candy',bg:'#f3ebe8',ink:'#8c1d2c',ac:'#b12b3d',soft:'#8c1d2c',hero:'#d3202f',btn:'#ffffff',z:[.45,.57,.45],g:'sale'}]};
const list=o=>Object.keys(o).map(k=>k+'＝'+o[k][0]).join('；');
const sys='你是廣告設計的創意總監，做 2026 年日本、韓國商業設計那種乾淨、留白多的海報。看使用者的要求，決定文案和風格，排版會由程式照專業規格處理。只輸出一個 JSON 物件，第一個字就是 {，不要其他文字：\n{"title":"主標題","en":"","sub":"副標","eyebrow":"ENGLISH","lines":["資訊一"],"cta":"","look":"mono2","seal":"","photo":false,"extra":""}\ntitle：最重要的那一件事，2 到 8 個字，有優惠就直接寫優惠（例如「買一送一」），不要標點；5 個字以上就在適合換行的詞中間放一個空格（例如「門市夥伴 招募」）。en：英文大標，1 到 2 個單字，像商品名或一個氣氛（例如 Butter Glow、NOIR、POP-UP），會排成畫面上最大的字；只有商品、品牌、氣氛類才寫，特賣、徵才、公告、通知給 ""。sub：補一句通順的話，6 到 14 個字，說清楚是誰或什麼活動（例如「咖啡店週年慶，全館同享」），不要重複 title，不要疊字、不要空泛的形容詞。eyebrow：英文小標，2 到 3 個單字，全部大寫，要跟主題有關。lines：只放使用者有寫的資訊（時間、地點、條件、職缺），照他的意思寫、不要多加，一項一行、最多 4 項、每項 18 字以內，沒有就給 []。cta：按鈕的字，6 字以內；使用者有要按鈕，或是要人報名、購買、應徵才寫，不然給 ""。\nlook 選一個最貼近主題和氣氛的，使用者說了顏色就選最接近的：'+list(LOOK)+'。\nseal：一個中文字的小印章（例如「茶」「選」「禪」），只有和風的風格才寫，其他給 ""。photo：使用者說要放照片、商品照才給 true。extra：使用者有指定、但上面欄位都放不進去的要求，原句抄下來，沒有就給 ""。\n所有中文用台灣繁體。使用者沒給的日期、價格、折扣、電話、地址、網址、店名絕對不可以自己編，寧可不放。';
const ask=q=>'使用者的要求：'+q;
function parse(t){const s=String(t||''),a=s.indexOf('{'),b=s.lastIndexOf('}');if(a<0||b<=a)return null;let j;try{j=JSON.parse(s.slice(a,b+1));}catch(e){try{j=JSON.parse(s.slice(a,b+1).replace(/,\s*([}\]])/g,'$1'));}catch(x){return null;}}return j&&typeof j==='object'&&typeof j.title==='string'&&j.title.trim()?j:null;}
const digits=x=>String(x).normalize('NFKC').match(/\d+/g)||[],T=(v,n)=>(typeof v==='string'?v:'').replace(/\\n/g,'\n').replace(/[ \t]+/g,' ').trim().slice(0,n);
const OFFER=/[0-9０-９]|送一|折|免費|特價|優惠|半價|免運|加碼/;
/* 使用者沒給的數字整句不要；欄位不在清單裡就換成最合的 */
function clean(b,q){q=String(q||'');const ok=new Set(digits(q).map(Number)),real=x=>digits(x).every(n=>ok.has(+n)),keep=(v,n)=>{const s=T(v,n);return s&&real(s)?s:'';};
  const words=k=>LOOK[k][0].split(/[、，。]/).filter(w=>w.length>1),hit=()=>{let best='',m=0;for(const k in LOOK){const n=words(k).filter(w=>q.includes(w)).length;if(n>m){m=n;best=k;}}return best;};
  const r={title:keep(b.title,16).replace(/[，。！!、]+$/,''),sub:keep(b.sub,24),eyebrow:keep(b.eyebrow,28).toUpperCase(),cta:/按鈕|報名|預約|預購|訂購|購買|選購|應徵|徵才|招募|徵人|訂位|下單/.test(q)?keep(b.cta,8):'',lines:(Array.isArray(b.lines)?b.lines:[]).map(x=>keep(x,28)).filter(Boolean).slice(0,4)};
  if(!r.title){r.title=r.sub||T(q.split(/[，。,\s]/)[0],8);if(r.title===r.sub)r.sub='';}
  if(/[\u4e00-\u9fff]/.test(r.eyebrow))r.eyebrow='';const same=x=>x.replace(/[\s，、]/g,'');if(same(r.sub)===same(r.title))r.sub='';r.lines=r.lines.filter(x=>!same(r.title).includes(same(x)));/* 副標和資訊講同一件事：資訊有兩項以上就拿掉副標，不然拿掉那一項 */
  if(r.sub&&r.lines.some(x=>same(r.sub).includes(same(x)))){if(r.lines.length>1)r.sub='';else r.lines=[];}
  /* 英文大標：只收英文字，有優惠（數字、折、送）時優惠才是主角，英文退成小標 */
  let en=keep(b.en,20).replace(/\s+/g,' ');if(!/^[A-Za-z][A-Za-z0-9\u00c0-\u024f .'&°\-]{1,19}$/.test(en)||en.split(' ').length>3)en='';if(en&&OFFER.test(r.title)){if(!r.eyebrow)r.eyebrow=en.toUpperCase();en='';}if(en&&same(en).toUpperCase()===same(r.eyebrow))r.eyebrow='';r.en=en;
  const has=k=>typeof k==='string'&&Object.hasOwn(LOOK,k);/* AI 挑的風格跟使用者說的完全沒關係、清單裡又有對得上的，就換掉 */const rel=k=>words(k).some(w=>q.includes(w)),h0=hit();r.look=has(b.look)&&(rel(b.look)||!h0)?b.look:h0||'sky';
  r.seal=LOOK[r.look][1].fam==='wa'&&/^[\u4e00-\u9fff]$/.test(T(b.seal,2))?T(b.seal,2):'';r.photo=b.photo===true&&/照片|相片|圖片|商品圖|商品照|產品圖|人像/.test(q);r.extra=T(b.extra,200);return r;}
/* 標題斷行：盡量兩行一樣長 */
function rows(s,max){if(s.includes('\n'))return s.split('\n').map(x=>x.trim()).filter(Boolean).slice(0,3);if(/\s/.test(s)&&!/[A-Za-z]/.test(s)){/* 詞和詞能放同一行就放同一行（數字算半個字） */const len=x=>[...x].reduce((n,c)=>n+(/[!-~ ]/.test(c)?.55:1),0),o=[];for(const w of s.split(/\s+/)){const p=o[o.length-1],j=p&&p+(/[0-9]/.test(p.slice(-1)+w[0]+w[w.length-1]+p)?' ':'')+w;if(p&&len(j)<=max+.2)o[o.length-1]=j;else o.push(w);}if(o.length<4&&o.every(x=>len(x)<=max+.2))return o;s=s.replace(/\s+/g,'');}
  const n=[...s];if(n.length<=max||/[A-Za-z]{3}/.test(s))return[s];const k=Math.ceil(n.length/max),z=Math.ceil(n.length/k),o=[];for(let i=0;i<n.length;i+=z)o.push(n.slice(i,i+z).join(''));return o;}
/* 上面的留白放不下這麼多字時（字要縮到六成以下），改成主角畫面放在框裡、字在外面 */
function compose(b,W,H,measure){const r=make(b,W,H,measure,false);if(!b.photo&&r.k<.68){const f=make(b,W,H,measure,true);if(f.k>r.k)return f.st;}return r.st;}
function make(b,W,H,measure,framed){let kk=1;const K=LOOK[b.look][1],u=Math.min(W,H)/100,a=W/H,v=a<.68?'p':a>1.35?'w':'s',vi='spw'.indexOf(v),wide=v==='w',st=[];let fam=K.fam;
  const X=n=>+(n/W*100).toFixed(3),Y=n=>+(n/H*100).toFixed(3),add=(say,o)=>st.push({cmd:'add',say,args:o});
  const rect=(say,x,y,w,h,fill,o)=>add(say,{type:'rect',x:X(x+w/2),y:Y(y+h/2),w:X(w),h:Y(h),fill,...o,radius:o&&o.radius?X(o.radius):0});
  const wd=(t,f)=>Math.max(...String(t).split('\n').map(r=>measure(r,{...f,size:100})/100+[...r].length*(f.ls||0)));/* ls 用字級的倍數 */
  /* 有字距的字，最後一個字後面也會多一格，置中、靠右時要補回來才會真的對齊 */
  const text=(say,t,x,y,size,color,f,al)=>{const sh=(f.ls||0)*size/2;add(say,{type:'text',text:t,x:X(al==='l'?x:al==='r'?x+sh*2:x+sh),y:Y(y),size:X(size),color,weight:f.weight||400,font:f.font,italic:f.italic||undefined,ls:X((f.ls||0)*size),lh:f.lh||1.25,ax:al==='l'?'l':al==='r'?'r':undefined,align:al==='l'?'left':al==='r'?'right':'center',opacity:f.op,name:f.name});};
  st.push({cmd:'bg',say:'鋪背景',args:{color:K.bg}});
  const pill=fam==='dark'?{hollow:true,stroke:K.ac,strokeW:Math.max(1,.12*u),ink:K.ac}:{ink:K.btn},bf={weight:700,ls:.22},bs=2.1*u,bhh=5.8*u,bw=t=>wd(t,bf)*bs+7*u;
  /* 字可以用的範圍 */
  let zx=7*u,zw=W-14*u,zy=6.2*u,zb,al=K.al||'c';const hero=K.hero||K.ink;
  const ph=b.photo||framed,side=ph&&a>1.05,hole=o=>add(framed?'放主角畫面':'留照片位置',{type:'photo',scene:framed?b.look:undefined,fill:mix(K.bg,K.ink,.14),...o});
  if(ph){/* 要放自己的照片：一塊照片位置，字都在外面 */if(fam==='wa')fam='wa-h';
    if(side){const pw=W*.5;hole({x:X(W-pw/2-2.5*u),y:50,w:X(pw-5*u),h:Y(H-10*u)});zw=W-pw-14*u;zb=H-7*u;al=fam==='dark'||fam==='mono'||fam==='wa-h'?'l':al;}
    else zb=0;}
  else{/* 示範畫面蓋滿整張；圖是照比例放大到蓋滿，所以先算圖上的空白到畫布的哪裡 */
    const ia=[1,9/16,16/9][vi],ih=Math.max(W/ia,H),at=f=>f*ih-(ih-H)/2;add('放主角畫面',{type:'photo',scene:b.look,x:50,y:50,w:100,h:100,fill:K.bg});zb=at(K.z[vi])-2.5*u;
    if(fam==='dark'){rect('加一圈細金框',4*u,4*u,W-8*u,H-8*u,K.ac,{hollow:true,stroke:K.ac,strokeW:X(Math.max(1,.1*u)),opacity:.4,name:'細框'});zy=9*u;zx=10*u;zw=W-20*u;}
    if(fam==='wa'&&(K.flat||/[A-Za-z0-9０-９]/.test(b.title)||[...b.title.replace(/\s/g,'')].length>10))fam='wa-h';
    if(fam==='wa'){vertical(at);return{st,k:kk};}}
  /* 一欄字由上到下：小標、大標、短線、中文標題、副標、資訊、按鈕 */
  const L=[],P=(t,s,f,c,g,n,lh)=>L.push({t,s:s*u,f,c,g:g*u,n,lh:lh||1.3}),zt=b.title.replace(/\s+/g,'　'),big=v==='p'?1.12:1;
  const two=(E,f,cap)=>{if(!E.includes(' ')||wd(E,f)*cap*u<=zw*1.25)return E;const m=E.length/2,i=[...E].map((c,i)=>c===' '?i:-1).filter(i=>i>0).sort((x,y)=>Math.abs(x-m)-Math.abs(y-m))[0];return E.slice(0,i)+'\n'+E.slice(i+1);};
  const info=b.lines.length&&!(wide&&!ph)?(al==='c'&&b.lines.length<=3&&b.lines.join('').length<=(v==='p'?22:30)?b.lines.join('　'):b.lines.join('\n')):'';
  if(fam==='mono'){if(b.eyebrow)P(b.eyebrow,1.6,{weight:700,ls:.42},K.ac,0,'寫英文小標');
    if(b.en){P(two(b.en,{font:'didot',italic:true,weight:400},11.5),11.5*big,{font:'didot',italic:true,weight:400},K.ink,5,'放英文大標',1.08);if(al==='c')L.push({rule:1,w:6*u,h:.14*u,g:2*u});P(zt,3.3,{font:'serif',weight:700,ls:.3},K.ink,al==='c'?3.2:2.6,'放主標題');if(b.sub)P(b.sub,2.3,{weight:400,ls:.14},K.soft,2.4,'寫副標',1.5);}
    else{P(rows(b.title,6).join('\n'),8.6*big,{font:'serif',weight:900,ls:.06},K.ink,5.4,'放主標題',1.2);if(b.sub){L.push({rule:1,w:6*u,h:.14*u,g:2.6*u});P(b.sub,2.8,{font:'serif',weight:700,ls:.28},K.ink,3,'寫副標',1.5);}}
    if(info)P(info,2.1,{weight:400,ls:.12},K.soft,3,'寫活動資訊',1.85);}
  else if(fam==='dark'){if(b.eyebrow)P(b.eyebrow,1.5,{weight:400,ls:.5},K.ac,0,'寫英文小標');
    if(b.en){P(two(b.en.toUpperCase(),{font:'didot',weight:400,ls:.2},10.5),10.5*big,{font:'didot',weight:400,ls:.2},K.ink,5,'放英文大標',1.16);L.push({rule:1,w:5*u,h:.12*u,g:2.2*u});P(zt,2.6,{font:'serif',weight:400,ls:.55},K.soft,3.2,'放主標題');if(b.sub)P(b.sub,2.1,{weight:400,ls:.2,op:.85},K.soft,2.4,'寫副標',1.5);}
    else{P(rows(b.title,7).join('\n'),7.2*big,{font:'serif',weight:700,ls:.26},K.ink,5.6,'放主標題',1.3);if(b.sub){L.push({rule:1,w:5*u,h:.12*u,g:2.6*u});P(b.sub,2.4,{font:'serif',weight:400,ls:.5},K.soft,3.2,'寫副標',1.5);}}
    if(info)P(info,2,{weight:400,ls:.2,op:.9},K.soft,3,'寫活動資訊',1.9);}
  else if(fam==='wa-h'){if(b.eyebrow)P(b.eyebrow,1.5,{weight:700,ls:.6,op:.75},K.ac,0,'寫英文小標');
    P(rows(b.title,8).join('\n'),7*big,{font:'serif',weight:700,ls:.3},K.ink,5.2,'放主標題',1.3);if(b.sub||info)L.push({rule:1,w:5*u,h:.12*u,g:2.6*u});if(b.sub)P(b.sub,2.4,{font:'serif',weight:400,ls:.4},K.soft,2.8,'寫副標',1.5);
    if(info)P(info,2.1,{weight:400,ls:.14},K.soft,2.6,'寫活動資訊',1.85);}
  else{if(b.eyebrow)P(b.eyebrow,1.6,{weight:700,ls:.5},K.ac,0,'寫英文小標');
    if(b.en){const f={font:'black',weight:900};P(two(b.en.toUpperCase(),f,13.5/1.25),13.5*big,f,hero,4.6,'放英文大標',.94);P(zt,4.2,{weight:900,ls:.14},K.ink,3.2,'放主標題');if(b.sub)P(b.sub,2.4,{weight:700,ls:.2},K.soft,2.2,'寫副標',1.5);}
    else{const R=rows(b.title,[...b.title.replace(/\s/g,'')].length<=5?5:4);P(R.join('\n'),(R.length>1?10.5:12)*big,{weight:900,ls:.03},hero,4.8,'放主標題',1.14);if(b.sub)P(b.sub,3,{weight:900,ls:.22},K.ink,3,'寫副標',1.5);}
    if(info)P(info,2.2,{weight:700,ls:.18},K.soft,2.6,'寫活動資訊',1.8);}
  if(b.cta&&!(wide&&!ph))L.push({btn:1,t:b.cta,s:bs,h:bhh,w:bw(b.cta),g:3.4*u});
  /* 太寬的字縮到欄寬，整欄太高就一起縮 */
  const fitW=()=>{for(const i of L)if(i.t&&!i.btn){const s0=i.s;i.s=Math.min(i.s,zw/wd(i.t,i.f));if(i.s<3.6*u)kk=Math.min(kk,i.s/s0);}};
  const ht=i=>i.rule||i.btn?i.h:i.t.split('\n').length*i.s*i.lh,sum=()=>L.reduce((n,i)=>n+i.g+ht(i),0),over=()=>sum()>zb-zy+.5;fitW();
  /* 照片（或框起來的主角畫面）在下面：字多就把框縮矮一點，最少留三成高 */
  if(!zb){const hh=Math.max(H*.36,Math.min(H*.56,H-zy-sum()-3*u-9*u));st.splice(1,0,{cmd:'add',say:framed?'放主角畫面':'留照片位置',args:{type:'photo',scene:framed?b.look:undefined,anchor:'b',fill:mix(K.bg,K.ink,.14),x:50,y:Y(H-hh/2-5*u),w:X(W-10*u),h:Y(hh)}});zb=H-hh-5*u-4*u;}
  const sc=k=>{for(const i of L){if(i.s)i.s*=k;if(i.h&&!i.rule)i.h*=k;if(i.btn)i.w*=k;}};/* 放不下：先收間距，再整組一起縮（大標還是最大） */
  if(over()){const g0=L.reduce((n,i)=>n+i.g,0),g=Math.max(.68,1-(sum()-(zb-zy))/g0);for(const i of L)i.g*=g;if(over()){const k=(zb-zy)/sum();kk=Math.min(kk,k);sc(k);for(const i of L)i.g*=k;}}
  const cx=al==='l'?zx:zx+zw/2;let y=zy;if(side)y+=(zb-zy-sum())*.45;else if(L.length>1&&b.eyebrow){/* 小標留在最上面，其他的往下移一點，直式才不會全擠在頂端 */L[1].g+=Math.min((zb-zy-sum())*.32,7*u);}else y+=Math.min((zb-zy-sum())*.3,6*u);
  for(const i of L){y+=i.g;const h=ht(i);
    if(i.rule)rect('加一條短線',al==='l'?zx:cx-i.w/2,y,i.w,i.h,K.ac);
    else if(i.btn)button(al==='l'?zx:cx-i.w/2,y,i.w,h,i.s,i.t);
    else text(i.n,i.t,cx,y+h/2,i.s,i.c,{...i.f,lh:i.lh},al);y+=h;}
  if(wide&&!ph)corners();
  return{st,k:kk};
  function button(x,y,w,h,s,t){rect('做按鈕',x,y,w,h,K.ink,{radius:h/2,name:'按鈕',hollow:pill.hollow,stroke:pill.stroke,strokeW:pill.strokeW?X(pill.strokeW):undefined});text('寫按鈕的字',t,x+w/2,y+h/2,s,pill.ink,{...bf,lh:1.2});}
  /* 橫幅：上面的留白不高，資訊放左下角、按鈕放右下角（主角在中間，兩個角是空的） */
  function corners(){const e=fam==='dark'?8.5*u:6.5*u,f=fam==='candy'?{weight:700,ls:.18}:{weight:400,ls:.14,op:fam==='dark'?.9:undefined};
    if(b.lines.length){const t=b.lines.join('\n'),s=Math.min(2.3*u,W*.24/wd(t,f)),h=b.lines.length*s*1.8;text('寫活動資訊',t,e,H-e-h/2+s*.4,s,K.soft,{...f,lh:1.8},'l');}
    if(b.cta){const w=bw(b.cta);button(W-e-w,H-e-bhh,w,bhh,bs,b.cta);}}
  /* 和風：明體直排標題靠一邊，小字在另一邊 */
  function vertical(at){const N=[...b.title.replace(/\s/g,'')],cols=N.length>5?2:1,per=Math.ceil(N.length/cols),left=K.side==='l',zr=at((K.zr||K.z)[vi])-2.5*u,top=8*u,f={font:'serif',weight:700,lh:1.22};
    const s=Math.min(8.2*u*(v==='p'?1.1:1),(zr-top-(b.seal?9*u:0))/(per*1.22)),gap=s*1.28;kk=Math.min(kk,s/(8.2*u));const x0=left?7*u+s/2+(cols-1)*gap:W-7*u-s/2;let yb=top;
    for(let c=0;c<cols;c++){const ch=N.slice(c*per,c*per+per),y=top+(c?s*.62:0);text('放主標題',ch.join('\n'),x0-c*gap,y+ch.length*s*1.22/2,s,K.ink,{...f,name:'主標題 '+ch.join('')});yb=Math.max(yb,y+ch.length*s*1.22);}
    let xin=x0-(cols-1)*gap-s/2;/* 副標直排成一行小字，放在標題旁邊 */
    const sv=b.sub.replace(/[，、。\s]/g,''),vs=b.sub&&!/[A-Za-z0-9]/.test(sv)&&[...sv].length<=Math.floor((zr-top)/(2.1*u*1.9));
    if(vs){const ss=2.1*u,x=left?x0+s/2+3.2*u:xin-3.2*u;text('寫副標',[...sv].join('\n'),x,top+[...sv].length*ss*1.9/2,ss,K.ink,{font:'serif',weight:400,lh:1.9,name:'副標 '+sv});if(!left)xin=x-ss;}
    add('蓋一個小印',{type:'ellipse',x:X(x0),y:Y(yb+5.2*u),w:X(5.4*u),h:Y(5.4*u),fill:K.seal,name:'印章'});if(b.seal)text('刻印',b.seal,x0,yb+5.15*u,2.8*u,'#f6efe6',{font:'serif',weight:700,lh:1.1,name:'印章的字'});
    /* 另一邊：英文小標在最上面，資訊和按鈕接在下面 */
    const ax=left?'r':'l',ex=left?W-7*u:7*u,cw=left?W-14*u-cols*gap-6*u:xin-5*u-7*u,sf={weight:700,ls:.55,op:.75};let y=6.4*u;
    if(b.eyebrow){const es=Math.min(1.5*u,cw/wd(b.eyebrow,sf));text('寫英文小標',b.eyebrow,ex,y+es/2,es,K.ac,{...sf,lh:1.2},ax);y+=es+4.6*u;}
    const M=[];if(b.sub&&!vs)M.push([b.sub,2.4*u,{font:'serif',weight:700,ls:.24},1.5,'寫副標']);if(b.lines.length&&!wide)M.push([b.lines.join('\n'),2.1*u,{weight:400,ls:.12},1.9,'寫活動資訊']);
    const bh=b.cta&&!wide?bhh+3*u:0,need=M.reduce((n,m)=>n+m[0].split('\n').length*m[1]*m[3]+2.4*u,0)+bh,zl=at(K.z[vi])-2.5*u,k=Math.min(1,(zl-y)/Math.max(1,need));kk=Math.min(kk,k);
    for(const m of M){const sz=Math.min(m[1]*k,cw/wd(m[0],m[2])),h=m[0].split('\n').length*sz*m[3];text(m[4],m[0],ex,y+h/2,sz,K.soft,{...m[2],lh:m[3]},ax);y+=h+2.4*u*k;}
    if(bh){const w=bw(b.cta)*k,h=bhh*k;button(left?ex-w:ex,y+.6*u,w,h,bs*k,b.cta);}
    if(wide)corners();}}
function mix(a,b,t){const p=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),x=p(a),y=p(b);return'#'+x.map((c,i)=>Math.round(c+(y[i]-c)*t).toString(16).padStart(2,'0')).join('');}
/* 連續做兩張不要長得一樣：換成同一類的另一個畫面 */
let last='';function vary(b){if(b.look===last){const g=LOOK[b.look][1].g,o=Object.keys(LOOK).filter(k=>k!==b.look&&LOOK[k][1].g===g);if(o.length)b.look=o[0];}last=b.look;if(LOOK[b.look][1].fam!=='wa')b.seal='';return b;}
window.rabyLayout={sys,ask,parse,clean,vary,compose,LOOK};
})();
