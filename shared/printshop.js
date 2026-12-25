'use strict';
/* v550 印刷廠格式＋智能出血（向量、修圖、PDF 共用；三個工具各自定義 window.RABY_PRINT，畫面和檢查規則都在這裡）
   - SHOPS：每家印刷廠「官網公開寫的」數字。b＝四邊出血、s＝重要內容離裁切邊多遠（都是公釐）、line＝最細線（pt）、ink＝四色加起來最多幾 %、src＝哪一頁查到的。
     只能寫查得到出處的數字；官網沒寫的不要自己編，用 unsure 照實講。印刷廠改規格時改這裡，SEEN 換成重查的日期。
     r＝在哪一區（REG，畫面上先選地區再選印刷廠）。
   - 使用者自己存的格式在 localStorage raby_printshops。
   - 格式物件 fmt：{shop,item,w,h（成品公釐）,b,s,line,ink}，跟著文件存（向量、修圖是 S.doc.pf）。
   - RABY_PRINT 要有：now() 目前的格式、size() 目前成品公釐或 null、create(fmt,{both})、apply(fmt)、items()＝[{id,name,k:text|image|shape|frame,box（公釐，成品左上角是 0,0）,g 群組,ppi,line,pt}]、
     bleed(id,邊,公釐)、move([{id,dx,dy}])、scale(ids,k,cx,cy)（公釐）、line(id,公釐)、done(步驟名稱)、out(fmt,種類)、kinds=[[值,名稱]]。 */
