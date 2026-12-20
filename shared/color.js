'use strict';
/* 所有工具共用的選色面板：點任何一個選顏色的格子，會跳出這個面板。
   可以直接打色碼（#322130、322130、#321、rgb(50,33,48)、50,33,48），
   有最近用過的顏色、從畫面吸色、自己存的「品牌色票」（名稱＋色碼，例如 Pantone 編號）。
   色票存在這台電腦的瀏覽器（localStorage raby-swatches），PS、AI、PR 等所有工具共用。
   打字也能用：rabyColor.addSwatch('Pantone 186 C','#C8102E')、rabyColor.swatches()、rabyColor.removeSwatch(名稱)、rabyColor.parse('322130') */
(function(){
  if(window.rabyColor)return;
  const SK='raby-swatches',RK='raby-color-recent';
  const load=k=>{try{const v=JSON.parse(localStorage.getItem(k)||'[]');return Array.isArray(v)?v:[];}catch(e){return[];}};
  const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}};
  const h2=n=>Math.max(0,Math.min(255,Math.round(n))).toString(16).padStart(2,'0');
  function parse(s){s=String(s==null?'':s).trim().toLowerCase().replace(/^＃/,'#');if(!s)return null;
    let m=s.match(/^#?([0-9a-f]{6})$/);if(m)return'#'+m[1];
    m=s.match(/^#?([0-9a-f])([0-9a-f])([0-9a-f])$/);if(m)return'#'+m[1]+m[1]+m[2]+m[2]+m[3]+m[3];
    m=s.match(/^(?:rgba?\s*\()?\s*(\d{1,3})\s*[,，\s]\s*(\d{1,3})\s*[,，\s]\s*(\d{1,3})\s*(?:[,，\s]\s*[\d.]+\s*)?\)?$/);
    if(m&&[m[1],m[2],m[3]].every(x=>+x<=255))return'#'+h2(+m[1])+h2(+m[2])+h2(+m[3]);return null;}
  const swatches=()=>load(SK).filter(s=>s&&parse(s.hex));
  function addSwatch(name,hex){const c=parse(hex);if(!c)throw new Error('色碼看不懂：'+hex+'（要 6 碼，例如 #322130）');name=String(name||'').trim().slice(0,40)||c.toUpperCase();
    const l=swatches().filter(s=>s.name!==name);l.push({name,hex:c});save(SK,l);return{name,hex:c};}
  function removeSwatch(name){const l=swatches(),n=l.filter(s=>s.name!==name&&s.hex!==parse(name));save(SK,n);return l.length-n.length;}
  const norm=x=>String(x||'').toLowerCase().replace(/pantone|色票|[\s\-_]/g,'');
  function findSwatch(q){const n=norm(q);if(!n)return[];const l=swatches(),ex=l.filter(s=>norm(s.name)===n);if(ex.length)return ex;return l.filter(s=>norm(s.name).includes(n));}
  function pushRecent(c){const l=[c].concat(load(RK).filter(x=>x!==c)).slice(0,14);save(RK,l);}

  /* 印刷色（約略）：sRGB→Lab，跟一般銅版紙四色印刷（像 FOGRA39）的大概色域比，超出的就是「印出來會變暗、變灰」。
     不是 ICC 色彩管理，只是提醒；正式印刷以印刷廠打樣為準。 */
  const lin=v=>{v/=255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);},gam=v=>{v=v<=.0031308?v*12.92:1.055*Math.pow(v,1/2.4)-.055;return Math.max(0,Math.min(255,Math.round(v*255)));};
  function toLab(hex){const c=parse(hex);if(!c)return null;const r=lin(parseInt(c.slice(1,3),16)),g=lin(parseInt(c.slice(3,5),16)),b=lin(parseInt(c.slice(5,7),16));
    const X=(r*.4124+g*.3576+b*.1805)/.95047,Y=r*.2126+g*.7152+b*.0722,Z=(r*.0193+g*.1192+b*.9505)/1.08883,f=t=>t>.008856?Math.cbrt(t):7.787*t+16/116;const fx=f(X),fy=f(Y),fz=f(Z);return[116*fy-16,500*(fx-fy),200*(fy-fz)];}
  function fromLab(L,a,b){const fy=(L+16)/116,fx=fy+a/500,fz=fy-b/200,fi=t=>{const t3=t*t*t;return t3>.008856?t3:(t-16/116)/7.787;};const X=fi(fx)*.95047,Y=fi(fy),Z=fi(fz)*1.08883;
    const r=X*3.2406+Y*-1.5372+Z*-.4986,g=X*-.9689+Y*1.8758+Z*.0415,bb=X*.0557+Y*-.204+Z*1.057;return'#'+[r,g,bb].map(v=>h2(gam(Math.max(0,v)))).join('');}
  const GAM=[[35.2,83,47],[93.1,93,89],[157.4,70,50],[233.5,62,55],[295.6,51,24],[357.7,74,48]];/* 色相、最大彩度、那時的亮度（四色印刷的 紅 黃 綠 青 藍 洋紅） */
  function cmax(L,h){h=((h%360)+360)%360;let i=GAM.length-1;for(let k=0;k<GAM.length;k++)if(GAM[k][0]>h){i=k-1;break;}if(i<0)i=GAM.length-1;const p=GAM[i],q=GAM[(i+1)%GAM.length];let span=q[0]-p[0];if(span<=0)span+=360;let d=h-p[0];if(d<0)d+=360;const t=d/span;
    const C=p[1]+(q[1]-p[1])*t,Lp=p[2]+(q[2]-p[2])*t;return Math.max(0,C*(L<Lp?(L-16)/(Lp-16):(100-L)/(100-Lp)));}
  function printCheck(hex){const lab=toLab(hex);if(!lab)return null;const[L,a,b]=lab,C=Math.hypot(a,b),h=Math.atan2(b,a)*180/Math.PI,M=cmax(L,h),ok=C<=M+8||C<8;
    let fix=parse(hex);if(!ok){/* 找最接近的印得出來的點：亮度可以稍微變，彩度不超過色域 */let best=null;for(let L2=18;L2<=98;L2+=.5){const C2=Math.min(C,cmax(L2,h)),d=(L2-L)*(L2-L)*1.4+(C-C2)*(C-C2);if(!best||d<best[0])best=[d,L2,C2];}const k=best[2]/C;fix=fromLab(best[1],a*k,b*k);}return{ok,over:Math.round(C-M),fix};}
  function cmyk(hex){const c=parse(hex);if(!c)return null;const r=parseInt(c.slice(1,3),16)/255,g=parseInt(c.slice(3,5),16)/255,b=parseInt(c.slice(5,7),16)/255,k=1-Math.max(r,g,b);if(k>=1)return[0,0,0,100];return[(1-r-k)/(1-k),(1-g-k)/(1-k),(1-b-k)/(1-k),k].map(v=>Math.round(v*100));}

  const css=`#rabyColorPop{position:fixed;inset:auto;margin:0;z-index:2147483000;width:268px;background:#26272d;color:#e6e7ea;border:1px solid #3b3d47;border-radius:10px;padding:10px;box-shadow:0 10px 34px #000a;font:13px/1.4 "Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif;user-select:none}
#rabyColorPop .rc-top{display:flex;gap:8px;align-items:center}
#rabyColorPop .rc-big{width:42px;height:42px;border-radius:8px;border:1px solid #0008;flex:none}
#rabyColorPop input[type=text],#rabyColorPop textarea{flex:1;min-width:0;font:600 15px/1.2 ui-monospace,Consolas,monospace;color:#e6e7ea;background:#1b1c20;border:1px solid #3b3d47;border-radius:6px;padding:7px 8px;outline:none;user-select:text}
#rabyColorPop textarea{font:12px/1.5 ui-monospace,Consolas,monospace;width:100%;min-height:78px;resize:vertical;margin-top:4px}
#rabyColorPop input.bad{border-color:#ff6b6b}
#rabyColorPop .rc-msg{font-size:11px;color:#9a9ca6;min-height:15px;margin:3px 0 2px}
#rabyColorPop .rc-msg.bad{color:#ff8b8b}
#rabyColorPop .rc-h{font-size:11px;color:#9a9ca6;margin:8px 0 4px;display:flex;justify-content:space-between;align-items:center}
#rabyColorPop .rc-grid{display:flex;flex-wrap:wrap;gap:5px}
#rabyColorPop .rc-sw{width:22px;height:22px;border-radius:5px;border:1px solid #0009;cursor:pointer;padding:0;position:relative}
#rabyColorPop .rc-sw:hover{outline:2px solid #fff;outline-offset:1px}
#rabyColorPop .rc-brand{display:flex;flex-direction:column;gap:3px;max-height:150px;overflow:auto}
#rabyColorPop .rc-b{display:flex;align-items:center;gap:7px;padding:3px 4px;border-radius:6px;cursor:pointer;border:1px solid transparent}
#rabyColorPop .rc-b:hover{background:#2f3038;border-color:#3b3d47}
#rabyColorPop .rc-b i{width:20px;height:20px;border-radius:4px;border:1px solid #0009;flex:none}
#rabyColorPop .rc-b span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#rabyColorPop .rc-b code{color:#9a9ca6;font-size:11px}
#rabyColorPop .rc-b .rc-x{display:none;border:none;background:none;color:#ff8b8b;padding:0 4px;cursor:pointer;font-size:14px}
#rabyColorPop.manage .rc-b .rc-x{display:block}
#rabyColorPop button.rc-btn{font:inherit;font-size:12px;color:#e6e7ea;background:#2f3038;border:1px solid #3b3d47;border-radius:6px;padding:4px 8px;cursor:pointer;white-space:nowrap}
#rabyColorPop button.rc-btn:hover{border-color:#4da3ff}
#rabyColorPop button.rc-link{border:none;background:none;color:#4da3ff;font-size:11px;padding:0;cursor:pointer}
#rabyColorPop .rc-row{display:flex;gap:6px;margin-top:6px;align-items:center}
#rabyColorPop .rc-row input[type=text]{font:13px/1.2 "Noto Sans TC","Microsoft JhengHei",sans-serif;font-weight:400;padding:5px 7px}
#rabyColorPop .rc-note{font-size:11px;color:#7d7f89;line-height:1.5;margin-top:6px}`;
  let pop=null,target=null,cur='#000000',startVal=null;
  const mk=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e;};
  function fire(type){if(!target)return;target.dispatchEvent(new Event(type,{bubbles:true}));}
  function apply(c,final){c=parse(c);if(!c||!target)return;cur=c;if(target.value!==c){target.value=c;fire('input');}
    if(final){fire('change');pushRecent(c);startVal=c;}if(target&&!target.isConnected){close(true);return;}paint();}
  function build(){if(!document.getElementById('rabyColorCss')){const s=mk('style');s.id='rabyColorCss';s.textContent=css;document.head.append(s);}
    pop=mk('div');pop.id='rabyColorPop';if('popover' in pop)pop.popover='manual';
    pop.innerHTML='';
    const top=mk('div','rc-top'),big=mk('div','rc-big'),inp=mk('input');inp.type='text';inp.id='rabyColorHex';inp.spellcheck=false;inp.placeholder='#322130 或色票名稱';inp.title='直接打色碼：#322130、322130、#321、50,33,48；或打存過的色票名稱，例如 186 C';
    top.append(big,inp);const msg=mk('div','rc-msg');
    const acts=mk('div','rc-row');
    const eye=mk('button','rc-btn','從畫面吸色');eye.type='button';eye.title='點了以後，到畫面上任何地方點一下，就取那裡的顏色';
    const more=mk('button','rc-btn','更多顏色');more.type='button';more.title='打開電腦內建的調色盤（可以拖曳選色）';
    acts.append(eye,more);
    const rH=mk('div','rc-h');rH.append(mk('span','','最近用過'));const recent=mk('div','rc-grid');
    const bH=mk('div','rc-h');const mg=mk('button','rc-link','管理');mg.type='button';bH.append(mk('span','','我的品牌色票'),mg);
    const brand=mk('div','rc-brand');
    const addRow=mk('div','rc-row'),nm=mk('input');nm.type='text';nm.id='rabyColorName';nm.placeholder='名稱，例如 Pantone 186 C';const add=mk('button','rc-btn','存成色票');add.type='button';add.title='把目前的顏色存起來，PS、AI、PR 都能用';
    addRow.append(nm,add);
    const bulkL=mk('button','rc-link','一次貼上很多色票');bulkL.type='button';const bulk=mk('div');bulk.style.display='none';
    const ta=mk('textarea');ta.placeholder='一行一個，名稱在前、色碼在後，例如：\nPantone 186 C #C8102E\n品牌深紫 322130';const bOk=mk('button','rc-btn','加入');bOk.type='button';bOk.style.marginTop='4px';bulk.append(ta,bOk);
    const note=mk('div','rc-note','Pantone 色號受版權保護，所以沒有內建整套色庫。請照品牌手冊或 Pantone 官網查到的色碼存一次，以後三個工具都能直接點。螢幕上的顏色和印刷出來會有些差別。');
    const pc=mk('div','rc-note');pc.id='rabyColorPrint';
    pop.append(top,msg,pc,acts,rH,recent,bH,brand,addRow,bulkL,bulk,note);
    const say=(t,bad)=>{msg.textContent=t||'';msg.className='rc-msg'+(bad?' bad':'');};
    pop._paint=()=>{big.style.background=cur;{const q=printCheck(cur),k=cmyk(cur),pe=pop.querySelector('#rabyColorPrint');if(pe&&q){pe.textContent='';pe.append(mk('span','',`印刷約 C${k[0]} M${k[1]} Y${k[2]} K${k[3]}`));if(!q.ok){const w=mk('button','rc-link','　⚠ 印出來會偏暗偏灰，換成印得出來的');w.type='button';w.title='四色印刷印不出這麼鮮豔的顏色（約略判斷，正式以印刷廠打樣為準）';w.onclick=e=>{e.stopPropagation();apply(q.fix,true);say('已換成接近、印得出來的顏色');};pe.append(w);}}}if(document.activeElement!==inp)inp.value=cur.toUpperCase();inp.classList.remove('bad');
      recent.textContent='';const rl=load(RK).filter(parse);if(!rl.length)recent.append(mk('span','rc-note','還沒有'));
      rl.forEach(c=>{const b=mk('button','rc-sw');b.type='button';b.style.background=c;b.title=c.toUpperCase();b.onclick=()=>{apply(c,true);say('');};recent.append(b);});
      brand.textContent='';const sl=swatches();if(!sl.length)brand.append(mk('div','rc-note','還沒有色票。選好顏色、在下面打名稱，按「存成色票」。'));
      sl.forEach(s=>{const r=mk('div','rc-b'),i=mk('i');i.style.background=s.hex;const x=mk('button','rc-x','✕');x.type='button';x.title='刪掉這個色票';
        x.onclick=e=>{e.stopPropagation();removeSwatch(s.name);say('已刪掉「'+s.name+'」');pop._paint();};
        r.title=s.name+' '+s.hex.toUpperCase();r.append(i,mk('span','',s.name),mk('code','',s.hex.toUpperCase()),x);r.onclick=()=>{apply(s.hex,true);say('已套用「'+s.name+'」');};brand.append(r);});};
    const look=v=>{const strong=/^[#＃]/.test(v)||/^[0-9a-f]{6}$/i.test(v);if(strong&&parse(v))return{c:parse(v)};const f=findSwatch(v);if(f.length===1)return{c:f[0].hex,s:f[0]};const c=parse(v);if(c&&!f.length)return{c};return{n:f.length};};
    inp.addEventListener('input',()=>{const v=inp.value.trim(),r=look(v);if(r.c){inp.classList.remove('bad');apply(r.c,false);say(r.s?'色票「'+r.s.name+'」 '+r.c.toUpperCase():'');}
      else{inp.classList.toggle('bad',v!==''&&!r.n);say(!v?'':r.n?'有 '+r.n+' 個色票符合，請打完整一點或直接點下面的色票':'色碼要 6 碼，例如 #322130；也可以打色票名稱，例如 186 C',!r.n);}});
    inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();const r=look(inp.value.trim());if(r.c){apply(r.c,true);close();}else say(r.n?'有好幾個色票符合，請點下面的色票':'色碼看不懂，要 6 碼，例如 #322130',true);}e.stopPropagation();});
    inp.addEventListener('change',()=>{const r=look(inp.value.trim());if(r.c)apply(r.c,true);});
    nm.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')add.click();});ta.addEventListener('keydown',e=>e.stopPropagation());
    add.onclick=()=>{try{const s=addSwatch(nm.value,cur);nm.value='';say('已存成色票「'+s.name+'」，PS、AI、PR 都看得到');pop._paint();}catch(e){say(e.message,true);}};
    mg.onclick=()=>{pop.classList.toggle('manage');mg.textContent=pop.classList.contains('manage')?'完成':'管理';};
    bulkL.onclick=()=>{bulk.style.display=bulk.style.display==='none'?'block':'none';if(bulk.style.display==='block')ta.focus();};
    bOk.onclick=()=>{let ok=0;const bad=[];ta.value.split(/\r?\n/).forEach(l=>{l=l.trim();if(!l)return;
        const m=l.match(/^(.*?)[\s,，:：=\t]*((?:#|＃)?[0-9a-fA-F]{6}|(?:#|＃)[0-9a-fA-F]{3}|rgba?\([^)]*\)|\d{1,3}\s*[,，]\s*\d{1,3}\s*[,，]\s*\d{1,3})\s*$/);
        if(m&&parse(m[2])){addSwatch(m[1].trim()||m[2],m[2]);ok++;}else bad.push(l);});
      ta.value=bad.join('\n');say('加入 '+ok+' 個色票'+(bad.length?'，有 '+bad.length+' 行看不懂（留在框裡）':''),bad.length>0);pop._paint();};
    eye.disabled=!window.EyeDropper;if(!window.EyeDropper)eye.title='這個瀏覽器不支援從畫面吸色（請用電腦版 Chrome 或 Edge）';
    eye.onclick=async()=>{try{const r=await new window.EyeDropper().open();if(r&&r.sRGBHex){apply(r.sRGBHex,true);say('已吸到 '+parse(r.sRGBHex).toUpperCase());}}catch(e){}};
    more.onclick=()=>{const t=target;close(true);try{t.showPicker();}catch(e){t.click();}};
pop.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}});
    return pop;}
  function paint(){if(pop&&pop._paint)pop._paint();}
  let bypass=false;
  function open(t){if(!pop)build();target=t;cur=parse(t.value)||'#000000';startVal=cur;
    const host=t.closest('dialog[open]')||document.body;if(pop.parentNode!==host)host.append(pop);
    try{if(pop.matches(':popover-open'))pop.hidePopover();}catch(e){}
    pop.style.display='block';try{pop.showPopover&&pop.showPopover();}catch(e){}
    paint();const r=t.getBoundingClientRect(),W=pop.offsetWidth,H=pop.offsetHeight;
    let x=r.left,y=r.bottom+6;if(x+W>innerWidth-6)x=innerWidth-W-6;if(y+H>innerHeight-6)y=Math.max(6,r.top-H-6);
    pop.style.left=Math.max(6,x)+'px';pop.style.top=y+'px';const i=pop.querySelector('#rabyColorHex');i.value=cur.toUpperCase();i.focus();i.select();}
  function close(noCommit){if(!pop||!target)return;const t=target;
    if(!noCommit&&parse(t.value)&&t.value!==startVal){fire('change');pushRecent(parse(t.value));}
    try{pop.hidePopover&&pop.matches(':popover-open')&&pop.hidePopover();}catch(e){}pop.style.display='none';target=null;
    if(noCommit){bypass=true;setTimeout(()=>bypass=false,0);}}
  document.addEventListener('click',e=>{const t=e.target;if(bypass||!(t instanceof HTMLInputElement)||t.type!=='color'||t.disabled||t.dataset.native!=null)return;
    e.preventDefault();if(target===t&&pop&&pop.style.display==='block'){close();return;}if(target)close();open(t);},true);
  document.addEventListener('keydown',e=>{if(target&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();}},true);
  document.addEventListener('pointerdown',e=>{if(target&&e.target!==target&&!(pop&&pop.contains(e.target)))close();},true);
  window.rabyColor={printCheck,cmyk,toLab,parse,find:findSwatch,swatches,addSwatch,removeSwatch,recent:()=>load(RK),open,close};
})();
