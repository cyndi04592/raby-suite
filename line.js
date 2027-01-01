'use strict';
/* LINE 貼圖精靈（v549）：自己畫、放圖片，或把一整張大圖切成很多格，縮成 LINE 規定的大小，打包成可以直接上傳的壓縮檔。
   全部在使用者自己的電腦裡做，不上傳、不用 AI 金鑰。主題在檔案後面「主題」那一段（背景一張圖＋程式畫的選單圖示，做出 LINE 要的 62 個檔）。
   資料：S.cells[i]={src:畫布或 null,text:字}。src 一旦放進去就不再改（要改就換一張新的畫布），復原才不會壞。
   指令都用 reg() 註冊，可以用 raby.run('指令id',{參數}) 直接執行。 */
const $=s=>document.querySelector(s);
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e;};
function toast(m){const t=$('#toast');t.textContent=window.rabyKeyText?rabyKeyText(m):m;t.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('on'),3200);}
window.toast=toast;

/* LINE 的規定（靜態貼圖：每張最大 370×320、主要圖片 240×240、標籤圖 96×74；表情貼：每張 180×180、標籤圖 96×74） */
const SPEC={
  sticker:{name:'貼圖',w:370,h:320,pad:10,counts:[8,16,24,32,40],def:16,digits:2,main:true,text:true,edScale:2,speed:'三種裡面最快，我們自己送的大多幾天內通過'},
  emoji:{name:'表情貼',w:180,h:180,pad:6,counts:[8,16,24,32,40],def:40,digits:3,main:false,text:false,edScale:3,speed:'三種裡面最慢，我們自己送的常常要等好幾週'}
};
const MAXB=1e6;/* 每張不能超過 1MB */
const S={mode:'sticker',count:16,cells:[],main:0,tab:0,tc:'#ffffff',ts:'#333333',tpos:'b',sel:0,info:{zh:'',en:'',dzh:'',den:'',cr:''},th:{bg:null,on:'#ffffff',off:'#9aa0aa',menu:'#101012',elem:'star',ty:.25}};
const spec=()=>SPEC[S.mode];
const blank=()=>({src:null,text:''});
function fitCells(){while(S.cells.length<S.count)S.cells.push(blank());S.cells.length=S.count;S.main=Math.min(S.main,S.count-1);S.tab=Math.min(S.tab,S.count-1);S.sel=Math.min(S.sel,S.count-1);}
fitCells();

/* ---------- 畫布小工具 ---------- */
const mk=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
const cx=c=>c.getContext('2d',{willReadFrequently:true});
let CID=1;
/* 有畫東西的範圍（不透明的地方），算一次記在畫布上 */
function bbox(c){if(c._bb!==undefined)return c._bb;const w=c.width,h=c.height,d=cx(c).getImageData(0,0,w,h).data;let x0=w,y0=h,x1=-1,y1=-1,op=0,tr=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const a=d[(y*w+x)*4+3];if(a>8){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;if(a>250)op++;}else tr++;}
  c._bb=x1<0?null:{x:x0,y:y0,w:x1-x0+1,h:y1-y0+1};c._clear=tr/(w*h);return c._bb;}
const hasClear=c=>{bbox(c);return c._clear>.02;};
async function fileToCanvas(f,max){const b=await createImageBitmap(f);const k=Math.min(1,(max||1600)/Math.max(b.width,b.height));const c=mk(Math.max(1,Math.round(b.width*k)),Math.max(1,Math.round(b.height*k)));cx(c).drawImage(b,0,0,c.width,c.height);if(b.close)b.close();return c;}

/* 去背：找出邊緣最常見的顏色當背景，從四邊往裡面把接近那個顏色的地方變透明（被圖案包住的同色不會被挖掉，例如眼白） */
function removeBg(c,tol,keyAll){tol=tol||42;if(hasClear(c))return{cv:c,done:false,why:'這張本來就是透明背景'};
  const w=c.width,h=c.height,o=mk(w,h),g=cx(o);g.drawImage(c,0,0);const im=g.getImageData(0,0,w,h),d=im.data;
  const cnt=new Map();const add=i=>{const k=(d[i]>>3)<<10|(d[i+1]>>3)<<5|(d[i+2]>>3);cnt.set(k,(cnt.get(k)||0)+1);};
  for(let x=0;x<w;x++){add(x*4);add(((h-1)*w+x)*4);}for(let y=0;y<h;y++){add(y*w*4);add((y*w+w-1)*4);}
  let bk=0,bn=0;for(const[k,n]of cnt)if(n>bn){bn=n;bk=k;}
  if(bn<(2*w+2*h)*.35)return{cv:c,done:false,why:'背景不是單一顏色，去不乾淨。請換一張單色背景的圖，或到「修圖」工具去背'};
  const br=((bk>>10)&31)*8+4,bg=((bk>>5)&31)*8+4,bb=(bk&31)*8+4;
  const dist=i=>{const a=d[i]-br,b=d[i+1]-bg,e=d[i+2]-bb;return Math.sqrt(a*a+b*b+e*e);};
  const seen=new Uint8Array(w*h),st=[];const push=p=>{if(!seen[p]&&dist(p*4)<tol){seen[p]=1;st.push(p);}};
  for(let x=0;x<w;x++){push(x);push((h-1)*w+x);}for(let y=0;y<h;y++){push(y*w);push(y*w+w-1);}
  while(st.length){const p=st.pop(),x=p%w,y=(p-x)/w;if(x>0)push(p-1);if(x<w-1)push(p+1);if(y>0)push(p-w);if(y<h-1)push(p+w);}
  /* 背景是很鮮豔的去背色（洋紅、綠幕那種）時，被圖案圍起來的小塊背景也一起挖掉（一般顏色不這樣做，免得把眼白挖掉） */
  if(keyAll&&Math.max(br,bg,bb)-Math.min(br,bg,bb)>150)for(let p=0;p<w*h;p++)if(!seen[p]&&dist(p*4)<tol*.9)seen[p]=1;
  /* 邊緣那一圈：顏色還有點像背景的，照像的程度變半透明，邊才不會有一圈背景色 */
  for(let p=0;p<w*h;p++){if(seen[p]){d[p*4+3]=0;continue;}const x=p%w,y=(p-x)/w;if((x>0&&seen[p-1])||(x<w-1&&seen[p+1])||(y>0&&seen[p-w])||(y<h-1&&seen[p+w])){const t=dist(p*4);if(t<tol*2)d[p*4+3]=Math.round(d[p*4+3]*Math.max(.25,(t-tol)/tol));}}
  g.putImageData(im,0,0);return{cv:o,done:true};}