(function(){
  const REG=['中部','北部','南部','國際','不確定'];
  const SEEN='2026-12-25',KEY='raby_printshops',NAME90=['名片 9×5.4 公分',90,54];
  const COMMON=[NAME90,['名片 9×5.5 公分',90,55],['明信片 14.8×10 公分',148,100],['A6（10.5×14.8 公分）',105,148],['A5 傳單',148,210],['A4 傳單',210,297],['A3 海報',297,420],['A2 海報',420,594],['A1 海報',594,841]];
  const SHOPS=[
    {id:'gainhow',r:'中部',n:'健豪印刷',url:'https://gainhow.tw/Content/doc/cht/faq/faq3_3.html',b:3,s:3,line:.25,items:[
      {n:NAME90[0],w:90,h:54,b:1,s:3},{n:'A4 海報、傳單（100g 銅版）',w:210,h:297,b:1,s:5},{n:'明信片 14.8×10 公分',w:148,h:100,b:2,s:3}],
      tip:'名片送印檔是 92×56 公釐。明信片每邊出血 2 公釐。信封、資料夾要 3 公釐，數位貼紙 1.5 公釐，請選「其他尺寸」自己填。'},
    {id:'blueco',r:'中部',n:'藍格印刷',url:'https://ec.blueco.com.tw/Page/PRINTING%20NOTICE',b:3,s:3,line:.25,ink:250,items:[
      {n:NAME90[0],w:90,h:54,b:1,s:3},{n:'名片型貼紙 9×5.4 公分',w:90,h:54,b:1,s:4},{n:'酷卡、明信片 A6',w:148,h:105,b:1,s:3},{n:'A4 傳單',w:210,h:297,b:1,s:3},{n:'B3 海報 38×52 公分',w:380,h:520,b:1,s:3},{n:'A2 海報',w:420,h:594,b:1,s:3},{n:'A1 海報 59.4×84 公分',w:594,h:840,b:1,s:3}],
      tip:'收 AI、CDR、PDF、JPG，不收 TIF。文字要轉外框，四色加起來不要超過 250%（輸出時會自動壓好）。'},
    {id:'baisha',r:'中部',n:'白紗科技印刷',url:'https://www.bsbs.com.tw/',b:3,s:3,line:.25,unsure:'白紗的官網沒有公開完稿數字，這裡先用最保險的通用值（出血 3 公釐）。送印前請跟白紗的業務確認，問到後可以改數字再按「存成我的格式」。',items:COMMON.map(q=>({n:q[0],w:q[1],h:q[2]}))},
    {id:'jetprint',r:'北部',n:'捷可印',url:'https://jcolor.com.tw/blog_post/60ffe31734518d3c0056bbd6',b:1,s:3,line:.25,items:[{n:NAME90[0],w:90,h:54}],tip:'新北土城。官網寫成品四周各做 1 公釐出血。安全距離沒寫，這裡用 3 公釐。'},
    {id:'regis',r:'北部',n:'瑞捷思印舖',url:'https://card.regis.com.tw/card_tip.asp',b:1,s:3,line:.25,ink:250,items:[{n:NAME90[0],w:90,h:54},{n:'窄名片 9×4.5 公分',w:90,h:45},{n:'大卡片 9×10 公分',w:90,h:100},{n:'卡片 10×15 公分',w:100,h:150}],tip:'台北，專做名片和卡片。四色加起來不要超過 250%（輸出時會自動壓好），底色不要低於 8%。'},
    {id:'jingdian',r:'北部',n:'經典數位印刷',url:'https://www.jdprinting.com.tw/front/Knowledge/Details?Know_id=1227',b:1,s:2,line:.25,items:[{n:NAME90[0],w:90,h:54}],tip:'新北中和。字和 Logo 要離邊 2 公釐以上。'},
    {id:'shunda',r:'北部',n:'順達印刷',url:'https://www.printing.url.tw/info-02P01.html',b:1,s:3,line:.25,items:[{n:NAME90[0],w:90,h:54}],tip:'台北內湖。安全距離官網沒寫，這裡用 3 公釐。'},
    {id:'chengyi',r:'南部',n:'成毅印刷',url:'https://ci888.com.tw/index.php?pavo_post_id=27&route=extension%2Fpavoblog%2Fsingle',b:1,s:3,line:.57,items:[{n:NAME90[0],w:90,h:54},{n:'A4 傳單、海報',w:210,h:297},{n:'A3 海報',w:297,h:420}],tip:'高雄前金。書籍、紙盒、軋型要 3 公釐，請選「其他尺寸」自己改。線最細 0.57pt。安全距離官網沒寫，這裡用 3 公釐。'},
    {id:'vista',r:'國際',n:'VistaPrint',url:'https://www.vistaprint.com/hub/business-card-dimensions',b:1.4,s:1.8,line:.25,items:[{n:'美國名片 3.5×2 吋',w:88.9,h:50.8}],tip:'送印檔 3.61×2.11 吋。他們另一頁範例寫每邊 0.125 吋，下單前請對一下那個商品的樣板。'},
    {id:'moo',r:'國際',n:'MOO',url:'https://www.moo.com/uk/business-cards/design-guidelines',b:2,s:2,line:.25,items:[{n:'名片 8.4×5.5 公分',w:84,h:55},{n:'方形名片 6.5×6.5 公分',w:65,h:65},{n:'迷你名片 7×2.8 公分',w:70,h:28},{n:'傳單 A6',w:105,h:148},{n:'傳單 DL 9.9×21 公分',w:99,h:210},{n:'傳單 A5',w:148,h:210},{n:'傳單 A4',w:210,h:297}],tip:'英國站的尺寸，美國站不一樣。建議給 PDF，最大 50MB。'},
    {id:'flyeralarm',r:'國際',n:'FLYERALARM',url:'https://flyeralarm.com/sheets/en/vk_mass_q_uvl.pdf',b:1,s:4,line:.25,items:[{n:'歐洲名片 8.5×5.5 公分',w:85,h:55,s:3},{n:'傳單 DL 9.8×21 公分',w:98,h:210}],tip:'歐洲。這些數字來自他們的商品樣板，其他商品請看各自的樣板。'},
    {id:'onlineprinters',r:'國際',n:'Onlineprinters',url:'https://onlineprinters.ie/c/print-files/bleed',b:2,s:4,line:.25,items:[{n:'歐洲名片 8.5×5.5 公分',w:85,h:55},{n:'傳單 A6',w:105,h:148},{n:'傳單 A5',w:148,h:210},{n:'傳單 A4',w:210,h:297}],tip:'歐洲。沒特別註明的商品都是出血 2、離邊 4 公釐。'},
    {id:'raksul',r:'國際',n:'Raksul（日本）',url:'https://raksul.com/guide/create-data/item/businesscard/guide/',b:3,s:3,line:.3,items:[{n:'日本名片 9.1×5.5 公分',w:91,h:55},{n:'歐美名片 8.9×5.1 公分',w:89,h:51},{n:'方形名片 5.5×5.5 公分',w:55,h:55},{n:'傳單 A5',w:148,h:210},{n:'傳單 A4',w:210,h:297},{n:'傳單 A3',w:297,h:420}],tip:'字至少 6pt，線至少 0.3pt。掛軸、易拉展另有規定。'},
    {id:'eprint',r:'國際',n:'e-print（香港）',url:'https://www.e-print.com.hk/help_notes_to_completion',b:3,s:3,line:.25,items:[{n:NAME90[0],w:90,h:54,b:1},{n:'A4 海報',w:210,h:297,b:2},{n:'喜帖 15.2×15.2 公分',w:152,h:152}],tip:'底色每一色不要低於 5%。'},
    {id:'alwayswell',r:'北部',n:'良信雲端印刷行',url:'https://www.alwayswell.com.tw/%E5%90%8D%E7%89%87%E5%AE%8C%E7%A8%BF%E8%A6%8F%E6%A0%BC/',b:3,s:3,line:.57,items:[{n:NAME90[0],w:90,h:54,b:1,s:3}],tip:'名片送印檔是 92×56 公釐。線最細 0.57pt，底色濃度不要低於 8%。'},
    {id:'common',r:'不確定',n:'不確定哪一家',url:'',b:3,s:3,line:.25,unsure:'出血 3 公釐是大部分印刷廠都收的做法。知道是哪一家之後再換過去就好。',items:COMMON.map(q=>({n:q[0],w:q[1],h:q[2]}))}];
  const mine=()=>{try{const a=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(a)?a.filter(f=>f&&f.item&&+f.w>0&&+f.h>0):[];}catch(e){return[];}};
  const saveMine=a=>{try{localStorage.setItem(KEY,JSON.stringify(a));}catch(e){throw new Error('這台電腦的瀏覽器存不進去');}};
  const r1=v=>Math.round(v*10)/10,r2=v=>Math.round(v*100)/100,host=()=>window.RABY_PRINT||null;
  function check1(f){f={shop:String(f.shop||'自訂').slice(0,30),item:String(f.item||'自訂尺寸').slice(0,40),w:r2(+f.w),h:r2(+f.h),b:r2(+f.b),s:r2(+f.s),line:+f.line||.25,ink:+f.ink||0};
    if(!(f.w>=20&&f.h>=20&&f.w<=5000&&f.h<=5000))throw new Error('成品寬高要在 2～500 公分之間');if(!(f.b>=0&&f.b<=30))throw new Error('出血要在 0～30 公釐之間');if(!(f.s>=0&&f.s*2<Math.min(f.w,f.h)*.6))throw new Error('安全距離太大了');return f;}
  function of(S,it){return check1({shop:S.n,item:it.n,w:it.w,h:it.h,b:it.b??S.b,s:it.s??S.s,line:S.line,ink:S.ink});}
  /* 用名稱找：shop 廠名、item 品項開頭；也可以直接給 w、h、b、s */
  function find(a){a=a||{};const nm=String(a.shop||''),S=nm?SHOPS.find(s=>s.id===nm||s.n.startsWith(nm)||nm.startsWith(s.n.slice(0,2))):null;const m=!S&&nm?mine().find(f=>f.shop===nm&&(!a.item||f.item.startsWith(a.item))):null;if(nm&&!S&&!m)throw new Error('沒有這家：'+nm+'。可以用：'+SHOPS.map(s=>s.n).join('、'));
    let f=m?{...m}:null;if(S){const it=a.item?S.items.find(i=>i.n.startsWith(a.item)):a.w?null:S.items[0];if(a.item&&!it&&!a.w)throw new Error(S.n+' 沒有「'+a.item+'」。有：'+S.items.map(i=>i.n).join('、'));f=it?of(S,it):{shop:S.n,item:a.item||'其他尺寸',b:S.b,s:S.s,line:S.line,ink:S.ink};}
    f=f||{shop:'自訂',item:a.item||'自訂尺寸',b:3,s:3};['w','h','b','s','line','ink'].forEach(k=>{if(a[k]!=null)f[k]=+a[k];});if(a.landscape!=null&&(f.w>=f.h)!==!!a.landscape)[f.w,f.h]=[f.h,f.w];return check1(f);}

  /* ---------- 檢查：哪些要補出血、哪些太靠邊 ---------- */
  const SIDE={l:'左',r:'右',t:'上',b:'下'};
  function gaps(b,f){return{l:b.x,t:b.y,r:f.w-b.x-b.w,b:f.h-b.y-b.h};}
  function check(f,list){const out=[],T=.25,fg=[],touched=new Set();
    for(const o of list){const g=gaps(o.box,f);if(g.l>f.w||g.r>f.w||g.t>f.h||g.b>f.h)continue;/* 完全在外面 */
      if(o.k!=='text'){const long=q=>(q==='l'||q==='r'?Math.min(o.box.y+o.box.h,f.h)-Math.max(o.box.y,0):Math.min(o.box.x+o.box.w,f.w)-Math.max(o.box.x,0))/(q==='l'||q==='r'?f.h:f.w);
        /* 貼到邊（差 0.25 公釐內），或是很長一條又差一點點（1 公釐內）＝本來就想滿版 */
        const near=['l','r','t','b'].filter(q=>g[q]<=T||(g[q]<=1&&long(q)>.6)),sides=o.k==='frame'?[]:near.filter(q=>g[q]>-f.b+Math.min(.12,f.b*.2));
        if(near.length&&o.k!=='frame'){touched.add(o.id);if(sides.length)out.push({t:'bleed',ids:[o.id],id:o.id,sides,name:o.name,msg:`「${o.name}」${sides.length===4?'四邊':sides.map(q=>SIDE[q]).join('、')+'邊'}沒有出血`,sub:'裁切差一點點就會露白邊，要往外延伸 '+f.b+' 公釐',fix:true});}}
      if(o.k==='image'&&o.ppi&&o.ppi<225)out.push({t:'ppi',id:o.id,ids:[o.id],name:o.name,bad:o.ppi<150,msg:`照片「${o.name}」只有 ${Math.round(o.ppi)} ppi`,sub:(o.ppi<150?'印出來會糊':'印出來可能有點糊')+'，要清楚建議 300。請換大一點的原圖或把照片縮小'});
      if(o.line&&o.line<f.line*.3528*.98)out.push({t:'line',id:o.id,ids:[o.id],name:o.name,msg:`「${o.name}」的線太細（${r2(o.line/.3528)}pt）`,sub:'低於 '+f.line+'pt 會斷線或印不出來',fix:true});
      if(o.k==='text'&&o.pt&&o.pt<5)out.push({t:'small',id:o.id,ids:[o.id],name:o.name,msg:`「${o.name}」字只有 ${r1(o.pt)}pt`,sub:'小於 5pt 印出來很難看清楚，請自己放大'});
      if(!touched.has(o.id)&&o.k!=='mask')fg.push({...o,gp:g});}
    /* 群組裡有貼邊的東西時，群組拆開看；其他群組一起移 */
    const broken=new Set(list.filter(o=>o.g&&touched.has(o.id)).map(o=>o.g)),U=new Map();
    for(const o of fg){const k=o.g&&!broken.has(o.g)?'g'+o.g:'o'+o.id;let u=U.get(k);if(!u)U.set(k,u={ids:[],m:[],text:false});u.ids.push(o.id);u.m.push(o);if(o.k==='text')u.text=true;}
    let us=[...U.values()].map(u=>{const x=Math.min(...u.m.map(o=>o.box.x)),y=Math.min(...u.m.map(o=>o.box.y)),x1=Math.max(...u.m.map(o=>o.box.x+o.box.w)),y1=Math.max(...u.m.map(o=>o.box.y+o.box.h));const main=u.m.find(o=>o.k==='text')||u.m[0];return{...u,name:main.name,frame:u.m.every(o=>o.k==='frame'),box:{x,y,w:x1-x,h:y1-y}};});
    const inside=(a,b)=>a.x>=b.x-.1&&a.y>=b.y-.1&&a.x+a.w<=b.x+b.w+.1&&a.y+a.h<=b.y+b.h+.1;
    /* 字在色塊裡面：一起移 */
    for(const big of[...us].sort((p,q)=>p.box.w*p.box.h-q.box.w*q.box.h)){if(big.frame||big.gone)continue;for(const sm of us)if(sm!==big&&!sm.gone&&!sm.frame&&inside(sm.box,big.box)&&big.m.some(o=>o.k!=='text')){big.ids.push(...sm.ids);if(sm.text&&!big.text){big.text=true;big.name=sm.name;}sm.gone=true;}}
    us=us.filter(u=>!u.gone);
    for(const u of us){const g=gaps(u.box,f),bad=['l','r','t','b'].filter(q=>g[q]<f.s-.05);if(!bad.length)continue;const cut=bad.filter(q=>g[q]<-.05),deep=cut.some(q=>-g[q]>(q==='l'||q==='r'?u.box.w:u.box.h)*.25);
      if(deep){out.push({t:'over',ids:u.ids,id:u.ids[0],name:u.name,soft:true,msg:`「${u.name}」有一大塊在成品外面`,sub:'超出去的會被裁掉。故意這樣設計的話不用理它'});continue;}
      const m=Math.min(...bad.map(q=>g[q]));out.push({t:u.frame?'frame':'safe',ids:u.ids,id:u.ids[0],name:u.name,box:u.box,gp:g,bad:cut.length>0||m<1,msg:u.frame?`外框線「${u.name}」離邊只有 ${r1(Math.max(0,m))} 公釐`:cut.length?`「${u.name}」會被裁到`:`「${u.name}」離${bad.map(q=>SIDE[q]).join('、')}邊只有 ${r1(m)} 公釐`,sub:u.frame?'裁切偏一點，四邊的框會看起來一寬一窄':'裁切會差 1～2 公釐，要離邊 '+f.s+' 公釐以上',fix:true});}
    const rank={bleed:0,safe:1,frame:2,line:3,ppi:4,small:5,over:6};out.sort((a,b)=>rank[a.t]-rank[b.t]);out.units=us;return out;}

  /* 照片不能亂拉長：等比例放大到貼邊的那幾邊都蓋過出血，另一邊當支點。回傳 {k,x,y}（支點，公釐） */
  function cover(b,sides,f,e){const has=q=>sides.includes(q),ax=(a,z,lo,hi,p,L)=>{/* a～z 是目前範圍，p～L+e 是要蓋到的 */if(lo&&hi){const c=L/2;return[c,Math.max((c+e)/Math.max(c-a,1e-6),(L+e-c)/Math.max(z-c,1e-6))];}if(lo)return[z,(z+e)/(z-a)];if(hi)return[a,(L+e-a)/(z-a)];return[(a+z)/2,1];};
    const X=ax(b.x,b.x+b.w,has('l'),has('r'),0,f.w),Y=ax(b.y,b.y+b.h,has('t'),has('b'),0,f.h);return{k:Math.max(1,X[1],Y[1]),x:X[0],y:Y[0]};}

  /* ---------- 一鍵修 ---------- */
  /* 正反面（向量的好幾個畫板）一面一面做，做完回到原本那一面 */
  function each(fn){const H=host();if(!H.faces)return fn(null);const L=H.faces(),cur=H.face();try{for(const q of L){H.face(q.id);fn(L.length>1?q:null);}}finally{H.face(cur);}}
  function all(){const H=host(),out=[];each(q=>{const f=H.now(),L=H.items(),R=check(f,L).map(x=>({...x,face:q&&q.id,msg:(q?q.name+'：':'')+x.msg}));if(q&&!L.length&&!q.bg)R.push({t:'empty',ids:[],face:q.id,soft:true,msg:q.name+'還沒有東西',sub:'如果只印一面，把這個畫板刪掉再輸出'});out.push(...R);});if(H.notes)out.push(...H.notes(H.now()));return out;}
  function fix(only){const H=host();if(!H.now())throw new Error('先選印刷廠格式');let n=0;each(()=>{n+=fix1(only);});if(n)H.done('智能出血');return n;}
  function fix1(only){const H=host(),f=H.now();let R=check(f,H.items());const want=t=>!only||only===t||(only==='safe'&&t==='frame');let n=0;
    for(const q of R)if(q.t==='bleed'&&want('bleed')){H.bleed(q.id,q.sides,f.b);n++;}
    for(const q of R)if(q.t==='line'&&want('line')){H.line(q.id,f.line*.3528);n++;}
    const near=R.filter(q=>(q.t==='safe'||q.t==='frame')&&want('safe'));
    if(near.length){n+=near.length;/* 先各自往裡面推；推完會壓到別的字，就改成「裡面的東西整組縮小一點點」，排版不會亂 */
      const U=R.units,hit=(a,b)=>Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)>.15&&Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)>.15,W=f.w-2*f.s,H2=f.h-2*f.s,mv=new Map();let ok=true;
      for(const q of near){const g=q.gp;if(q.box.w>W+.05||q.box.h>H2+.05){ok=false;break;}mv.set(q.id,{dx:g.l<f.s?f.s-g.l:g.r<f.s?g.r-f.s:0,dy:g.t<f.s?f.s-g.t:g.b<f.s?g.b-f.s:0});}
      if(ok){const nb=u=>{const m=mv.get(u.ids[0]);return m?{...u.box,x:u.box.x+m.dx,y:u.box.y+m.dy}:u.box;};out:for(let i=0;i<U.length;i++)for(let j=i+1;j<U.length;j++){if(U[i].frame||U[j].frame)continue;if(!hit(U[i].box,U[j].box)&&hit(nb(U[i]),nb(U[j]))){ok=false;break out;}}}
      if(ok)H.move(near.flatMap(q=>{const m=mv.get(q.id);return q.ids.map(id=>({id,...m}));}));
      else{const skip=new Set(R.filter(q=>q.t==='over').flatMap(q=>q.ids)),V=U.filter(u=>!u.ids.some(i=>skip.has(i)));let k=1;const cx=f.w/2,cy=f.h/2;for(const u of V){const b=u.box;k=Math.min(k,(cx-f.s)/Math.max(cx-b.x,b.x+b.w-cx,1e-6),(cy-f.s)/Math.max(cy-b.y,b.y+b.h-cy,1e-6));}H.scale(V.flatMap(u=>u.ids),Math.max(.5,k),cx,cy);}}
    return n;}
  /* 輸出時把總油墨壓在印刷廠的上限：青洋紅黃共同的灰換成黑墨，顏色幾乎一樣 */
  function cap(c,m,y,k,L){let o=c+m+y+k-L;if(o<=0)return[c,m,y,k];const t=Math.min(c,m,y,o/2,(1-k));c-=t;m-=t;y-=t;k+=t;o=c+m+y+k-L;if(o>0){const q=c+m+y,z=q>0?Math.max(0,(q-o)/q):0;c*=z;m*=z;y*=z;}return[c,m,y,k];}
  async function withInk(pct,fn){const C=window.rabyColor;if(!pct||pct>=300||!C)return fn();const a=C.toCmyk,b=C.cmykPixels,L=pct/100;
    C.toCmyk=function(){return cap(...a.apply(this,arguments),L);};
    C.cmykPixels=function(d,out){b.apply(this,arguments);const M=L*255;for(let i=0;i<out.length;i+=4)if(out[i]+out[i+1]+out[i+2]+out[i+3]>M){const q=cap(out[i]/255,out[i+1]/255,out[i+2]/255,out[i+3]/255,L);for(let j=0;j<4;j++)out[i+j]=Math.floor(q[j]*255+1e-6);}};
    try{return await fn();}finally{C.toCmyk=a;C.cmykPixels=b;}}

  /* ---------- 畫面 ---------- */
  const E=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e;};
  const say=m=>{if(typeof toast==='function')toast(m);};
  const st=E('style');st.textContent=`.ppDlg{width:min(680px,94vw);max-height:92vh;overflow:auto;padding:18px 20px}.ppDlg h3{margin:0 0 12px}.ppReg{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:10px;padding:3px;background:var(--field);border-radius:var(--r2,10px);width:fit-content;max-width:100%}.ppReg button{background:none;border-color:transparent;box-shadow:none;color:var(--mut);padding:5px 14px}.ppReg button.on{background:var(--panel3);color:var(--tx)}.ppShops{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px}.ppDlg button{width:auto}.ppShops button.on,.ppItems button.on{background:var(--acc);border-color:var(--acc);color:var(--onacc,#fff)}
.ppMain{display:grid;grid-template-columns:minmax(0,1fr) 250px;gap:18px}.ppItems{display:flex;flex-direction:column;gap:5px;max-height:250px;overflow:auto;padding-right:4px}.ppItems button{text-align:left;padding:8px 12px;flex:none}
.ppPic{background:var(--field);border-radius:var(--r2,10px);padding:10px}.ppPic svg{display:block;width:100%;height:auto}.ppNum{display:flex;gap:6px 12px;flex-wrap:wrap;align-items:center;margin:14px 0 4px;font-size:13px}.ppNum label{display:inline-flex;gap:6px;align-items:center;width:auto}.ppNum input[type=number]{width:72px}
.ppTip{font-size:12.5px;line-height:1.6;color:var(--mut);margin:8px 0 0}.ppTip.un{color:#ffb454}.ppTip a{color:inherit;text-decoration:underline}.ppFoot{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:16px;align-items:center}.ppFoot .sp{flex:1}
.ppIs{display:flex;flex-direction:column;gap:6px;max-height:46vh;overflow:auto}.ppIs>div{display:flex;gap:10px;align-items:flex-start;background:var(--field);border-radius:var(--r2,10px);padding:9px 12px;cursor:pointer}.ppIs i{flex:none;width:10px;height:10px;border-radius:50%;margin-top:5px;background:#ffb454}.ppIs i.bad{background:#ff5d5d}.ppIs i.soft{background:#8a8f9c}.ppIs b{font-weight:600;font-size:13px}.ppIs span{display:block;font-size:12px;color:var(--mut);margin-top:2px}
.ppOk{margin-bottom:8px;padding:18px;text-align:center;background:var(--field);border-radius:var(--r2,10px);line-height:1.7}.ppOk b{color:#4cc38a;font-size:15px}
@media(max-width:820px){.ppMain{grid-template-columns:1fr}.ppItems{max-height:180px}.ppPic{max-width:260px;margin:0 auto;width:100%}.ppDlg button{min-height:40px}}`;document.head.append(st);
  function pic(f){/* 出血、安全距離照比例會細到看不見，所以圖上畫粗一點，只是示意 */const W=230,k=Math.min(170/f.w,120/f.h),w=f.w*k,h=f.h*k,x=(W-w)/2,H=h+62,y=20,b=f.b?9:0,s=f.s?11:0;
    return`<svg viewBox="0 0 ${W} ${H}" font-size="10" font-family="sans-serif" text-anchor="middle"><rect x="${x-b}" y="${y-b}" width="${w+2*b}" height="${h+2*b}" fill="#ff5d5d" opacity=".35"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#f6f6f4" stroke="#222" stroke-width="1.2"/><rect x="${x+s}" y="${y+s}" width="${Math.max(1,w-2*s)}" height="${Math.max(1,h-2*s)}" fill="none" stroke="#1f9d61" stroke-dasharray="4 3" stroke-width="1.2"/><text x="${W/2}" y="${y+h/2+4}" fill="#1f7d50">字放在這裡面</text><text x="${W/2}" y="${y+h+b+15}" fill="#ff7d7d">紅色＝出血，會被裁掉</text><text x="${W/2}" y="${y+h+b+29}" fill="#9aa0ad">黑線＝裁切後的大小</text></svg>`;}
  let D=null;const close=()=>{if(D){D.close();D.remove();D=null;}};
  function shell(title){close();const d=D=E('dialog','ppDlg');d.append(E('h3','',title));d.addEventListener('close',()=>{d.remove();if(D===d)D=null;});d.addEventListener('keydown',e=>e.stopPropagation());document.body.append(d);return d;}
  function pick(){const H=host();if(!H)return;const d=shell('印刷廠格式'),cur=H.now(),sz=H.size&&H.size();let last={};try{last=JSON.parse(localStorage.getItem('raby_printshop_last')||'{}');}catch(e){}
    const M=mine(),L=[...SHOPS,...(M.length?[{id:'mine',r:'我的',n:'我的格式',items:M.map(f=>({...f,n:f.item,_m:f})),b:3,s:3,line:.25}]:[])];let shop=L.find(s=>s.n===(cur?cur.shop:last.shop))||L[0],f=null,free=false;
    const rg=E('div','ppReg'),sh=E('div','ppShops'),main=E('div','ppMain'),it=E('div','ppItems'),pc=E('div','ppPic'),nm=E('div','ppNum'),tip=E('div');main.append(it,pc);d.append(rg,sh,main,nm,tip);
    const N={};[['w','寬'],['h','高'],['b','出血'],['s','安全距離']].forEach(([k,n])=>{const l=E('label','',n),i=E('input');i.type='number';i.step='any';i.min=0;i.dataset.k=k;i.oninput=()=>{f={...f,[k]:+i.value,...(k==='w'||k==='h'?{item:'其他尺寸'}:{})};free=free||k==='w'||k==='h';draw();};N[k]=i;l.append(i,document.createTextNode('公釐'));nm.append(l);});
    const rot=E('button','','⇄');rot.type='button';rot.title='直的、橫的對調';rot.onclick=()=>{f={...f,w:f.h,h:f.w};put();draw();};nm.append(rot);
    const both=E('label'),bc=E('input');bc.type='checkbox';bc.dataset.k='both';both.append(bc,document.createTextNode('正反兩面'));if(H.both)nm.append(both);
    const put=()=>['w','h','b','s'].forEach(k=>N[k].value=f[k]);
    const sel=x=>{free=!x;f=x?(x._m?check1(x._m):of(shop,x)):{shop:shop.id==='mine'?'自訂':shop.n,item:'其他尺寸',w:f?f.w:90,h:f?f.h:54,b:shop.b,s:shop.s,line:shop.line,ink:shop.ink};if(H.fixed&&sz&&x&&(f.w>=f.h)!==(sz.w>=sz.h))[f.w,f.h]=[f.h,f.w];bc.checked=/名片/.test(f.item);put();draw();};
    const to=x=>{const keep=f&&f.item;shop=x;sel(x.items.find(i=>i.n===keep)||x.items[0]);};
    const draw=()=>{rg.textContent='';[...REG,...(M.length?['我的']:[])].forEach(r=>{const b=E('button',r===shop.r?'on':'',r);b.type='button';b.dataset.reg=r;b.onclick=()=>{if(r!==shop.r)to(L.find(x=>x.r===r));};rg.append(b);});sh.textContent='';sh.hidden=L.filter(x=>x.r===shop.r).length<2;L.filter(x=>x.r===shop.r).forEach(s=>{const b=E('button',s===shop?'on':'',s.n);b.type='button';b.dataset.shop=s.id;b.onclick=()=>to(s);sh.append(b);});
      const old=it.scrollTop;it.textContent='';shop.items.forEach(x=>{const b=E('button',!free&&f.item===x.n?'on':'',x.n);b.type='button';b.onclick=()=>sel(x);if(x._m){b.title='右鍵刪除';b.oncontextmenu=async e=>{e.preventDefault();saveMine(mine().filter(q=>!(q.shop===x._m.shop&&q.item===x._m.item)));pick();};}it.append(b);});{const b=E('button',free?'on':'','其他尺寸（自己填）');b.type='button';b.onclick=()=>{sel(null);N.w.focus();N.w.select();};it.append(b);}it.scrollTop=old;
      let err='';try{check1(f);pc.innerHTML=pic(f);}catch(e){err=e.message;}
      tip.textContent='';const a=E('p','ppTip');a.textContent=err||`送印的檔案是 ${r2(f.w+f.b*2)}×${r2(f.h+f.b*2)} 公釐，裁切後是 ${r2(f.w)}×${r2(f.h)} 公釐。`;tip.append(a);
      if(shop.unsure)tip.append(E('p','ppTip un',shop.unsure));else if(shop.url){const p=E('p','ppTip');p.append(document.createTextNode((shop.tip||'')+' '));const l=E('a','','資料來源');l.href=shop.url;l.target='_blank';l.rel='noopener';p.append(l,document.createTextNode(`（${SEEN} 查的，印刷廠可能會改，以他們最新公告為準）`));tip.append(p);}
      ok.forEach(b=>b.disabled=!!err);};
    const ft=E('div','ppFoot'),sv=E('button','','存成我的格式');sv.type='button';sv.title='改過的數字記在這台電腦，下次直接選';sv.onclick=async()=>{try{const g=check1(f);const n=await rabyAsk('這個格式叫什麼？',(g.shop==='自訂'?'':g.shop+' ')+(g.item==='其他尺寸'?r2(g.w)+'×'+r2(g.h):g.item));if(!n)return;g.item=n.trim().slice(0,40);g.shop='我的格式';saveMine([...mine().filter(q=>q.item!==g.item),g]);say('已存好，在「我的格式」');pick();}catch(e){say(e.message);}};
    const ca=E('button','','取消');ca.type='button';ca.onclick=close;const ok=[];const go=(t,c,fn)=>{const b=E('button',c,t);b.type='button';b.dataset.go=c||'2';b.onclick=async()=>{try{const g=check1(f);try{localStorage.setItem('raby_printshop_last',JSON.stringify({shop:shop.n}));}catch(e){}b.disabled=true;if(await fn(g)===false){b.disabled=false;return;}}catch(e){b.disabled=false;say(e.message);}};ok.push(b);return b;};
    ft.append(sv,E('span','sp'),ca);
    if(H.create&&(!H.has||H.has()))ft.append(go('套到目前這份','',async g=>{const m=await H.apply(g);close();if(m)say(m);review();}));
    if(H.create)ft.append(go('開新的','pri',async g=>{const r=await H.create(g,{both:bc.checked});if(r===false)return false;close();say('紅線外會被裁掉，綠線裡面放字。做完按「檔案 → 印刷檢查」');}));
    else ft.append(go('下一步','pri',async g=>{await H.apply(g);close();review();}));
    d.append(ft);sel(cur?null:shop.items[0]);if(cur){f={...cur};free=!shop.items.some(i=>i.n===cur.item);put();draw();}else if(H.fixed&&sz){/* PDF：照頁面大小先猜是哪一種 */const x=shop.items.find(i=>[0,1,2,3].some(e=>Math.abs(Math.min(sz.w,sz.h)-Math.min(i.w,i.h)-e*2)<.7&&Math.abs(Math.max(sz.w,sz.h)-Math.max(i.w,i.h)-e*2)<.7));if(x)sel(x);}d.showModal();return d;}
  function review(){const H=host();if(!H)return;const f=H.now();if(!f)return pick();const d=shell('印刷檢查'),box=E('div'),sum=E('p','ppTip',`${f.shop}・${f.item}　成品 ${r2(f.w)}×${r2(f.h)}、出血 ${f.b}、安全距離 ${f.s} 公釐`);sum.style.margin='-6px 0 12px';d.append(sum,box);
    const ft=E('div','ppFoot'),ch=E('button','','換格式'),cl=E('button','','關閉'),fx=E('button','','全部修好'),sl=E('select'),go=E('button','pri','輸出印刷檔');[ch,cl,fx,go].forEach(b=>b.type='button');fx.dataset.go='fix';go.dataset.go='out';sl.title='印刷廠收哪一種就選哪一種，不確定選 PDF';sl.style.cssText='width:auto';H.kinds.forEach(([v,n])=>sl.append(new Option(n,v)));
    ch.onclick=()=>pick();cl.onclick=close;const ex=H.opts?H.opts():null;
    const draw=()=>{let R;try{R=all();}catch(e){box.textContent=e.message;return;}box.textContent='';const can=R.filter(q=>q.fix).length;fx.hidden=!can||!!H.fixed;
      if(!R.some(q=>!q.soft)){const k=E('div','ppOk');k.append(E('b','','✓ 可以送印了'),E('br'),document.createTextNode('出血夠、字離邊夠遠'));box.append(k);}
      if(R.length){const l=E('div','ppIs');R.forEach(q=>{const r=E('div'),t=E('div');r.append(E('i',q.bad?'bad':q.soft?'soft':''),t);t.append(E('b','',q.msg),E('span','',q.sub));if(H.show&&q.ids.length)r.onclick=()=>{close();H.show(q.ids,q.face);};l.append(r);});box.append(l);}
      if(ex)box.append(ex);};
    fx.onclick=()=>{try{const n=fix();draw();say(n?`修好 ${n} 個地方，Ctrl+Z 可以還原`:'沒有可以自動修的');}catch(e){say(e.message);}};
    go.onclick=async()=>{go.disabled=true;const t=go.textContent;go.textContent='製作中…';try{const m=await H.out(f,sl.value);close();say(m);}catch(e){say('沒有做成：'+e.message);go.disabled=false;go.textContent=t;}};
    ft.append(ch,E('span','sp'),cl,fx,sl,go);d.append(ft);draw();d.showModal();if(H.ready)H.ready().then(()=>{if(D===d)draw();}).catch(()=>{});return d;}
  const fname=(f,n)=>((n||'').replace(/[\\/:*?"<>|]/g,'_').replace(/\.[a-z0-9]{2,4}$/i,'')||'印刷稿')+`-${f.shop}-成品${r2(f.w)}x${r2(f.h)}mm-出血${f.b}mm`;
  /* 三個工具都一樣的指令 */
  function regs(reg){const need=()=>{const H=host(),f=H.now();if(!f)throw new Error('先用 print.format 選印刷廠格式');return[H,f];};
    reg('print.shops','列出內建的印刷廠格式（台灣各區和國際）（成品、出血、安全距離，公釐）','',()=>({nocommit:true,result:[...SHOPS.map(s=>({shop:s.n,region:s.r,confirmed:!s.unsure,source:s.url,items:s.items.map(i=>({item:i.n,w:i.w,h:i.h,bleed:i.b??s.b,safe:i.s??s.s}))})),...mine().map(m=>({shop:'我的格式',items:[{item:m.item,w:m.w,h:m.h,bleed:m.b,safe:m.s}]}))]}));
    reg('print.format','選印刷廠格式：尺寸、出血、安全距離自動設好','shop（健豪、藍格、白紗、捷可印、成毅、MOO、Raksul…）, item（名片、A4…）, w, h, b 出血, s 安全距離（公釐，可以自己改）, landscape, mode（new 開新的／apply 套到目前這份）, both（正反兩面）',async a=>{const H=host(),f=find(a);if(H.create&&(a&&a.mode)!=='apply')await H.create(f,{both:!!(a&&a.both),quiet:true});else await H.apply(f);return{nocommit:true,result:H.now()};});
    reg('print.check','印刷檢查：哪裡沒出血、哪些字太靠邊、線太細、照片不夠大','',async()=>{const[H]=need();if(H.ready)await H.ready();return{nocommit:true,result:all().map(q=>({type:q.t,ids:q.ids,msg:q.msg,canFix:!!q.fix}))};});
    if(!host().fixed)reg('print.fix','智能出血：滿版的東西自動延伸到出血、太靠邊的字往裡移、太細的線加粗','only（bleed／safe／line，不給＝全部）',a=>{need();return{nocommit:true,result:fix(a&&a.only)};});
    reg('print.export','照印刷廠格式輸出（印刷四色、含出血、不加裁切線）','kind（'+host().kinds.map(k=>k[0]).join('／')+'）, noDownload',async a=>{const[H,f]=need();a=a||{};const m=await H.out(f,a.kind||H.kinds[0][0],a);return{nocommit:true,result:a.noDownload?H.last:m};});
    reg('print.panel','打開印刷廠格式／印刷檢查視窗','view（format／check）',a=>{(a&&a.view==='check'?review:pick)();return{nocommit:true,result:true};});}
  window.rabyPrint={SHOPS,find,check,cover,fix,withInk,pick,review,regs,fname,mine,cap};
})();
