'use strict';
/* 很多份文件一起做（v607，自己寫的）。window.pdfJobs
   一、在很多份檔案裡找字：searchFiles(檔案陣列,要找的字) → {found:[{file,hits:[{page,at,pre,text,post}]}],skip,scan}。PDF、Word、Excel、PowerPoint 都找，讀過的留在記憶體，換字再找不用重讀。
   二、點欄位：在樣張上點一下或框一下值，記成 {name,page,box:[x,y,w,h],lab:{t,x,y,w,h,side}|null,type,wl,wr}（wl／wr＝樣張上這個值的左邊／右邊沒有別的字，別份比較長也整段拿），座標是「看到的頁面」左上角起算的點（pt）。
       extract() 在別份檔案先找同樣的標籤（左邊或上面那幾個字），照標籤移動了多少去移動框，再拿框裡的字；所以金額往下跑幾行、換到別頁也找得到。找不到標籤才用原本的位置。
   三、一份檔案（或文件裡的每幾頁、同一個人的幾頁）是一筆，結果可以存成 Excel、照欄位改檔名、拆開各自加密碼。
   現在這份文件先用 buildPDF 做一次再讀，所以改過的字、文字辨識的字都算；很多份檔案就讀原檔，改檔名時內容一個位元都不動。
   一頁的字：T={w,h,L:[{g:[{u,p,e,x0,y0,x1,y1}],sz}]}，L 是一段一段（中間空一個字以上就分開）。 */
