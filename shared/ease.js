/* 動畫的快慢（剪輯、動態共用，v528）
   rabyEase.at(e,p)：p＝時間比例 0-1，回傳數值比例（可以超出 0-1＝衝過頭）。e 可以是名稱（smooth、linear、in、out、back、elastic、bounce、hold）、
     'cb:x1,y1,x2,y2'（跟 CSS cubic-bezier 一樣），前面加 '-'＝倒著播的樣子。
   rabyEase.rev(e)＝把動畫倒過來時，那一段要換成哪一種；rabyEase.edit({e,title,live,done})＝曲線視窗（拖兩個圓點），live(新的 e) 每次拖都叫、done(新的 e 或 null＝取消)。 */
(function(){
  const NAMES=[['smooth','慢進慢出（自然）'],['linear','等速'],['in','先慢後快'],['out','先快後慢'],['back','衝過頭再回來'],['elastic','彈簧晃幾下'],['bounce','落地彈跳'],['hold','停住，到下一格才跳']];
  const PRE=[['平滑',[.42,0,.58,1]],['強烈慢進慢出',[.85,0,.15,1]],['快出慢停',[.16,1,.3,1]],['慢起急停',[.7,0,.84,0]],['彈出衝過頭',[.34,1.56,.64,1]],['先往後縮再出去',[.36,0,.66,-.56]],['極速滑入',[.05,.7,.1,1]],['等速',[0,0,1,1]]];
  const EQ={smooth:[.42,0,.58,1],inout:[.42,0,.58,1],in:[.7,0,.84,0],out:[.16,1,.3,1],back:[.34,1.56,.64,1],linear:[0,0,1,1]};
  function parse(e){if(typeof e!=='string'||!e.startsWith('cb:'))return null;const a=e.slice(3).split(',').map(Number);return a.length===4&&a.every(isFinite)?a:null;}
  function bez(c,p){const[x1,y1,x2,y2]=c,bx=t=>3*(1-t)*(1-t)*t*x1+3*(1-t)*t*t*x2+t*t*t,by=t=>3*(1-t)*(1-t)*t*y1+3*(1-t)*t*t*y2+t*t*t,dx=t=>3*(1-t)*(1-t)*x1+6*(1-t)*t*(x2-x1)+3*t*t*(1-x2);
    let t=p;for(let i=0;i<8;i++){const d=dx(t),e=bx(t)-p;if(Math.abs(e)<1e-6)break;if(Math.abs(d)<1e-6)break;t-=e/d;}
    if(!(t>=0&&t<=1)||Math.abs(bx(t)-p)>1e-4){let a=0,b=1;t=p;for(let i=0;i<30;i++){t=(a+b)/2;if(bx(t)<p)a=t;else b=t;}}return by(t);}
  function bounce(p){const n=7.5625,d=2.75;if(p<1/d)return n*p*p;if(p<2/d)return n*(p-=1.5/d)*p+.75;if(p<2.5/d)return n*(p-=2.25/d)*p+.9375;return n*(p-=2.625/d)*p+.984375;}
  function at(e,p){p=Math.max(0,Math.min(1,p));if(e&&e[0]==='-')return 1-at(e.slice(1),1-p);const c=parse(e);if(c)return bez(c,p);
    switch(e){case'linear':return p;case'in':return p*p*p;case'out':return 1-Math.pow(1-p,3);case'hold':return p<1?0:1;case'back':return bez(EQ.back,p);
      case'elastic':return p<=0?0:p>=1?1:Math.pow(2,-10*p)*Math.sin((p*10-.75)*2*Math.PI/3)+1;case'bounce':return bounce(p);default:return p<.5?2*p*p:1-Math.pow(-2*p+2,2)/2;}}
  function rev(e){if(!e||e==='smooth'||e==='inout'||e==='linear')return e;if(e==='in')return'out';if(e==='out')return'in';const c=parse(e);if(c)return str([1-c[2],1-c[3],1-c[0],1-c[1]]);return e[0]==='-'?e.slice(1):'-'+e;}
  const str=c=>'cb:'+c.map(v=>+(+v).toFixed(3)).join(','),ok=e=>e==null||NAMES.some(n=>n[0]===(e[0]==='-'?e.slice(1):e))||!!parse(e);
  const label=e=>{if(!e)return NAMES[0][1];if(parse(e))return'自訂曲線';const n=NAMES.find(n=>n[0]===(e[0]==='-'?e.slice(1):e));return n?n[1]+(e[0]==='-'?'（倒著）':''):e;};
  function edit(o){let c=(parse(o.e)||EQ[o.e||'smooth']||EQ.smooth).slice();const el=(t,x)=>{const d=document.createElement(t);if(x)d.textContent=x;return d;},cl=(v,a,b)=>Math.max(a,Math.min(b,v));
    const d=el('dialog');d.className='cbDlg';d.style.cssText='padding:14px;border-radius:14px;background:var(--panel,#1e2026);color:var(--tx,#eee);border:1px solid var(--line,#333);width:330px;max-width:94vw;box-sizing:border-box';
    d.append(el('h4',o.title||'速度曲線（從這個關鍵影格到下一個）'));const cv=el('canvas'),S=260,PAD=30,DP=2;cv.width=S*DP;cv.height=S*DP;cv.style.cssText=`width:${S}px;height:${S}px;display:block;margin:4px auto;touch-action:none;cursor:pointer;background:#15161a;border-radius:10px`;d.append(cv);
    const tip=el('p','橫的是時間、直的是數值。拖兩個圓點改曲線；超出方框＝衝過頭再回來。');tip.style.cssText='font-size:12px;color:var(--mut,#999);margin:4px 0';d.append(tip);
    const pre=el('div');pre.style.cssText='display:flex;flex-wrap:wrap;gap:4px;margin:6px 0';PRE.forEach(([n,v])=>{const b=el('button',n);b.onclick=()=>{c=v.slice();paint();live();};pre.append(b);});d.append(pre);
    const nums=el('div');nums.style.cssText='font:12px monospace;color:var(--mut,#999);margin:4px 0';d.append(nums);
    const ball=el('canvas');ball.width=290*DP;ball.height=24*DP;ball.style.cssText='width:290px;height:24px;display:block;margin:4px auto';d.append(ball);
    const bt=el('div');bt.style.cssText='display:flex;gap:8px;justify-content:flex-end;margin-top:8px';const yes=el('button','套用'),no=el('button','取消');yes.className='pri cbOk';bt.append(no,yes);d.append(bt);document.body.append(d);d.showModal();
    const g=cv.getContext('2d'),X=v=>PAD+v*(S-2*PAD),Y=v=>S-16-(v+.6)/2.2*(S-32),IX=px=>(px-PAD)/(S-2*PAD),IY=py=>(S-16-py)/(S-32)*2.2-.6;
    function paint(){g.setTransform(DP,0,0,DP,0,0);g.clearRect(0,0,S,S);g.strokeStyle='#ffffff18';g.lineWidth=1;for(let i=0;i<=4;i++){g.beginPath();g.moveTo(X(i/4),Y(0));g.lineTo(X(i/4),Y(1));g.moveTo(X(0),Y(i/4));g.lineTo(X(1),Y(i/4));g.stroke();}
      g.strokeStyle='#ffffff55';g.beginPath();g.moveTo(X(0),Y(0));g.lineTo(X(c[0]),Y(c[1]));g.moveTo(X(1),Y(1));g.lineTo(X(c[2]),Y(c[3]));g.stroke();
      g.strokeStyle='#ff9f43';g.lineWidth=2.5;g.beginPath();g.moveTo(X(0),Y(0));g.bezierCurveTo(X(c[0]),Y(c[1]),X(c[2]),Y(c[3]),X(1),Y(1));g.stroke();
      for(const[i,col]of[[0,'#4dabf7'],[2,'#ff6b9d']]){g.fillStyle=col;g.beginPath();g.arc(X(c[i]),Y(c[i+1]),7,0,7);g.fill();}
      nums.textContent='曲線 '+c.map(v=>(+v).toFixed(2)).join(', ');}
    let drag=-1;const pt=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)*S/r.width,(e.clientY-r.top)*S/r.height];};
    cv.onpointerdown=e=>{const[x,y]=pt(e),d0=Math.hypot(x-X(c[0]),y-Y(c[1])),d2=Math.hypot(x-X(c[2]),y-Y(c[3]));drag=d0<=d2?0:2;cv.setPointerCapture(e.pointerId);cv.onpointermove(e);};
    cv.onpointermove=e=>{if(drag<0)return;const[x,y]=pt(e);c[drag]=Math.round(cl(IX(x),0,1)*100)/100;c[drag+1]=Math.round(cl(IY(y),-.6,1.6)*100)/100;paint();live();};cv.onpointerup=cv.onpointercancel=()=>{drag=-1;};
    const live=()=>{if(o.live)o.live(str(c));};
    const t0=performance.now();let raf=0;const bg=ball.getContext('2d');(function loop(){const p=Math.min(1,((performance.now()-t0)/1200)%1.4);bg.setTransform(DP,0,0,DP,0,0);bg.clearRect(0,0,290,24);bg.fillStyle='#ffffff14';bg.fillRect(10,10,270,4);bg.fillStyle='#ff9f43';bg.beginPath();bg.arc(12+bez(c,p)*266,12,8,0,7);bg.fill();raf=requestAnimationFrame(loop);})();
    const close=k=>{cancelAnimationFrame(raf);d.close();d.remove();o.done(k?str(c):null);};d.addEventListener('keydown',e=>e.stopPropagation());yes.onclick=()=>close(true);no.onclick=()=>close(false);d.oncancel=e=>{e.preventDefault();close(false);};paint();return d;}
  window.rabyEase={NAMES,PRE,at,rev,parse,str,ok,label,edit,bez};
})();
