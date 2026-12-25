'use strict';
/* AI 從頭設計的版面（v463）：AI 只負責想文案、挑版面和配色，位置、大小、對齊、插圖由這裡算，所以用哪一家的 AI 都不會跑版。
   rabyLayout.sys、ask(要求)＝問 AI 的話；parse(回答)→設計單；compose(設計單, 要求, 寬, 高, 量字寬)→步驟（bg、add、art，跟 AI 自己下的一樣，一步一步做給使用者看）。
   沒有照片時畫插圖（向量、包成一組、可以改色可以刪），不留打叉叉的空框；使用者說要放照片才留照片位置。 */
(function(){
/* bg 底、panel 大色塊、ink 主要的字、accent 點綴字、l m d 插圖的亮中暗（畫在 panel 上）、on 按鈕上的字 */
const PAL={
 espresso:['深咖啡、復古、咖啡店',{bg:'#2b1a12',panel:'#c78546',ink:'#f9eedd',accent:'#eebd78',l:'#fff6e8',m:'#8a4a22',d:'#3a2015'}],
 cream:['奶油、焦糖、溫暖、烘焙',{bg:'#f5ebdd',panel:'#e0a068',ink:'#3a2216',accent:'#a8471f',l:'#fffaf0',m:'#b5522b',d:'#4a2817'}],
 blush:['粉紅、美妝、母親節、情人節',{bg:'#fcebea',panel:'#f0b1b6',ink:'#5a1f33',accent:'#b8325a',l:'#fff8f6',m:'#d4567a',d:'#7a2744'}],
 festive:['大紅、過年、喜慶、特賣',{bg:'#b91c1c',panel:'#f3c14f',ink:'#fff6e0',accent:'#ffdf8c',l:'#fff6e0',m:'#d63a26',d:'#8c1414'}],
 night:['深藍配金、中秋、夜晚、質感',{bg:'#14213d',panel:'#2b4070',ink:'#f7eed9',accent:'#eac06a',l:'#fbf3df',m:'#eac06a',d:'#0d1730'}],
 forest:['墨綠、自然、聖誕、戶外',{bg:'#1d3b2f',panel:'#dbe3c8',ink:'#f5f1e2',accent:'#f0b95c',l:'#ffffff',m:'#c8452f',d:'#24513f'}],
 sage:['淺綠、保養、清新、有機',{bg:'#eff2e8',panel:'#b7caa8',ink:'#24382b',accent:'#3f6b47',l:'#fdfdf6',m:'#5d8a5f',d:'#2c4a35'}],
 ocean:['藍、夏天、清爽、科技',{bg:'#e8f2f8',panel:'#5ba9d2',ink:'#10324b',accent:'#c4452a',l:'#ffffff',m:'#f5835f',d:'#174a6c'}],
 sunny:['亮黃橘、活潑、徵才、親子',{bg:'#ffd447',panel:'#ff7e42',ink:'#2a180c',accent:'#a82416',l:'#fff8e4',m:'#ffd447',d:'#3b2012'}],
 mono:['黑白加一點紅、公告、極簡、雜誌',{bg:'#f3f1ec',panel:'#e2ddd2',ink:'#1c1c1c',accent:'#c22f22',l:'#ffffff',m:'#c22f22',d:'#1c1c1c'}],
 noir:['黑金、精品、尾牙、高級',{bg:'#151412',panel:'#2d2922',ink:'#f4ead6',accent:'#d6b26a',l:'#f7edd8',m:'#d6b26a',d:'#0c0b0a'}],
 lilac:['淡紫、夢幻、課程、療癒',{bg:'#f1ecf8',panel:'#b9a3de',ink:'#33234f',accent:'#7443b5',l:'#fffdf7',m:'#7c56bf',d:'#3f2b66'}]};
const LAY={big:'超大標題占滿畫面，插圖在角落。促銷、短標題（2 到 6 字）最適合',split:'一邊大色塊放插圖、一邊放字。通用，資訊多也放得下',arch:'拱門造型裡放插圖，標題在下面，置中。溫馨、美妝、節日、店家',vertical:'直排明體標題配大圓，留白多。中式節日、質感、餐飲',seal:'中間一個大貼紙，字在裡面。特賣、限時、慶祝'};
/* 插圖：100×100 的格子。e＝橢圓、r＝方塊（最後一個是圓角）、p＝路徑（只能用 M L C Z）；第二個是顏色：l m d、a＝點綴、k＝主要字色 */
const burst=(n,r1,r2)=>{let d='';for(let i=0;i<n*2;i++){const a=i/n*Math.PI-Math.PI/2,r=i%2?r2:r1;d+=(i?'L':'M')+(50+r*Math.cos(a)).toFixed(1)+' '+(50+r*Math.sin(a)).toFixed(1);}return d+'Z';};
const star=(x,y,r)=>{let d='';for(let i=0;i<10;i++){const a=i/5*Math.PI-Math.PI/2,q=i%2?r*.42:r;d+=(i?'L':'M')+(x+q*Math.cos(a)).toFixed(1)+' '+(y+q*Math.sin(a)).toFixed(1);}return d+'Z';};
const spark=(x,y,r)=>`M${x} ${y-r}C${x+r*.12} ${y-r*.12} ${x+r*.12} ${y-r*.12} ${x+r} ${y}C${x+r*.12} ${y+r*.12} ${x+r*.12} ${y+r*.12} ${x} ${y+r}C${x-r*.12} ${y+r*.12} ${x-r*.12} ${y+r*.12} ${x-r} ${y}C${x-r*.12} ${y-r*.12} ${x-r*.12} ${y-r*.12} ${x} ${y-r}Z`;
const leaf=(x,y,x2,y2,k)=>{const mx=(x+x2)/2,my=(y+y2)/2,dx=(y2-y)*k,dy=(x-x2)*k;return`M${x} ${y}C${mx+dx} ${my+dy} ${mx+dx} ${my+dy} ${x2} ${y2}C${mx-dx} ${my-dy} ${mx-dx} ${my-dy} ${x} ${y}Z`;};
const ART={
 coffee:['咖啡、下午茶、飲料',[['e','d',48,90,42,5],['e','m',48,87,42,5.5],['p','m','M72 44C98 38 100 74 64 73L67 64C86 65 85 50 72 53Z'],['p','l','M14 38L80 38C80 68 68 85 47 85C26 85 14 68 14 38Z'],['e','l',47,38,33,8],['e','d',47,39,28.5,5.6],['p','l','M36 27C27 18 43 14 35 2C50 13 35 18 42 27Z'],['p','l','M53 27C44 18 60 14 52 2C67 13 52 18 59 27Z']]],
 gift:['送禮、優惠、會員禮、抽獎',[['r','l',16,44,68,48,3],['r','m',43,44,14,48,0],['r','l',10,30,80,17,3],['r','m',43,30,14,17,0],['p','m','M50 30C28 30 16 20 24 11C32 3 46 14 50 30ZM45 25C40 17 32 13 29 16C26 20 35 24 45 25Z'],['p','m','M50 30C72 30 84 20 76 11C68 3 54 14 50 30ZM55 25C60 17 68 13 71 16C74 20 65 24 55 25Z'],['r','d',16,47,68,3,0]]],
 bag:['購物、特賣、買一送一',[['p','d','M34 36C34 4 66 4 66 36L60 36C60 13 40 13 40 36Z'],['p','l','M14 30L86 30L92 94L8 94Z'],['p','m','M10.5 68L89.5 68L92 94L8 94Z'],['e','d',37,40,3,3],['e','d',63,40,3,3]]],
 moon:['中秋、夜晚、月亮',[['e','m',50,46,42,42],['e','l',34,34,7,7],['e','l',66,28,4,4],['e','l',62,48,5,5],['p','l','M8 84C4 72 16 66 24 71C28 58 46 58 50 69C58 62 70 66 70 75C80 72 86 80 82 86Z'],['p','d','M48 95C46 87 54 83 60 87C64 78 78 78 82 87C90 84 97 89 95 95Z']]],
 rabbit:['中秋兔子、可愛、寵物',[['e','m',50,48,46,46],['e','l',40,28,6,18],['e','l',58,28,6,18],['e','m',40,30,2.6,12],['e','m',58,30,2.6,12],['e','l',49,54,20,17],['e','l',49,84,25,18],['e','d',42,53,2.4,3],['e','d',56,53,2.4,3],['e','m',49,60,2.6,1.9],['e','l',75,88,7,7]]],
 bottle:['保養品、美妝、香氛',[['p','m',leaf(28,84,6,34,.32)],['p','d',leaf(32,88,18,52,.3)],['p','m',leaf(72,84,94,40,.32)],['r','d',41,6,18,20,3],['r','m',37,25,26,7,1],['r','l',28,32,44,60,9],['r','m',36,50,28,24,2],['r','l',42,57,16,2.4,1],['r','l',45,63,10,1.8,.9]]],
 horn:['徵才、公告、活動宣傳',[['p','d','M30 62L44 62L52 92L38 92Z'],['p','l','M16 38L44 38L44 66L16 66C4 66 4 38 16 38Z'],['p','m','M44 38L80 14L80 90L44 66Z'],['e','d',80,52,6,38],['e','l',80,52,3,17],['p','l','M90 30L99 22L100 26L92 33Z'],['p','l','M92 50L100 50L100 54L92 54Z'],['p','l','M90 72L99 80L97 83L88 76Z']]],
 tree:['聖誕、冬天、新年',[['r','m',44,84,12,12,0],['p','d','M50 40L88 86L12 86Z'],['p','d','M50 24L80 62L20 62Z'],['p','d','M50 10L70 38L30 38Z'],['e','m',38,56,3.6,3.6],['e','l',60,50,3.2,3.2],['e','a',34,77,3.8,3.8],['e','m',66,76,3.8,3.8],['e','l',50,72,3.2,3.2],['e','a',52,33,3,3],['p','a',star(50,10,9)]]],
 heart:['情人節、母親節、感謝',[['p','m','M50 90C18 68 3 52 3 31C3 14 16 4 29 4C39 4 46 10 50 19C54 10 61 4 71 4C84 4 97 14 97 31C97 52 82 68 50 90Z'],['p','l','M16 32C16 22 22 16 30 15C32 15 32 19 30 19C24 21 21 25 20 32C20 35 16 35 16 32Z'],['p','l',spark(82,84,11)],['p','l',spark(14,76,7)]]],
 party:['週年慶、慶祝、開幕、生日',[['p','l','M8 96L36 32C48 38 62 52 68 66Z'],['p','m','M19 71L26 55C34 60 42 69 45 77L30 85.500C27 79 23 74 19 71Z'],['p','m',star(74,20,12)],['p','l',star(90,54,7)],['e','l',46,14,4,4],['e','m',94,34,3.4,3.4],['e','d',60,34,3.6,3.6],['e','d',84,72,4,4],['p','d','M50 34C46 22 60 20 56 6L61 5C66 22 53 24 56 33Z'],['p','l','M66 50C78 40 82 54 96 44L98 48C84 60 80 47 69 55Z'],['e','m',30,16,3,3]]],
 bowl:['餐廳、拉麵、美食、火鍋',[['p','d','M58 44L88 4L92 7L66 46Z'],['p','d','M66 46L97 12L100 16L73 48Z'],['e','l',50,50,44,10],['e','m',50,51,38,7],['e','l',38,50,9,5],['e','a',38,50,4,2.6],['p','d','M56 46L74 46L72 56L58 56Z'],['p','l','M6 50L94 50C94 74 78 90 62 90L38 90C22 90 6 74 6 50Z'],['p','m','M9 62L91 62C89.500 66 88 69 86 72L14 72C12 69 10.500 66 9 62Z'],['r','l',34,88,32,7,2]]],
 cake:['甜點、烘焙、生日',[['e','d',50,92,44,5],['r','l',14,52,72,38,4],['p','m','M14 56C14 50 16 48 20 48L80 48C84 48 86 50 86 56L86 64C82 72 76 72 74 64C70 74 62 74 60 64C56 72 48 72 46 64C42 74 34 74 32 64C28 72 18 72 14 64Z'],['r','d',47,28,6,20,1],['p','a','M50 8C58 18 56 26 50 26C44 26 42 18 50 8Z'],['e','d',28,46,4,4],['e','d',72,46,4,4]]],
 leafy:['自然、有機、春天、植物',[['p','d','M48.500 96C46 66 50 40 58 14L61 15C54 42 50 66 51.500 96Z'],['p','m',leaf(50,78,12,62,.36)],['p','l',leaf(50,70,88,52,.36)],['p','m',leaf(51,54,18,34,.36)],['p','l',leaf(53,44,86,24,.36)],['p','m',leaf(58,24,62,0,.42)]]],
 sun:['夏天、旅遊、戶外、親子',[['p','m',burst(16,48,36)],['e','l',50,50,31,31],['e','m',50,50,26,26]]],
 book:['課程、講座、閱讀、學校',[['p','d','M4 26L50 36L96 26L96 86L50 96L4 86Z'],['p','l','M10 18C26 14 42 20 50 28L50 88C42 80 26 76 10 80Z'],['p','l','M90 18C74 14 58 20 50 28L50 88C58 80 74 76 90 80Z'],['p','m','M66 15L78 14.500L78 46L72 40L66 46Z'],['r','d',49.3,28,1.4,60,0],['r','m',18,36,22,2.4,1],['r','m',18,46,22,2.4,1],['r','m',18,56,16,2.4,1]]],
 shirt:['服飾、穿搭、換季、內衣',[['p','l','M34 10L6 24L14 48L26 43L26 92L74 92L74 43L86 48L94 24L66 10C62 24 38 24 34 10Z'],['p','m','M34 10C38 24 62 24 66 10L71 12.500C66 32 34 32 29 12.500Z'],['r','m',26,60,48,9,0]]],
 geo:['其他都不合時用，幾何圖案',[['r','m',0,0,50,50,0],['p','l','M0 50C0 22 22 0 50 0L50 50Z'],['e','d',75,25,25,25],['e','l',75,25,11,11],['p','d','M0 50L50 50L50 100Z'],['p','l','M0 50L50 100L0 100Z'],['r','l',50,50,50,50,0],['p','m','M50 50L100 50C100 78 78 100 50 100Z']]]};
const list=o=>Object.keys(o).map(k=>k+'＝'+(Array.isArray(o[k])?o[k][0]:o[k])).join('；');
const sys='你是廣告設計的創意總監。看使用者的要求，決定文案、版面、配色和插圖，排版會由程式照專業規格處理。只輸出一個 JSON 物件，第一個字就是 {，不要其他文字：\n{"title":"主標題","sub":"副標","eyebrow":"ENGLISH","lines":["資訊一"],"cta":"","layout":"big","palette":"espresso","art":"coffee","photo":false,"extra":""}\ntitle：最重要的那一件事，2 到 8 個字，有優惠就直接寫優惠（例如「買一送一」），不要標點；5 個字以上就在適合換行的詞中間放一個空格（例如「門市夥伴 招募」）。sub：補一句通順的話，6 到 14 個字，說清楚是誰或什麼活動（例如「咖啡店週年慶，全館同享」），不要重複 title，不要疊字、不要空泛的形容詞。eyebrow：英文小標，2 到 3 個單字，全部大寫，要跟主題有關。lines：只放使用者有寫的資訊（時間、地點、條件、職缺），照他的意思寫、不要多加，一項一行、最多 4 項、每項 18 字以內，沒有就給 []。cta：按鈕的字，6 字以內；使用者有要按鈕，或是要人報名、購買、應徵才寫，不然給 ""。\nlayout 選一個：'+list(LAY)+'。\npalette 選一個，使用者說了顏色就選最接近的：'+list(PAL)+'。\nart 選一個最貼近主題的：'+list(ART)+'。\nphoto：使用者說要放照片、商品照才給 true。extra：使用者有指定、但上面欄位都放不進去的要求，原句抄下來，沒有就給 ""。\n所有中文用台灣繁體。使用者沒給的日期、價格、折扣、電話、地址、網址、店名絕對不可以自己編，寧可不放。';
const ask=q=>'使用者的要求：'+q;
function parse(t){const s=String(t||''),a=s.indexOf('{'),b=s.lastIndexOf('}');if(a<0||b<=a)return null;let j;try{j=JSON.parse(s.slice(a,b+1));}catch(e){try{j=JSON.parse(s.slice(a,b+1).replace(/,\s*([}\]])/g,'$1'));}catch(x){return null;}}return j&&typeof j==='object'&&typeof j.title==='string'&&j.title.trim()?j:null;}
const digits=x=>String(x).normalize('NFKC').match(/\d+/g)||[],T=(v,n)=>(typeof v==='string'?v:'').replace(/\\n/g,'\n').replace(/[ \t]+/g,' ').trim().slice(0,n);
/* 使用者沒給的數字整句不要；欄位不在清單裡就換成最合的 */
function clean(b,q){const ok=new Set(digits(q).map(Number)),real=x=>digits(x).every(n=>ok.has(+n)),keep=(v,n)=>{const s=T(v,n);return s&&real(s)?s:'';};
  const hit=(o,d)=>{let best=d,m=0;for(const k in o){const n=o[k][0].split(/[、，]/).filter(w=>w.length>1&&q.includes(w)).length;if(n>m){m=n;best=k;}}return best;};
  const r={title:keep(b.title,16).replace(/[，。！!、]+$/,''),sub:keep(b.sub,24),eyebrow:keep(b.eyebrow,28).toUpperCase(),cta:/按鈕|報名|預約|預購|訂購|購買|選購|應徵|徵才|招募|徵人|訂位|下單/.test(q)?keep(b.cta,8):'',lines:(Array.isArray(b.lines)?b.lines:[]).map(x=>keep(x,28)).filter(Boolean).slice(0,4)};
  if(!r.title){r.title=r.sub||T(q.split(/[，。,\s]/)[0],8);if(r.title===r.sub)r.sub='';}
  if(/[\u4e00-\u9fff]/.test(r.eyebrow))r.eyebrow='';const same=x=>x.replace(/[\s，、]/g,'');if(same(r.sub)===same(r.title))r.sub='';r.lines=r.lines.filter(x=>!same(r.title).includes(same(x)));/* 副標和資訊講同一件事：資訊有兩項以上就拿掉副標，不然拿掉那一項 */
  if(r.sub&&r.lines.some(x=>same(r.sub).includes(same(x)))){if(r.lines.length>1)r.sub='';else r.lines=[];}
  const has=(o,k)=>typeof k==='string'&&Object.hasOwn(o,k);r.palette=has(PAL,b.palette)?b.palette:hit(PAL,'cream');/* AI 挑的插圖跟使用者說的完全沒關係、清單裡又有對得上的，就換掉 */const rel=k=>ART[k][0].split('、').some(w=>w.length>1&&q.includes(w)),h0=hit(ART,'');r.art=has(ART,b.art)&&(rel(b.art)||!h0)?b.art:h0||'geo';r.photo=b.photo===true&&/照片|相片|圖片|商品圖|商品照|產品圖|人像/.test(q);r.extra=T(b.extra,200);
  const n=r.title.replace(/\s/g,'').length;let L=has(LAY,b.layout)?b.layout:'split';if(r.lines.length>2||r.photo)L='split';if(L==='big'&&n>8||L==='seal'&&n>8||L==='vertical'&&(n>10||/[A-Za-z0-9]/.test(r.title)))L='split';r.layout=L;return r;}