/* 一格的成品：圖案縮到格子裡（四周留邊），有字就把下面（或上面）留給字。字是程式畫的，不會有錯字 */
function drawText(g,t,W,H,pos,pad){const max=Math.round(H*.2);let fs=max;g.font=`900 ${fs}px "Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif`;const lim=W-pad*2-8;while(fs>12&&g.measureText(t).width>lim){fs-=2;g.font=`900 ${fs}px "Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif`;}
  g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';const y=pos==='t'?pad+max/2+2:H-pad-max/2-2;g.lineWidth=Math.max(4,fs*.24);g.strokeStyle=S.ts;g.strokeText(t,W/2,y);g.fillStyle=S.tc;g.fillText(t,W/2,y);return max+6;}
function outCell(c,W,H,pad,withText){const o=mk(W,H),g=cx(o);g.imageSmoothingQuality='high';let top=pad,bot=H-pad;const t=withText&&c.text?c.text.trim():'';
  if(t){const th=drawText(g,t,W,H,S.tpos,pad);if(S.tpos==='t')top+=th;else bot-=th;}
  if(c.src){const b=bbox(c.src);if(b){const aw=W-pad*2,ah=bot-top,k=Math.min(aw/b.w,ah/b.h),dw=b.w*k,dh=b.h*k;g.drawImage(c.src,b.x,b.y,b.w,b.h,(W-dw)/2,top+(ah-dh)/2,dw,dh);}}
  return o;}
const cellOut=i=>{const p=spec();return outCell(S.cells[i],p.w,p.h,p.pad,p.text);};
const filled=c=>!!(c.src&&bbox(c.src))||!!(spec().text&&c.text&&c.text.trim());

/* ---------- 復原 ---------- */
const hist=[];let hi=-1;
const snap=()=>({mode:S.mode,count:S.count,cells:S.cells.map(c=>({src:c.src,text:c.text})),main:S.main,tab:S.tab,tc:S.tc,ts:S.ts,tpos:S.tpos,th:Object.assign({},S.th)});
let auto=null;
function commit(label){hist.length=hi+1;hist.push(Object.assign(snap(),{label:label||'修改'}));if(hist.length>60)hist.shift();hi=hist.length-1;render();if(auto)auto.touch();}
function restore(i){if(i<0||i>=hist.length)return false;hi=i;const h=hist[i];Object.assign(S,{mode:h.mode,count:h.count,main:h.main,tab:h.tab,tc:h.tc,ts:h.ts,tpos:h.tpos,th:Object.assign({},h.th)});S.cells=h.cells.map(c=>({src:c.src,text:c.text}));fitCells();render();if(auto)auto.touch();return true;}
const undo=()=>restore(hi-1)?toast('已復原：'+hist[hi+1].label):toast('沒有可以復原的了');
const redo=()=>restore(hi+1)?toast('已重做：'+hist[hi].label):toast('沒有可以重做的了');

/* ---------- 檢查 ---------- */
function check(){const p=spec(),out=[];if(S.mode==='theme'){if(!S.th.bg)out.push({lv:'err',msg:'還沒有背景。按「放一張圖」或「自己畫」'});else out.push({lv:'ok',msg:'背景有了，選單圖示、密碼畫面、大頭貼、縮圖會自動做出來，共 62 個檔，大小都照 LINE 的規定'});return out;}
  const emp=[],solid=[];S.cells.forEach((c,i)=>{if(!filled(c))emp.push(i+1);else if(c.src&&bbox(c.src)&&!hasClear(c.src))solid.push(i+1);});
  if(emp.length)out.push({lv:'err',cell:emp[0]-1,msg:`還有 ${emp.length} 格是空的（第 ${emp.slice(0,8).join('、')}${emp.length>8?'…':''} 格）。${p.name}一組要剛好 ${S.count} 張，可以把上面的「張數」改少`});
  if(solid.length)out.push({lv:'err',cell:solid[0]-1,msg:`第 ${solid.slice(0,8).join('、')}${solid.length>8?'…':''} 格的背景不是透明的，LINE 會退件。按「全部去背」或點進去按「去背」`});
  if(!p.text){const tx=S.cells.filter(c=>c.text&&c.text.trim()).length;if(tx)out.push({lv:'warn',msg:'表情貼太小，字看不清楚，打包時不會加字'});}
  if(!out.some(o=>o.lv==='err'))out.unshift({lv:'ok',msg:`${S.count} 張都好了，大小是 ${p.w}×${p.h}、透明背景，符合 LINE 的規定`});
  return out;}

/* ---------- 畫面 ---------- */
/* 最下面那一條：做到幾張、可以下載了沒 */
function drawBottom(){const th=S.mode==='theme',n=th?(S.th.bg?1:0):S.cells.filter(filled).length,all=th?1:S.count,ok=!check().some(o=>o.lv==='err');
  $('#prog').textContent=th?(n?'背景放好了':'還沒放背景'):`完成 ${n}／${all} 張`;const solid=!th&&S.cells.some(c=>c.src&&bbox(c.src)&&!hasClear(c.src));
  $('#progTip').textContent='下一步：'+(ok?'按右邊的綠色按鈕下載':th?'按「放一張圖」或「自己畫」做背景':!n?'在 ② 選一種方式，或點任何一個空格子開始畫':solid?'按「全部去背」，把背景變透明':n<all?`還差 ${all-n} 張，點空格子繼續`:'看「檢查」裡紅色的那一行');
  $('#bExport').textContent=th?'下載主題包':spec().name==='貼圖'?'下載貼圖包':'下載表情貼包';$('#bottom').classList.toggle('ready',ok);}
function drawGrid(){const g=$('#grid'),p=spec();g.className=S.mode;g.textContent='';if(S.mode==='theme'){g.hidden=true;return;}g.hidden=false;
  S.cells.forEach((c,i)=>{const d=el('div','cell'+(i===S.sel?' sel':''));d.dataset.i=i;const cv=cellOut(i);d.append(cv);d.append(el('span','no',String(i+1)));
    const tg=[];if(p.main&&i===S.main)tg.push('主圖');if(i===S.tab)tg.push('標籤');if(tg.length)d.append(el('span','tag',tg.join('＋')));
    if(!filled(c))d.append(el('span','empty','點一下開始畫\n或把圖拖進來'));
    d.onclick=()=>{if(S.sel===i||!filled(c))openEd(i);else{S.sel=i;render();}};d.ondblclick=()=>openEd(i);
    d.ondragover=e=>{e.preventDefault();d.classList.add('over');};d.ondragleave=()=>d.classList.remove('over');
    d.ondrop=async e=>{e.preventDefault();e.stopPropagation();d.classList.remove('over');const fs=[...e.dataTransfer.files].filter(f=>/^image\//.test(f.type));if(fs.length)await addImages(fs,i);};
    g.append(d);});}
function drawChk(){const b=$('#chk');b.textContent='';drawBottom();
  if(S.mode!=='theme'&&!S.cells.some(filled)){b.append(el('div','hint','放圖進來之後，這裡會幫你檢查能不能上架。'));return;}
  for(const o of check()){const r=el('div','chkI '+o.lv);r.append(el('i','',o.lv==='ok'?'✓':'!'));const s=el('span','',o.msg);if(o.cell!=null){s.textContent=o.msg+' ';const a=el('a','','帶我去');a.onclick=()=>{S.sel=o.cell;render();const n=$('#grid').children[o.cell];if(n)n.scrollIntoView({block:'center',behavior:'smooth'});};s.append(a);}r.append(s);b.append(r);}}
let moreOpen=false;
function drawCell(){const b=$('#cellBox');b.textContent='';if(S.mode==='theme'){b.append(el('div','hint','主題不用一格一格做，在左邊放背景、選顏色就好'));return;}const p=spec(),i=S.sel,c=S.cells[i];
  b.append(el('div','','第 '+(i+1)+' 格'+(filled(c)?'':'（空的）')));
  const r1=el('div','row');const bt=(t,f,pri,tip)=>{const x=el('button',pri?'pri':'',t);if(tip)x.title=tip;x.onclick=f;return x;};
  r1.append(bt(filled(c)?'打開來改':'開始畫',()=>openEd(i),true),bt('放圖片',()=>{PICK=i;$('#fOne').click();}));if(filled(c))r1.append(bt('去背',()=>run('cell.removeBg',{index:i+1}),false,'把這一格的單色背景變透明'),bt('清空',()=>run('cell.clear',{index:i+1})));b.append(r1);if(c.src&&bbox(c.src)){const ra=el('div','row');ra.append(bt('用這張，AI 幫我變整組（試玩）',openAI,false,'把這一格當成角色，請 AI 畫成漂亮的一整組。還沒正式開放，現在放的是示範圖'));b.append(ra);}
  if(p.text){const l=el('label','','這一格下面的字（可以不填）');const t=el('input');t.type='text';t.id='cellTxt';t.maxLength=12;t.value=c.text||'';t.placeholder='例如：早安';t.onchange=()=>run('cell.text',{index:i+1,text:t.value});l.append(t);b.append(l);}
  if(!filled(c))return;const more=el('details','more'),r2=el('div','row');more.open=moreOpen;more.ontoggle=()=>{moreOpen=more.open;};more.append(el('summary','','主圖、順序'),r2);if(p.main)r2.append(bt(i===S.main?'✓ 這張是主圖':'設成主圖',()=>run('set.main',{index:i+1}),false,'主圖＝在貼圖小舖列表上看到的那一張'));r2.append(bt(i===S.tab?'✓ 這張是標籤圖':'設成標籤圖',()=>run('set.tab',{index:i+1}),false,'標籤圖＝聊天室下面選貼圖時的小圖'));
  r2.append(bt('← 往前',()=>run('cell.move',{index:i+1,to:i}),false,'跟前一格交換位置'),bt('往後 →',()=>run('cell.move',{index:i+1,to:i+2}),false,'跟後一格交換位置'));b.append(more);}
function drawTxt(){const b=$('#txtBox');b.textContent='';if(S.mode!=='sticker'){b.append(el('div','hint',S.mode==='emoji'?'表情貼太小，不加字':'主題上面不加字'));return;}
  const r=el('div','row');const ci=(id,v,tip,key)=>{const l=el('label','inl',tip);const x=el('input');x.type='color';x.id=id;x.value=v;x.onchange=()=>{S[key]=x.value;commit('改字的顏色');};l.append(x);return l;};
  r.append(ci('tcIn',S.tc,'字',"tc"),ci('tsIn',S.ts,'外框','ts'));const sg=el('span','seg');for(const[k,n]of[['b','字在下面'],['t','字在上面']]){const x=el('button',S.tpos===k?'on':'',n);x.onclick=()=>{if(S.tpos!==k){S.tpos=k;commit('改字的位置');}};sg.append(x);}r.append(sg);b.append(r);
  b.append(el('div','hint','字是程式加上去的，不會像 AI 畫的字那樣出現錯字。'));}
/* LINE 算標題長度：中文字算 2 個 */
const lineLen=s=>[...String(s||'')].reduce((n,ch)=>n+(ch.charCodeAt(0)>255?2:1),0);
function drawGuide(){const b=$('#guide');if(b.dataset.mode===S.mode)return;b.dataset.mode=S.mode;b.textContent='';const p=spec()||{name:'主題',speed:'比貼圖慢，比表情貼快'};
  const fld=(key,label,max,area)=>{const l=el('label','',label);const x=el(area?'textarea':'input');if(!area)x.type='text';x.id='inf_'+key;x.value=S.info[key]||'';const n=el('span','cntr');const up=()=>{const k=lineLen(x.value);n.textContent=max?`${k}／${max}（中文字算 2）`:'';n.className='cntr'+(max&&k>max?' bad':'');};x.oninput=()=>{S.info[key]=x.value;up();if(auto)auto.touch();};up();
    const cp=el('button','','複製');cp.onclick=async()=>{try{await navigator.clipboard.writeText(x.value);toast('已複製');}catch(e){x.select();toast('請按 Ctrl+C 複製');}};const r=el('div','row');r.append(n,cp);l.append(x,r);return l;};
  b.append(el('div','hint','先把要貼的文字打好，上架時一格一格複製過去。'));
  b.append(fld('en','英文標題（LINE 規定一定要有）',40),fld('zh','中文標題',40),fld('den','英文說明',160,true),fld('dzh','中文說明',160,true),fld('cr','版權（例如 ©2026 你的名字）',50));
  const ol=el('ol');for(const t of S.mode==='theme'?['用電腦開 creator.line.me，用你自己的 LINE 帳號登入（第一次要先註冊成創作者）。','按「新增」→ 選「主題」，把上面的標題、說明、版權貼進去，按儲存。','到「主題圖片」那一頁按「上傳壓縮檔」，選剛剛下載的 zip，等它全部傳完。','到「配色」那一頁，選一組跟背景搭的顏色（深色背景選黑白那一類），按儲存。','圖是 AI 畫的話，要勾「使用 AI」。','回到這個主題的頁面按「送出申請」，勾同意，等 LINE 審核。']:['用電腦開 creator.line.me，用你自己的 LINE 帳號登入（第一次要先註冊成創作者）。','按「新增」→ 選「'+p.name+'」，把上面的標題、說明、版權貼進去，按儲存。','到「'+p.name+'圖片」那一頁，'+(S.mode==='sticker'?'張數選 '+S.count+' 張，':'')+'按「上傳壓縮檔」，選剛剛下載的 zip。','圖是 AI 畫的話，要勾「使用 AI」。','只想自己和家人朋友用：販售資訊裡選「不顯示於 LINE STORE／貼圖小舖」，之後把連結傳給他們。','回到這一組的頁面按「送出申請」，勾同意，等 LINE 審核。'])ol.append(el('li','',t));b.append(ol);
  b.append(el('div','note','審核要多久是 LINE 決定的，這裡只能確定檔案的大小、格式、檔名都對。'+p.name+'：'+p.speed+'。圖裡不能有別人的角色、商標或名人。'));}
function drawTop(){document.querySelectorAll('#modeSeg button').forEach(b=>b.classList.toggle('on',b.dataset.mode===S.mode));const sel=$('#selCount');const p=spec();sel.textContent='';if(p){for(const n of p.counts){const o=el('option','',n+' 張');o.value=n;sel.append(o);}sel.value=S.count;}sel.disabled=!p;
  $('#introKind').textContent=p?p.name:'主題';$('#themeBox').hidden=S.mode!=='theme';$('#cntL').style.display=p?'':'none';$('#s2T').textContent=p?'把圖放進來':'放背景、選顏色';$('#txtD').hidden=S.mode!=='sticker';$('#intro').classList.toggle('small',S.cells.some(filled));$('#intro').hidden=S.mode==='theme';$('#gridBar').hidden=S.mode==='theme';for(const id of['bSheet','bAddMany','bBgAll','bAI'])$('#'+id).disabled=!p;}
function render(){drawTop();drawGrid();drawCell();drawChk();drawTxt();drawGuide();if(S.mode==='theme')drawTheme();}

/* ---------- 放圖片 ---------- */
let PICK=0;
async function addImages(files,from){let i=from==null?S.cells.findIndex(c=>!filled(c)):from,n=0;if(i<0){toast('每一格都有東西了，先清掉一格或把張數改多');return 0;}
  for(const f of files){while(n>0&&i<S.count&&filled(S.cells[i]))i++;if(i>=S.count)break;let c;try{c=await fileToCanvas(f);}catch(e){toast('「'+f.name+'」打不開，請換成 PNG 或 JPG');continue;}S.cells[i]={src:c,text:S.cells[i].text};S.sel=i;i++;n++;}
  if(n){commit(n>1?'放進 '+n+' 張圖':'放圖片');const left=files.length-n;toast(left>0?`放進 ${n} 張，還有 ${left} 張放不下（格子滿了）`:n>1?`放進 ${n} 張`:'放好了，背景不是透明的話按「去背」');}return n;}
/* 一張大圖切成很多格 */
/* 一張大圖切成很多格。背景去得掉時用「聰明切法」：先整張去背，找出一塊一塊連在一起的圖案，每一塊看中心落在哪一格就歸那一格，
   所以圖案稍微超出格線也不會被切斷，隔壁的也不會混進來。背景去不掉就照格線直接切。 */
function smartPieces(c,cols,rows){const z=removeBg(c,0,true);if(!z.done)return null;const k=z.cv,w=k.width,h=k.height,d=cx(k).getImageData(0,0,w,h).data,lab=new Int32Array(w*h),comps=[];
  for(let p0=0;p0<w*h;p0++){if(lab[p0]||d[p0*4+3]<24)continue;const id=comps.length+1,st=[p0];lab[p0]=id;let n=0,x0=w,y0=h,x1=0,y1=0;
    while(st.length){const p=st.pop(),x=p%w,y=(p-x)/w;n++;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;for(const q of[x>0?p-1:-1,x<w-1?p+1:-1,y>0?p-w:-1,y<h-1?p+w:-1])if(q>=0&&!lab[q]&&d[q*4+3]>=24){lab[q]=id;st.push(q);}}
    comps.push({n,x0,y0,x1,y1,cell:n<30?-1:Math.min(rows-1,Math.floor((y0+y1)/2/(h/rows)))*cols+Math.min(cols-1,Math.floor((x0+x1)/2/(w/cols)))});}
  const out=[];for(let ci=0;ci<cols*rows;ci++){const mine=comps.filter(m=>m.cell===ci);if(!mine.length){out.push(mk(4,4));continue;}const x0=Math.min(...mine.map(m=>m.x0)),y0=Math.min(...mine.map(m=>m.y0)),x1=Math.max(...mine.map(m=>m.x1)),y1=Math.max(...mine.map(m=>m.y1)),pw=x1-x0+1,ph=y1-y0+1,o=mk(pw,ph),g=cx(o),im=g.createImageData(pw,ph),e=im.data;
    for(let y=0;y<ph;y++)for(let x=0;x<pw;x++){const p=(y+y0)*w+x+x0,l=lab[p];if(l&&comps[l-1].cell===ci){const q=(y*pw+x)*4;e[q]=d[p*4];e[q+1]=d[p*4+1];e[q+2]=d[p*4+2];e[q+3]=d[p*4+3];}}g.putImageData(im,0,0);out.push(o);}
  return out;}
async function splitSheet(c,cols,rows,o){o=o||{};let ps=o.removeBg!==false?smartPieces(c,cols,rows):null;if(!ps){ps=[];const cw=c.width/cols,ch=c.height/rows;for(let r=0;r<rows;r++)for(let k=0;k<cols;k++){const x=Math.round(k*cw),y=Math.round(r*ch),w=Math.round((k+1)*cw)-x,h=Math.round((r+1)*ch)-y;const p=mk(w,h);cx(p).drawImage(c,x,y,w,h,0,0,w,h);ps.push(p);}}
  let i=o.from==null?S.cells.findIndex(x=>!filled(x)):o.from,n=0;if(i<0)i=S.count;for(const p of ps){while(i<S.count&&n>0&&filled(S.cells[i]))i++;if(i>=S.count)break;if(!bbox(p))continue;S.cells[i]={src:p,text:S.cells[i].text};i++;n++;}
  if(n&&!o.silent)commit('大圖切成 '+n+' 格');return{pieces:ps.length,placed:n};}

/* ---------- 打包 ---------- */
const toBlob=c=>new Promise(r=>c.toBlob(r,'image/png'));
async function buildZip(){const p=spec();if(!p)return buildThemeZip();const bad=check().filter(o=>o.lv==='err');if(bad.length)throw new Error(bad[0].msg);
  const files=[],big=[];for(let i=0;i<S.count;i++){const b=await toBlob(cellOut(i));if(b.size>MAXB)big.push(i+1);files.push({name:String(i+1).padStart(p.digits,'0')+'.png',blob:b});}
  if(big.length)throw new Error(`第 ${big.join('、')} 格的檔案超過 1MB，LINE 不收。請把那一格的圖畫簡單一點`);
  if(p.main)files.push({name:'main.png',blob:await toBlob(outCell({src:S.cells[S.main].src,text:S.cells[S.main].text},240,240,8,p.text))});
  files.push({name:'tab.png',blob:await toBlob(outCell({src:S.cells[S.tab].src,text:''},96,74,4,false))});
  if(!window.rabyZip)throw new Error('打包的程式還沒載入好，請等一下再按一次');
  const zip=await rabyZip(files);return{zip,files,name:`LINE-${S.mode}-${S.count}.zip`/* 檔名用英數：有些瀏覽器下載中文檔名會變成 download */};}
async function exportZip(o){o=o||{};const r=await buildZip();window.__lineZip=r;if(o.download!==false){$('#guideD').open=true;setTimeout(()=>$('#guideD').scrollIntoView({block:'start',behavior:'smooth'}),300);const a=el('a');a.href=URL.createObjectURL(r.zip);a.download=r.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),20000);}
  toast('已下載「'+r.name+'」，接著照「下載之後怎麼上架」傳到 LINE'+(r.soft?'（有 '+r.soft+' 個檔為了不超過 1MB，顏色分得比較少）':''));return{name:r.name,files:r.files.map(f=>f.name),bytes:r.zip.size,soft:r.soft||0};}

/* ---------- 指令 ---------- */
const CMDS={};function reg(id,label,params,fn){CMDS[id]={id,label,params,run:fn};}
function run(id,a){const c=CMDS[id];if(!c)throw new Error('沒有這個指令：'+id);try{const r=c.run(a||{});if(r&&r.catch)return r.catch(e=>{toast(e.message);throw e;});return r;}catch(e){toast(e.message);throw e;}}
const idx=a=>{const i=Math.round(+(a.index==null?S.sel+1:a.index))-1;if(!(i>=0&&i<S.count))throw new Error('沒有第 '+(i+1)+' 格');return i;};
const need=()=>{if(!spec())throw new Error('主題不用這個，在左邊放背景、選顏色就好');};
reg('mode.set','換成貼圖、表情貼或主題','mode（sticker 貼圖、emoji 表情貼、theme 主題）',a=>{if(!['sticker','emoji','theme'].includes(a.mode))throw new Error('只有 sticker、emoji、theme');if(a.mode===S.mode)return;S.mode=a.mode;const p=spec();if(p&&!p.counts.includes(S.count))S.count=p.def;if(p)S.count=Math.max(S.count,p.counts.find(n=>n>=S.cells.filter(filled).length)||p.counts[p.counts.length-1]);fitCells();commit('換成'+(p?p.name:'主題'));});
reg('count.set','改一組有幾張','count（8、16、24、32、40）',a=>{need();const n=+a.count;if(!spec().counts.includes(n))throw new Error('張數只能是 '+spec().counts.join('、'));const lost=S.cells.slice(n).filter(filled).length;S.count=n;fitCells();commit('改成 '+n+' 張');if(lost)toast('後面 '+lost+' 格的圖收起來了，按復原可以拿回來');});
reg('cell.setImage','把一張圖放進某一格','index（第幾格，從 1 開始；不寫＝第一個空格）, url（圖片網址或 data:）',async a=>{need();const r=await fetch(a.url);if(!r.ok)throw new Error('圖片讀不到');const b=await r.blob();const n=await addImages([new File([b],'圖片.png',{type:b.type||'image/png'})],a.index==null?null:idx(a));if(!n)throw new Error('放不進去');return{index:S.sel+1};});
reg('cell.text','改某一格下面的字','index, text',a=>{need();const i=idx(a);const t=String(a.text||'').slice(0,12);if(S.cells[i].text===t)return;S.cells[i]={src:S.cells[i].src,text:t};commit(t?'改字':'拿掉字');});
reg('cell.clear','清空某一格','index',a=>{need();const i=idx(a);if(!filled(S.cells[i]))return;S.cells[i]=blank();commit('清空第 '+(i+1)+' 格');});
reg('cell.move','把某一格搬到另一個位置（跟那一格交換）','index, to',a=>{need();const i=idx(a),j=Math.round(+a.to)-1;if(!(j>=0&&j<S.count))throw new Error('已經是最'+(j<0?'前':'後')+'面了');[S.cells[i],S.cells[j]]=[S.cells[j],S.cells[i]];if(S.main===i)S.main=j;else if(S.main===j)S.main=i;if(S.tab===i)S.tab=j;else if(S.tab===j)S.tab=i;S.sel=j;commit('換位置');});
reg('cell.removeBg','把某一格的單色背景變透明','index, tolerance（容許的色差，預設 42，越大去越多）',a=>{need();const i=idx(a),c=S.cells[i];if(!c.src)throw new Error('這一格沒有圖片');const r=removeBg(c.src,+a.tolerance||0);if(!r.done)throw new Error(r.why);S.cells[i]={src:r.cv,text:c.text};commit('去背');toast('背景去掉了');return{index:i+1};});
reg('bg.removeAll','每一格都去背','tolerance',a=>{need();let n=0,skip=0;S.cells.forEach((c,i)=>{if(!c.src)return;const r=removeBg(c.src,+a.tolerance||0);if(r.done){S.cells[i]={src:r.cv,text:c.text};n++;}else if(!hasClear(c.src))skip++;});if(n)commit('全部去背');toast(n?`${n} 格去背好了`+(skip?`，有 ${skip} 格背景不是單色，去不掉`:''):skip?`有 ${skip} 格背景不是單色，去不掉；請換單色背景的圖`:'每一格本來就是透明背景');return{done:n,failed:skip};});
reg('set.main','選哪一張當主圖（貼圖才有）','index',a=>{need();if(!spec().main)throw new Error('表情貼沒有主圖');const i=idx(a);if(S.main!==i){S.main=i;commit('換主圖');}});
reg('set.tab','選哪一張當標籤圖','index',a=>{need();const i=idx(a);if(S.tab!==i){S.tab=i;commit('換標籤圖');}});
reg('text.style','改字的顏色和位置','color（字的顏色 #rrggbb）, stroke（外框顏色）, pos（b 下面、t 上面）',a=>{if(a.color)S.tc=a.color;if(a.stroke)S.ts=a.stroke;if(a.pos==='b'||a.pos==='t')S.tpos=a.pos;commit('改字的樣子');});
reg('sheet.split','把一整張大圖照幾欄幾列切開，放進空的格子','url, cols（幾欄）, rows（幾列）, removeBg（要不要順便去背，預設要）',async a=>{need();const cols=Math.round(+a.cols),rows=Math.round(+a.rows);if(!(cols>=1&&cols<=10&&rows>=1&&rows<=10))throw new Error('欄和列都要是 1 到 10');const r=await fetch(a.url);if(!r.ok)throw new Error('圖片讀不到');const c=await fileToCanvas(await r.blob(),4096);const o=await splitSheet(c,cols,rows,{removeBg:a.removeBg});if(!o.placed)throw new Error('沒有空格可以放了');toast(`切成 ${o.pieces} 格，放進 ${o.placed} 格`);return o;});
reg('doc.new','把每一格都清掉，從頭開始','',()=>{if(!S.cells.some(filled)&&!S.th.bg)return;S.th=Object.assign({},S.th,{bg:null});S.cells=S.cells.map(blank);S.main=0;S.tab=0;S.sel=0;commit('重新開始');toast('都清掉了，按復原可以拿回來');});
reg('check.run','檢查能不能上架','',()=>check());
reg('export.zip','打包成 LINE 可以上傳的壓縮檔','download（false＝不下載，只做出來）',a=>exportZip(a));
reg('edit.undo','復原','',()=>undo());reg('edit.redo','重做','',()=>redo());
const summary=()=>({theme:{bg:!!S.th.bg,on:S.th.on,off:S.th.off,menu:S.th.menu,elem:S.th.elem},mode:S.mode,count:S.count,filled:S.cells.filter(filled).length,main:S.main+1,tab:S.tab+1,texts:S.cells.map(c=>c.text||'')});
window.raby={run,commands:CMDS,summary};
window.RABY_HIST={list:()=>hist,cur:()=>hi,go:i=>restore(i),max:60};

/* ---------- 畫圖視窗 ---------- */
const E={i:0,tool:'pen',undo:[],down:false,dirty:false};
function openEd(i){const p=spec();if(!p)return;E.bg=false;$('#edAI').textContent='畫好了，AI 幫我變整組（試玩）';E.i=i;S.sel=i;const c=S.cells[i],cv=$('#edCv');cv.width=p.w*p.edScale;cv.height=p.h*p.edScale;const g=cx(cv);g.clearRect(0,0,cv.width,cv.height);
  if(c.src&&bbox(c.src)){const b=bbox(c.src),pad=p.pad*p.edScale,k=Math.min((cv.width-pad*2)/b.w,(cv.height-pad*2)/b.h),dw=b.w*k,dh=b.h*k;g.imageSmoothingQuality='high';g.drawImage(c.src,b.x,b.y,b.w,b.h,(cv.width-dw)/2,(cv.height-dh)/2,dw,dh);}
  E.undo=[];E.dirty=false;$('#edTxt').value=c.text||'';$('#edTxtL').style.display=p.text?'':'none';$('#ed').hidden=false;}
/* v639：畫了東西還沒按完成就關掉（Esc、取消、點外面），先問一聲，不然整張畫不見 */
const closeEd=async force=>{if(force!==true&&typeof E!=='undefined'&&E&&E.dirty){if(document.querySelector('dialog[open]')||!await rabyConfirm('畫的東西還沒按「完成」，確定不要了嗎？',{ok:'不要了',danger:true}))return;}$('#ed').hidden=true;render();};
function edPush(){const cv=$('#edCv');E.undo.push(cx(cv).getImageData(0,0,cv.width,cv.height));if(E.undo.length>25)E.undo.shift();}
function edDone(){if(E.bg)return edDoneBg();const cv=$('#edCv'),p=spec(),i=E.i,old=S.cells[i];const t=p.text?$('#edTxt').value.trim().slice(0,12):old.text;let src=old.src;
  if(E.dirty){const c=mk(cv.width,cv.height);cx(c).drawImage(cv,0,0);src=bbox(c)?c:null;}
  if(src!==old.src||t!==old.text){S.cells[i]={src,text:t};$('#ed').hidden=true;commit(old.src||old.text?'改第 '+(i+1)+' 格':'畫第 '+(i+1)+' 格');}else closeEd(true);}
(function(){const cv=$('#edCv');let lx=0,ly=0,mx=0,my=0;const pos=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)*cv.width/r.width,(e.clientY-r.top)*cv.height/r.height];};
  const stroke=g=>{g.lineCap='round';g.lineJoin='round';g.lineWidth=+$('#edSize').value*(E.bg?2.4:spec().edScale/2);g.globalCompositeOperation=E.tool==='erase'?'destination-out':'source-over';g.strokeStyle=$('#edColor').value;g.fillStyle=g.strokeStyle;};
  cv.addEventListener('pointerdown',e=>{if(e.button)return;e.preventDefault();cv.setPointerCapture(e.pointerId);edPush();E.down=true;E.dirty=true;[lx,ly]=pos(e);mx=lx;my=ly;const g=cx(cv);g.save();stroke(g);g.beginPath();g.arc(lx,ly,g.lineWidth/2,0,7);g.fill();g.restore();});
  cv.addEventListener('pointermove',e=>{if(!E.down)return;const[x,y]=pos(e),g=cx(cv),nx=(lx+x)/2,ny=(ly+y)/2;g.save();stroke(g);g.beginPath();g.moveTo(mx,my);g.quadraticCurveTo(lx,ly,nx,ny);g.stroke();g.restore();mx=nx;my=ny;lx=x;ly=y;});
  const up=()=>{E.down=false;};cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
  document.querySelectorAll('#edTool button').forEach(b=>b.onclick=()=>{E.tool=b.dataset.t;document.querySelectorAll('#edTool button').forEach(x=>x.classList.toggle('on',x===b));});
  $('#edUndo').onclick=()=>{const d=E.undo.pop();if(d){cx(cv).putImageData(d,0,0);E.dirty=true;}else toast('沒有上一筆了');};
  $('#edClear').onclick=()=>{edPush();cx(cv).clearRect(0,0,cv.width,cv.height);E.dirty=true;};
  $('#edImg').onclick=()=>{PICK=-1;$('#fOne').click();};
  $('#edBg').onclick=()=>{const c=mk(cv.width,cv.height);cx(c).drawImage(cv,0,0);if(!bbox(c))return toast('這一格還沒有東西');const r=removeBg(c);if(!r.done)return toast(r.why);edPush();const g=cx(cv);g.clearRect(0,0,cv.width,cv.height);g.drawImage(r.cv,0,0);E.dirty=true;toast('背景去掉了');};
  $('#edOk').onclick=edDone;$('#edCancel').onclick=closeEd;
  $('#ed').addEventListener('pointerdown',e=>{if(e.target===$('#ed'))closeEd();});
})();
/* 把圖片放進畫圖視窗（整張縮到畫布裡） */
async function edPlace(f){const cv=$('#edCv');let c;try{c=await fileToCanvas(f);}catch(e){return toast('這個檔打不開，請換成 PNG 或 JPG');}edPush();const g=cx(cv),k=Math.min(cv.width/c.width,cv.height/c.height),dw=c.width*k,dh=c.height*k;g.clearRect(0,0,cv.width,cv.height);g.imageSmoothingQuality='high';g.drawImage(c,(cv.width-dw)/2,(cv.height-dh)/2,dw,dh);E.dirty=true;toast('放好了，背景不是透明的話按「去背」');}