(function(){
  const EL=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;if(t==='button')e.type='button';return e;};
  const say=t=>{try{toast(t);}catch(e){}},isPdf=f=>f.type==='application/pdf'||/\.pdf$/i.test(f.name),ltr=/[A-Za-z\u3400-\u9fff\uac00-\ud7a3\u3040-\u30ff]/;
  const bare=s=>s.normalize('NFKC').replace(/\s+/g,''),noColon=s=>bare(s).replace(/[:：]+$/,'').replace(/^[:：]+/,'');

  /* ---------- 讀字 ---------- */
  async function readPage(pg){
    const r=await renderPage(pg,.12,{}),M=pageBase(pg,1,0),L=[];r.canvas.width=1;
    for(const l0 of textLines(r.runs,true)){const l=l0.fl||l0,sz=l.size,G=lineGlyphs(l),up=.85*sz,dn=.2*sz;let cur=null,end=0;
      for(const q of G){if(!q.u||!q.u.trim())continue;
        const P=[[q.p,-dn],[q.p+q.w,-dn],[q.p,up],[q.p+q.w,up]].map(([a,b])=>mapp(M.base,l.x+a*l.cos-b*l.sin,l.y+a*l.sin+b*l.cos)),xs=P.map(a=>a[0]),ys=P.map(a=>a[1]);
        const g={u:q.u,p:q.p,e:q.p+q.w,x0:Math.min(...xs),y0:Math.min(...ys),x1:Math.max(...xs),y1:Math.max(...ys)};
        if(!cur||q.p-end>.9*sz){cur={g:[],sz};L.push(cur);end=g.e;}
        /* 用重複寫一次來加粗的字只算一次 */const z=cur.g[cur.g.length-1];if(z&&z.u===g.u&&Math.abs(z.p-g.p)<.12*sz)continue;
        cur.g.push(g);end=Math.max(end,g.e);}}
    return{w:M.W,h:M.H,L};}
  /* 一段字串起來，字跟字之間有空隙的地方補空格（中文跟中文之間不補） */
  function str(G,sz){let t='';G.forEach((g,k)=>{if(k){const a=G[k-1],gap=g.p-a.e;if(gap>.18*sz&&!(/[\u2e80-\uffff]$/.test(a.u)&&/^[\u2e80-\uffff]/.test(g.u)&&gap<.6*sz))t+=' ';}t+=g.u;});return t;}
  const box=G=>{let a=1e9,b=1e9,c=-1e9,d=-1e9;for(const g of G){a=Math.min(a,g.x0);b=Math.min(b,g.y0);c=Math.max(c,g.x1);d=Math.max(d,g.y1);}return[a,b,c-a,d-b];};
  /* 標籤後面的冒號在第幾個字（時間、網址的冒號不算） */
  const colon=G=>{for(let i=0;i<G.length;i++)if(/^[:：]$/.test(G[i].u)&&!(/\d$/.test((G[i-1]||{}).u||'')&&/^\d/.test((G[i+1]||{}).u||''))&&(G[i+1]||{}).u!=='/')return i;return-1;};

  /* ---------- 欄位：從樣張記下來 ---------- */
  const inB=(g,b)=>{const x=(g.x0+g.x1)/2,y=(g.y0+g.y1)/2;return x>=b[0]&&x<=b[0]+b[2]&&y>=b[1]&&y<=b[1]+b[3];};
  function labels(T,b){const out={},cy=b[1]+b[3]/2,V=[];
    for(const s of T.L){const G=s.g.filter(g=>!inB(g,b));if(!G.length)continue;const q=box(G),c=colon(G),A=G.filter(g=>g.x1<=b[0]+1.5);
      /* 左邊：同一段裡框左邊的字，或同一行左邊那一段；「A：1 B：」只要最後一個標籤 */
      if(A.length){let i=0;for(let j=A.length-2;j>0;j--)if(A[j+1].p-A[j].e>.45*s.sz){i=j+1;break;}const H=A.slice(i),h=box(H),y=h[1]+h[3]/2,t=noColon(H.map(g=>g.u).join('')),d=b[0]-h[0]-h[2];
        if(Math.abs(y-cy)<Math.max(h[3],Math.min(b[3],40))*.6&&ltr.test(t)&&t.length<=24&&d<200)V.push({side:'l',t,b:h,d:d+(colon(H)<0&&/\d/.test(t)?120:0)});}
      /* 上面：欄位標題（標題置中、數字靠右時不會剛好疊在一起，差一點也算，越近越好） */
      const dx=Math.max(0,q[0]-b[0]-b[2],b[0]-q[0]-q[2]);if(c<0&&q[1]+q[3]<=b[1]+2&&dx<90){const t=noColon(s.g.map(g=>g.u).join('')),d=b[1]-q[1]-q[3];if(ltr.test(t)&&t.length<=24&&d<60)V.push({side:'t',t,b:q,d:d+dx*.5+(/\d/.test(t)?120:0)});}}
    for(const v of V)if(!out[v.side]||v.d<out[v.side].d)out[v.side]=v;return out;}
  const asLab=v=>v?{t:v.t,x:v.b[0],y:v.b[1],w:v.b[2],h:v.b[3],side:v.side}:null;
  /* 從第 i 個字開始的這一串，是不是下一個「標籤：」 */
  function nextLab(s,i){for(let k=i;k<s.g.length&&(k===i||s.g[k].p-s.g[k-1].e<.18*s.sz);k++)if(/^[:：]$/.test(s.g[k].u))return k>i&&!(/\d/.test(s.g[k-1].u)&&s.g[k+1]&&/\d/.test(s.g[k+1].u));return false;}
  function makeField(T,page,b,name){const{l,t}=labels(T,b);/* 左邊的字裡有數字，多半是另一個值，不是標籤 */
    const v=l&&l.d<120?l:t&&t.d<60?t:l||null,W={wl:true,wr:true};
    for(const s of T.L){let a=-1,z=-1;s.g.forEach((g,i)=>{if(inB(g,b)){if(a<0)a=i;z=i;}});if(a<0)continue;if(a>0&&s.g[a-1].u!=='：'&&s.g[a-1].u!==':')W.wl=false;if(z+1<s.g.length&&!nextLab(s,z+1))W.wr=false;}
    return{...W,name:name||(v?v.t.slice(0,16):'欄位'),page,box:b.map(x=>+x.toFixed(2)),lab:asLab(v),type:'auto'};}
  /* 點一下：這一段是「標籤：值」就只拿值，否則整段 */
  function fieldAt(T,page,x,y){let best=null,bd=4;for(const s of T.L){const b=box(s.g),d=Math.max(b[0]-x,0,x-b[0]-b[2])+Math.max(b[1]-y,0,y-b[1]-b[3]);if(d<bd){bd=d;best=s;}}if(!best)return null;
    let G=best.g;const c=colon(G);if(c>=0&&c<G.length-1)G=G.slice(c+1);const b=box(G);return makeField(T,page,[b[0]-1.5,b[1]-1,b[2]+3,b[3]+2]);}

  /* ---------- 欄位：在別頁找 ---------- */
  function findLab(T,lab){let best=null;const w=lab.t;
    for(const s of T.L){const t=s.g.map(g=>bare(g.u)),full=t.join('');let i=full.indexOf(w);
      while(i>=0){/* 第 i 個字元是第幾個字 */let n=0,a=0;while(a<t.length&&n+t[a].length<=i)n+=t[a++].length;let e=a,m=n;while(e<t.length&&m<i+w.length)m+=t[e++].length;
        /* 整段剛好就是標籤（或後面接冒號）的優先，「總計」才不會找到「總計件數」 */
        const b=box(s.g.slice(a,e)),d=Math.hypot(b[0]-lab.x,b[1]-lab.y)+(a===0?0:150)+(e===t.length||/^[:：]/.test(t[e])?0:250);if(!best||d<best.d)best={d,b};i=full.indexOf(w,i+1);}}
    return best;}
  function grab(T,b,lab,f){const out=[];
    for(const s of T.L){let a=-1,z=-1;s.g.forEach((g,i)=>{if(inB(g,b)){if(a<0)a=i;z=i;}});if(a<0)continue;
      /* 別份的值比較長：框外緊接著的字也算（中間沒有空格、不是標籤） */
      const tight=i=>s.g[i].p-s.g[i-1].e<.16*s.sz&&!/^[:：]$/.test(s.g[i].u)&&!/^[:：]$/.test(s.g[i-1].u);const wide=(i,k)=>f&&f[k]&&(k==='wr'?!nextLab(s,i):!/^[:：]$/.test(s.g[i-1].u));
      while(z+1<s.g.length&&(tight(z+1)||wide(z+1,'wr')))z++;while(a>0&&(tight(a)||wide(a,'wl')))a--;
      if(lab){const lb=[lab[0]-1,lab[1]-1,lab[2]+2,lab[3]+2];while(a<=z&&inB(s.g[a],lb))a++;while(a<=z&&/^[:：]$/.test(s.g[a].u))a++;}
      if(a<=z){const G=s.g.slice(a,z+1);out.push({t:str(G,s.sz),b:box(G),sz:s.sz});}}
    const same=(p,q)=>Math.abs(p.b[1]-q.b[1])<.5*Math.min(p.sz,q.sz);out.sort((p,q)=>same(p,q)?p.b[0]-q.b[0]:p.b[1]-q.b[1]);
    let t='',u=null;out.forEach((o,i)=>{if(i&&(same(o,out[i-1])||!(/[\u2e80-\uffff]$/.test(t)&&/^[\u2e80-\uffff]/.test(o.t))))t+=' ';t+=o.t;const e=[o.b[0]+o.b[2],o.b[1]+o.b[3]];u=u?[Math.min(u[0],o.b[0]),Math.min(u[1],o.b[1]),Math.max(u[2],e[0]),Math.max(u[3],e[1])]:[o.b[0],o.b[1],...e];});
    return{t:t.trim(),b:u&&[u[0],u[1],u[2]-u[0],u[3]-u[1]]};}
  /* pages：這一筆的每一頁 T。strict＝標籤一定要在。how：lab 照標籤找到、fix 固定位置、pos 標籤不見了只好用原本位置、空白＝找不到 */
  function extract(f,pages,strict){const ord=[f.page,...pages.map((_,i)=>i).filter(i=>i!==f.page).reverse()].filter(i=>pages[i]);let seen=false;
    if(f.lab)for(const i of ord){const h=findLab(pages[i],f.lab);if(!h)continue;seen=true;const r=grab(pages[i],[f.box[0]+h.b[0]-f.lab.x,f.box[1]+h.b[1]-f.lab.y,f.box[2],f.box[3]],h.b,f);if(r.t)return{t:r.t,page:i,b:r.b,how:'lab'};}
    const T=pages[f.page];if(seen||!T||strict&&f.lab)return{t:'',how:''};
    const r=grab(T,f.box,null,f);return{t:r.t,page:f.page,b:r.b,how:r.t?(f.lab?'pos':'fix'):''};}

  /* ---------- 值：文字、數字、日期 ---------- */
  function value(t,type){const F=window.rabyFill,s=String(t||'').trim();if(!s)return{v:null};if(type==='text'||!F)return{v:s};
    if(type!=='num'){const d=F.dateOf(s,false);if(d!=null&&(type==='date'||!/^\d{8}$/.test(s)))return{v:d,nf:'yyyy/m/d'};if(type==='date')return{v:s};}
    const h=s.normalize('NFKC').replace(/\s/g,''),n=F.numOf(s);
    /* 自動：電話、統編、帳號、編號不可以變成數字；有逗號、錢的符號、小數、「元」，或六位以內才算 */
    const money=/^[-(]?(NT\$|US\$|HK\$|NTD|TWD|USD|[$¥€£])?[-(]?[\d,]+(\.\d+)?\)?(元整?|圓整?|%|NTD|TWD|USD)?$/i.test(h);
    if(n&&(type==='num'||money&&!/^0\d/.test(h)&&(/[,$¥€£%元圓]|\d\.\d|NTD|TWD|USD/i.test(h)||/^-?\d{1,6}$/.test(h))))return{v:n.v,nf:n.pc?'0'+(n.dp?'.'+'0'.repeat(n.dp):'')+'%':(/[,$¥€£元圓]|NTD|TWD|USD/i.test(h)?'#,##0':'0')+(n.dp?'.'+'0'.repeat(Math.min(6,n.dp)):'')};
    return{v:s};}

  /* ---------- 檔案 ---------- */
  const TX=new WeakMap(),load=f=>loadCmpFile(f);
  async function readFile(f,stop,quiet){const c=TX.get(f);if(c)return c;/* quiet：找整個資料夾時不要一直跳出來問密碼 */const doc=quiet?await PDFDoc.load(await f.arrayBuffer(),f.name,PWS.get(f.name+'/'+f.size)).catch(e=>{throw e.needPw?new Error('有密碼，要先加入這個檔案打一次密碼'):e;}):await load(f),pages=[];for(const pg of doc.pages){if(stop&&stop())return null;pages.push(await readPage(pg));}const r={pages};TX.set(f,r);return r;}

  /* ---------- 一、找字 ---------- */
  const OX=new WeakMap();/* File → [{at,s}] */
  const zhTag=(x,re)=>[...x.matchAll(re)].map(m=>m[1].replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(+n)).replace(/&amp;/g,'&')).join('');
  async function chunks(f,stop){let c=OX.get(f);if(c)return c;
    if(isPdf(f)){const r=await readFile(f,stop,true);if(!r)return null;c=r.pages.map((T,i)=>({at:'第 '+(i+1)+' 頁',page:i+1,s:T.L.map(l=>str(l.g,l.sz)).join('\n')}));if(c.every(x=>!x.s.trim()))c.scan=true;}
    else if(/\.xls[xm]$/i.test(f.name)){const wb=await rabyXlsx.load(await f.arrayBuffer(),f.name),W=rabyXlsx.W;c=[];for(const sh of wb.sheets)for(const[k,q]of sh.cells||[])if(q.v!=null&&q.v!==''&&typeof q.v!=='object')c.push({at:sh.name+' '+rabyXlsx.colName(k%W)+(Math.floor(k/W)+1),s:String(q.v)});}
    else{const z=await unzipFiles(await f.arrayBuffer()),ppt=/\.ppt[xm]$/i.test(f.name),t=ppt?'a':'w',no=n=>+n.match(/\d+/)[0];
      const N=ppt?z.names.filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a,b)=>no(a)-no(b)):z.names.filter(n=>/^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/.test(n));c=[];
      for(const n of N)for(const p of(await z.text(n)).split('</'+t+':p>')){const s=zhTag(p.replace(new RegExp('<'+t+':(?:tab|br)\\b[^>]*>','g'),'<'+t+':t> </'+t+':t>'),new RegExp('<'+t+':t(?: [^>]*)?>([^<]*)</'+t+':t>','g'));if(s.trim())c.push({at:ppt?'第 '+no(n)+' 張':/header/.test(n)?'頁首':/footer/.test(n)?'頁尾':/note/.test(n)?'註腳':'內文',s});}}
    OX.set(f,c);return c;}
  const CANF=f=>isPdf(f)||/\.(docx|docm|xlsx|xlsm|pptx|pptm)$/i.test(f.name);
  /* 比對前把全形半形、大小寫統一，中文旁邊的空格和換行拿掉；idx 記得原本在哪 */
  function fold(s,mc){let t='';const idx=[],C=/[\u2e80-\uffff]/;for(let i=0;i<s.length;i++){let c=s[i];if(/\s/.test(c)){let j=i+1;while(j<s.length&&/\s/.test(s[j]))j++;if(!t||C.test(s[i-1]||'')||C.test(s[j]||'')){i=j-1;continue;}i=j-1;c=' ';}else{c=c.normalize('NFKC');if(!mc)c=c.toLowerCase();}for(let u=0;u<c.length;u++){t+=c[u];idx.push(i);}}return{t,idx};}
  async function searchFiles(files,q,o){o=o||{};const Q=fold(String(q||'').trim(),o.matchCase).t;if(!Q)throw new Error('先打要找的字');const out=[],skip=[],scan=[],wd=/[a-z0-9]/i;let n=0;
    for(const f of files){if(o.stop&&o.stop())break;o.onProgress&&o.onProgress(n++,files.length,f.name);if(!CANF(f)){skip.push(f.name);continue;}
      try{const c=await chunks(f,o.stop);if(!c)break;if(c.scan)scan.push(f.name);const hits=[];
        for(const k of c){const F=k.f&&k.fm===!!o.matchCase?k.f:(k.fm=!!o.matchCase,k.f=fold(k.s,o.matchCase));let i=F.t.indexOf(Q);
          while(i>=0){if(!o.whole||!wd.test(F.t[i-1]||'')&&!wd.test(F.t[i+Q.length]||'')){const a=F.idx[i],b=F.idx[i+Q.length-1]+1,z=s=>s.replace(/\s+/g,' ');hits.push({page:k.page,at:k.at,pre:z(k.s.slice(Math.max(0,a-20),a)),text:z(k.s.slice(a,b)),post:z(k.s.slice(b,b+24))});}i=F.t.indexOf(Q,i+Q.length);}}
        if(hits.length){const r={file:f,hits};out.push(r);o.onHit&&o.onHit(r);}}
      catch(e){skip.push(f.name+'（'+e.message+'）');}}
    o.onProgress&&o.onProgress(files.length,files.length,'');return{found:out,skip,scan};}

  /* ---------- 二、三：每一筆 ---------- */
  /* 目前這份文件 → 一份讀得到字的 PDF（頁碼、浮水印不算） */
  async function docNow(){if(!A.items.length)throw new Error('還沒有加入任何檔案');const b=await buildPDF(A.items,{...A,pn:{...A.pn,on:false,hf:null},wm:{...A.wm,text:'',img:''}});return PDFDoc.load(await b.arrayBuffer(),'now');}
  /* 文件怎麼分成一筆一筆：n＝每幾頁；key＝第一個欄位換了就是下一筆 */
  function groups(T,mode,n,key){const N=T.length,o=[];if(mode!=='key'||!key){const k=Math.max(1,Math.round(n)||1);for(let i=0;i<N;i+=k)o.push(Array.from({length:Math.min(k,N-i)},(_,j)=>i+j));return o;}
    let last=null;const f={...key,page:0};for(let i=0;i<N;i++){const v=T[i]?bare(extract(f,[T[i]],true).t):'';if(!o.length||v&&last&&v!==last)o.push([i]);else o[o.length-1].push(i);if(v)last=v;}return o;}
  const clean=s=>String(s==null?'':s).normalize('NFKC').replace(/[\\/]/g,'-').replace(/[:*?"<>|\x00-\x1f]/g,'').replace(/\s+/g,' ').trim().replace(/^\.+|\.+$/g,'').slice(0,80);
  /* 日期放進檔名統一寫成 2026-01-05（民國也是），檔案才會照日期排 */
  const day=t=>{const d=window.rabyFill&&!/^\d{8}$/.test(String(t).trim())?rabyFill.dateOf(String(t||''),false):null;return d==null?t:new Date(Date.UTC(1899,11,30)+d*864e5).toISOString().slice(0,10);};
  /* 檔名樣式：{欄位}、{原檔名}、{序號}；樣式裡自己打的 / 變成資料夾 */
  function fileName(pat,row,i,base){const t=String(pat||'').replace(/\{([^{}]+)\}/g,(m,k)=>k==='原檔名'?clean(base):k==='序號'?String(i+1).padStart(3,'0'):k in row?clean(day(row[k])):'');
    return t.split('/').map(x=>x.replace(/[\\:*?"<>|]/g,'').replace(/^[\s_\-.]+|[\s_\-.]+$/g,'')).filter(Boolean).join('/')||clean(base)||'未命名-'+(i+1);}
  function uniq(L){const s=new Set();return L.map(n=>{let k=2,m=n;while(s.has(m.toLowerCase()))m=n+'-'+(k++);s.add(m.toLowerCase());return m;});}
  const len=s=>[...String(s||'')].reduce((a,c)=>a+(/[\u2e80-\uffff]/.test(c)?2:1),0);
  async function toExcel(rows,fields,src){const X=rabyXlsx,wb=await X.blank('欄位.xlsx',['資料']),sh=wb.sheets[0],b0=wb.styles[0],sid=s=>X.styleId(wb,{...b0,o:undefined,...s}),W=X.W,H=[src==='files'?'檔案':'頁',...fields.map(f=>f.name)];
    const hs=sid({b:true,bg:'#e8eef7',bb:{s:'thin',c:'#8ea9db'}}),wid=H.map(h=>len(h)+2);H.forEach((h,c)=>sh.cells.set(c,{v:h,s:hs}));
    rows.forEach((r,i)=>{sh.cells.set((i+1)*W,{v:r.src,s:0});wid[0]=Math.max(wid[0],Math.min(50,len(r.src)));
      fields.forEach((f,c)=>{const q=value(r.v[f.name],f.type);if(q.v==null)return;sh.cells.set((i+1)*W+c+1,{v:q.v,s:q.nf?sid({nf:q.nf}):/^[\d.+\-]+$/.test(q.v)?sid({nf:'@'}):0});wid[c+1]=Math.max(wid[c+1],Math.min(50,len(r.v[f.name])));});});
    wid.forEach((w,c)=>sh.cols.set(c,{w:Math.round(w*7.4+14)}));sh.fr={r:1,c:0};sh.rev=(sh.rev||0)+1;const x=await X.save(wb);return x instanceof Blob?x:new Blob([x],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});}
  function fill(r,fields){r.v={};r.how={};r.at={};for(const f of fields){const e=extract(f,r.T);r.v[f.name]=e.t;r.how[f.name]=e.how;r.at[f.name]=e;if(r.own&&f.name in r.own){r.v[f.name]=r.own[f.name];r.how[f.name]='own';}}return r;}
  const docRows=(T,mode,n,fields)=>groups(T,mode,n,fields[0]).map(g=>fill({src:g.length>1?(g[0]+1)+'-'+(g[g.length-1]+1):String(g[0]+1),pages:g,T:g.map(i=>T[i]),scan:g.every(i=>!T[i].L.length)},fields));
  async function fileRow(f,fields,stop){const r={src:f.name,file:f,v:{},how:{},at:{}};try{const t=await readFile(f,stop);if(!t)return null;r.T=t.pages;r.scan=t.pages.every(p=>!p.L.length);fill(r,fields);}catch(e){r.T=[];r.err=e.message;}return r;}
  /* 做成一份一份。少一個密碼就整批不做，免得有人的檔案沒鎖就寄出去 */
  async function pieces(S,rows,pat,o){o=o||{};const pw=r=>bare(String(r.v[o.pwField]||''));
    if(o.pwField){const no=rows.filter(r=>!pw(r));if(no.length)throw new Error(`有 ${no.length} 份找不到「${o.pwField}」，沒辦法加密碼：${no.slice(0,5).map(r=>r.src).join('、')}${no.length>5?'…':''}。先在表格裡補上，再做一次`);}
    if(o.pwField&&String(pat||'').includes('{'+o.pwField+'}'))throw new Error('檔名裡有「'+o.pwField+'」，那是打開的密碼，請從檔名拿掉');
    const base=($('#outName')&&$('#outName').value.trim())||'文件',names=uniq(rows.map((r,i)=>fileName(pat,r.v,i,S.kind==='files'?r.file.name.replace(/\.pdf$/i,''):base+'-第'+r.src+'頁'))),out=[];
    for(let i=0;i<rows.length;i++){const r=rows[i];if(o.stop&&o.stop())return null;o.onProgress&&o.onProgress(i,rows.length);let b=S.kind==='files'?r.file:await buildPDF(r.pages.map(k=>A.items[k]),{...A,pn:{...A.pn,on:false}});
      if(o.pwField){if(S.kind==='files'&&(await load(r.file)).wasEncrypted)throw new Error(r.file.name+' 本來就有密碼，不能再加一個');b=await encryptPDF(b,pw(r),false);}out.push({name:names[i]+'.pdf',blob:b});}
    return out;}

  /* ---------- 畫面 ---------- */
  const st=document.createElement('style');st.textContent=`
  dialog.pjD{width:min(1240px,96vw);height:min(860px,92vh);max-width:none;max-height:none;padding:0;overflow:hidden;font-size:13px}dialog.pjD[open]{display:flex;flex-direction:column}
  .pjD [hidden]{display:none!important}.pjH{display:flex;align-items:center;gap:10px;padding:14px 18px 10px;flex-wrap:wrap}.pjH h3{margin:0;font-size:16px}.pjH .g{flex:1}.pjH .msg{color:var(--mut)}
  .pjB{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,46fr) minmax(0,54fr);border-top:1px solid var(--line)}
  .pjL{min-height:0;display:flex;flex-direction:column;background:#0003;border-right:1px solid var(--line)}.pjV{flex:1;overflow:auto;padding:16px 12px;min-height:0}.pjV .pg{position:relative;margin:0 auto;box-shadow:0 2px 14px #0006;background:#fff;cursor:crosshair}.pjV canvas{display:block;width:100%;height:100%}
  .pjV svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}.pjV .hv{fill:#2f7cf633;stroke:#2f7cf6}.pjV .fd{fill:#ffb02022;stroke:#e08a00;stroke-width:1.4}.pjV .nm{fill:#8a5200;font-weight:700;stroke:#fff;stroke-width:3px;paint-order:stroke;vector-effect:non-scaling-stroke}
  .pjN{display:flex;align-items:center;gap:6px;padding:8px 12px;border-top:1px solid var(--line)}.pjN .t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--mut)}
  .pjR{min-height:0;display:flex;flex-direction:column;overflow:hidden}.pjS{padding:12px 16px;overflow:auto;flex:0 1 auto;max-height:46%}.pjS h4{margin:0 0 8px;font-size:13px}
  .pjF{display:grid;grid-template-columns:minmax(80px,1fr) minmax(0,1.5fr) 76px auto;gap:6px;align-items:center;margin-bottom:5px}.pjF input,.pjF select{min-width:0;width:100%}.pjF .x{padding:2px 8px}.pjS .ln{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;align-items:center}
  .pjT{flex:1;min-height:90px;overflow:auto;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}.pjT table{border-collapse:collapse;min-width:100%}.pjT th{position:sticky;top:0;background:var(--panel2,#2a2a2e);text-align:left;font-weight:600;padding:6px 8px;white-space:nowrap;z-index:1}.pjT td{padding:0 8px;height:28px;border-top:1px solid var(--line);max-width:220px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pjT tr.on td{background:#2f7cf62e}.pjT tr td.no{background:#ff9f0a3d}.pjT td.gs{color:#ffb84d}.pjT td[contenteditable]{cursor:text}.pjT td:focus{outline:2px solid var(--acc);outline-offset:-2px;text-overflow:clip}
  .pjO{padding:10px 16px 14px;display:grid;gap:8px}.pjO:empty{display:none}.pjO .r{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.pjO .pt{flex:1;min-width:150px}.pjO .ex{color:var(--mut);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pjO .mis{white-space:normal;color:#ffb84d}.pjK{padding:2px 8px;font-size:12px}
  .pjE{display:flex;flex-direction:column;gap:12px;align-items:center;justify-content:center;flex:1;text-align:center;color:var(--mut);padding:20px;line-height:1.7}.pjE .r{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
  .pjSeg{display:inline-flex;border:1px solid var(--line);border-radius:9px;overflow:hidden}.pjSeg button{border:0;border-radius:0;background:none}.pjSeg button.on{background:var(--acc);color:#fff}
  .pjQ{padding:0 18px 10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}.pjQ .q{flex:1;min-width:180px}.pjQ .cnt{color:var(--mut);flex:1;min-width:0}.pjG{flex:1;overflow:auto;padding:4px 12px 12px;border-top:1px solid var(--line);display:flex;flex-direction:column}.pjG>*{flex-shrink:0}.pjG .f{font-weight:600;padding:10px 6px 4px;display:flex;gap:8px;align-items:baseline}.pjG .f span{font-weight:400;color:var(--mut);font-size:12px}.pjG .h{display:flex;gap:10px;padding:5px 6px;border-radius:7px;cursor:pointer;line-height:1.5}.pjG .h:hover{background:var(--panel3,#fff1)}.pjG .h i{font-style:normal;color:var(--mut);flex:0 0 84px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pjG mark{background:#ffd54a;color:#000;border-radius:2px;padding:0 1px}
  @media (max-width:820px){dialog.pjD{width:100vw;height:100dvh;max-width:100vw;border-radius:0;margin:0}.pjB{display:block;overflow:auto}.pjL{border-right:0;height:52vh}.pjL:has(.pjE){height:auto}.pjR{overflow:visible}.pjS{max-height:none}.pjT{max-height:260px}.pjF{grid-template-columns:1fr 1fr 76px auto}}`;document.head.append(st);
  function dlg(){document.querySelectorAll('dialog.pjD').forEach(d=>d.close());const d=EL('dialog','pjD');document.body.append(d);d.addEventListener('keydown',e=>e.stopPropagation());d.addEventListener('close',()=>d.remove());d.showModal();return d;}
  function pickFiles(folder,acc,cb){const i=EL('input','pjPick');i.type='file';i.multiple=true;i.style.display='none';if(folder)i.webkitdirectory=true;else i.accept=acc;i.onchange=()=>{const L=[...i.files];i.remove();if(L.length)cb(L);};i.oncancel=()=>i.remove();document.body.append(i);i.click();}
  async function dropped(dt){const out=[],walk=async e=>{if(e.isFile)out.push(await new Promise((r,j)=>e.file(r,j)));else if(e.isDirectory){const rd=e.createReader();for(;;){const L=await new Promise((r,j)=>rd.readEntries(r,j));if(!L.length)break;for(const x of L)await walk(x);}}},E=[...dt.items].map(x=>x.webkitGetAsEntry&&x.webkitGetAsEntry()).filter(Boolean),F=[...dt.files];if(!E.length)return F;for(const e of E)await walk(e);return out;}
  function onDrop(d,cb){d.addEventListener('dragover',e=>{e.preventDefault();e.stopPropagation();});d.addEventListener('drop',async e=>{e.preventDefault();e.stopPropagation();const L=await dropped(e.dataTransfer);if(L.length)cb(L);});}
  const byName=L=>L.filter(f=>!/^[.~]/.test(f.name)).sort((a,b)=>(a.webkitRelativePath||a.name).localeCompare(b.webkitRelativePath||b.name,'zh-Hant',{numeric:true}));
  const OFC='.pdf,.docx,.docm,.xlsx,.xlsm,.pptx,.pptm';

  /* 一、找字的視窗 */
  let SF=[],SQ='';
  function searchUI(q0){const d=dlg();let tk=0,last=null;
    d.innerHTML=`<div class="pjH"><h3>在很多份檔案裡找字</h3><span class="g"></span><button class="x">關閉</button></div><div class="pjQ"><input type="search" class="q" placeholder="要找的字，例如：違約金、AB-12345678"><button class="go pri">找</button><label><input type="checkbox" class="mc"> 分大小寫</label></div><div class="pjQ"><button class="pf">選檔案…</button><button class="pd">選整個資料夾…</button><span class="cnt"></span><button class="xl" hidden>結果存成 Excel</button></div><div class="pjG"></div>`;
    const q=s=>d.querySelector(s),Q=q('.q'),G=q('.pjG'),cnt=q('.cnt');Q.value=q0||SQ;
    const show=()=>{const n=SF.filter(CANF).length;cnt.textContent=SF.length?`${n} 個檔案`+(n<SF.length?`（另外 ${SF.length-n} 個不是 PDF、Word、Excel、PowerPoint）`:''):'選檔案，或把資料夾拖進來';};show();
    const add=L=>{SF=byName(L);show();if(Q.value.trim())run();else Q.focus();};onDrop(d,add);
    G.append(EL('div','pjE','PDF、Word、Excel、PowerPoint 裡的字都會找，點結果就打開那一頁。檔案只在這台電腦裡讀，不會上傳。'));
    const card=r=>{const f=EL('div','f',r.file.webkitRelativePath||r.file.name);f.append(EL('span','',r.hits.length+' 處'));G.append(f);r.hits.slice(0,30).forEach(h=>{const e=EL('div','h'),i=EL('i','',h.at),s=EL('span');i.title=h.at;s.append(h.pre,EL('mark','',h.text),h.post);e.append(i,s);e.onclick=()=>open(r.file,h);G.append(e);});if(r.hits.length>30)G.append(EL('div','hint','還有 '+(r.hits.length-30)+' 處，打開檔案看'));};
    async function run(){SQ=Q.value.trim();if(!SQ)return Q.focus();if(!SF.length)return pickFiles(false,OFC,add);const my=++tk;G.textContent='';q('.xl').hidden=true;
      const r=await searchFiles(SF,SQ,{matchCase:q('.mc').checked,stop:()=>my!==tk||!d.isConnected,onHit:x=>my===tk&&card(x),onProgress:(i,n,nm)=>{if(my===tk&&i<n)cnt.textContent=`找第 ${i+1}／${n} 個：${nm}`;}});if(my!==tk)return;last=r;
      const k=r.found.reduce((a,x)=>a+x.hits.length,0),ps=r.skip.filter(s=>/（/.test(s)),nt=[];cnt.textContent=k?`在 ${r.found.length} 個檔案裡找到 ${k} 處（共 ${SF.filter(CANF).length} 個檔案）`:'沒有找到';q('.xl').hidden=!k;
      if(r.scan.length)nt.push(`${r.scan.length} 個是掃描檔，沒有字可以找，要先做「文字辨識」：${r.scan.slice(0,6).join('、')}${r.scan.length>6?'…':''}`);if(ps.length)nt.push('讀不到：'+ps.slice(0,6).join('、'));if(!k&&!nt.length)nt.push('換個字試試看，全形半形、大小寫不用管。');nt.forEach(t=>{const e=EL('p','hint',t);e.style.margin='12px 6px';G.append(e);});}
    async function open(f,h){d.close();if(!isPdf(f)){await raby.run('office.open',{file:f});return;}
      const at=()=>A.items.findIndex(it=>it.fi!=null&&(A.files||[])[it.fi]===f&&it.pi===h.page-1);if(at()<0)await addFiles([f]);const i=at();if(i<0)return;const id=A.items[i].id,F=window.pdfFind;
      try{F.ui();const b=document.querySelector('.fdPan2 .fdQ');if(b)b.value=SQ;await F.search(SQ,{});const k=F.hits().findIndex(x=>x.id===id);if(k>=0){await F.go(k);return;}}catch(e){}openEditor(i);}
    q('.x').onclick=()=>d.close();q('.go').onclick=run;q('.mc').onchange=()=>last&&run();Q.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing)run();});q('.pf').onclick=()=>pickFiles(false,OFC,add);q('.pd').onclick=()=>pickFiles(true,'',add);
    q('.xl').onclick=async()=>{if(!last)return;const R=last.found.flatMap(r=>r.hits.map(h=>({src:r.file.webkitRelativePath||r.file.name,v:{位置:h.at,前後的字:h.pre+h.text+h.post}})));download(await toExcel(R,[{name:'位置',type:'text'},{name:'前後的字',type:'text'}],'files'),'搜尋-'+clean(SQ).slice(0,20)+'-'+stamp()+'.xlsx');say('存好了');};
    Q.focus();if(Q.value.trim()&&SF.length)run();return d;}

  /* 二、點欄位的視窗 */
  const KEY='raby_pdf_fields',saved=()=>{try{return JSON.parse(localStorage.getItem(KEY))||[];}catch(e){return[];}};
  const Z={kind:null,files:[],fields:[],mode:'n',n:1,pat:'',patOwn:false,pw:''};/* 視窗關掉再開還在 */
  function fieldsUI(kind){const d=dlg();if(kind)Z.kind=kind;if(!Z.kind)Z.kind=A.items.length?'doc':'files';
    let S=null,rows=[],cur=0,pgI=0,tk=0,vt=0,scale=1,T=null,drag=null,busy=false;const docC=new Map();
    d.innerHTML=`<div class="pjH"><h3>抽出欄位、照內容改檔名</h3><span class="pjSeg"><button data-k="files">很多份檔案</button><button data-k="doc">現在這份文件</button></span><button class="pf">選檔案…</button><button class="pd">資料夾…</button><span class="msg"></span><span class="g"></span><button class="x">關閉</button></div><div class="pjB"><div class="pjL"></div><div class="pjR"><div class="pjS"></div><div class="pjT"></div><div class="pjO"></div></div></div>`;
    const q=s=>d.querySelector(s),L=q('.pjL'),SX=q('.pjS'),TB=q('.pjT'),OU=q('.pjO'),msg=q('.msg'),live=my=>my===tk&&d.isConnected;q('.x').onclick=()=>d.close();
    d.querySelectorAll('.pjSeg button').forEach(b=>b.onclick=()=>{if(Z.kind===b.dataset.k)return;Z.kind=b.dataset.k;start();});
    const add=X=>{const P=byName(X).filter(isPdf);if(!P.length)return say('裡面沒有 PDF');Z.files=P;Z.kind='files';start();if(P.length<X.length)say(`只用 PDF：${P.length} 個（其他 ${X.length-P.length} 個略過）`);};onDrop(d,add);q('.pf').onclick=()=>pickFiles(false,'.pdf,application/pdf',add);q('.pd').onclick=()=>pickFiles(true,'',add);
    /* 讀進來：第一份讀好就可以點，其他在後面繼續讀 */
    async function start(){const my=++tk,fl=Z.kind==='files';d.querySelectorAll('.pjSeg button').forEach(b=>b.classList.toggle('on',b.dataset.k===Z.kind));q('.pf').hidden=q('.pd').hidden=!fl;S=null;rows=[];cur=0;pgI=0;docC.clear();T=null;msg.textContent='';SX.textContent=TB.textContent=OU.textContent=L.textContent='';
      if(fl&&!Z.files.length||!fl&&!A.items.length){const e=EL('div','pjE');e.append(EL('div','',fl?'選很多份格式一樣的 PDF（發票、報價單、薪資單、出貨單…），在其中一份上點一下要的值，其他份會自己找到。':'還沒有加入檔案'));if(fl){const r=EL('div','r'),a=EL('button','pri','選檔案…'),b=EL('button','','選整個資料夾…');a.onclick=q('.pf').onclick;b.onclick=q('.pd').onclick;r.append(a,b);e.append(r,EL('div','','檔案只在這台電腦裡讀，不會上傳。'));}L.append(e);
        SX.append(EL('p','hint','例如：整批發票的日期、廠商、金額存成一張 Excel；檔名改成「日期_廠商」；一整疊薪資單一個人一份拆開，各自加密碼。'));return;}
      L.innerHTML='<div class="pjV"></div><div class="pjN"><button class="p1" title="上一份">‹</button><button class="p2" title="下一份">›</button><span class="t"></span><button class="p3" title="上一頁">▲</button><span class="pn"></span><button class="p4" title="下一頁">▼</button></div>';
      q('.p1').onclick=()=>goto(cur-1);q('.p2').onclick=()=>goto(cur+1);q('.p3').onclick=()=>page(pgI-1);q('.p4').onclick=()=>page(pgI+1);
      try{if(fl){S={kind:'files',done:false};rows=Z.files.map(f=>({src:f.name,file:f,v:{},how:{},at:{},T:null}));sides();
          for(let i=0;i<rows.length;i++){msg.textContent=rows.length>1?`讀取 ${i+1}／${rows.length}`:'讀取中…';const r=await fileRow(Z.files[i],Z.fields,()=>!live(my));if(!live(my)||!r)return;rows[i]=r;if(i===cur){await show();side();}rowDraw(i);}}
        else{msg.textContent='讀取中…';const doc=await docNow();if(!live(my))return;S={kind:'doc',doc,T:[],done:false};
          for(let i=0;i<doc.pages.length;i++){const t=await readPage(doc.pages[i]);if(!live(my))return;S.T.push(t);msg.textContent=`讀取 ${i+1}／${doc.pages.length} 頁`;if(i===0){rows=docRows(S.T,'n',1,Z.fields);sides();await show();}}S.done=true;regroup();}
        S.done=true;const sc=rows.filter(r=>r.scan).length;msg.textContent=(fl?`${rows.length} 份`:`${S.T.length} 頁`)+(sc?`，其中 ${sc} 份是掃描檔，沒有字可以讀`+(fl?'':'（先做「文字辨識」）'):'');out();}
      catch(e){msg.textContent='';say(e.message);}}
    function regroup(){const p=rows[cur]?rows[cur].pages[pgI]||0:0,own=rows.filter(r=>r.own);rows=docRows(S.T,Z.mode,Z.n,Z.fields);own.forEach(o=>{const r=rows.find(r=>r.src===o.src);if(r){r.own=o.own;fill(r,Z.fields);}});cur=Math.max(0,rows.findIndex(r=>r.pages.includes(p)));pgI=Math.max(0,rows[cur].pages.indexOf(p));sides();show();}
    function redo(){if(S&&S.kind==='doc'&&S.done&&Z.mode==='key')return regroup();rows.forEach(r=>r.T&&!r.err&&fill(r,Z.fields));sides();draw();}
    function sides(){side();table();out();}
    /* 左邊的樣張 */
    async function show(){const my=++vt,r=rows[cur],V=q('.pjV');if(!r||!V)return;q('.pjN .t').textContent=(S.kind==='files'?r.src:'第 '+r.src+' 頁')+(rows.length>1?`（${cur+1}／${rows.length}）`:'');const many=!!(r.T&&r.T.length>1);q('.pn').textContent=many?`${pgI+1}／${r.T.length} 頁`:'';q('.p3').hidden=q('.p4').hidden=!many;
      if(r.err){T=null;V.textContent='讀不到這個檔案：'+r.err;return;}if(!r.T){T=null;V.textContent='讀取中…';return;}T=r.T[pgI];if(!T)return;let pg;try{if(S.kind==='files'){let c=docC.get(r.file);if(!c){c=await load(r.file);docC.set(r.file,c);if(docC.size>3)docC.delete(docC.keys().next().value);}pg=c.pages[pgI];}else pg=S.doc.pages[r.pages[pgI]];}catch(e){V.textContent=e.message;return;}if(my!==vt)return;
      scale=Math.max(200,V.clientWidth-26)/T.w;const c=(await renderPage(pg,scale*Math.min(2,devicePixelRatio||1),{})).canvas;if(my!==vt)return;V.textContent='';const w=EL('div','pg');w.style.width=T.w*scale+'px';w.style.height=T.h*scale+'px';const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox',`0 0 ${T.w} ${T.h}`);w.append(c,s);V.append(w);bind(w);draw();
      if(r.scan)say('這份是掃描檔，沒有字可以點。先加入這份、做「文字辨識」，再用「現在這份文件」');}
    const R=(b,c)=>`<rect class="${c}" x="${b[0]}" y="${b[1]}" width="${b[2]}" height="${b[3]}" rx="1.5" vector-effect="non-scaling-stroke"/>`,ESC=s=>String(s).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
    function draw(h){const s=q('.pjV svg'),r=rows[cur];if(!s||!r)return;s.innerHTML=Z.fields.map(f=>{const e=r.at[f.name];if(!e||!e.b||e.page!==pgI||r.how[f.name]==='own')return'';const b=[e.b[0]-1.5,e.b[1]-1,e.b[2]+3,e.b[3]+2];return R(b,'fd')+`<text class="nm" x="${b[0]}" y="${b[1]-2}" font-size="${10.5/scale}">${ESC(f.name)}</text>`;}).join('')+(h?R(h,'hv'):'');}
    function bind(w){const P=e=>{const b=w.getBoundingClientRect();return[(e.clientX-b.left)/b.width*T.w,(e.clientY-b.top)/b.height*T.h];};
      w.onpointerdown=e=>{if(e.button)return;drag={t:P(e),touch:e.pointerType==='touch'};if(!drag.touch){e.preventDefault();w.setPointerCapture(e.pointerId);}};
      w.onpointermove=e=>{const p=P(e);if(drag&&!drag.touch){drag.b=[Math.min(p[0],drag.t[0]),Math.min(p[1],drag.t[1]),Math.abs(p[0]-drag.t[0]),Math.abs(p[1]-drag.t[1])];draw(drag.b[2]*scale>5||drag.b[3]*scale>5?drag.b:null);return;}if(e.pointerType==='touch')return;const f=fieldAt(T,pgI,...p);draw(f&&f.box);};
      w.onpointerleave=()=>{if(!drag)draw();};w.onpointercancel=()=>{drag=null;draw();};
      w.onpointerup=e=>{if(!drag)return;const g=drag,p=P(e);drag=null;if(g.touch&&Math.hypot(p[0]-g.t[0],p[1]-g.t[1])*scale>8)return;let f;
        if(g.b&&g.b[2]*scale>5&&g.b[3]*scale>3){if(!T.L.some(s=>s.g.some(z=>inB(z,g.b)))){draw();return say('框裡沒有字');}f=makeField(T,pgI,g.b);}else f=fieldAt(T,pgI,...p);if(!f)return say('這裡沒有字，點在字上面，或拖一個框');addField(f);};}
    function addField(f){const same=Z.fields.find(x=>x.page===f.page&&f.box.every((v,i)=>Math.abs(v-x.box[i])<2));if(same)return say(`「${same.name}」已經加過了`);const b=f.name.replace(/[{}\/]/g,'')||'欄位';let n=b==='欄位'?'欄位1':b,k=2;while(taken(n))n=b+(b==='欄位'?'':' ')+k++;f.name=n;Z.fields=[...Z.fields,f];if(!Z.patOwn)autoPat();redo();const I=SX.querySelectorAll('.pjF');I[I.length-1].scrollIntoView({block:'nearest'});}
    const taken=(n,f)=>n==='原檔名'||n==='序號'||Z.fields.some(x=>x!==f&&x.name===n),autoPat=()=>{Z.pat=Z.fields.slice(0,2).map(f=>'{'+f.name+'}').join('_');};
    const OP=(s,v,t,on)=>{const o=EL('option','',t);o.value=v;o.selected=!!on;s.append(o);};
    /* 右上：欄位 */
    function side(){SX.textContent='';SX.append(EL('h4','',Z.fields.length?'要抽的欄位（在頁面上再點就加一個）':'在頁面上點一下要的值，例如日期、金額'));if(!Z.fields.length)SX.append(EL('p','hint','點在字上就抓那一段，要抓好幾行就拖一個框。旁邊的標籤會自動當名稱，別份檔案的位置跑掉也找得到。'));
      Z.fields.forEach(f=>{const r=EL('div','pjF'),n=EL('input'),w=EL('select'),t=EL('select'),x=EL('button','x','✕');n.value=f.name;n.title='欄位名稱（Excel 的標題）';x.title='拿掉這個欄位';
        n.onchange=()=>{const v=n.value.replace(/[{}\/]/g,'').trim();if(!v||taken(v,f)){n.value=f.name;if(v)say('名稱不能重複');return;}const o=f.name;f.name=v;Z.pat=Z.pat.split('{'+o+'}').join('{'+v+'}');if(Z.pw===o)Z.pw=v;rows.forEach(r=>{if(r.own&&o in r.own){r.own[v]=r.own[o];delete r.own[o];}});redo();};
        const C=f.cand||(f.cand=T&&cur===0&&f.page===pgI?labels(T,f.box):{});if(f.lab)OP(w,'cur','跟著「'+f.lab.t+'」找',true);for(const s of['l','t'])if(C[s]&&!(f.lab&&f.lab.t===C[s].t&&f.lab.side===s))OP(w,s,(s==='l'?'跟著左邊「':'跟著上面「')+C[s].t+'」找');OP(w,'fix','固定在這個位置',!f.lab);w.title='別份檔案怎麼找到這個欄位';
        w.onchange=()=>{if(w.value==='fix')f.lab=null;else if(w.value!=='cur')f.lab=asLab(C[w.value]);redo();};
        [['auto','自動'],['text','文字'],['num','數字'],['date','日期']].forEach(([v,s])=>OP(t,v,s,f.type===v));t.title='存到 Excel 的格式';t.onchange=()=>{f.type=t.value;};
        x.onclick=()=>{Z.fields=Z.fields.filter(q=>q!==f);Z.pat=Z.pat.split('{'+f.name+'}').join('');if(!Z.patOwn)autoPat();if(Z.pw===f.name)Z.pw='';if(!Z.fields.length&&Z.mode==='key')Z.mode='n';if(S.kind==='doc'&&S.done)regroup();else redo();};r.append(n,w,t,x);SX.append(r);});
      const V=saved(),r=EL('div','ln');
      if(V.length){const s=EL('select','sv');OP(s,'','用存過的欄位…');V.forEach((v,i)=>OP(s,i,v.name));s.onchange=()=>{const v=V[+s.value];if(!v)return;Z.fields=v.fields.map(f=>({...f}));Z.pat=v.pat||'';Z.patOwn=!!v.pat;Z.mode=v.mode||'n';Z.n=v.n||1;Z.pw='';if(S&&S.kind==='doc'&&S.done)regroup();else redo();};r.append(s);}
      if(Z.fields.length){const b=EL('button','svb','把這些欄位存起來');b.onclick=async()=>{const n=await rabyAsk('取個名字，下次同樣格式的檔案直接用','');if(!n||!n.trim())return;const K=saved().filter(v=>v.name!==n.trim());K.unshift({name:n.trim(),fields:Z.fields.map(({cand,...f})=>f),pat:Z.pat,mode:Z.mode,n:Z.n});localStorage.setItem(KEY,JSON.stringify(K.slice(0,30)));say('存好了，只在這台電腦');side();};r.append(b);}
      if(r.children.length)SX.append(r);
      if(S&&S.kind==='doc'&&S.done){const g=EL('div','ln'),m=EL('select','md');OP(m,'n','每幾頁一份',Z.mode==='n');OP(m,'key','「'+(Z.fields[0]?Z.fields[0].name:'第一個欄位')+'」換了就是下一份',Z.mode==='key');m.onchange=()=>{if(m.value==='key'&&!Z.fields.length){m.value='n';return say('先在頁面上點一下名字之類的欄位');}Z.mode=m.value;regroup();};g.append(EL('span','','怎麼分'),m);
        if(Z.mode==='n'){const k=EL('input','nn');k.type='number';k.min=1;k.value=Z.n;k.style.width='60px';k.onchange=()=>{Z.n=Math.max(1,Math.min(S.T.length,Math.round(+k.value)||1));regroup();};g.append(k,EL('span','','頁'));}g.append(EL('span','hint',`共 ${rows.length} 份`));SX.append(g);}}
    /* 右中：表格 */
    const cls=(r,n)=>r.err||!r.T?'':r.how[n]===''?'no':r.how[n]==='pos'?'gs':'',NTE={'':'這份找不到，可以自己打',pos:'沒看到標籤，用同樣的位置拿的，請看一下對不對'};
    function tr(r,i){const e=EL('tr',i===cur?'on':''),a=EL('td','',r.src);e.dataset.i=i;a.title=r.src;e.append(a);Z.fields.forEach((f,k)=>{const c=EL('td',cls(r,f.name),r.v[f.name]||(r.err&&!k?'讀不到：'+r.err:''));c.dataset.f=f.name;if(r.T&&!r.err){c.contentEditable='plaintext-only';c.title=NTE[r.how[f.name]]||r.v[f.name];}e.append(c);});return e;}
    function table(){TB.textContent='';if(!Z.fields.length)return;const t=EL('table'),h=EL('tr');h.append(EL('th','',S.kind==='doc'?'頁':'檔案'));Z.fields.forEach(f=>h.append(EL('th','',f.name)));t.append(h);rows.slice(0,1000).forEach((r,i)=>t.append(tr(r,i)));TB.append(t);if(rows.length>1000)TB.append(EL('p','hint','畫面只列前 1000 份，存出去是全部'));
      t.addEventListener('focusin',e=>{const x=e.target.closest('tr');if(x&&+x.dataset.i!==cur)goto(+x.dataset.i);});t.onclick=e=>{const x=e.target.closest('tr');if(x&&x.dataset.i!=null&&+x.dataset.i!==cur)goto(+x.dataset.i);};t.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();e.target.blur();}});
      t.addEventListener('focusout',e=>{const c=e.target.closest('td[data-f]');if(!c)return;const r=rows[+c.parentNode.dataset.i],n=c.dataset.f,v=c.textContent.trim();if(!r||v===(r.v[n]||''))return;(r.own=r.own||{})[n]=v;r.v[n]=v;r.how[n]=v?'own':'';c.className=cls(r,n);draw();out();});}
    function rowDraw(i){const o=TB.querySelector(`tr[data-i="${i}"]`);if(o)o.replaceWith(tr(rows[i],i));}
    function goto(i){if(i<0||i>=rows.length)return;cur=i;pgI=Math.min(pgI,Math.max(0,(rows[i].T||[1]).length-1));TB.querySelectorAll('tr.on').forEach(x=>x.classList.remove('on'));const x=TB.querySelector(`tr[data-i="${i}"]`);if(x){x.classList.add('on');x.scrollIntoView({block:'nearest'});}exam();show();}
    function page(i){const r=rows[cur];if(!r||!r.T||i<0||i>=r.T.length)return;pgI=i;show();}
    /* 右下：輸出 */
    function out(){OU.textContent='';if(!Z.fields.length||!S)return;const fl=S.kind==='files',a=EL('div','r'),b=EL('div','r'),k=EL('div','r'),p=EL('input','pt');
      p.value=Z.pat;p.title='{ } 裡是欄位；打 / 會變成資料夾，例如 {廠商}/{日期}';const own=()=>{Z.pat=p.value;Z.patOwn=true;exam();};p.oninput=own;a.append(EL('span','','檔名'),p);
      [...Z.fields.map(f=>f.name),...(fl?['原檔名']:[]),'序號'].forEach(n=>{const z=EL('button','pjK','＋'+n);z.onclick=()=>{p.setRangeText('{'+n+'}',p.selectionStart,p.selectionEnd,'end');own();p.focus();};k.append(z);});
      const w=EL('select','pw');OP(w,'','不加密碼',!Z.pw);Z.fields.forEach(f=>OP(w,f.name,'打開密碼＝'+f.name,Z.pw===f.name));w.title='每一份用自己的欄位當密碼，例如身分證字號、生日';w.onchange=()=>{Z.pw=w.value;if(Z.pw&&Z.pat.includes('{'+Z.pw+'}')){/* 密碼寫在檔名上等於沒鎖 */Z.pat=p.value=Z.pat.split('{'+Z.pw+'}').join('').replace(/_+$|^_+/g,'');exam();say('檔名裡的「'+Z.pw+'」拿掉了，不然別人看檔名就知道密碼');}};
      const g=EL('span');g.style.flex='1';const x=EL('button','xls','存成 Excel'),z=EL('button','zip pri',fl?'改好檔名（ZIP）':'拆成一份一份（ZIP）'),dn=($('#outName')&&$('#outName').value.trim())||'';
      x.onclick=()=>run(x,async()=>{const R=ready(),n=lack();download(await toExcel(R,Z.fields,S.kind),(fl?'欄位':clean(dn)||'欄位')+'-'+stamp()+'.xlsx');say(`${R.length} 筆存成 Excel 了`+(n?`，有 ${n} 格找不到，是空白的`:''));});
      z.onclick=()=>run(z,async()=>{const R=ready(),P=await pieces(S,R,Z.pat,{pwField:Z.pw,onProgress:(i,n)=>{z.textContent=`${i+1}／${n}`;},stop:()=>!d.isConnected});if(!P)return;download(await rabyZip(P),(fl?'改好檔名':clean(dn)||'拆分')+'-'+stamp()+'.zip');say(`${P.length} 份打包好了`+(Z.pw?`，打開密碼是各自的「${Z.pw}」`:''));});
      b.append(w,g,x,z);OU.append(a,k,EL('div','ex'),EL('div','ex mis'),b);exam();}
    const lack=()=>rows.reduce((n,r)=>n+Z.fields.filter(f=>!r.v[f.name]).length,0);
    function exam(){const e=OU.querySelector('.ex'),m=OU.querySelector('.mis'),r=rows[cur];if(!e||!r)return;e.textContent='會變成：'+fileName(Z.pat,r.v,cur,r.file?r.file.name.replace(/\.pdf$/i,''):'第'+r.src+'頁')+'.pdf';const n=S.done?lack():0;m.textContent=n?`有 ${n} 格找不到（橘色底）。點那一格看原稿，可以直接打字補上。`:'';m.hidden=!n;}
    function ready(){if(!S.done)throw new Error('還在讀檔案，等一下再按');return rows;}
    async function run(b,f){if(busy)return;busy=true;const t=b.textContent;b.disabled=true;try{await f();}catch(e){say(e.message);}busy=false;b.disabled=false;b.textContent=t;}
    addEventListener('resize',function rs(){if(!d.isConnected)return removeEventListener('resize',rs);clearTimeout(rs.t);rs.t=setTimeout(()=>S&&show(),200);});
    d._rows=()=>rows;start();return d;}

  /* ---------- 指令 ---------- */
  const getFiles=async a=>a.files?[...a.files]:a.urls?Promise.all(a.urls.map(async u=>{const r=await fetch(u);if(!r.ok)throw new Error('讀不到 '+u);const b=await r.blob();return new File([b],decodeURIComponent(u.split('/').pop().split('?')[0]),{type:b.type});})):null;
  /* 欄位可以只給標籤文字，值＝樣張（第一份）裡標籤右邊那一段，右邊沒有就拿下面那一段 */
  function fromLabel(T,x){const w=noColon(x.label||x.name);
    for(let p=0;p<T.length;p++){const h=findLab(T[p],{t:w,x:0,y:0});if(!h)continue;const[hx,hy,hw,hh]=h.b,cy=hy+hh/2,S=T[p].L.find(s=>s.g.some(g=>Math.abs(g.x0-hx)<.01&&Math.abs(g.y0-hy)<hh)),G=S?S.g.filter(g=>g.x0>=hx+hw-.5&&!/^[:：]$/.test(g.u)):[];let b=G.length?box(G):null,side='l';
      if(!b){const O=T[p].L.filter(s=>s!==S&&!(colon(s.g)>0)).map(s=>box(s.g));b=O.filter(q=>q[0]>=hx+hw-1&&Math.abs(q[1]+q[3]/2-cy)<hh*.6).sort((a,c)=>a[0]-c[0])[0];if(!b){side='t';b=O.filter(q=>q[1]>=hy+hh-3&&q[0]<hx+hw&&q[0]+q[2]>hx).sort((a,c)=>a[1]-c[1])[0];}}
      if(b)return{name:x.name||w,page:p,box:[b[0]-1.5,b[1]-1,b[2]+3,b[3]+2],lab:{t:w,x:hx,y:hy,w:hw,h:hh,side},type:x.type||'auto',wl:true,wr:true};}
    throw new Error('第一份裡找不到「'+(x.label||x.name)+'」');}
  async function job(a){if(!a.fields||!a.fields.length)throw new Error('要給 fields（欄位）');const files=await getFiles(a);let S,T0;
    if(files){S={kind:'files',files:files.filter(isPdf)};if(!S.files.length)throw new Error('沒有 PDF');T0=(await readFile(S.files[0])).pages;}else{const doc=await docNow();S={kind:'doc',T:[]};for(const pg of doc.pages)S.T.push(await readPage(pg));T0=S.T.slice(0,a.splitBy==='key'?1:Math.max(1,+a.n||1));}
    const F=a.fields.map(f=>typeof f==='string'?fromLabel(T0,{name:f}):f.box?{type:'auto',page:0,lab:null,...f}:fromLabel(T0,f));
    const rows=files?[]:docRows(S.T,a.splitBy==='key'?'key':'n',a.n||1,F);if(files)for(const f of S.files)rows.push(await fileRow(f,F));return{S,F,rows};}
  reg('files.search','在很多份檔案裡找字（PDF、Word、Excel、PowerPoint）','text, files 或 urls（省略＝上次選的）, matchCase, whole（英文數字要整個字）',async a=>{const r=await searchFiles(await getFiles(a)||SF,a.text,a);return{nocommit:true,result:{found:r.found.map(x=>({file:x.file.name,hits:x.hits})),skipped:r.skip,scanned:r.scan}};});
  reg('fields.extract','從很多份格式一樣的 PDF（或現在這份的每幾頁）抽出欄位，存成 Excel','fields（標籤文字的陣列，例如 ["發票號碼","總計"]，或 {name,label,type:auto/text/num/date}、{name,page,box:[x,y,w,h]}）, files 或 urls（省略＝現在這份）, n（現在這份每幾頁一筆）, splitBy（"key"＝第一個欄位換了就是下一筆）, noDownload',async a=>{const j=await job(a),b=await toExcel(j.rows,j.F,j.S.kind);window.__pdfXlsx=b;if(!a.noDownload)download(b,'欄位-'+stamp()+'.xlsx');return{nocommit:true,result:j.rows.map(r=>({src:r.src,...r.v,...(r.err?{error:r.err}:{})}))};});
  reg('fields.rename','照欄位改檔名；現在這份文件就照欄位拆開，可以各自加密碼（ZIP）','fields（跟 fields.extract 一樣）, name（檔名，例如 "{日期}_{廠商}"，/ 是資料夾）, password（用哪個欄位當打開密碼）, files 或 urls, n, splitBy, noDownload',async a=>{const j=await job(a),P=await pieces(j.S,j.rows,a.name||j.F.slice(0,2).map(f=>'{'+f.name+'}').join('_'),{pwField:a.password||''}),z=await rabyZip(P);window.__pdfZip=z;if(!a.noDownload)download(z,'改好檔名-'+stamp()+'.zip');return{nocommit:true,result:P.map(p=>({name:p.name,size:p.blob.size}))};});
  window.pdfJobs={readPage,extract,makeField,fieldAt,labels,value,groups,fileName,searchFiles,searchUI,fieldsUI};
})();