const lum=h=>{const n=parseInt(h.slice(1),16),f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4);};return .2126*f(n>>16)+.7152*f(n>>8&255)+.0722*f(n&255);},con=(a,b)=>{const x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
const best=(bg,...c)=>c.find(x=>con(x,bg)>=4.5)||c.sort((x,y)=>con(y,bg)-con(x,bg))[0];
/* 標題斷行：盡量兩行一樣長 */
function rows(s,max){if(s.includes('\n'))return s.split('\n').map(x=>x.trim()).filter(Boolean).slice(0,3);if(/\s/.test(s)&&!/[A-Za-z]/.test(s)){/* 詞和詞能放同一行就放同一行（數字算半個字） */const len=x=>[...x].reduce((n,c)=>n+(/[!-~ ]/.test(c)?.55:1),0),o=[];for(const w of s.split(/\s+/)){const p=o[o.length-1],j=p&&p+(/[0-9]/.test(p.slice(-1)+w[0]+w[w.length-1]+p)?' ':'')+w;if(p&&len(j)<=max+.2)o[o.length-1]=j;else o.push(w);}if(o.length<4&&o.every(x=>len(x)<=max+.2))return o;s=s.replace(/\s+/g,'');}
  const n=[...s];if(n.length<=max||/[A-Za-z]{3}/.test(s))return[s];const k=Math.ceil(n.length/max),z=Math.ceil(n.length/k),o=[];for(let i=0;i<n.length;i+=z)o.push(n.slice(i,i+z).join(''));return o;}
function compose(b,W,H,measure){const P=PAL[b.palette][1],u=Math.min(W,H)/100,st=[],wide=W/H>1.25,tall=W/H<.72,pad=(wide?8:7.5)*u,q=wide?1.35:1.14;/* q＝小字放大：橫幅的高度小，照短邊算會太小 */
  const X=v=>+(v/W*100).toFixed(3),Y=v=>+(v/H*100).toFixed(3),add=(say,a)=>st.push({cmd:'add',say,args:a});
  const rect=(say,x,y,w,h,fill,o)=>add(say,{type:'rect',x:X(x+w/2),y:Y(y+h/2),w:X(w),h:Y(h),fill,...o,radius:o&&o.radius?X(o.radius):0});
  const wd=(t,o)=>measure(t,{...o,size:100})/100+Math.max(0,[...t].length)*(o.ls||0);/* ls 用字級的倍數 */
  const text=(say,t,x,y,size,color,o)=>add(say,{type:'text',text:t,x:X(x),y:Y(y),size:X(size),color,weight:o.weight||400,font:o.font,ls:X((o.ls||0)*size),lh:o.lh||1.25,ax:o.al==='l'?'l':undefined,align:o.al==='l'?'left':'center',name:o.name});
  const bg=(c,c2)=>st.push({cmd:'bg',say:'鋪背景',args:{color:c,color2:c2}});
  /* 要放照片：整塊大色塊就是照片位置，字都在外面 */const hole=(x,y,w,h)=>add('留照片位置',{type:'photo',x:X(x+w/2),y:Y(y+h/2),w:X(w),h:Y(h),fill:P.panel});
  const pic=(x,y,s,on)=>{st.push({cmd:'art',say:'畫插圖',args:{art:b.art,x:X(x),y:Y(y),w:X(s),h:Y(s),colors:{l:P.l,m:con(P.m,on)<1.25?P.accent:P.m,d:con(P.d,on)<1.12?P.m:P.d,a:P.accent,k:P.ink}}});};
  /* 一欄字：小標、標題、短線、副標、資訊、按鈕，由上到下排，太高就整組縮小；v＝上下對齊 0 上、.5 中、1 下 */
  function column(x,y,w,h,on,o){o=o||{};const al=o.al||'l',cx=al==='l'?x:x+w/2,ink=best(on,P.ink,P.d,P.l),ac=best(on,P.accent,P.ink,P.d,P.l),serif=o.serif,L=[],cap=o.cap||22*u;
    const fit=(t,s,f)=>Math.min(s,w/Math.max(.01,...t.split('\n').map(r=>wd(r,f))));
    if(b.eyebrow&&!o.noEye){const f={font:'georgia',weight:700,ls:.28};L.push({t:b.eyebrow,s:fit(b.eyebrow,2.5*u*q,f),f,c:ac,lh:1.3,g:0,n:'寫英文小標'});}
    const tf={font:serif?'serif':undefined,weight:900,ls:.02},R=rows(b.title,o.max||4),t=R.join('\n');if(!o.noTitle)L.push({t,s:fit(t,cap,tf),f:tf,c:ink,lh:1.14,g:2.6*u,n:'放主標題'});
    if(!o.noRule&&(b.sub||b.lines.length))L.push({rule:1,h:.6*u,g:3.2*u,w:9*u});
    if(b.sub){const f={weight:700,ls:.05};L.push({t:b.sub,s:fit(b.sub,(o.sub||4.4*u)*q,f),f,c:ink,lh:1.35,g:o.noRule?2.4*u:3*u,n:'寫副標'});}
    if(b.lines.length){const f={weight:400,ls:.03},s=b.lines.join('\n');L.push({t:s,s:fit(s,3.3*u*q,f),f,c:ink,lh:1.75,g:1.8*u,n:'寫活動資訊'});}
    if(b.cta){const f={weight:700,ls:.08},s=3.3*u*q;L.push({btn:1,t:b.cta,s,f,h:8.4*u*q,w:wd(b.cta,f)*s+8*u,g:3.6*u});}
    if(L[0])L[0].g=0;const ht=i=>i.rule||i.btn?i.h:i.t.split('\n').length*i.s*i.lh,sum=()=>L.reduce((n,i)=>n+i.g+ht(i),0);let k=Math.min(1,h/sum());for(const i of L){i.g*=k;if(i.s)i.s*=k;if(i.h)i.h*=k;if(i.w)i.w*=k;}
    let yy=y+(h-sum())*(o.v==null?.5:o.v);const y0=yy;for(const i of L){yy+=i.g;const hh=ht(i);
      if(i.rule)rect('加一條短線',al==='l'?x:cx-i.w/2,yy,i.w,i.h,ac);
      else if(i.btn){const bx=al==='l'?x:cx-i.w/2;rect('做按鈕',bx,yy,i.w,i.h,ac,{radius:i.h/2,name:'按鈕'});text('寫按鈕的字',i.t,bx+i.w/2,yy+hh/2,i.s,best(ac,on,P.l,P.d),{...i.f,lh:1.2});}
      else text(i.n,i.t,cx,yy+hh/2,i.s,i.c,{...i.f,lh:i.lh,al});yy+=hh;}return{y0,y1:yy};}
  const dots=(on,pts)=>pts.forEach(([x,y,r,c],i)=>add('加點綴',{type:'ellipse',x:X(x),y:Y(y),w:X(r*2),h:Y(r*2),fill:c,name:'點綴'}));
  const M=b.layout;
  if(M==='big'){bg(P.bg);const R=rows(b.title,wide?8:[...b.title].length<=4?2:4),f={weight:900,ls:0},mw=Math.max(...R.map(r=>wd(r,f)));
    const eh=b.eyebrow?8*u*q:0,foot=((b.sub?6*u:0)+b.lines.length*5.8*u+(b.cta?12*u:0))*q,art=wide?Math.min(W*.3,H*.62):Math.min(W*.4,H*.34);
    const tw=W-2*pad-(wide?art+4*u:0),th=H-2*pad-eh-Math.max(foot+5*u,wide?0:art*.62),s=Math.min(tw/mw,th/(R.length*1.08));
    if(b.eyebrow){text('寫英文小標',b.eyebrow,pad,pad+1.6*u*q,2.5*u*q,best(P.bg,P.accent,P.ink),{font:'georgia',weight:700,ls:.28,al:'l'});rect('加一條細線',pad,pad+5*u*q,W-2*pad,.25*u,best(P.bg,P.accent,P.ink),{opacity:.6});}
    /* 插圖後面墊一個圓，坐在右下角 */
    const cx=W-pad-art/2,cy=H-pad-art/2;add('放大色塊',{type:'ellipse',x:X(cx),y:Y(cy),w:X(art*1.12),h:Y(art*1.12),fill:P.panel,name:'插圖底色'});pic(cx,cy,art*.72,P.panel);
    text('放主標題',R.join('\n'),pad-s*.04,pad+eh+R.length*s*1.08/2,s,P.ink,{...f,lh:1.08,al:'l'});
    const keep={...b};b={...b,eyebrow:''};column(pad,H-pad-foot,(wide?W*.6:cx-art*.56-pad-3*u),foot,P.bg,{noTitle:1,noRule:1,v:1});b=keep;}
  else if(M==='arch'){bg(P.bg);if(wide){const aw=W*.34,ah=H-pad;arch(W-pad-aw,pad,aw,ah);pic(W-pad-aw/2,H-aw*.5-4*u,aw*.72,P.panel);column(pad,pad,W-3*pad-aw,H-2*pad,P.bg,{cap:19*u,max:6});}
    else{const ah=H*(tall?.46:.5),aw=Math.min(W*.62,ah*(tall?1:.98));arch((W-aw)/2,pad,aw,ah);const s=aw*.66;pic(W/2,pad+ah-s*.5-ah*.07,s,P.panel);column(pad,pad+ah+3.4*u,W-2*pad,H-ah-2*pad-3.4*u,P.bg,{al:'c',cap:tall?17*u:13*u,max:tall?5:8,noRule:!tall});}}
  else if(M==='vertical'){bg(P.bg);const N=[...b.title.replace(/\s/g,'')],cols=N.length>5?2:1,per=Math.ceil(N.length/cols),area=H-2*pad,s=Math.min(area*(tall?.62:.86)/(per*1.12),(wide?17:cols>1?15:18)*u),tx=W-pad-s/2;
    const d=wide?H*.78:Math.min(W-2*pad-cols*s*1.2-5*u,H*.6),cx=pad+d/2,cy=tall?H*.4:wide?H/2:pad+d/2+1*u;add('放大圓',{type:'ellipse',x:X(cx),y:Y(cy),w:X(d),h:Y(d),fill:P.panel,name:'大圓'});pic(cx,cy,d*.66,P.panel);
    const left=wide?W*.02+cx+d/2+3*u:pad;for(let c=0;c<cols;c++){const ch=N.slice(c*per,c*per+per);text('放主標題',ch.join('\n'),tx-c*s*1.2,pad+(c?s*.6:0)+ch.length*s*1.12/2,s,P.ink,{font:'serif',weight:900,lh:1.12,name:'主標題 '+ch.join('')});}
    const y=wide?pad:cy+d/2+4*u;column(left,y,(wide?tx-(cols-.5)*s*1.2-4*u-left:tall?W-2*pad:Math.max(20*u,tx-(cols-.5)*s*1.2-3*u-left)),H-pad-y,P.bg,{noTitle:1,v:1,sub:4*u});}
  else if(M==='seal'){bg(P.bg);const foot=((b.sub?7*u:0)+b.lines.length*5.8*u+(b.cta?12*u:0))*q,d=Math.min(wide?H-2*pad+4*u:W-1.4*pad,H-2*pad-(wide?0:foot+3*u)),cx=wide?W-pad-d/2:W/2,cy=wide?H/2:pad*.8+d/2+(H-2*pad*.8-d-foot)*(tall?.4:.25);
    st.push({cmd:'art',say:'剪一張大貼紙',args:{d:burst(28,50,46),name:'大貼紙',x:X(cx),y:Y(cy),w:X(d),h:Y(d),colors:{m:P.panel}}});
    const on=P.panel,ink=best(on,P.d,P.ink,P.l),f={weight:900},R=rows(b.title,4),as=d*(R.length>1?.25:.34),s=Math.min(d*.74/Math.max(...R.map(r=>wd(r,f))),d*(R.length>1?.21:.26)),bh=as+R.length*s*1.1+d*.03,y=cy-bh/2;pic(cx,y+as/2,as,on);text('放主標題',R.join('\n'),cx,y+as+d*.03+R.length*s*1.1/2,s,ink,{...f,lh:1.1});
    if(wide)column(pad,pad,W-3*pad-d,H-2*pad,P.bg,{noTitle:1,sub:6*u});else{const keep=b;b={...b,eyebrow:''};const z=cy+d/2+3*u;column(pad,z,W-2*pad,H-pad-z,P.bg,{al:'c',noTitle:1,noRule:1,sub:5*u,v:.5});b=keep;}
    const Q=[P.accent,P.l,P.accent],e=pad*.9;if(!wide)dots(P.bg,[[e,e,1.6*u,Q[0]],[W-e*1.2,e*1.5,1*u,Q[1]],[e*.8,cy+d*.46,1*u,Q[1]],[W-e*.8,cy+d*.45,1.7*u,Q[2]]]);}
  else{bg(P.bg);if(wide){const pw=W*.44;if(b.photo)hole(W-pw,0,pw,H);else rect('放大色塊',W-pw,0,pw,H,P.panel,{name:'大色塊'}),pic(W-pw/2,H/2,Math.min(pw*.72,H*.7),P.panel);column(pad,pad,W-pw-2*pad,H-2*pad,P.bg,{cap:20*u,max:5});}
    else{const many=b.lines.length+(b.cta?1:0),ph=H*(tall?.48:many>2?.4:.48);if(b.photo)hole(0,0,W,ph);else rect('放大色塊',0,0,W,ph,P.panel,{name:'大色塊'}),pic(W/2,ph/2+1*u,Math.min(W*.62,ph*.76),P.panel);column(pad,ph+5*u,W-2*pad,H-ph-pad-5*u,P.bg,{cap:tall?19*u:15*u,max:tall?5:6});}}
  function arch(x,y,w,h){const r=w/2/h*100,k=r*.448;st.push({cmd:'art',say:'放拱門',args:{d:`M0 100L0 ${r}C0 ${k} 22.4 0 50 0C77.6 0 100 ${k} 100 ${r}L100 100Z`,name:'拱門',x:X(x+w/2),y:Y(y+h/2),w:X(w),h:Y(h),colors:{m:P.panel}}});}
  return st;}
/* 連續做兩張不要長得一樣 */
let last='';function vary(b){const k=b.layout+b.palette+b.art;if(k===last){const c=b.lines.length>2||b.photo?[]:['split','arch',[...b.title].length<=8?'big':'split'];b.layout=c.find(x=>x!==b.layout)||b.layout;}last=b.layout+b.palette+b.art;return b;}
window.rabyLayout={sys,ask,parse,clean,vary,compose,ART,PAL,LAY};
})();