/* ---------- 按鈕 ---------- */
document.querySelectorAll('#modeSeg button').forEach(b=>b.onclick=()=>run('mode.set',{mode:b.dataset.mode}));
$('#selCount').onchange=e=>{run('count.set',{count:+e.target.value});e.target.blur();};
$('#bUndo').onclick=undo;$('#bRedo').onclick=redo;
$('#bNew').onclick=()=>run('doc.new',{});
$('#bBgAll').onclick=()=>run('bg.removeAll',{});
$('#bExport').onclick=()=>run('export.zip',{}).catch(()=>{});
$('#bAddMany').onclick=()=>$('#fMany').click();
$('#bSheet').onclick=()=>$('#fSheet').click();
$('#fOne').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;if(PICK===-1)await edPlace(f);else if(PICK===-2)await setThemeBg(f);else await addImages([f],PICK);};
$('#fMany').onchange=async e=>{const fs=[...e.target.files];e.target.value='';if(fs.length)await addImages(fs,null);};
$('#fSheet').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;let c;try{c=await fileToCanvas(f,4096);}catch(x){return toast('這個檔打不開，請換成 PNG 或 JPG');}
  const guess=c.width>=c.height?(S.count>=16?'4x2':'4x2'):'2x4';const ans=await (window.rabyAsk?rabyAsk('這張大圖是幾欄 × 幾列？（例如 4x2＝橫的 4 格、直的 2 格）',guess):Promise.resolve(guess));if(!ans)return;
  const m=/(\d+)\s*[x×*＊,， ]\s*(\d+)/i.exec(ans);if(!m)return toast('請打成「4x2」這種樣子');const cols=+m[1],rows=+m[2];if(!(cols>=1&&cols<=10&&rows>=1&&rows<=10))return toast('欄和列都要是 1 到 10');
  const o=await splitSheet(c,cols,rows,{});toast(o.placed?`切成 ${o.pieces} 格，放進 ${o.placed} 格（單色背景已經順便去掉）`:'沒有空格可以放了，先清掉幾格或把張數改多');};
