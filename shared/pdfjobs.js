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
    const r=await renderPage(pg,.12,{geo:true}),M=pageBase(pg,1,0),L=[];r.canvas.width=1;
    /* 有框線的表格（抽品項用） */let R=[];try{R=rabyPdfWord.tables(r,.12).map(t=>({xs:t.xs,ys:t.ys,cells:t.cells.map(c=>({i0:c.i0,i1:c.i1,j0:c.j0,j1:c.j1,t:c.txt||''}))}));}catch(e){}
    for(const l0 of textLines(r.runs,true)){const l=l0.fl||l0,sz=l.size,G=lineGlyphs(l),up=.85*sz,dn=.2*sz;let cur=null,end=0;
      for(const q of G){if(!q.u||!q.u.trim())continue;
        const P=[[q.p,-dn],[q.p+q.w,-dn],[q.p,up],[q.p+q.w,up]].map(([a,b])=>mapp(M.base,l.x+a*l.cos-b*l.sin,l.y+a*l.sin+b*l.cos)),xs=P.map(a=>a[0]),ys=P.map(a=>a[1]);
        const g={u:q.u,p:q.p,e:q.p+q.w,x0:Math.min(...xs),y0:Math.min(...ys),x1:Math.max(...xs),y1:Math.max(...ys)};
        if(!cur||q.p-end>.9*sz){cur={g:[],sz};L.push(cur);end=g.e;}
        /* 用重複寫一次來加粗的字只算一次 */const z=cur.g[cur.g.length-1];if(z&&z.u===g.u&&Math.abs(z.p-g.p)<.12*sz)continue;
        cur.g.push(g);end=Math.max(end,g.e);}}
    return{w:M.W,h:M.H,L,R};}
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

  /* ---------- 品項：一張單子裡一列一列的明細（v611） ----------
     先找標題那一列（品名、數量、單價、金額…，或使用者自己框的那一列），往下拿到「合計」為止，會接到下一頁。
     有框線的照格子；沒框線的，在兩個標題中間找最多列都空白的那條縫當分界。
     HEAD＝標題的字陣列；結果 {cols:[標題],rows:[{c:[字],page,b:[x,y,w,h],miss}],page,b} */
  const HN=/^(品名|品項|項目|名稱|品名規格|品名及規格|貨品|商品|產品|摘要|說明|內容|服務|工作|料號|規格|description|item|product|particulars|details|service)/i,HV=/(數量|單價|金額|小計|價格|複價|總價|單位|qty|quantity|price|amount|total|rate|hours|cost)/i;
  const SUM=/^(合計|總計|總額|總金額|銷售額|銷售合計|未稅|含稅|應稅|稅額|稅金|營業稅|應付|應收|實付|折扣後|以下空白|本頁|備註|附註|注意事項|付款|匯款|(sub|grand)?\s*total|tax|vat|amount due|balance|notes?)(?![\u3400-\u9fffa-z])/i,MID=/^(小計|sub\s*-?total)(?![\u3400-\u9fffa-z])/i,END0=/^(大寫|新台?臺?幣|總計新|合計新|以下空白|\*+以下空白|-+以下空白)/;
  const PGN=/^(第?\d+頁([,，]?[\/／]?共\d+頁)?|page\d+(of\d+)?|\d+[\/／]\d+|[-–—]\d+[-–—])$/i;
  const NU=/^[-−(]*(NT\$|US\$|HK\$|NTD|TWD|USD|[$¥€£])?[-−(]*\d[\d,]*(\.\d+)?\)?(元整?|%|NTD|TWD|USD)?$/i,isN=t=>NU.test(bare(t));
  const nval=t=>{const h=bare(t);if(!NU.test(h))return null;const v=parseFloat(h.replace(/[^\d.]/g,''));return/^[^\d]*[-−(]/.test(h)?-v:v;};
  /* 這一列像不像標題：回傳分數，0＝不是 */
  function headScore(ts,HEAD){const B=ts.map(bare).filter(Boolean);if(HEAD){const n=HEAD.filter(h=>h&&B.includes(bare(h))).length,need=HEAD.filter(Boolean).length;return n>=Math.max(1,Math.ceil(need*.6))?100+n:0;}
    if(B.length<2||B.some(isN)||B.some(t=>t.length>30))return 0;const a=B.filter(t=>HN.test(t)).length,v=B.filter(t=>HV.test(t)&&!HN.test(t)).length;return v&&(a||v>1)?a+v*2:0;}
  /* 沒框線：同一條線上的段落排成一列 */
  function lines(T){if(T.Q)return T.Q;const S=T.L.map(s=>({s,b:box(s.g)})).sort((p,q)=>p.b[1]+p.b[3]-q.b[1]-q.b[3]),Q=[];for(const p of S){const y=p.b[1]+p.b[3]*.8,l=Q.find(q=>Math.abs(q.y-y)<.45*Math.min(q.sz,p.s.sz));if(l){l.S.push(p);l.sz=Math.max(l.sz,p.s.sz);}else Q.push({y,sz:p.s.sz,S:[p]});}Q.sort((a,b)=>a.y-b.y);for(const q of Q)q.S.sort((a,b)=>a.b[0]-b.b[0]);return T.Q=Q;}
  const lineBox=S=>{let a=1e9,b=1e9,c=-1e9,d=-1e9;for(const q of S){a=Math.min(a,q.b[0]);b=Math.min(b,q.b[1]);c=Math.max(c,q.b[0]+q.b[2]);d=Math.max(d,q.b[1]+q.b[3]);}return[a,b,c-a,d-b];};
  const sumRow=ts=>{const f=ts.map(t=>String(t).normalize('NFKC').trim()).find(Boolean)||'',b=bare(f);return END0.test(b)||SUM.test(b)?2:MID.test(b)?1:0;};
  function ruledRow(t,j){const n=t.xs.length-1,o=Array(n).fill('');for(const c of t.cells)if(c.j0===j)o[c.i0]=c.t.replace(/\n/g,' ').trim();return o;}
  const rowB=(t,j,k)=>[t.xs[0],t.ys[j],t.xs[t.xs.length-1]-t.xs[0],t.ys[(k||j)+1]-t.ys[j]];
  function items(pages,HEAD){
    /* 標題在哪裡 */let H=null;pages.forEach((T,p)=>{if(!T||H&&!HEAD&&H.sc>=4)return;(T.R||[]).forEach(t=>{for(let j=0;j<t.ys.length-1;j++){const r=ruledRow(t,j),sc=headScore(r,HEAD);if(sc&&(!H||sc>H.sc))H={sc:sc+.5,p,t,j,cols:r};}});
      lines(T).forEach((l,i)=>{const ts=l.S.map(q=>str(q.s.g,q.s.sz)),sc=headScore(ts,HEAD);if(sc&&(!H||sc>H.sc))H={sc,p,i,cols:ts,S:l.S,y:l.y};});});
    if(!H)return null;const out=[],cols=H.cols.map(c=>c.trim());let stop=false;
    if(H.t){/* 有框線 */const same=(a,b)=>a.xs.length===b.xs.length&&a.xs.every((x,i)=>Math.abs(x-b.xs[i])<6);let first=true;
      for(let p=H.p;p<pages.length&&!stop;p++){const L=first?[H.t]:(pages[p].R||[]).filter(t=>same(t,H.t));if(!L.length)break;for(const t of L){for(let j=first?H.j+1:0;j<t.ys.length-1&&!stop;j++){const r=ruledRow(t,j);if(!r.some(Boolean))continue;if(!first&&headScore(r,HEAD||cols)||r.every((x,i)=>x===cols[i]))continue;const k=sumRow(r);if(k===2){stop=true;break;}if(k===1)continue;out.push({c:r,page:p,b:rowB(t,j)});}first=false;if(stop)break;}}
      /* 沒有字的欄（只是框線）拿掉 */const keep=cols.map((c,i)=>c||out.some(r=>r.c[i]));return pack(cols.filter((_,i)=>keep[i]),out.map(r=>({...r,c:r.c.filter((_,i)=>keep[i])})),H.p,rowB(H.t,H.j));}
    /* 沒框線：先收集會用到的列 */const X=H.S.map(q=>[q.b[0],q.b[0]+q.b[2]]),lx=Math.min(...X.map(x=>x[0])),rx=Math.max(...X.map(x=>x[1]));let B=[];
    for(let p=H.p;p<pages.length&&!stop;p++){const Q=lines(pages[p]);let i=0,prev=null,pit=0,ok=p===H.p,got=0;if(ok){i=H.i+1;prev=H.y;}else{const h=Q.findIndex(l=>headScore(l.S.map(q=>str(q.s.g,q.s.sz)),cols));if(h>=0){i=h+1;prev=Q[h].y;ok=true;}else{/* 下一頁沒有重複標題：從第一列「有字又有數字」的開始 */const f=Q.findIndex(l=>l.S.length>1&&l.S.length<=cols.length+1&&l.S.filter(q=>isN(str(q.s.g,q.s.sz))).length>=Math.min(2,cols.length-1)&&!sumRow(l.S.map(q=>str(q.s.g,q.s.sz))));if(f<0)break;i=f;prev=Q[f].y;}}
      for(;i<Q.length;i++){const l=Q[i],ts=l.S.map(q=>str(q.s.g,q.s.sz)),k=sumRow(ts),d=l.y-prev;if(k===2){stop=true;break;}if(PGN.test(bare(ts.join(''))))continue;if(got&&d>Math.max(3.2*l.sz,(pit||l.sz*1.6)*2.2))break;const b=lineBox(l.S);if(b[0]>rx+40||b[0]+b[2]<lx-40)continue;if(got)pit=Math.max(pit,d);prev=l.y;if(k===1)continue;B.push({page:p,y:l.y,sz:l.sz,S:l.S,b});got++;}if(!got&&p>H.p)break;}
    /* 分界：標題 i 和 i+1 的中間，挑最少列有字、最寬的縫 */const cut=[],G=B.flatMap((r,ri)=>r.S.flatMap(q=>q.s.g.map(g=>({x0:g.x0,x1:g.x1,r:ri}))));
    for(let i=0;i<X.length-1;i++){const a=(X[i][0]+X[i][1])/2,b=(X[i+1][0]+X[i+1][1])/2,N=60;let best=null,run=null;for(let q=0;q<=N;q++){const x=a+(b-a)*q/N,n=new Set(G.filter(g=>g.x0<x-.1&&g.x1>x+.1).map(g=>g.r)).size;if(run&&run.n===n)run.b=x;else run={n,a:x,b:x};if(!best||run.n<best.n||run.n===best.n&&run.b-run.a>best.b-best.a+.01)best={...run};}
      /* 標題和標題中間的空白一起看，縫落在靠近標題空白的地方 */cut.push((best.a+best.b)/2);}
    const at=x=>{let k=0;while(k<cut.length&&x>cut[k])k++;return k;};
    let R=B.map(r=>{const C=X.map(()=>[]);for(const q of r.S)for(const g of q.s.g)C[at((g.x0+g.x1)/2)].push({g,s:q.s});return{page:r.page,y:r.y,sz:r.sz,b:r.b,c:C.map(c=>c.length?str(c.map(z=>z.g).sort((a,b)=>a.p-b.p),c[0].s.sz).trim():'')};});
    /* 名稱太長折成好幾行：沒有數字的那幾行併進最近的一列 */const nc=X.map((_,i)=>{const v=R.map(r=>r.c[i]).filter(Boolean);return i>0&&v.length>0&&v.filter(isN).length>v.length*.6;}),main=r=>r.c.some((t,i)=>nc[i]&&t);
    if(nc.some(Boolean)){const M=R.filter(main),plus=new Map();for(const r of R)if(!main(r)){let b=null;for(const m of M)if(m.page===r.page){const d=Math.abs(m.y-r.y);if(!b||d<b.d-.5)b={d,m};}if(b&&b.d<r.sz*3.2){const L=plus.get(b.m)||[];L.push(r);plus.set(b.m,L);}}
      for(const[m,L]of plus){const A=[...L,m].sort((a,b)=>a.y-b.y);m.c=m.c.map((_,i)=>A.map(r=>r.c[i]).filter(Boolean).reduce((a,b)=>a+(!a||/[\u2e80-\uffff]$/.test(a)&&/^[\u2e80-\uffff]/.test(b)?'':' ')+b,''));const u=lineBox(A.map(r=>({b:r.b})));m.b=u;}R=M;}
    return pack(cols,R,H.p,lineBox(H.S));}
  /* 數量 × 單價 ＝ 金額？對不起來的標出來 */
  function missOf(cols,c){const F=re=>cols.findIndex(c=>re.test(bare(c))),q=F(/^(數量|件數|qty|quantity|hours)/i),u=F(/(單價|unitprice|^price|^rate)/i),a=F(/(金額|複價|總價|小計|amount|linetotal|^total)/i);
    if(q<0||u<0||a<0||a===u)return false;const[x,y,z]=[q,u,a].map(i=>nval(c[i]));if(x==null||y==null||z==null)return false;/* 單價印出來常常四捨五入過：小數最後一位的一半 × 數量以內不算錯 */const dp=(bare(c[u]).split('.')[1]||'').replace(/\D/g,'').length;return Math.abs(x*y-z)>.51+(dp?Math.abs(x)*.5*10**-dp:0);}
  function pack(cols,rows,page,b){for(const r of rows)r.miss=missOf(cols,r.c);const seen={};return{cols:cols.map((c,i)=>{let n=c.replace(/\s+/g,/[\u3400-\u9fff]/.test(c)?'':' ')||'欄'+(i+1);while(seen[n])n+=' ';seen[n]=1;return n;}),rows,page,b};}

  /* 這一筆的品項照要的欄排好：cfg={head,cols:[{t:原本的標題,name,on,type}]}。標題的字一樣就對過去，都對不到又一樣多欄才照順序 */
  function itemFill(r,cfg){if(!cfg){r.it=null;r.itKey='';return r;}const key=JSON.stringify([cfg.head,cfg.cols.map(c=>c.t)]);if(r.itKey===key)return r;r.itKey=key;let f=items(r.T||[],cfg.head)||(cfg.head?null:items(r.T||[],cfg.cols.map(c=>c.t))),m=[];const mp=()=>m=cfg.cols.map(c=>f.cols.findIndex(x=>bare(x)===bare(c.t)));
    /* 自己指定的標題這份沒有：改用自動找的，欄位要有一半以上對得上 */if(!f&&cfg.head){f=items(r.T||[]);if(f&&mp().filter(i=>i>=0).length<cfg.cols.length/2)f=null;}
    if(!f){r.it=null;return r;}mp();if(m.every(i=>i<0)&&f.cols.length===cfg.cols.length)m.forEach((_,i)=>m[i]=i);r.it={page:f.page,b:f.b,rows:f.rows.map(q=>({...q,c:m.map(i=>i<0?'':q.c[i]||'')}))};return r;}
  const itemCfg=(T,head)=>{const f=items(T,head||null);return f?{head:head||null,cols:f.cols.map(t=>({t,name:t.trim(),on:true,type:'auto'}))}:null;};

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
    else if(rabyMail.is(f))c=[{at:'信件',s:rabyMail.text(rabyMail.parse(new Uint8Array(await f.arrayBuffer())))}];
    else if(/\.xls[xm]$/i.test(f.name)){const wb=await rabyXlsx.load(await f.arrayBuffer(),f.name),W=rabyXlsx.W;c=[];for(const sh of wb.sheets)for(const[k,q]of sh.cells||[])if(q.v!=null&&q.v!==''&&typeof q.v!=='object')c.push({at:sh.name+' '+rabyXlsx.colName(k%W)+(Math.floor(k/W)+1),s:String(q.v)});}
    else{const z=await unzipFiles(await f.arrayBuffer()),ppt=/\.ppt[xm]$/i.test(f.name),t=ppt?'a':'w',no=n=>+n.match(/\d+/)[0];
      const N=ppt?z.names.filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a,b)=>no(a)-no(b)):z.names.filter(n=>/^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/.test(n));c=[];
      for(const n of N)for(const p of(await z.text(n)).split('</'+t+':p>')){const s=zhTag(p.replace(new RegExp('<'+t+':(?:tab|br)\\b[^>]*>','g'),'<'+t+':t> </'+t+':t>'),new RegExp('<'+t+':t(?: [^>]*)?>([^<]*)</'+t+':t>','g'));if(s.trim())c.push({at:ppt?'第 '+no(n)+' 張':/header/.test(n)?'頁首':/footer/.test(n)?'頁尾':/note/.test(n)?'註腳':'內文',s});}}
    OX.set(f,c);return c;}
  const CANF=f=>isPdf(f)||/\.(docx|docm|xlsx|xlsm|pptx|pptm|eml|msg)$/i.test(f.name);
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
  async function toExcel(rows,fields,src,cfg){const X=rabyXlsx,L=[],A0=src==='files'?'檔案':'頁';
    if(fields.length||!cfg)L.push({n:'資料',H:[A0,...fields.map(f=>f.name)],T:[null,...fields.map(f=>f.type)],R:rows.map(r=>[r.src,...fields.map(f=>r.v[f.name])])});
    /* 明細：一列品項一列，前面重複這一筆的欄位，拿去篩選、做樞紐分析才方便 */
    if(cfg){const C=cfg.cols.map((c,i)=>({c,i})).filter(x=>x.c.on);L.push({n:'明細',H:[A0,...fields.map(f=>f.name),...C.map(x=>x.c.name)],T:[null,...fields.map(f=>f.type),...C.map(x=>x.c.type)],R:rows.flatMap(r=>(r.it?r.it.rows:[]).map(q=>[r.src,...fields.map(f=>r.v[f.name]),...C.map(x=>q.c[x.i])]))});}
    const wb=await X.blank('欄位.xlsx',L.map(l=>l.n)),b0=wb.styles[0],sid=s=>X.styleId(wb,{...b0,o:undefined,...s}),W=X.W,hs=sid({b:true,bg:'#e8eef7',bb:{s:'thin',c:'#8ea9db'}});
    L.forEach((l,k)=>{const sh=wb.sheets[k],wid=l.H.map(h=>len(h)+2);l.H.forEach((h,c)=>sh.cells.set(c,{v:h,s:hs}));
      l.R.forEach((r,i)=>r.forEach((t,c)=>{if(!c){sh.cells.set((i+1)*W,{v:t,s:0});wid[0]=Math.max(wid[0],Math.min(50,len(t)));return;}const q=value(t,l.T[c]);if(q.v==null)return;sh.cells.set((i+1)*W+c,{v:q.v,s:q.nf?sid({nf:q.nf}):/^[\d.+\-]+$/.test(q.v)?sid({nf:'@'}):0});wid[c]=Math.max(wid[c],Math.min(50,len(t)));}));
      wid.forEach((w,c)=>sh.cols.set(c,{w:Math.round(w*7.4+14)}));sh.fr={r:1,c:0};sh.rev=(sh.rev||0)+1;});
    const x=await X.save(wb);return x instanceof Blob?x:new Blob([x],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});}
  function fill(r,fields){r.v={};r.how={};r.at={};for(const f of fields){const e=extract(f,r.T);r.v[f.name]=e.t;r.how[f.name]=e.how;r.at[f.name]=e;if(r.own&&f.name in r.own){r.v[f.name]=r.own[f.name];r.how[f.name]='own';}}itemFill(r,Z.items);return r;}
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
  .pjV svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}.pjV .hv{fill:#2f7cf633;stroke:#2f7cf6}.pjV .fd{fill:#ffb02022;stroke:#e08a00;stroke-width:1.4}.pjV .ih{fill:#1fa97a33;stroke:#1fa97a;stroke-width:1.4}.pjV .ir{fill:#1fa97a14;stroke:#1fa97a66}.pjV .ir.on{fill:#1fa97a55;stroke:#1fa97a}.pjTb{position:sticky;left:0;display:flex;gap:10px;align-items:center;padding:8px 12px}.pjC{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:6px}.pjC span{display:inline-flex;align-items:center;gap:4px}.pjC input[type=text]{width:84px}.pjV .nm{fill:#8a5200;font-weight:700;stroke:#fff;stroke-width:3px;paint-order:stroke;vector-effect:non-scaling-stroke}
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
  const OFC='.pdf,.docx,.docm,.xlsx,.xlsm,.pptx,.pptm,.eml,.msg';

  /* 一、找字的視窗 */
  let SF=[],SQ='';
  function searchUI(q0){const d=dlg();let tk=0,last=null;
    d.innerHTML=`<div class="pjH"><h3>在很多份檔案裡找字</h3><span class="g"></span><button class="x">關閉</button></div><div class="pjQ"><input type="search" class="q" placeholder="要找的字，例如：違約金、AB-12345678"><button class="go pri">找</button><label><input type="checkbox" class="mc"> 分大小寫</label></div><div class="pjQ"><button class="pf">選檔案…</button><button class="pd">選整個資料夾…</button><span class="cnt"></span><button class="xl" hidden>結果存成 Excel</button></div><div class="pjG"></div>`;
    const q=s=>d.querySelector(s),Q=q('.q'),G=q('.pjG'),cnt=q('.cnt');Q.value=q0||SQ;
    const show=()=>{const n=SF.filter(CANF).length;cnt.textContent=SF.length?`${n} 個檔案`+(n<SF.length?`（另外 ${SF.length-n} 個不是文件）`:''):'選檔案，或把資料夾拖進來';};show();
    const add=L=>{SF=byName(L);show();if(Q.value.trim())run();else Q.focus();};onDrop(d,add);
    G.append(EL('div','pjE','PDF、Word、Excel、PowerPoint、信件裡的字都會找，點結果就打開那一頁。檔案只在這台電腦裡讀，不會上傳。'));
    const card=r=>{const f=EL('div','f',r.file.webkitRelativePath||r.file.name);f.append(EL('span','',r.hits.length+' 處'));G.append(f);r.hits.slice(0,30).forEach(h=>{const e=EL('div','h'),i=EL('i','',h.at),s=EL('span');i.title=h.at;s.append(h.pre,EL('mark','',h.text),h.post);e.append(i,s);e.onclick=()=>open(r.file,h);G.append(e);});if(r.hits.length>30)G.append(EL('div','hint','還有 '+(r.hits.length-30)+' 處，打開檔案看'));};
    async function run(){SQ=Q.value.trim();if(!SQ)return Q.focus();if(!SF.length)return pickFiles(false,OFC,add);const my=++tk;G.textContent='';q('.xl').hidden=true;
      const r=await searchFiles(SF,SQ,{matchCase:q('.mc').checked,stop:()=>my!==tk||!d.isConnected,onHit:x=>my===tk&&card(x),onProgress:(i,n,nm)=>{if(my===tk&&i<n)cnt.textContent=`找第 ${i+1}／${n} 個：${nm}`;}});if(my!==tk)return;last=r;
      const k=r.found.reduce((a,x)=>a+x.hits.length,0),ps=r.skip.filter(s=>/（/.test(s)),nt=[];cnt.textContent=k?`在 ${r.found.length} 個檔案裡找到 ${k} 處（共 ${SF.filter(CANF).length} 個檔案）`:'沒有找到';q('.xl').hidden=!k;
      if(r.scan.length)nt.push(`${r.scan.length} 個是掃描檔，沒有字可以找，要先做「文字辨識」：${r.scan.slice(0,6).join('、')}${r.scan.length>6?'…':''}`);if(ps.length)nt.push('讀不到：'+ps.slice(0,6).join('、'));if(!k&&!nt.length)nt.push('換個字試試看，全形半形、大小寫不用管。');nt.forEach(t=>{const e=EL('p','hint',t);e.style.margin='12px 6px';G.append(e);});}
    async function open(f,h){d.close();if(rabyMail.is(f)){await addFiles([f]);return;}if(!isPdf(f)){await raby.run('office.open',{file:f});return;}
      const at=()=>A.items.findIndex(it=>it.fi!=null&&(A.files||[])[it.fi]===f&&it.pi===h.page-1);if(at()<0)await addFiles([f]);const i=at();if(i<0)return;const id=A.items[i].id,F=window.pdfFind;
      try{F.ui();const b=document.querySelector('.fdPan2 .fdQ');if(b)b.value=SQ;await F.search(SQ,{});const k=F.hits().findIndex(x=>x.id===id);if(k>=0){await F.go(k);return;}}catch(e){}openEditor(i);}
    q('.x').onclick=()=>d.close();q('.go').onclick=run;q('.mc').onchange=()=>last&&run();Q.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing)run();});q('.pf').onclick=()=>pickFiles(false,OFC,add);q('.pd').onclick=()=>pickFiles(true,'',add);
    q('.xl').onclick=async()=>{if(!last)return;const R=last.found.flatMap(r=>r.hits.map(h=>({src:r.file.webkitRelativePath||r.file.name,v:{位置:h.at,前後的字:h.pre+h.text+h.post}})));download(await toExcel(R,[{name:'位置',type:'text'},{name:'前後的字',type:'text'}],'files'),'搜尋-'+clean(SQ).slice(0,20)+'-'+stamp()+'.xlsx');say('存好了');};
    Q.focus();if(Q.value.trim()&&SF.length)run();return d;}

  /* 二、點欄位的視窗 */
  const KEY='raby_pdf_fields',saved=()=>{try{return JSON.parse(localStorage.getItem(KEY))||[];}catch(e){return[];}};
  const Z={kind:null,files:[],fields:[],mode:'n',n:1,pat:'',patOwn:false,pw:'',items:null,tab:'one'};/* 視窗關掉再開還在 */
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
    function regroup(){const p=rows[cur]?rows[cur].pages[pgI]||0:0,own=rows.filter(r=>r.own);rows=docRows(S.T,Z.mode,Z.n,Z.fields);own.forEach(o=>{const r=rows.find(r=>r.src===o.src);if(r){r.own=o.own;if(o.itEd&&r.src===o.src){r.it=o.it;r.itKey=o.itKey;r.itEd=1;}fill(r,Z.fields);}});cur=Math.max(0,rows.findIndex(r=>r.pages.includes(p)));pgI=Math.max(0,rows[cur].pages.indexOf(p));sides();show();}
    function redo(){if(S&&S.kind==='doc'&&S.done&&Z.mode==='key')return regroup();rows.forEach(r=>r.T&&!r.err&&fill(r,Z.fields));sides();draw();}
    function sides(){side();table();out();}
    /* 左邊的樣張 */
    async function show(){const my=++vt,r=rows[cur],V=q('.pjV');if(!r||!V)return;q('.pjN .t').textContent=(S.kind==='files'?r.src:'第 '+r.src+' 頁')+(rows.length>1?`（${cur+1}／${rows.length}）`:'');const many=!!(r.T&&r.T.length>1);q('.pn').textContent=many?`${pgI+1}／${r.T.length} 頁`:'';q('.p3').hidden=q('.p4').hidden=!many;
      if(r.err){T=null;V.textContent='讀不到這個檔案：'+r.err;return;}if(!r.T){T=null;V.textContent='讀取中…';return;}T=r.T[pgI];if(!T)return;let pg;try{if(S.kind==='files'){let c=docC.get(r.file);if(!c){c=await load(r.file);docC.set(r.file,c);if(docC.size>3)docC.delete(docC.keys().next().value);}pg=c.pages[pgI];}else pg=S.doc.pages[r.pages[pgI]];}catch(e){V.textContent=e.message;return;}if(my!==vt)return;
      scale=Math.max(200,V.clientWidth-26)/T.w;const c=(await renderPage(pg,scale*Math.min(2,devicePixelRatio||1),{})).canvas;if(my!==vt)return;V.textContent='';const w=EL('div','pg');w.style.width=T.w*scale+'px';w.style.height=T.h*scale+'px';const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox',`0 0 ${T.w} ${T.h}`);w.append(c,s);V.append(w);bind(w);draw();
      if(r.scan)say('這份是掃描檔，沒有字可以點。先加入這份、做「文字辨識」，再用「現在這份文件」');}
    const R=(b,c)=>`<rect class="${c}" x="${b[0]}" y="${b[1]}" width="${b[2]}" height="${b[3]}" rx="1.5" vector-effect="non-scaling-stroke"/>`,ESC=s=>String(s).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
    function draw(h){const s=q('.pjV svg'),r=rows[cur];if(!s||!r)return;s.innerHTML=Z.fields.map(f=>{const e=r.at[f.name];if(!e||!e.b||e.page!==pgI||r.how[f.name]==='own')return'';const b=[e.b[0]-1.5,e.b[1]-1,e.b[2]+3,e.b[3]+2];return R(b,'fd')+`<text class="nm" x="${b[0]}" y="${b[1]-2}" font-size="${10.5/scale}">${ESC(f.name)}</text>`;}).join('')+(r.it?(r.it.page===pgI?R(r.it.b,'ih'):'')+r.it.rows.map((q,k)=>q.page===pgI?R(q.b,'ir'+(k===itK?' on':'')):'').join(''):'')+(h?R(h,'hv'):'');}
    let itK=-1,pickH=false;
    function bind(w){const P=e=>{const b=w.getBoundingClientRect();return[(e.clientX-b.left)/b.width*T.w,(e.clientY-b.top)/b.height*T.h];};
      w.onpointerdown=e=>{if(e.button)return;drag={t:P(e),touch:e.pointerType==='touch'};if(!drag.touch){e.preventDefault();w.setPointerCapture(e.pointerId);}};
      w.onpointermove=e=>{const p=P(e);if(drag&&!drag.touch){drag.b=[Math.min(p[0],drag.t[0]),Math.min(p[1],drag.t[1]),Math.abs(p[0]-drag.t[0]),Math.abs(p[1]-drag.t[1])];draw(drag.b[2]*scale>5||drag.b[3]*scale>5?drag.b:null);return;}if(e.pointerType==='touch')return;const f=fieldAt(T,pgI,...p);draw(f&&f.box);};
      w.onpointerleave=()=>{if(!drag)draw();};w.onpointercancel=()=>{drag=null;draw();};
      w.onpointerup=e=>{if(!drag)return;const g=drag,p=P(e);drag=null;if(pickH&&!(g.touch&&Math.hypot(p[0]-g.t[0],p[1]-g.t[1])*scale>8))return headFrom(g.b&&g.b[2]*scale>5?g.b:null,p);if(g.touch&&Math.hypot(p[0]-g.t[0],p[1]-g.t[1])*scale>8)return;let f;
        if(g.b&&g.b[2]*scale>5&&g.b[3]*scale>3){if(!T.L.some(s=>s.g.some(z=>inB(z,g.b)))){draw();return say('框裡沒有字');}f=makeField(T,pgI,g.b);}else f=fieldAt(T,pgI,...p);if(!f)return say('這裡沒有字，點在字上面，或拖一個框');addField(f);};}
    /* 自己指定標題那一列：框一下，或點那一列的任何一個字 */
    function headFrom(b,p){const r=rows[cur];let ts=null;if(!b){const t=(T.R||[]).find(t=>p[0]>t.xs[0]&&p[0]<t.xs[t.xs.length-1]&&p[1]>t.ys[0]&&p[1]<t.ys[t.ys.length-1]);if(t){let j=0;while(p[1]>t.ys[j+1])j++;ts=ruledRow(t,j);}else{const l=lines(T).find(l=>{const q=lineBox(l.S);return p[1]>q[1]-3&&p[1]<q[1]+q[3]+3;});ts=l&&l.S.map(q=>str(q.s.g,q.s.sz));}}
      else ts=T.L.filter(s=>s.g.filter(g=>inB(g,b)).length>s.g.length/2).map(s=>str(s.g,s.sz));
      ts=(ts||[]).filter(Boolean);if(ts.length<2)return say('標題那一列至少要有兩個字，例如「品名」和「金額」');const c=itemCfg(r.T,ts);if(!c)return say('這一列下面沒有找到品項');pickH=false;Z.items=c;Z.tab='it';itK=-1;redo();say('照這一列往下抓了 '+(r.it?r.it.rows.length:0)+' 列');}
    async function itemsOn(){const r=rows[cur];let c=null;for(const x of[r,...rows])if(x&&x.T&&(c=itemCfg(x.T)))break;if(c){Z.items=c;Z.tab='it';redo();return;}pickH=true;side();say('沒看到品名、數量、金額這種標題。請在頁面上點一下品項表的標題那一列');}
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
      if(S&&rows.length){const g=EL('div','ln');if(!Z.items){const b=EL('button','itOn','＋ 每一列品項（品名、數量、金額…）');b.title='發票、訂單、報價單裡一列一列的明細，全部抽成 Excel';b.onclick=itemsOn;g.append(b);if(pickH){const c=EL('button','','取消');c.onclick=()=>{pickH=false;side();};g.append(EL('span','hint','在頁面上點一下標題那一列'),c);}SX.append(g);}
        else{SX.append(Object.assign(EL('h4','','每一列品項'),{style:'margin:12px 0 0'}));const C=EL('div','pjC');Z.items.cols.forEach(c=>{const w=EL('span'),k=EL('input'),n=EL('input');k.type='checkbox';k.checked=c.on;k.title='要不要這一欄';k.onchange=()=>{if(!k.checked&&Z.items.cols.filter(x=>x.on).length<2){k.checked=true;return say('至少留一欄');}c.on=k.checked;table();};n.type='text';n.value=c.name;n.title='Excel 的標題';n.onchange=()=>{const v=n.value.trim();if(!v||Z.items.cols.some(x=>x!==c&&x.name===v)){n.value=c.name;if(v)say('名稱不能重複');return;}c.name=v;table();};w.append(k,n);C.append(w);});SX.append(C);
          const h=EL('button',pickH?'itH on':'itH',pickH?'在頁面上點標題那一列…':'換一列當標題'),x=EL('button','itX','不要品項');h.onclick=()=>{pickH=!pickH;side();};x.onclick=()=>{Z.items=null;Z.tab='one';pickH=false;itK=-1;redo();};g.append(h,x);SX.append(g);}}
      const V=saved(),r=EL('div','ln');
      if(V.length){const s=EL('select','sv');OP(s,'','用存過的欄位…');V.forEach((v,i)=>OP(s,i,v.name));s.onchange=()=>{const v=V[+s.value];if(!v)return;Z.fields=v.fields.map(f=>({...f}));Z.pat=v.pat||'';Z.patOwn=!!v.pat;Z.mode=v.mode||'n';Z.n=v.n||1;Z.pw='';Z.items=v.items||null;Z.tab=v.items&&!v.fields.length?'it':'one';if(S&&S.kind==='doc'&&S.done)regroup();else redo();};r.append(s);}
      if(Z.fields.length||Z.items){const b=EL('button','svb','把這些欄位存起來');b.onclick=async()=>{const n=await rabyAsk('取個名字，下次同樣格式的檔案直接用','');if(!n||!n.trim())return;const K=saved().filter(v=>v.name!==n.trim());K.unshift({name:n.trim(),fields:Z.fields.map(({cand,...f})=>f),pat:Z.pat,mode:Z.mode,n:Z.n,items:Z.items});localStorage.setItem(KEY,JSON.stringify(K.slice(0,30)));say('存好了，只在這台電腦');side();};r.append(b);}
      if(r.children.length)SX.append(r);
      if(S&&S.kind==='doc'&&S.done){const g=EL('div','ln'),m=EL('select','md');OP(m,'n','每幾頁一份',Z.mode==='n');OP(m,'key','「'+(Z.fields[0]?Z.fields[0].name:'第一個欄位')+'」換了就是下一份',Z.mode==='key');m.onchange=()=>{if(m.value==='key'&&!Z.fields.length){m.value='n';return say('先在頁面上點一下名字之類的欄位');}Z.mode=m.value;regroup();};g.append(EL('span','','怎麼分'),m);
        if(Z.mode==='n'){const k=EL('input','nn');k.type='number';k.min=1;k.value=Z.n;k.style.width='60px';k.onchange=()=>{Z.n=Math.max(1,Math.min(S.T.length,Math.round(+k.value)||1));regroup();};g.append(k,EL('span','','頁'));}g.append(EL('span','hint',`共 ${rows.length} 份`));SX.append(g);}}
    /* 右中：表格 */
    const cls=(r,n)=>r.err||!r.T?'':r.how[n]===''?'no':r.how[n]==='pos'?'gs':'',NTE={'':'這份找不到，可以自己打',pos:'沒看到標籤，用同樣的位置拿的，請看一下對不對'};
    function tr(r,i){const e=EL('tr',i===cur?'on':''),a=EL('td','',r.src);e.dataset.i=i;a.title=r.src;e.append(a);Z.fields.forEach((f,k)=>{const c=EL('td',cls(r,f.name),r.v[f.name]||(r.err&&!k?'讀不到：'+r.err:''));c.dataset.f=f.name;if(r.T&&!r.err){c.contentEditable='plaintext-only';c.title=NTE[r.how[f.name]]||r.v[f.name];}e.append(c);});return e;}
    function table(){TB.textContent='';if(Z.items){const w=EL('div','pjTb'),q=EL('span','pjSeg');if(!Z.fields.length)Z.tab='it';for(const[k,s]of[['one',S.kind==='doc'?'每筆':'每份檔案'],['it','每列品項']]){if(k==='one'&&!Z.fields.length)continue;const b=EL('button',Z.tab===k?'on':'',s);b.dataset.t=k;b.onclick=()=>{Z.tab=k;table();exam();};q.append(b);}w.append(q);TB.append(w);if(Z.tab==='it')return itTable(w);}if(!Z.fields.length)return;const t=EL('table'),h=EL('tr');h.append(EL('th','',S.kind==='doc'?'頁':'檔案'));Z.fields.forEach(f=>h.append(EL('th','',f.name)));t.append(h);rows.slice(0,1000).forEach((r,i)=>t.append(tr(r,i)));TB.append(t);if(rows.length>1000)TB.append(EL('p','hint','畫面只列前 1000 份，存出去是全部'));
      t.addEventListener('focusin',e=>{const x=e.target.closest('tr');if(x&&+x.dataset.i!==cur)goto(+x.dataset.i);});t.onclick=e=>{const x=e.target.closest('tr');if(x&&x.dataset.i!=null&&+x.dataset.i!==cur)goto(+x.dataset.i);};t.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();e.target.blur();}});
      t.addEventListener('focusout',e=>{const c=e.target.closest('td[data-f]');if(!c)return;const r=rows[+c.parentNode.dataset.i],n=c.dataset.f,v=c.textContent.trim();if(!r||v===(r.v[n]||''))return;(r.own=r.own||{})[n]=v;r.v[n]=v;r.how[n]=v?'own':'';c.className=cls(r,n);draw();out();});}
    /* 每列品項：一列對一列，點了左邊就跳到那一列 */
    function itTable(top){const C=Z.items.cols.map((c,i)=>({c,i})).filter(x=>x.c.on),t=EL('table','itT'),h=EL('tr');let n=0,bad=0;h.append(EL('th','',S.kind==='doc'?'頁':'檔案'));C.forEach(x=>h.append(EL('th','',x.c.name)));t.append(h);
      const paint=(e,q)=>{e.querySelectorAll('td[data-c]').forEach(c=>{c.classList.toggle('no',q.miss);c.title=q.miss?'數量 × 單價 跟金額對不起來，請看一下原稿':c.textContent;});};
      rows.forEach((r,i)=>{if(!r.T||r.err)return;const L=r.it?r.it.rows:[];if(!L.length){const e=EL('tr'),a=EL('td','',r.src),b=EL('td','gs',r.scan?'掃描檔，沒有字可以讀':'沒找到品項');b.colSpan=C.length;e.dataset.i=i;e.append(a,b);if(n<1000)t.append(e);return;}
        L.forEach((q,k)=>{n++;if(q.miss)bad++;if(n>1000)return;const e=EL('tr',i===cur&&k===itK?'on':''),a=EL('td','',r.src);e.dataset.i=i;e.dataset.k=k;a.title=r.src;e.append(a);C.forEach(x=>{const c=EL('td','',q.c[x.i]);c.dataset.c=x.i;c.contentEditable='plaintext-only';e.append(c);});paint(e,q);t.append(e);});});
      top.append(EL('span','hint',`共 ${n} 列`+(bad?`，有 ${bad} 列「數量 × 單價」跟金額不一樣（橘色底）`:'')));TB.append(t);if(n>1000)TB.append(EL('p','hint','畫面只列前 1000 列，存出去是全部'));
      const hit=e=>{const x=e.target.closest('tr');if(!x||x.dataset.i==null)return;const i=+x.dataset.i,k=x.dataset.k==null?-1:+x.dataset.k,ch=i!==cur,q=k>=0&&rows[i].it.rows[k],pg=q?q.page:0;if(!ch&&k===itK&&pg===pgI)return;itK=k;cur=i;t.querySelectorAll('tr.on').forEach(z=>z.classList.remove('on'));x.classList.add('on');exam();if(ch||pg!==pgI){pgI=pg;show();}else draw();};
      t.addEventListener('focusin',hit);t.onclick=hit;t.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();e.target.blur();}});
      t.addEventListener('focusout',e=>{const c=e.target.closest('td[data-c]');if(!c)return;const x=c.parentNode,r=rows[+x.dataset.i],q=r.it.rows[+x.dataset.k],v=c.textContent.trim(),k=+c.dataset.c;if(v===q.c[k])return;q.c[k]=v;r.own=r.own||{};r.itEd=1;q.miss=missOf(Z.items.cols.map(c=>c.t),q.c);paint(x,q);exam();});}
    function rowDraw(i){if(Z.items&&Z.tab==='it'){clearTimeout(rowDraw.t);rowDraw.t=setTimeout(()=>d.isConnected&&table(),120);return;}const o=TB.querySelector(`tr[data-i="${i}"]`);if(o)o.replaceWith(tr(rows[i],i));}
    function goto(i){if(i<0||i>=rows.length)return;cur=i;itK=-1;pgI=Math.min(pgI,Math.max(0,(rows[i].T||[1]).length-1));TB.querySelectorAll('tr.on').forEach(x=>x.classList.remove('on'));const x=TB.querySelector(`tr[data-i="${i}"]`);if(x){x.classList.add('on');x.scrollIntoView({block:'nearest'});}exam();show();}
    function page(i){const r=rows[cur];if(!r||!r.T||i<0||i>=r.T.length)return;pgI=i;show();}
    /* 右下：輸出 */
    function out(){OU.textContent='';if(!Z.fields.length&&!Z.items||!S)return;const fl=S.kind==='files',a=EL('div','r'),b=EL('div','r'),k=EL('div','r'),p=EL('input','pt');
      p.value=Z.pat;p.title='{ } 裡是欄位；打 / 會變成資料夾，例如 {廠商}/{日期}';const own=()=>{Z.pat=p.value;Z.patOwn=true;exam();};p.oninput=own;a.append(EL('span','','檔名'),p);
      [...Z.fields.map(f=>f.name),...(fl?['原檔名']:[]),'序號'].forEach(n=>{const z=EL('button','pjK','＋'+n);z.onclick=()=>{p.setRangeText('{'+n+'}',p.selectionStart,p.selectionEnd,'end');own();p.focus();};k.append(z);});
      const w=EL('select','pw');OP(w,'','不加密碼',!Z.pw);Z.fields.forEach(f=>OP(w,f.name,'打開密碼＝'+f.name,Z.pw===f.name));w.title='每一份用自己的欄位當密碼，例如身分證字號、生日';w.onchange=()=>{Z.pw=w.value;if(Z.pw&&Z.pat.includes('{'+Z.pw+'}')){/* 密碼寫在檔名上等於沒鎖 */Z.pat=p.value=Z.pat.split('{'+Z.pw+'}').join('').replace(/_+$|^_+/g,'');exam();say('檔名裡的「'+Z.pw+'」拿掉了，不然別人看檔名就知道密碼');}};
      const g=EL('span');g.style.flex='1';const x=EL('button','xls','存成 Excel'),z=EL('button','zip pri',fl?'改好檔名（ZIP）':'拆成一份一份（ZIP）'),dn=($('#outName')&&$('#outName').value.trim())||'';
      x.onclick=()=>run(x,async()=>{const R=ready(),n=lack();const it=Z.items?R.reduce((a,r)=>a+(r.it?r.it.rows.length:0),0):0;download(await toExcel(R,Z.fields,S.kind,Z.items),(fl?'欄位':clean(dn)||'欄位')+'-'+stamp()+'.xlsx');say((it?`${R.length} 筆、${it} 列品項`:`${R.length} 筆`)+'存成 Excel 了'+(n?`，有 ${n} 格找不到，是空白的`:''));});
      z.onclick=()=>run(z,async()=>{const R=ready(),P=await pieces(S,R,Z.pat,{pwField:Z.pw,onProgress:(i,n)=>{z.textContent=`${i+1}／${n}`;},stop:()=>!d.isConnected});if(!P)return;download(await rabyZip(P),(fl?'改好檔名':clean(dn)||'拆分')+'-'+stamp()+'.zip');say(`${P.length} 份打包好了`+(Z.pw?`，打開密碼是各自的「${Z.pw}」`:''));});
      if(Z.fields.length){b.append(w,g,x,z);OU.append(a,k,EL('div','ex'),EL('div','ex mis'),b);}else{x.classList.add('pri');b.append(g,x);OU.append(b);}exam();}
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
  async function job(a){if((!a.fields||!a.fields.length)&&!a.items)throw new Error('要給 fields（欄位）或 items');const files=await getFiles(a);let S,T0;
    if(files){S={kind:'files',files:files.filter(isPdf)};if(!S.files.length)throw new Error('沒有 PDF');T0=(await readFile(S.files[0])).pages;}else{const doc=await docNow();S={kind:'doc',T:[]};for(const pg of doc.pages)S.T.push(await readPage(pg));T0=S.T.slice(0,a.splitBy==='key'?1:Math.max(1,+a.n||1));}
    const F=(a.fields||[]).map(f=>typeof f==='string'?fromLabel(T0,{name:f}):f.box?{type:'auto',page:0,lab:null,...f}:fromLabel(T0,f));
    const rows=files?[]:docRows(S.T,a.splitBy==='key'?'key':'n',a.n||1,F);if(files)for(const f of S.files)rows.push(await fileRow(f,F));
    let I=null;if(a.items){for(const r of rows)if(r.T&&(I=itemCfg(r.T,Array.isArray(a.items)?a.items:null)))break;if(!I)throw new Error('找不到品項的標題列，items 可以給標題的字，例如 ["品名","金額"]');for(const r of rows){r.itKey='';itemFill(r,I);}}return{S,F,rows,I};}
  reg('files.search','在很多份檔案裡找字（PDF、Word、Excel、PowerPoint、信件 .eml／.msg）','text, files 或 urls（省略＝上次選的）, matchCase, whole（英文數字要整個字）',async a=>{const r=await searchFiles(await getFiles(a)||SF,a.text,a);return{nocommit:true,result:{found:r.found.map(x=>({file:x.file.name,hits:x.hits})),skipped:r.skip,scanned:r.scan}};});
  reg('fields.extract','從很多份格式一樣的 PDF（或現在這份的每幾頁）抽出欄位，存成 Excel','fields（標籤文字的陣列，例如 ["發票號碼","總計"]，或 {name,label,type:auto/text/num/date}、{name,page,box:[x,y,w,h]}）, files 或 urls（省略＝現在這份）, n（現在這份每幾頁一筆）, splitBy（"key"＝第一個欄位換了就是下一筆）, items（true＝每一列品項也抽出來，或給標題的字 ["品名","數量","金額"]）, noDownload',async a=>{const j=await job(a),b=await toExcel(j.rows,j.F,j.S.kind,j.I);window.__pdfXlsx=b;if(!a.noDownload)download(b,'欄位-'+stamp()+'.xlsx');return{nocommit:true,result:j.rows.map(r=>({src:r.src,...r.v,...(j.I?{items:(r.it?r.it.rows:[]).map(q=>Object.fromEntries(j.I.cols.map((c,i)=>[c.name,q.c[i]])))}:{}),...(r.err?{error:r.err}:{})}))};});
  reg('fields.rename','照欄位改檔名；現在這份文件就照欄位拆開，可以各自加密碼（ZIP）','fields（跟 fields.extract 一樣）, name（檔名，例如 "{日期}_{廠商}"，/ 是資料夾）, password（用哪個欄位當打開密碼）, files 或 urls, n, splitBy, noDownload',async a=>{const j=await job(a),P=await pieces(j.S,j.rows,a.name||j.F.slice(0,2).map(f=>'{'+f.name+'}').join('_'),{pwField:a.password||''}),z=await rabyZip(P);window.__pdfZip=z;if(!a.noDownload)download(z,'改好檔名-'+stamp()+'.zip');return{nocommit:true,result:P.map(p=>({name:p.name,size:p.blob.size}))};});
  window.pdfJobs={items,readPage,extract,makeField,fieldAt,labels,value,groups,fileName,searchFiles,searchUI,fieldsUI};
})();
