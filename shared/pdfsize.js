/* v594 PDF 壓到指定大小以內（window.pdfSize，pdf.html 載入，word／excel 沒有）
   壓縮選單多一項「指定大小」，值寫成 'mb:10'；makeOutPDF 收到就從 LV 裡找「放得下的最好畫質」：
   先試不壓縮，再二分搜尋（大約試 3 次）。密碼、四色、簽章都照原本的流程做，所以量的是真正存出來的大小。
   壓到最小還是太大 → 問要不要分成幾個檔（每個都在大小以內），或照樣存最小的。 */
(function(){
  if(!document.getElementById('cmp')||typeof makeOutPDF!=='function')return;
  /* 長邊盡量留著，掃描的小字才看得清楚 */const LV=[{max:2600,q:.88},{max:2200,q:.82},{max:2000,q:.75},{max:1800,q:.68},{max:1650,q:.6},{max:1450,q:.53},{max:1250,q:.46},{max:1000,q:.4},{max:750,q:.36}],MB=1048576;
  const parse=v=>{const m=/^mb:([\d.]+)$/.exec(String(v||''));return m?Math.max(.05,Math.min(2000,+m[1])):0;},say=b=>b/MB>=9.95?(b/MB).toFixed(1)+' MB':(b/MB).toFixed(2).replace(/0$/,'')+' MB',word=i=>i<3?'照片幾乎看不出差別':i<6?'照片縮小了一些，列印還可以':'照片縮得比較多，放大會糊';
  const _m=makeOutPDF;
  /* 回傳 {r,i}：i＝-1 沒壓縮，LV.length＝都放不下（r 是最小的那個） */
  async function fit(o,lim,tick){const L=lim*MB,run=async c=>{if(tick)tick();return await _m({...o,compress:c});};const raw=await run('none');if(raw.blob.size<=L)return{r:raw,i:-1,raw:raw.blob.size};
    let lo=0,hi=LV.length-1,best=null,bi=LV.length,last=null;while(lo<=hi){const k=(lo+hi)>>1,r=await run(LV[k]);if(k===LV.length-1)last=r;if(r.blob.size<=L){best=r;bi=k;hi=k-1;}else lo=k+1;}
    return{r:best||last,i:bi,raw:raw.blob.size};}
  /* 照順序把頁面分成幾份，每份都量過 */
  async function parts(o,lim,tick){const all=A.items,L=lim*MB,out=[],c=LV[LV.length-1],mk=async l=>{A.items=l;try{if(tick)tick();return await _m({...o,compress:c});}finally{A.items=all;}};
    let a=0,per=0;while(a<all.length){let n=per?Math.max(1,Math.min(all.length-a,Math.floor(L*.97/per))):all.length-a,r=null,ok=null,okN=0,bad=n+1;
      for(let t=0;t<12&&n>okN&&n<bad;t++){r=await mk(all.slice(a,a+n));if(r.blob.size<=L){ok=r;okN=n;if(a+n>=all.length||bad===n+1)break;n=Math.min(bad-1,n+Math.max(1,Math.floor((L-r.blob.size)/(r.blob.size/n))));}else{bad=n;n=Math.max(okN+1,Math.min(n-1,Math.floor(n*L/r.blob.size*.98)));if(n>=bad)break;}}
      if(!ok){if(bad>1&&okN===0){/* 連一頁都放不下 */r=await mk(all.slice(a,a+1));ok=r;okN=1;}}
      out.push({r:ok,a,b:a+okN-1,over:ok.blob.size>L});per=ok.blob.size/okN;a+=okN;}
    return out;}
  let busy=false;
  makeOutPDF=async function(o){o=o||{};const lim=parse(o.compress);if(!lim)return _m.apply(this,arguments);if(busy)throw new Error('還在壓縮，等一下');busy=true;let n=0;const tick=()=>{n++;if(!o.quiet)toast(n<2?'正在量大小…':'正在找放得下的最好畫質（第 '+(n-1)+' 次）…');};
    try{const f=await fit(o,lim,tick),r=f.r,z=r.blob.size,tail=String(r.msg||'').replace(/^已匯出/,'');
      if(f.i<0)return{...r,fit:{ok:true,level:-1},msg:`已匯出，${say(z)}，本來就在 ${lim} MB 以內，沒有動照片`+tail};
      if(f.i<LV.length)return{...r,fit:{ok:true,level:f.i},msg:`已匯出，${say(f.raw)} 壓到 ${say(z)}，${word(f.i)}`+tail};
      const many=A.items.length>1;let v=o.over;if(!v)v=o.quiet?'small':await rabyChoose(`壓到最小還有 ${say(z)}，超過 ${lim} MB`,[...(many?[['split','分成幾個檔','照頁面順序分，每個都在 '+lim+' MB 以內']]:[]),['small','還是存一個檔',say(z)+'，照片已經縮到最小'],['no','先不要存','檔案裡大部分是文字、字型或線條，不是照片，所以壓不下去']],{def:0});
      if(!v||v==='no')throw new Error('沒有存檔');if(v==='small')return{...r,fit:{ok:false,level:LV.length},msg:`已匯出，壓到最小還有 ${say(z)}，超過 ${lim} MB`+tail};
      const P=await parts(o,lim,tick),nm=(document.getElementById('outName').value.trim()||'raby-pdf')+'-'+stamp();if(!o.noDownload)for(let i=1;i<P.length;i++){download(P[i].r.blob,nm+'-第'+(i+1)+'份.pdf');await new Promise(q=>setTimeout(q,350));}
      const ov=P.filter(p=>p.over).map(p=>p.a+1);return{...P[0].r,parts:P.map(p=>({from:p.a+1,to:p.b+1,size:p.r.blob.size,blob:p.r.blob})),fit:{ok:!ov.length,level:LV.length},msg:`分成 ${P.length} 個檔：`+P.map(p=>(p.a===p.b?`第 ${p.a+1} 頁`:`第 ${p.a+1}-${p.b+1} 頁`)+' '+say(p.r.blob.size)).join('、')+(ov.length?`。第 ${ov.join('、')} 頁自己就超過 ${lim} MB`:'')+'。瀏覽器問要不要下載多個檔案時請按允許'};
    }finally{busy=false;}};
  /* 選單：選了「指定大小」才出現數字 */
  const sel=document.getElementById('cmp'),op=document.createElement('option');op.textContent='指定大小';op.title='信箱、報名網站限制檔案大小時用';let last=10;try{last=parse('mb:'+localStorage.getItem('raby-pdf-mb'))||10;}catch(e){}op.value='mb:'+last;sel.append(op);
  const row=document.createElement('div');row.className='row';row.id='mbRow';row.hidden=true;const lb=document.createElement('label');lb.textContent='最多';const ip=document.createElement('input');ip.type='number';ip.id='cmpMB';ip.min='0.1';ip.max='2000';ip.step='any';ip.value=last;ip.style.width='64px';const un=document.createElement('span');un.textContent='MB';un.style.cssText='color:var(--mut);font-size:12px;margin-right:auto';row.append(lb,ip,un);
  for(const v of[2,5,10,20]){const b=document.createElement('button');b.type='button';b.textContent=v;b.title=v+' MB'+({10:'（公司信箱常見）',20:'（Gmail 最多 25）',2:'（報名、政府網站常見）'}[v]||'');b.style.cssText='padding:0 8px;height:26px;min-width:30px';b.onclick=()=>{ip.value=v;set();};row.append(b);}
  sel.closest('.row').after(row);const show=()=>{row.hidden=sel.selectedOptions[0]!==op;},set=()=>{const v=parse('mb:'+ip.value);if(!v){ip.value=last;return;}last=v;op.value='mb:'+v;try{localStorage.setItem('raby-pdf-mb',v);}catch(e){}[...row.querySelectorAll('button')].forEach(b=>b.classList.toggle('on',+b.textContent===v));};
  sel.addEventListener('change',()=>{show();set();});ip.addEventListener('change',set);ip.addEventListener('input',()=>{if(+ip.value>0)op.value='mb:'+ip.value;});set();
  function pick(mb){if(mb){ip.value=mb;set();}sel.value=op.value;sel.dispatchEvent(new Event('change'));return last;}
  window.pdfSize={fit,parts,LV,pick,parse};
  reg('export.fitSize','匯出 PDF，壓到指定大小以內（自動找放得下的最好畫質）','mb, over（還是太大時：split 分成幾個檔、small 照樣存）, password, name, noDownload',async a=>{a=a||{};if(!A.items.length)throw new Error('還沒有加入任何檔案');const mb=parse('mb:'+a.mb);if(!mb)throw new Error('要給 mb（幾 MB 以內）');const r=await makeOutPDF({compress:'mb:'+mb,over:a.over,password:a.password||'',quiet:true,noDownload:!!a.noDownload});if(!a.noDownload)download(r.blob,(a.name||document.getElementById('outName').value.trim()||'raby-pdf')+'-'+stamp()+'.pdf');
    return{nocommit:true,result:{size:r.blob.size,ok:r.fit.ok,level:r.fit.level,msg:r.msg,parts:r.parts&&r.parts.map(p=>({from:p.from,to:p.to,size:p.size,...(a.noDownload?{blob:p.blob}:{})})),...(a.noDownload?{blob:r.blob}:{})}};});
})();