/* 整個畫面都可以放圖：丟在格子外面＝放進空格 */
window.addEventListener('dragover',e=>e.preventDefault());
window.addEventListener('drop',async e=>{e.preventDefault();const fs0=[...(e.dataTransfer?e.dataTransfer.files:[])].filter(f=>/^image\//.test(f.type));if(!spec()){if(fs0.length&&$('#ed').hidden)await setThemeBg(fs0[0]);else if(fs0.length)await edPlace(fs0[0]);return;}const fs=[...(e.dataTransfer?e.dataTransfer.files:[])].filter(f=>/^image\//.test(f.type));if(!fs.length)return;if(!$('#ed').hidden)return edPlace(fs[0]);await addImages(fs,null);});
window.addEventListener('paste',async e=>{const t=e.target;if(t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'))return;const fs=[...(e.clipboardData?e.clipboardData.files:[])].filter(f=>/^image\//.test(f.type));if(!fs.length)return;e.preventDefault();if(!spec()){if($('#ed').hidden)await setThemeBg(fs[0]);else await edPlace(fs[0]);return;}if(!$('#ed').hidden)return edPlace(fs[0]);await addImages(fs,filled(S.cells[S.sel])?null:S.sel);});
window.addEventListener('keydown',e=>{const t=e.target,typing=t&&(t.tagName==='INPUT'&&!/^(range|color|checkbox)$/.test(t.type)||t.tagName==='TEXTAREA');const ed=!$('#ed').hidden;
  if(e.key==='Escape'&&ed){if(!document.querySelector('dialog[open]')){e.preventDefault();/* 不然同一下 Esc 會把剛跳出來的確認視窗也關掉 */closeEd();}return;}if(typing)return;const k=e.key.toLowerCase();
  if(e.ctrlKey&&k==='z'){e.preventDefault();if(ed)$('#edUndo').click();else e.shiftKey?redo():undo();return;}
  if(ed&&E.bg){if(k==='b')document.querySelector('#edTool [data-t=pen]').click();if(k==='e')document.querySelector('#edTool [data-t=erase]').click();if(k==='enter')edDone();return;}
  if(ed&&(k==='['||k===']')){const r=$('#edSize');r.value=Math.max(+r.min,Math.min(+r.max,+r.value+(k===']'?4:-4)));r.dispatchEvent(new Event('input',{bubbles:true}));toast('粗細 '+r.value);return;}
  if(ed){if(k==='b')document.querySelector('#edTool [data-t=pen]').click();if(k==='e')document.querySelector('#edTool [data-t=erase]').click();if(k==='enter')edDone();return;}
  if(k==='enter'&&spec()){openEd(S.sel);return;}
  if((k==='delete'||k==='backspace')&&spec()&&filled(S.cells[S.sel])){run('cell.clear',{index:S.sel+1});return;}
  const d={arrowleft:-1,arrowright:1}[k];if(d&&spec()){S.sel=Math.max(0,Math.min(S.count-1,S.sel+d));render();}});
/* 其他工具用「送到」送過來的圖：放進第一個空格 */
/* v639：快捷鍵說明（按 ? 看）和按鈕上的按鍵小標 */
window.RABY_KEYS=[['B／E','畫畫板：筆／橡皮擦'],['[ ]','畫畫板：筆變細／變粗'],['Enter','打開選到的格子來畫；畫畫板裡＝完成'],['Esc','關掉畫畫板（畫了沒存會先問）'],['Ctrl+Z','畫畫板裡＝上一筆；外面＝復原（Ctrl+Shift+Z 重做）'],['← →','換格子'],['Delete','清空選到的格子']];
window.RABY_BTNKEYS=[['#edTool [data-t=pen]','B'],['#edTool [data-t=erase]','E'],['#edOk','Enter'],['#edCancel','Esc'],['#edUndo','Ctrl+Z']];
window.RABY_IMPORT=async f=>{if(!/^image\//.test(f.type))return toast('這裡只收圖片');if(!spec())return setThemeBg(f);await addImages([f],null);};

/* ---------- 自動存檔（存在這台電腦的瀏覽器裡） ---------- */
async function fileOf(c){if(!c._file){if(!c._id)c._id=CID++;const b=await toBlob(c);c._file=new File([b],'c'+c._id+'-'+b.size+'.png',{type:'image/png',lastModified:1});}return c._file;}
if(window.rabyAuto){auto=rabyAuto('line',{
  save:async()=>{if(!S.cells.some(filled)&&!Object.values(S.info).some(Boolean)&&!S.th.bg)return null;const files=[],names=[];let bgName=null;if(S.th.bg){const f=await fileOf(S.th.bg);files.push(f);bgName=f.name;}for(const c of S.cells){if(c.src){const f=await fileOf(c.src);files.push(f);names.push(f.name);}else names.push(null);}
    return{data:{th:{on:S.th.on,off:S.th.off,menu:S.th.menu,elem:S.th.elem,ty:S.th.ty,bg:bgName},mode:S.mode,count:S.count,main:S.main,tab:S.tab,tc:S.tc,ts:S.ts,tpos:S.tpos,info:S.info,texts:S.cells.map(c=>c.text||''),names},files};},
  load:async s=>{const d=s.data||{},by=new Map((s.files||[]).map(f=>[f.name,f]));S.mode=SPEC[d.mode]||d.mode==='theme'?d.mode:'sticker';const sp0=SPEC[S.mode]||SPEC.sticker;S.count=sp0.counts.includes(d.count)?d.count:sp0.def;S.cells=[];if(d.th){const f=d.th.bg&&by.get(d.th.bg);let bg=null;if(f){try{bg=await fileToCanvas(f,4096);bg._file=f;}catch(e){}}S.th={bg,on:d.th.on||S.th.on,off:d.th.off||S.th.off,menu:d.th.menu||S.th.menu,elem:d.th.elem||'star',ty:d.th.ty==null?.25:d.th.ty};}
    for(let i=0;i<S.count;i++){const n=d.names&&d.names[i],f=n&&by.get(n);let src=null;if(f){try{src=await fileToCanvas(f,4096);src._file=f;}catch(e){}}S.cells.push({src,text:(d.texts&&d.texts[i])||''});}
    S.main=d.main||0;S.tab=d.tab||0;S.tc=d.tc||S.tc;S.ts=d.ts||S.ts;S.tpos=d.tpos==='t'?'t':'b';Object.assign(S.info,d.info||{});fitCells();hist.length=0;hi=-1;$('#guide').dataset.mode='';commit('接回上次做到一半的');}});
  auto.restore().then(ok=>{if(ok)toast('已接回上次做到一半的');}).catch(()=>{});}
/* ---------- 已經在 LINE 上架的作品（順便讓人知道這些貼圖、主題、表情貼在 LINE 上買得到；畫面上不寫是誰的，也不可以寫成「客人的作品」，因為不是） ----------
   清單在 shared/lineworks.js、縮圖拼圖在 shared/lineworks/，要看的時候才載入（首頁那一排只用小的 feat.webp）。 */
const WK={k:'sticker',data:null,ver:(document.currentScript&&new URL(document.currentScript.src).search)||''};
const wkLoad=()=>WK.p||(WK.p=new Promise((res,rej)=>{if(window.RABY_LINE_WORKS)return res(window.RABY_LINE_WORKS);const s=el('script');s.src='shared/lineworks.js'+WK.ver;s.onload=()=>res(window.RABY_LINE_WORKS);s.onerror=()=>{WK.p=null;rej(new Error('作品清單載入不了，請看一下網路'));};document.head.append(s);}));
const WKN={sticker:'貼圖',theme:'主題',emoji:'表情貼'};
/* 後台的編號跟 LINE STORE 的編號不一樣（實測用後台編號開會顯示「未找到任何項目」），所以一律用名稱到 LINE STORE 搜尋 */
const wkUrl=(k,it)=>'https://store.line.me/search/'+k+'/zh-Hant?q='+encodeURIComponent((it[2]||it[1]).split('｜')[0].trim());
function wkCard(k,i,o){const d=WK.data[k],it=d.items[i],[cw,ch]=d.cell;const a=el('a','wkC');a.href=wkUrl(k,it);a.target='_blank';a.rel='noopener';a.title=it[1]+'（到 LINE 看這組'+WKN[k]+'）';a.dataset.id=it[0];
  const im=el('i');if(o&&o.feat!=null){im.style.cssText=`width:96px;height:96px;background-image:url(shared/lineworks/feat.webp${WK.ver});background-position:-${o.feat*96}px 0`;}
  else{im.style.cssText=`width:${cw}px;height:${ch}px;background-image:url(shared/lineworks/${d.img}${WK.ver});background-position:-${(i%d.cols)*cw}px -${Math.floor(i/d.cols)*ch}px`;}
  a.append(im,el('span','',it[1].split('｜')[0]));if(o&&o.kind)a.append(el('small','',WKN[k]));return a;}
function wkDraw(){const L=$('#wkList'),d=WK.data[WK.k],q=$('#wkQ').value.trim().toLowerCase().split(/\s+/).filter(Boolean);L.textContent='';let n=0;
  d.items.forEach((it,i)=>{const t=(it[1]+' '+(it[2]||'')).toLowerCase();if(q.every(w=>t.includes(w))){L.append(wkCard(WK.k,i));n++;}});
  if(!n)L.append(el('div','none','找不到「'+$('#wkQ').value.trim()+'」，換個字試試，或切到別的分類'));
  $('#wkN').textContent=q.length?`找到 ${n} 組`:`共 ${d.items.length} 組`;document.querySelectorAll('#wkSeg button').forEach(b=>{b.classList.toggle('on',b.dataset.k===WK.k);b.textContent=WKN[b.dataset.k]+' '+WK.data[b.dataset.k].items.length;});}
async function openWorks(k,q){try{WK.data=await wkLoad();}catch(e){return toast(e.message);}if(WKN[k])WK.k=k;if(q!=null)$('#wkQ').value=q;$('#wk').hidden=false;wkDraw();return{kind:WK.k,shown:$('#wkList').querySelectorAll('.wkC').length};}
$('#bWorks').onclick=()=>openWorks(S.mode==='theme'?'theme':S.mode);$('#featAll').onclick=()=>openWorks('sticker','');$('#bWorksT').onclick=()=>openWorks('theme','');$('#wkX').onclick=()=>{$('#wk').hidden=true;};
$('#wk').addEventListener('pointerdown',e=>{if(e.target===$('#wk'))$('#wk').hidden=true;});
document.querySelectorAll('#wkSeg button').forEach(b=>b.onclick=()=>{WK.k=b.dataset.k;wkDraw();});$('#wkQ').oninput=wkDraw;
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#wk').hidden)$('#wk').hidden=true;});
reg('works.open','打開已經在 LINE 上架的作品（可以搜尋）','kind（sticker 貼圖、theme 主題、emoji 表情貼）, query（搜尋的字）',a=>openWorks(a.kind,a.query==null?'':String(a.query)));
/* 首頁那一排：畫面空下來才載入，不拖慢一開始 */
(window.requestIdleCallback||(f=>setTimeout(f,600)))(async()=>{try{WK.data=await wkLoad();}catch(e){return;}const r=$('#featRow');WK.data.feat.forEach(([k,i],n)=>r.append(wkCard(k,i,{feat:n,kind:true})));$('#feat').hidden=false;});
/* ---------- 主題 ----------
   一張背景（直的，會縮成 1024×1536）＋三個顏色＋一個小圖示，做出 LINE 主題要的 62 個檔：
   縮圖 3 個、選單圖示 9 種×（選到／沒選到）×（大／小）36 個、選單底 i_11、密碼畫面 i_12～19／a_12～19、大頭貼 i_20、i_21、a_20、a_21、聊天背景 i_22、a_22。
   檔名和大小照我們自己送審通過的那一套（原本是 Python 的 build_theme_v2.py／icons_gen.py，這裡改成瀏覽器版）。選單圖示是程式畫的線條，不是 AI。 */
const TH_ORDER=[['home',29,30],['chat',3,4],['voom',33,34],['shop',35,36],['call',7,8],['news',25,26],['today',31,32],['wallet',27,28],['apps',37,38]];
const TH_ELEM={star:'星星',moon:'月亮',heart:'愛心',flower:'小花',bunny:'兔子',cup:'杯子',pine:'松樹',fish:'魚',snowman:'雪人',clock:'鬧鐘'};
const ICN={};
/* 畫一個白色線條圖示（340×340、線寬 16），裁到剛好，之後要什麼顏色再上色 */
function iconMask(kind){if(ICN[kind])return ICN[kind];const C=340,c=mk(C,C),g=cx(c),L=16;g.strokeStyle=g.fillStyle='#fff';g.lineWidth=L;g.lineJoin='round';g.lineCap='round';
  const P=(x,y)=>[x*C,y*C],line=(pts,w)=>{g.lineWidth=w||L;g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x*C,y*C):g.moveTo(x*C,y*C));g.stroke();g.lineWidth=L;},poly=pts=>{g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x*C,y*C):g.moveTo(x*C,y*C));g.closePath();g.stroke();},fpoly=pts=>{g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x*C,y*C):g.moveTo(x*C,y*C));g.closePath();g.fill();},
    rect=(x0,y0,x1,y1,r)=>{g.beginPath();g.roundRect(x0*C,y0*C,(x1-x0)*C,(y1-y0)*C,(r||0)*C);g.stroke();},ell=(x0,y0,x1,y1,fill)=>{g.beginPath();g.ellipse((x0+x1)/2*C,(y0+y1)/2*C,(x1-x0)/2*C,(y1-y0)/2*C,0,0,7);fill?g.fill():g.stroke();},arc=(x0,y0,x1,y1,a0,a1,w,close)=>{g.lineWidth=w||L;g.beginPath();g.ellipse((x0+x1)/2*C,(y0+y1)/2*C,(x1-x0)/2*C,(y1-y0)/2*C,0,a0*Math.PI/180,a1*Math.PI/180);if(close)g.closePath();g.stroke();g.lineWidth=L;};
  const D={home(){line([[.2,.5],[.5,.22],[.8,.5]]);rect(.3,.47,.7,.8);},chat(){rect(.18,.24,.82,.66,.1);fpoly([[.34,.64],[.32,.8],[.48,.64]]);},voom(){ell(.2,.2,.8,.8);fpoly([[.44,.37],[.44,.63],[.64,.5]]);},shop(){rect(.24,.38,.76,.8);arc(.37,.2,.63,.5,180,360);},call(){rect(.34,.16,.66,.84,.06);line([[.46,.74],[.54,.74]]);},news(){rect(.22,.22,.78,.78);for(const y of[.38,.5,.62])line([[.33,y],[.67,y]],L*.8);},wallet(){rect(.18,.3,.82,.74,.06);line([[.18,.44],[.82,.44]]);},apps(){for(const[x,y]of[[.34,.34],[.66,.34],[.34,.66],[.66,.66]])ell(x-.11,y-.11,x+.11,y+.11);},
    star(){const p=[];for(let k=0;k<10;k++){const r=k%2?.13:.32,a=k*Math.PI/5-Math.PI/2;p.push([.5+r*Math.cos(a),.5+r*Math.sin(a)]);}poly(p);},moon(){ell(.22,.22,.78,.78);ell(.36,.3,.6,.54,true);},
    heart(){g.beginPath();g.moveTo(.5*C,.8*C);g.bezierCurveTo(.1*C,.55*C,.14*C,.2*C,.5*C,.36*C);g.bezierCurveTo(.86*C,.2*C,.9*C,.55*C,.5*C,.8*C);g.closePath();g.stroke();},
    flower(){for(let k=0;k<5;k++){const a=k*2*Math.PI/5-Math.PI/2,x=.5+.16*Math.cos(a),y=.5+.16*Math.sin(a);ell(x-.12,y-.12,x+.12,y+.12);}ell(.45,.45,.55,.55,true);},
    bunny(){ell(.28,.36,.72,.8);ell(.33,.1,.45,.42);ell(.55,.1,.67,.42);ell(.47,.56,.53,.62,true);},cup(){rect(.24,.38,.66,.8,.06);arc(.58,.46,.8,.68,270,450);for(const x of[.38,.52])arc(x-.05,.14,x+.05,.34,100,260,L*.8);},
    pine(){poly([[.5,.14],[.72,.42],[.28,.42]]);poly([[.5,.3],[.8,.68],[.2,.68]]);line([[.5,.68],[.5,.86]]);},fish(){ell(.22,.4,.7,.74);poly([[.68,.57],[.84,.44],[.84,.7]]);ell(.32,.5,.38,.56,true);},
    snowman(){ell(.36,.16,.64,.42);ell(.28,.4,.72,.84);},clock(){ell(.24,.3,.76,.82);ell(.2,.16,.36,.32);ell(.64,.16,.8,.32);line([[.5,.56],[.5,.42]]);line([[.5,.56],[.6,.62]]);}};
  (D[kind]||D.star)();const b=bbox(c),o=mk(b.w,b.h);cx(o).drawImage(c,b.x,b.y,b.w,b.h,0,0,b.w,b.h);return ICN[kind]=o;}
/* 圖示上色、放進 W×H 的中間（最大邊 box） */
function iconAt(kind,col,W,H,box){const m=iconMask(kind),k=box/Math.max(m.width,m.height),dw=m.width*k,dh=m.height*k,o=mk(W,H),g=cx(o);g.imageSmoothingQuality='high';g.drawImage(m,(W-dw)/2,(H-dh)/2,dw,dh);g.globalCompositeOperation='source-in';g.fillStyle=col;g.fillRect(0,0,W,H);return o;}
function passDot(size,on){const o=mk(size,size),g=cx(o),c=size/2,r=size*.2;g.beginPath();g.arc(c,c,r,0,7);if(on){g.fillStyle=S.th.on;g.fill();}else{g.strokeStyle=S.th.off;g.lineWidth=Math.max(2,size*.025);g.stroke();}return o;}
/* 背景縮成 1024×1536（比例不一樣就置中裁切） */
function thBg(){const b=S.th.bg;if(!b)return null;if(b._th)return b._th;const o=mk(1024,1536),g=cx(o);g.imageSmoothingQuality='high';const k=Math.max(1024/b.width,1536/b.height),dw=b.width*k,dh=b.height*k;g.fillStyle='#fff';g.fillRect(0,0,1024,1536);g.drawImage(b,(1024-dw)/2,(1536-dh)/2,dw,dh);return b._th=o;}
/* 聊天背景比手機寬：中間放原圖，兩邊用左右顛倒的原圖接上去再弄糊，看不出接縫 */
function thWide(w,h){const bg=thBg(),o=mk(w,h),g=cx(o),cw=Math.round(bg.width*h/bg.height),x0=Math.round((w-cw)/2);g.imageSmoothingQuality='high';g.filter='blur(22px)';
  for(const dir of[-1,1]){let x=dir<0?x0:x0+cw,flip=true;for(let n=0;n<3;n++){g.save();if(flip){g.translate(dir<0?x:x+cw,0);g.scale(-1,1);g.drawImage(bg,0,0,cw,h);}else g.drawImage(bg,dir<0?x-cw:x,0,cw,h);g.restore();x+=dir*cw;flip=!flip;}}
  g.filter='none';g.drawImage(bg,x0,0,cw,h);return o;}
function thThumb(w,h){const bg=thBg(),rh=Math.round(bg.height*w/bg.width),o=mk(w,h),g=cx(o);g.imageSmoothingQuality='high';const y=Math.max(0,Math.min(rh-h,Math.round((rh-h)*S.th.ty/.5)));g.drawImage(bg,0,-y,w,rh);return o;}
function thProf(n,size){const bg=thBg(),[x,y,s]=n===20?[112,260,800]:[212,640,600],o=mk(size,size),g=cx(o);g.imageSmoothingQuality='high';g.drawImage(bg,x,y,s,s,0,0,size,size);return o;}
function themeParts(){const T=S.th,F=[];F.push(['ios_thumbnail.png',thThumb(200,284)],['android_thumbnail.png',thThumb(136,202)],['store_thumbnail.png',thThumb(198,278)]);
  for(const[kind,off,on]of TH_ORDER){const k=kind==='today'?T.elem:kind;for(const[num,isOn]of[[off,false],[on,true]]){const col=isOn?T.on:T.off,n=String(num).padStart(2,'0');F.push([`i_${n}.png`,iconAt(k,col,128,150,84)],[`i_${n}_g.png`,iconAt(k,col,80,56,40)]);}}
  const mb=mk(1472,150),g=cx(mb);g.fillStyle=T.menu;g.fillRect(0,0,1472,150);g.fillStyle='#ffffff1a';g.fillRect(0,0,1472,2);F.push(['i_11.png',mb]);
  for(let k=0;k<4;k++)for(const[j,on]of[[0,false],[1,true]]){const n=12+k*2+j;F.push([`i_${n}.png`,passDot(120,on)],[`a_${n}.png`,passDot(116,on)]);}
  for(const n of[20,21])F.push([`i_${n}.png`,thProf(n,240)],[`a_${n}.png`,thProf(n,247)]);
  F.push(['i_22.png',thWide(1482,1334)],['a_22.png',thWide(1300,1300)]);return F;}
/* 照片存成 PNG 常常超過 1MB（LINE 不收）：先把顏色分少一點、再稍微弄糊，一級一級試到夠小 */
async function pngUnder(c){let b=await toBlob(c);if(b.size<=MAXB)return b;for(const[lv,bl]of[[48,0],[32,.6],[24,1],[16,1.4],[12,2]]){const o=mk(c.width,c.height),g=cx(o);if(bl)g.filter=`blur(${bl}px)`;g.drawImage(c,0,0);g.filter='none';const im=g.getImageData(0,0,o.width,o.height),d=im.data,q=255/(lv-1);for(let i=0;i<d.length;i+=4){d[i]=Math.round(Math.round(d[i]/q)*q);d[i+1]=Math.round(Math.round(d[i+1]/q)*q);d[i+2]=Math.round(Math.round(d[i+2]/q)*q);}g.putImageData(im,0,0);b=await toBlob(o);if(b.size<=MAXB)return b;}
  throw new Error('背景的細節太多，存成 LINE 規定的大小（每個檔 1MB 以內）會超過。請換一張比較單純的背景');}
async function buildThemeZip(){if(!S.th.bg)throw new Error('還沒有背景。按「放一張圖」或「自己畫」');if(!window.rabyZip)throw new Error('打包的程式還沒載入好，請等一下再按一次');const files=[];let soft=0;
  for(const[name,c]of themeParts()){const b=await toBlob(c);if(b.size>MAXB){files.push({name,blob:await pngUnder(c)});soft++;}else files.push({name,blob:b});}
  files.sort((a,b)=>a.name<b.name?-1:1);const zip=await rabyZip(files);if(zip.size>1e7)throw new Error('整包超過 10MB，LINE 不收。請換一張比較單純的背景');return{zip,files,name:'LINE-theme.zip',soft};}
async function setThemeBg(f){let c;try{c=await fileToCanvas(f,3072);}catch(e){return toast('這個檔打不開，請換成 PNG 或 JPG');}S.th=Object.assign({},S.th,{bg:c});if(S.mode!=='theme')S.mode='theme';commit('放主題背景');toast(c.height<c.width?'放好了。這張是橫的，會只取中間直的那一塊，建議換直的圖':'放好了，下面選顏色');return true;}
/* 自己畫背景：用同一個畫圖視窗，畫布是直的，底色先鋪滿（主題背景不能透明） */
function openEdBg(){const cv=$('#edCv');E.bg=true;$('#edAI').textContent='畫好了，AI 幫我畫漂亮（試玩）';cv.width=768;cv.height=1152;const g=cx(cv);g.fillStyle=S.th.paper||'#fdf3e1';g.fillRect(0,0,768,1152);const b=thBg();if(b)g.drawImage(b,0,0,768,1152);E.undo=[];E.dirty=false;$('#edTxtL').style.display='none';$('#ed').hidden=false;toast('橡皮擦擦掉的地方會變成白色');}
function edDoneBg(){const cv=$('#edCv');if(!E.dirty){E.bg=false;return closeEd(true);}const c=mk(768,1152),g=cx(c);g.fillStyle='#fff';g.fillRect(0,0,768,1152);g.drawImage(cv,0,0);E.bg=false;S.th=Object.assign({},S.th,{bg:c});$('#ed').hidden=true;commit('畫主題背景');}
function drawTheme(){const T=S.th,box=$('#thCtl');
  if(!box.dataset.ok){box.dataset.ok=1;const bt=(t,f,pri,id)=>{const x=el('button',pri?'pri':'',t);x.id=id;x.onclick=f;return x;};
    const ai=bt('',()=>{if(S.th.bg)return openAI();openEdBg();toast('先隨手畫，畫好按下面的「AI 幫我畫漂亮」');},false,'thAI');ai.innerHTML='<b>隨手畫，AI 變漂亮 <em>試玩</em></b><span>亂畫幾筆就好，AI 幫你畫成整套主題</span>';$('#themeBox').prepend(ai);
    const r1=el('div','row');r1.append(bt('放一張圖',()=>{PICK=-2;$('#fOne').click();},true,'thPick'),bt('自己畫',openEdBg,false,'thDraw'),bt('拿掉背景',()=>run('theme.set',{clearBg:true}),false,'thClear'));box.append(el('div','','背景（直的圖最好，會縮成 1024×1536）'),r1);
    const r2=el('div','row');for(const[k,n]of[['on','選到的圖示'],['off','沒選到的圖示'],['menu','選單底色']]){const l=el('label','inl',n);const x=el('input');x.type='color';x.id='th_'+k;x.onchange=()=>run('theme.set',{[k]:x.value});l.append(x);r2.append(l);}box.append(el('div','','下面那一排選單的顏色'),r2);
    const r3=el('div','row');const l3=el('label','inl','中間那顆小圖示');const sel=el('select');sel.id='th_elem';for(const k in TH_ELEM){const o=el('option','',TH_ELEM[k]);o.value=k;sel.append(o);}sel.onchange=()=>{run('theme.set',{elem:sel.value});sel.blur();};l3.append(sel);
    const l4=el('label','inl','縮圖取背景的哪一段');const rg=el('input');rg.type='range';rg.id='th_ty';rg.min=0;rg.max=50;rg.onchange=()=>run('theme.set',{thumbY:rg.value/100});l4.append(rg);r3.append(l3,l4);box.append(r3);
    box.append(el('div','hint','選單圖示、密碼畫面的圓點是程式畫的；大頭貼、聊天背景、縮圖是從背景裁出來的。配色（字的顏色等）要到 LINE 後台的「配色」那一頁選。'));}
  $('#th_on').value=T.on;$('#th_off').value=T.off;$('#th_menu').value=T.menu;$('#th_elem').value=T.elem;$('#th_ty').value=Math.round(T.ty*100);
  const cv=$('#thCv'),g=cx(cv),W=360,H=640;g.clearRect(0,0,W,H);const bg=thBg();if(bg){const k=Math.max(W/1024,H/1536);g.drawImage(bg,(W-1024*k)/2,(H-1536*k)/2,1024*k,1536*k);}else{g.fillStyle='#2a2a2f';g.fillRect(0,0,W,H);g.fillStyle='#9696a0';g.font='15px sans-serif';g.textAlign='center';g.fillText('先放背景',W/2,H/2);}
  g.fillStyle=T.menu;g.fillRect(0,H-58,W,58);[['home',1],['chat',0],['voom',0],['shop',0],[T.elem,0]].forEach(([k,on],i)=>{const ic=iconAt(k,on?T.on:T.off,40,40,30);g.drawImage(ic,W/5*(i+.5)-20,H-49);});
  const P=$('#thParts');P.textContent='';const show=(c,w)=>{const o=mk(w,Math.round(c.height*w/c.width));cx(o).drawImage(c,0,0,o.width,o.height);P.append(o);};
  for(const[kind]of TH_ORDER){const k=kind==='today'?T.elem:kind;show(iconAt(k,T.on,64,64,44),40);}for(const[kind]of TH_ORDER){const k=kind==='today'?T.elem:kind;show(iconAt(k,T.off,64,64,44),40);}show(passDot(60,true),34);show(passDot(60,false),34);
  if(bg){show(thProf(20,120),56);show(thProf(21,120),56);show(thThumb(100,142),50);show(thWide(371,334),110);}}
reg('theme.set','改主題的設定','bg（背景圖的網址或 data:）, on（選到的圖示顏色）, off（沒選到的圖示顏色）, menu（選單底色）, elem（中間的小圖示：'+Object.keys(TH_ELEM).join('、')+'）, thumbY（縮圖取背景的哪一段，0 最上面到 0.5 最下面）, clearBg（true＝拿掉背景）',async a=>{const T=Object.assign({},S.th);if(a.bg){const r=await fetch(a.bg);if(!r.ok)throw new Error('圖片讀不到');T.bg=await fileToCanvas(await r.blob(),3072);}if(a.clearBg)T.bg=null;for(const k of['on','off','menu'])if(a[k]){if(!/^#[0-9a-f]{6}$/i.test(a[k]))throw new Error('顏色要寫成 #rrggbb');T[k]=a[k];}if(a.elem){if(!TH_ELEM[a.elem])throw new Error('沒有這個小圖示');T.elem=a.elem;}if(a.thumbY!=null)T.ty=Math.max(0,Math.min(.5,+a.thumbY||0));S.th=T;if(S.mode!=='theme')S.mode='theme';commit('改主題');return{bg:!!T.bg};});
/* ---------- AI 幫我畫漂亮 ----------
   使用者隨手畫一個角色 → 送給我們自己的後端 → 後端叫 AI 畫成一整張 4×2 的大圖 → 這裡照平常的方式切格、去背、放進格子。
   後端網址放在 window.RABY_LINE_AI={url}（還沒有正式的）。沒設網址＝模擬：不管畫什麼都拿同一張示範大圖（shared/lineworks/aidemo.webp，我們自己用 AI 做的小狐狸），畫面上要寫清楚是模擬。
   跟後端講好的格式：POST JSON {kind,count,desc,image(PNG 的 data:)} → {sheets:[{url 或 data,cols,rows}],texts:[每格的字，可以沒有]}；失敗回 {error:'給使用者看的話'}。
   畫圖的服務是哪一家只寫在後端，這個檔、畫面、網路要求裡都不出現。 */
const AI_DEMO={sheets:[{url:'shared/lineworks/aidemo.webp',cols:4,rows:2}],texts:['還有幾天','書好多','熬夜中','趕報告','借我筆記','睡著了','下課了','考完了']};
/* 主題：送 kind:'theme'＋隨手畫的背景 → 回 {bg:{url 或 data},on,off,menu}（顏色可以沒有）。模擬拿我們自己上架過的主題圖（aitheme.webp）。 */
const AI_DEMO_THEME={bg:{url:'shared/lineworks/aitheme.webp'},on:'#ffe27a',off:'#d9d2f2',menu:'#4a3f86'};
const aiMock=()=>!(window.RABY_LINE_AI&&window.RABY_LINE_AI.url);
async function aiTheme(o){const bg=thBg();if(!bg)throw new Error('先隨手畫一張背景，AI 才知道要畫什麼');const say=m=>{const e=$('#aiMsg');if(e)e.textContent=m;};let res;
  if(aiMock()){say('試玩中，放示範圖…');await new Promise(r=>setTimeout(r,o.fast?50:2200));res=AI_DEMO_THEME;}
  else{say('AI 正在畫，大概要一分鐘…');const c=mk(512,768);cx(c).drawImage(bg,0,0,512,768);let r;try{r=await fetch(window.RABY_LINE_AI.url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'theme',desc:String(o.desc||'').slice(0,60),image:c.toDataURL('image/png')})});}catch(e){throw new Error('連不上 AI，請看一下網路再試一次');}
    try{res=await r.json();}catch(e){res=null;}if(!r.ok||!res||res.error||!res.bg)throw new Error((res&&res.error)||'AI 這次沒畫出來，請再按一次');}
  const rr=await fetch(res.bg.url||res.bg.data);if(!rr.ok)throw new Error('AI 畫好的圖拿不到，請再試一次');const T=Object.assign({},S.th,{bg:await fileToCanvas(await rr.blob(),3072)});
  for(const k of['on','off','menu'])if(/^#[0-9a-f]{6}$/i.test(res[k]||''))T[k]=res[k];S.th=T;commit(aiMock()?'AI 試玩（放示範主題）':'AI 畫好主題了');return{theme:true,mock:aiMock()};}
async function aiMake(o){o=o||{};if(S.mode==='theme')return aiTheme(o);need();const i=S.sel,c=S.cells[i];if(!c.src||!bbox(c.src))throw new Error('先在這一格隨手畫一個角色，AI 才知道要畫什麼');
  const say=m=>{const e=$('#aiMsg');if(e)e.textContent=m;};let res;
  if(aiMock()){say('試玩中，放示範圖…');await new Promise(r=>setTimeout(r,o.fast?50:2200));res=AI_DEMO;}
  else{say('AI 正在畫，大概要一分鐘…');const img=outCell({src:c.src,text:''},512,512,16,false).toDataURL('image/png');let r;try{r=await fetch(window.RABY_LINE_AI.url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:S.mode,count:S.count,desc:String(o.desc||'').slice(0,60),image:img})});}catch(e){throw new Error('連不上 AI，請看一下網路再試一次');}
    try{res=await r.json();}catch(e){res=null;}if(!r.ok||!res||res.error||!res.sheets||!res.sheets.length)throw new Error((res&&res.error)||'AI 這次沒畫出來，請再按一次');}
  say('切格、去背中…');const sheets=[];for(const sh of res.sheets){const rr=await fetch(sh.url||sh.data);if(!rr.ok)throw new Error('AI 畫好的圖拿不到，請再試一次');sheets.push([await fileToCanvas(await rr.blob(),4096),sh.cols||4,sh.rows||2]);}
  const total=sheets.reduce((n,[,a,b])=>n+a*b,0),p=spec();if(total<S.count)S.count=p.counts.filter(n=>n<=total).pop()||p.counts[0];S.cells=[];fitCells();S.main=0;S.tab=0;S.sel=0;
  let at=0,placed=0;for(const[cv,cols,rows]of sheets){if(at>=S.count)break;const r=await splitSheet(cv,cols,rows,{from:at,silent:true});placed+=r.placed;at+=cols*rows;}
  if(!placed)throw new Error('AI 畫好的圖切不開，請再按一次');if(p.text&&res.texts)S.cells.forEach((x,k)=>{if(res.texts[k])x.text=String(res.texts[k]).slice(0,12);});
  commit(aiMock()?'AI 試玩（放示範圖）':'AI 畫好了');return{placed,count:S.count,mock:aiMock()};}
function openAI(){const th=!spec(),c=S.cells[S.sel],bg=th?thBg():null,has=th?!!bg:!!(c.src&&bbox(c.src)),g=cx($('#aiRef'));g.clearRect(0,0,185,160);
  if(has){if(th)g.drawImage(bg,39,0,107,160);else g.drawImage(outCell({src:c.src,text:''},370,320,10,false),0,0,185,160);}
  $('#aiRef').nextElementSibling.textContent=th?'你畫的背景':'你畫的（目前選的那一格）';$('#aiOut').innerHTML=th?'漂亮的<br>整套主題':'一整組<br>漂亮的'+spec().name;
  $('#aiDesc').placeholder='可以不填，AI 會自己看圖';
  $('#aiNote').textContent=aiMock()?`這個功能還沒正式開放，現在是試玩：不管你畫什麼，都會出現同一組示範圖（${th?'雲朵上睡覺的小企鵝':'小狐狸'}），讓你先看流程和成品的樣子。正式開放後，才會照你畫的來畫。`:th?'AI 會照你畫的內容，畫成一整套主題。原本的背景和顏色會被換掉（可以復原）。':'AI 會照你畫的角色，畫成一整組不同表情和動作的'+spec().name+'。原本格子裡的圖會被換掉（可以復原）。';
  $('#aiMsg').textContent=has?'':th?'還沒有背景':'這一格還是空的';$('#aiGo').disabled=!has;$('#aiDraw').style.display=has?'none':'';$('#ai').hidden=false;}
$('#bAI').onclick=openAI;$('#stDraw').onclick=()=>{const i=S.cells.findIndex(c=>!filled(c));openEd(i<0?S.sel:i);};
$('#edAI').onclick=()=>{const cv=$('#edCv');if(E.bg){if(!E.dirty&&!S.th.bg)return toast('先畫一點東西，AI 才知道要畫什麼');edDoneBg();return openAI();}const c=mk(cv.width,cv.height);cx(c).drawImage(cv,0,0);if(!bbox(c))return toast('先畫一點東西，AI 才知道要畫什麼');E.dirty=true;edDone();openAI();};$('#aiX').onclick=()=>{$('#ai').hidden=true;};$('#aiDraw').onclick=()=>{$('#ai').hidden=true;S.mode==='theme'?openEdBg():openEd(S.sel);};
$('#aiGo').onclick=async()=>{const b=$('#aiGo');b.disabled=true;try{const r=await aiMake({desc:$('#aiDesc').value});$('#ai').hidden=true;if(r.theme)return toast(r.mock?'試玩完成：放的是示範主題（不是照你畫的）。這個功能還沒正式開放':'AI 畫好了，不滿意可以按復原再來一次');toast(r.mock?`試玩完成：放進 ${r.placed} 張示範圖（不是照你畫的）。這個功能還沒正式開放`:`AI 畫好 ${r.placed} 張，不滿意可以按復原再來一次`);}catch(e){$('#aiMsg').textContent=e.message;}finally{b.disabled=false;}};
$('#ai').addEventListener('pointerdown',e=>{if(e.target===$('#ai'))$('#ai').hidden=true;});
reg('ai.make','照目前這一格畫的角色，請 AI 畫成漂亮的一整組（還沒接正式環境時是模擬，會放進示範圖）','desc（它是什麼，可以不寫）, fast（true＝模擬時不等）',a=>aiMake(a));
window.__line={S,check,removeBg,cellOut,buildZip,auto:()=>auto};
commit('開始');
