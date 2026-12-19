'use strict';
const $=s=>document.querySelector(s);
const el=(t,c,txt)=>{const e=document.createElement(t);if(c)e.className=c;if(txt!=null)e.textContent=txt;return e;};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('on'),2800);}

/* ---------- 調色引擎（WebGL，瀏覽器內建） ---------- */
const BANDS=[['紅','#e5484d',0],['橙','#f08c2e',30],['黃','#e6c84a',58],['綠','#46a758',120],['青','#3fc1c9',180],['藍','#3e7bfa',225],['紫','#8e5cf7',275],['洋紅','#e24fb6',320]];
const D={exp:0,con:0,hi:0,sh:0,wh:0,bl:0,temp:0,tint:0,vib:0,sat:0,clar:0,sharp:0,vig:0,grain:0,fade:0,bw:false,hs:[0,0,0,0,0,0,0,0],hl:[0,0,0,0,0,0,0,0],asp:'orig',rot:0,flip:false,str:0,zoom:1,cx:0,cy:0};
const cps=s=>({...s,hs:[...s.hs],hl:[...s.hl]});
const VS='attribute vec2 p;varying vec2 uv;void main(){uv=p*.5+.5;uv.y=1.-uv.y;gl_Position=vec4(p,0.,1.);}';
const FS=`precision highp float;varying vec2 uv;uniform sampler2D t;uniform vec2 px;uniform float exp_,con,hi,sh,wh,bl,temp,tint,vib,sat,clar,sharp,vig,grain,fade,bw,bypass;uniform float hs[8];uniform float hl[8];uniform float hc[8];
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
float rnd(vec2 s){return fract(sin(dot(s,vec2(12.9898,78.233)))*43758.5453);}
float hue(vec3 c){float mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b)),d=mx-mn;if(d<1e-4)return 0.;float h=mx==c.r?mod((c.g-c.b)/d,6.):mx==c.g?(c.b-c.r)/d+2.:(c.r-c.g)/d+4.;return h*60.;}
void main(){vec3 raw=texture2D(t,uv).rgb;if(bypass>.5){gl_FragColor=vec4(raw,1.);return;}
 vec3 c=raw;
 if(sharp!=0.||clar!=0.){vec3 n=(texture2D(t,uv+vec2(px.x,0.)).rgb+texture2D(t,uv-vec2(px.x,0.)).rgb+texture2D(t,uv+vec2(0.,px.y)).rgb+texture2D(t,uv-vec2(0.,px.y)).rgb)*.25;c+=(raw-n)*sharp*1.6;
  vec2 r=px*9.;vec3 w=(texture2D(t,uv+r).rgb+texture2D(t,uv-r).rgb+texture2D(t,uv+vec2(r.x,-r.y)).rgb+texture2D(t,uv+vec2(-r.x,r.y)).rgb+texture2D(t,uv+vec2(r.x*1.4,0.)).rgb+texture2D(t,uv-vec2(r.x*1.4,0.)).rgb+texture2D(t,uv+vec2(0.,r.y*1.4)).rgb+texture2D(t,uv-vec2(0.,r.y*1.4)).rgb)*.125;float m=lum(raw);c+=(raw-w)*clar*.9*(1.-abs(m-.5)*1.4);}
 c.r*=1.+temp*.22;c.b*=1.-temp*.22;c.g*=1.-tint*.16;c.rb*=1.+tint*.06;
 c*=pow(2.,exp_);
 float l=lum(c);float l2=l+sh*.32*(1.-smoothstep(0.,.55,l))*(l+.12)+hi*.34*smoothstep(.45,1.,l)*(l)+wh*.22*smoothstep(.6,1.,l)+bl*.2*(1.-smoothstep(0.,.35,l));
 c*=max(l2,0.)/max(l,1e-4);
 c=(c-.5)*(1.+con*.8)+.5;
 c=c*(1.-fade*.22)+fade*.11;
 l=lum(c);float mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b)),s=mx-mn;
 float h=hue(max(c,0.)),ks=0.,kl=0.;for(int i=0;i<8;i++){float d=abs(h-hc[i]);d=min(d,360.-d);float w=max(0.,1.-d/40.);ks+=w*hs[i];kl+=w*hl[i];}
 c=mix(vec3(l),c,max(0.,1.+ks));c+=kl*.35*smoothstep(.04,.3,s);
 l=lum(c);c=mix(vec3(l),c,1.+vib*(1.-clamp(s*1.6,0.,1.)));l=lum(c);c=mix(vec3(l),c,1.+sat);
 if(bw>.5)c=vec3(lum(c));
 float d=distance(uv,vec2(.5))*1.414;c*=1.-vig*smoothstep(.35,1.,d)*.85;
 c+=(rnd(uv*1000.+fade)-.5)*grain*.16;
 gl_FragColor=vec4(clamp(c,0.,1.),1.);}`;
function makeGL(canvas){const gl=canvas.getContext('webgl',{preserveDrawingBuffer:true,premultipliedAlpha:false});if(!gl)return null;
  const sh=(ty,src)=>{const s=gl.createShader(ty);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s;};
  const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(pr));gl.useProgram(pr);
  const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);const loc=gl.getAttribLocation(pr,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
  const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);for(const[k,v]of[[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v);
  const U=n=>gl.getUniformLocation(pr,n);gl.uniform1fv(U('hc'),BANDS.map(b=>b[2]));
  return{max:gl.getParameter(gl.MAX_TEXTURE_SIZE),
    upload(src){canvas.width=src.width;canvas.height=src.height;gl.viewport(0,0,src.width,src.height);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);gl.uniform2f(U('px'),1/src.width,1/src.height);},
    draw(s,bypass){const f=(n,v)=>gl.uniform1f(U(n),v);f('exp_',s.exp/100);for(const k of['con','hi','sh','wh','bl','temp','tint','vib','sat','clar','sharp','vig','grain','fade'])f(k,s[k]/100);f('bw',s.bw?1:0);f('bypass',bypass?1:0);gl.uniform1fv(U('hs'),s.hs.map(v=>v/100));gl.uniform1fv(U('hl'),s.hl.map(v=>v/100));gl.drawArrays(gl.TRIANGLE_STRIP,0,4);},
    pixels(){const w=canvas.width,h=canvas.height,b=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,b);return b;}};}
const ASPECTS={orig:0,'1:1':1,'4:5':.8,'5:4':1.25,'9:16':9/16,'16:9':16/9,'3:2':1.5,'2:3':2/3};
function geom(ph,s,maxSide){const q=((s.rot%360)+360)%360,sw=q%180!==0,W0=sw?ph.h:ph.w,H0=sw?ph.w:ph.h,ar=ASPECTS[s.asp]||W0/H0;
  let cw=W0,ch=W0/ar;if(ch>H0){ch=H0;cw=H0*ar;}const z=clamp(s.zoom||1,1,4);cw/=z;ch/=z;const ox=(s.cx||0)*(W0-cw)/2,oy=(s.cy||0)*(H0-ch)/2;
  const k=Math.min(1,maxSide/Math.max(cw,ch)),c=document.createElement('canvas');c.width=Math.max(2,Math.round(cw*k));c.height=Math.max(2,Math.round(ch*k));const x=c.getContext('2d');
  const a=(s.str||0)*Math.PI/180,fill=Math.cos(Math.abs(a))+Math.sin(Math.abs(a))*Math.max(W0/H0,H0/W0);
  x.translate(c.width/2,c.height/2);x.scale(k,k);x.translate(-ox,-oy);x.rotate(a);x.scale(fill,fill);x.rotate(q*Math.PI/180);if(s.flip)x.scale(-1,1);x.imageSmoothingQuality='high';x.drawImage(ph.bm,-ph.w/2,-ph.h/2);return c;}

/* ---------- 狀態 ---------- */
const L={photos:[],cur:null,before:false,noWelcome:false,clip:null,band:0};
let uid=1,hist=[],hi=-1,G=null,GX=null,geoKey='';
const cur=()=>L.photos.find(p=>p.id===L.cur)||null;
function commit(){hist=hist.slice(0,hi+1);hist.push({cur:L.cur,ids:L.photos.map(p=>p.id),s:L.photos.map(p=>cps(p.s))});if(hist.length>80)hist.shift();hi=hist.length-1;}
function restore(i){const h=hist[i];if(!h)return;hi=i;h.ids.forEach((id,k)=>{const p=L.photos.find(x=>x.id===id);if(p)p.s=cps(h.s[k]);});if(L.photos.some(p=>p.id===h.cur))L.cur=h.cur;render();syncUI();buildStrip();}
const undo=()=>{if(hi>0)restore(hi-1);},redo=()=>{if(hi<hist.length-1)restore(hi+1);};
function render(){const p=cur();$('#welcome').style.display=(!L.photos.length&&!L.noWelcome)?'grid':'none';$('#view').style.display=p?'':'none';if(!p||!G)return;
  const s=p.s,key=[p.id,s.asp,s.rot,s.flip,s.str,s.zoom,s.cx,s.cy].join();if(key!==geoKey){G.upload(geom(p,s,1800));geoKey=key;}
  G.draw(s,L.before);$('#badge').style.display=L.before?'':'none';clearTimeout(render.t);render.t=setTimeout(histogram,120);}
function histogram(){if(!G||!cur())return;const b=G.pixels(),h=new Uint32Array(256),step=Math.max(4,Math.floor(b.length/4/60000)*4);for(let i=0;i<b.length;i+=step)h[Math.round(b[i]*.2126+b[i+1]*.7152+b[i+2]*.0722)]++;
  const c=$('#hist'),x=c.getContext('2d'),mx=Math.max(...h.slice(2,254))||1;x.clearRect(0,0,c.width,c.height);x.fillStyle='#9a9ca6';for(let i=0;i<256;i++){const v=Math.min(1,h[i]/mx)*c.height;x.fillRect(i*c.width/256,c.height-v,c.width/256+.5,v);}}

/* ---------- 匯入、匯出 ---------- */
async function addFiles(files){let n=0;for(const f of files){if(!(f.type.startsWith('image/')||/\.(jpe?g|png|webp|avif|bmp)$/i.test(f.name)))continue;try{let bm;try{bm=await createImageBitmap(f,{imageOrientation:'from-image'});}catch(e){bm=await createImageBitmap(f);}
      const cap=Math.min(4096,(G&&G.max)||4096);if(Math.max(bm.width,bm.height)>cap){const k=cap/Math.max(bm.width,bm.height);bm=await createImageBitmap(bm,{resizeWidth:Math.round(bm.width*k),resizeHeight:Math.round(bm.height*k),resizeQuality:'high'});}
      const t=document.createElement('canvas'),k=160/Math.max(bm.width,bm.height);t.width=bm.width*k;t.height=bm.height*k;t.getContext('2d').drawImage(bm,0,0,t.width,t.height);
      const p={id:uid++,file:f,name:f.name.replace(/\.[^.]+$/,''),bm,w:bm.width,h:bm.height,thumb:t.toDataURL('image/jpeg',.7),s:cps(D)};L.photos.push(p);if(!L.cur||n===0)L.cur=p.id;n++;}catch(e){toast('無法讀取：'+f.name+'（HEIC 和相機 RAW 檔目前不支援，請先轉成 JPG）');}}
  if(n){L.noWelcome=true;commit();buildStrip();syncUI();render();toast(`已加入 ${n} 張照片`);}}
function download(blob,name){const a=el('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),8000);}
async function renderBlob(p){if(!GX)GX=makeGL(document.createElement('canvas'));const side=+$('#expSide').value||99999,src=geom(p,p.s,Math.min(side,GX.max));GX.upload(src);GX.draw(p.s,false);
  const out=document.createElement('canvas');out.width=src.width;out.height=src.height;const b=GX.pixels(),x=out.getContext('2d'),id=x.createImageData(src.width,src.height),rw=src.width*4;for(let y=0;y<src.height;y++)id.data.set(b.subarray((src.height-1-y)*rw,(src.height-y)*rw),y*rw);x.putImageData(id,0,0);
  const fmt=$('#expFmt').value,blob=await new Promise(r=>out.toBlob(r,fmt,.93));return{blob,name:p.name+'-調色.'+(fmt==='image/png'?'png':'jpg')};}
async function exportOne(p){const r=await renderBlob(p);download(r.blob,r.name);}
async function exportAll(all){const list=all?L.photos:[cur()].filter(Boolean);if(!list.length)return toast('還沒有加入照片');try{for(const p of list){await exportOne(p);if(list.length>1)await new Promise(r=>setTimeout(r,350));}toast(list.length>1?`已匯出 ${list.length} 張（瀏覽器若詢問，請允許下載多個檔案）`:'已匯出');}catch(e){toast('匯出失敗：'+e.message);}}

/* ---------- 預設集與指令 ---------- */
const PRESETS=[['原圖',{}],['鮮豔',{vib:45,sat:10,con:15,clar:15}],['日系清新',{exp:35,con:-20,hi:-25,sh:35,temp:-8,tint:4,sat:-12,fade:35}],['電影青橘',{con:22,hi:-20,sh:15,temp:10,vib:20,vig:22,hs:[0,35,0,-25,30,25,0,0],hl:[0,10,0,-10,-10,-15,0,0]}],['復古底片',{con:-10,fade:55,temp:18,sat:-18,grain:45,vig:20}],['黑白高對比',{bw:true,con:45,clar:30,bl:-20,wh:15,grain:18}],['暖陽',{temp:32,exp:12,vib:20,hi:-12,sh:12}],['冷調',{temp:-30,con:12,sat:-8,clar:12}],['美食',{exp:12,con:18,vib:40,temp:8,clar:22,sharp:25,hs:[15,25,15,0,0,0,0,0]}],['人像柔和',{exp:15,con:-8,hi:-18,sh:18,clar:-25,vib:12,temp:5,hl:[5,12,0,0,0,0,0,0]}],['夜景',{exp:25,hi:-45,sh:45,clar:20,vib:25,temp:-6,sharp:20}],['霧面',{fade:60,con:-18,sat:-22,sh:20}]];
const CMDS={};function reg(id,label,params,run){CMDS[id]={id,label,params,run};}
const NUM={exp:[-300,300],con:[-100,100],hi:[-100,100],sh:[-100,100],wh:[-100,100],bl:[-100,100],temp:[-100,100],tint:[-100,100],vib:[-100,100],sat:[-100,100],clar:[-100,100],sharp:[0,100],vig:[-100,100],grain:[0,100],fade:[0,100]};
function need(){const p=cur();if(!p)throw new Error('請先加入照片');return p;}
reg('develop.set','調整目前這張照片（沒寫到的項目不變）','exp（曝光 -300 到 300，100＝一級）, con（對比）, hi（亮部）, sh（陰影）, wh（白色）, bl（黑色）, temp（色溫，正值偏暖）, tint（色調，正值偏洋紅）, vib（鮮豔度）, sat（飽和度）, clar（清晰度）, sharp（銳利 0-100）, vig（暗角，正值變暗）, grain（顆粒 0-100）, fade（褪色 0-100）, bw（黑白 true/false）；以上除曝光外都是 -100 到 100',a=>{const s=need().s;for(const k in NUM)if(a[k]!=null&&isFinite(+a[k]))s[k]=clamp(Math.round(+a[k]),NUM[k][0],NUM[k][1]);if(a.bw!=null)s.bw=!!a.bw;});
reg('develop.color','調整單一顏色的飽和度和明亮度','color（紅、橙、黃、綠、青、藍、紫、洋紅）, sat（-100 到 100）, lum（-100 到 100）',a=>{const i=BANDS.findIndex(b=>b[0]===a.color);if(i<0)throw new Error('沒有這個顏色');const s=need().s;if(a.sat!=null)s.hs[i]=clamp(Math.round(+a.sat),-100,100);if(a.lum!=null)s.hl[i]=clamp(Math.round(+a.lum),-100,100);});
reg('develop.preset','套用預設集','name（'+PRESETS.map(p=>p[0]).join('、')+'）',a=>{const pr=PRESETS.find(p=>p[0]===a.name);if(!pr)throw new Error('沒有這個預設集');const p=need(),g={asp:p.s.asp,rot:p.s.rot,flip:p.s.flip,str:p.s.str,zoom:p.s.zoom,cx:p.s.cx,cy:p.s.cy};p.s=Object.assign(cps(D),g,pr[1]);p.s.hs=[...(pr[1].hs||D.hs)];p.s.hl=[...(pr[1].hl||D.hl)];});
function autoEnhance(p){if(!G)throw new Error('這個瀏覽器不支援調色');const keep=p.s;p.s=Object.assign(cps(D),{asp:keep.asp,rot:keep.rot,flip:keep.flip,str:keep.str,zoom:keep.zoom,cx:keep.cx,cy:keep.cy});geoKey='';render();G.draw(p.s,false);
  const b=G.pixels(),h=new Uint32Array(256),step=Math.max(4,Math.floor(b.length/4/80000)*4);let n=0,sr=0,sg=0,sb=0;for(let i=0;i<b.length;i+=step){const l=Math.round(b[i]*.2126+b[i+1]*.7152+b[i+2]*.0722);h[l]++;n++;if(l>40&&l<215){sr+=b[i];sg+=b[i+1];sb+=b[i+2];}}
  const pct=q=>{let a=0;for(let i=0;i<256;i++){a+=h[i];if(a>=n*q)return i/255;}return 1;},lo=pct(.02),mid=pct(.5),hi=pct(.98),s=p.s,r=v=>Math.round(v);
  s.exp=r(clamp(Math.log2(.46/Math.max(.04,mid))*55,-90,110));s.wh=r(clamp((.95-hi)*130,-25,45));s.bl=r(clamp((.04-lo)*160,-45,25));s.con=r(clamp((.82-(hi-lo))*70,0,30));s.sh=mid<.36?r(clamp((.36-mid)*150,0,35)):0;s.hi=hi>.97?-15:0;s.vib=8;s.clar=8;
  if(sg>0){const rb=(sb-sr)/(sr+sb+1),gm=(sg-(sr+sb)/2)/(sg+1);s.temp=r(clamp(rb*300,-30,30));s.tint=r(clamp(gm*200,-15,15));}}
reg('develop.auto','一鍵自動調整目前這張的亮度、對比和顏色（會蓋掉原本的調色，構圖不變）','無',()=>{autoEnhance(need());});
reg('develop.reset','把目前這張的調色全部還原','無',()=>{const p=need();p.s=cps(D);});
reg('crop.set','裁切與轉正','aspect（orig、1:1、4:5、5:4、9:16、16:9、3:2、2:3）, rotate（順時針轉幾度，90 的倍數）, straighten（拉正 -15 到 15 度）, flip（左右翻轉 true/false）, zoom（1 到 4）',a=>{const s=need().s;if(a.aspect in ASPECTS)s.asp=a.aspect;if(a.rotate!=null)s.rot=((s.rot+Math.round(+a.rotate/90)*90)%360+360)%360;if(a.straighten!=null)s.str=clamp(+a.straighten||0,-15,15);if(a.flip!=null)s.flip=!!a.flip;if(a.zoom!=null)s.zoom=clamp(+a.zoom||1,1,4);});
reg('sync.all','把目前這張的調色套用到所有照片（不含裁切）','無',()=>{const p=need();L.photos.forEach(q=>{if(q!==p){const g={asp:q.s.asp,rot:q.s.rot,flip:q.s.flip,str:q.s.str,zoom:q.s.zoom,cx:q.s.cx,cy:q.s.cy};q.s=Object.assign(cps(p.s),g);}});});
function runCmd(id,args){const c=CMDS[id];if(!c)throw new Error('沒有這個指令：'+id);c.run(args&&typeof args==='object'?args:{});}
function runBatch(list){let ok=0;const fail=[];for(const it of(Array.isArray(list)?list:[]).slice(0,30)){try{runCmd(it.cmd,it.args);ok++;}catch(e){fail.push((it&&it.cmd)+'：'+e.message);}}if(ok){commit();render();syncUI();}return{ok,fail};}
function act(id,args){try{runCmd(id,args);commit();render();syncUI();}catch(e){toast(e.message);}}
function summary(){const p=cur();return{photoCount:L.photos.length,current:p?{name:p.name,width:p.w,height:p.h,settings:p.s}:null};}
async function aiCommand(text){const cat=Object.values(CMDS).map(c=>`${c.id}：${c.label}。參數：${c.params}`).join('\n');
  const out=await callLLM('你是專業修圖師，在操作一個照片調色軟體。依使用者想要的感覺，輸出要執行的指令清單，只輸出 JSON 陣列，不要其他文字，格式：[{"cmd":"指令id","args":{...}}]。只能用下面列出的指令。你看不到照片本身，只能依文字描述和目前的設定判斷，所以數值要保守、自然，單一項目通常不超過 ±40。想要某種整體風格時，用一個 develop.set 把相關項目一起設定。做不到的事（例如去背、換天空、修掉路人）就不要輸出指令。\n可用指令：\n'+cat,'目前狀態：\n'+JSON.stringify(summary())+'\n\n使用者想要：'+text,2000);
  const a=out.indexOf('['),b=out.lastIndexOf(']');if(a<0||b<=a)throw new Error('AI 沒有給出可以執行的動作');let list;try{list=JSON.parse(out.slice(a,b+1));}catch(e){throw new Error('AI 回傳的格式有誤，請再試一次');}
  const r=runBatch(list);if(!r.ok&&!r.fail.length)throw new Error('這件事調色工具做不到');toast(`AI 調好了（${r.ok} 個動作）。按住「看原圖」可以比較，不滿意按復原`);}

/* ---------- 畫面 ---------- */
const SL=[['光線',[['exp','曝光',-300,300],['con','對比',-100,100],['hi','亮部',-100,100],['sh','陰影',-100,100],['wh','白色',-100,100],['bl','黑色',-100,100]]],['色彩',[['temp','色溫',-100,100],['tint','色調',-100,100],['vib','鮮豔度',-100,100],['sat','飽和度',-100,100]]],['質感',[['clar','清晰度',-100,100],['sharp','銳利',0,100],['fade','褪色',0,100],['grain','顆粒',0,100],['vig','暗角',-100,100]]]];
const ctl={};
function slider(label,min,max,get,set){const r=el('div','srow'),i=el('input'),v=el('span','val');i.type='range';i.min=min;i.max=max;r.append(el('label','',label),i,v);
  i.oninput=()=>{if(!cur())return;set(+i.value);v.textContent=i.value;render();};i.onchange=()=>commit();i.ondblclick=()=>{if(!cur())return;set(0);commit();render();syncUI();};return{r,sync(){const p=cur();i.disabled=!p;const x=p?get():0;i.value=x;v.textContent=x;}};}
function syncUI(){Object.values(ctl).forEach(c=>c.sync());const p=cur();$('#bw').checked=!!(p&&p.s.bw);$('#asp').value=p?p.s.asp:'orig';document.querySelectorAll('#bands button').forEach((b,i)=>b.classList.toggle('on',i===L.band));$('#info').textContent=p?`${p.name}　${p.w}×${p.h}`:'';}
function buildStrip(){const s=$('#strip');s.textContent='';L.photos.forEach(p=>{const d=el('div','th'+(p.id===L.cur?' on':''));const im=el('img');im.src=p.thumb;im.draggable=false;const x=el('button','x','✕');x.title='移除這張';x.onclick=e=>{e.stopPropagation();L.photos=L.photos.filter(q=>q!==p);if(L.cur===p.id)L.cur=L.photos[0]?L.photos[0].id:null;if(!L.photos.length)L.noWelcome=false;geoKey='';buildStrip();syncUI();render();};
    d.append(im,x);d.title=p.name;d.onclick=()=>{L.cur=p.id;buildStrip();syncUI();render();};s.append(d);});$('#count').textContent=L.photos.length?L.photos.length+' 張':'';}
(function init(){
  try{G=makeGL($('#view'));}catch(e){G=null;}if(!G)toast('這個瀏覽器沒有開啟 WebGL，無法調色。請用 Chrome 或 Edge');
  const P=$('#panel');const pg=el('div','pgrid');PRESETS.forEach(([n])=>{const b=el('button','',n);b.onclick=()=>act('develop.preset',{name:n});pg.append(b);});P.append(el('h4','','一鍵風格'),pg);
  SL.forEach(([title,list])=>{P.append(el('h4','',title));list.forEach(([k,label,mn,mx])=>{ctl[k]=slider(label,mn,mx,()=>cur().s[k],v=>cur().s[k]=v);P.append(ctl[k].r);});
    if(title==='色彩'){const r=el('div','srow');const lb=el('label','chk');const c=el('input');c.type='checkbox';c.id='bw';c.onchange=()=>{if(cur()){cur().s.bw=c.checked;commit();render();}};lb.append(c,' 黑白');r.append(el('label','',''),lb);P.append(r);}});
  P.append(el('h4','','單一顏色'));const bd=el('div','bands');bd.id='bands';BANDS.forEach(([n,c],i)=>{const b=el('button');b.title=n;b.style.background=c;b.onclick=()=>{L.band=i;syncUI();};bd.append(b);});P.append(bd);
  ctl._hs=slider('飽和度',-100,100,()=>cur().s.hs[L.band],v=>cur().s.hs[L.band]=v);ctl._hl=slider('明亮度',-100,100,()=>cur().s.hl[L.band],v=>cur().s.hl[L.band]=v);P.append(ctl._hs.r,ctl._hl.r);
  P.append(el('h4','','裁切與轉正'));const cr=el('div','srow');const as=el('select');as.id='asp';[['orig','原始比例'],['1:1','1:1 正方'],['4:5','4:5 IG 直式'],['9:16','9:16 限動'],['16:9','16:9 橫式'],['3:2','3:2'],['2:3','2:3'],['5:4','5:4']].forEach(([v,t])=>as.append(new Option(t,v)));as.onchange=()=>act('crop.set',{aspect:as.value});
  cr.append(el('label','','比例'),as,Object.assign(el('button','','轉 90°'),{onclick:()=>act('crop.set',{rotate:90})}),Object.assign(el('button','','翻轉'),{onclick:()=>cur()&&act('crop.set',{flip:!cur().s.flip})}));P.append(cr);
  ctl.str=slider('拉正',-15,15,()=>cur().s.str,v=>cur().s.str=v);ctl.zoom=slider('放大',100,400,()=>Math.round(cur().s.zoom*100),v=>cur().s.zoom=v/100);ctl.cx=slider('左右',-100,100,()=>Math.round(cur().s.cx*100),v=>cur().s.cx=v/100);ctl.cy=slider('上下',-100,100,()=>Math.round(cur().s.cy*100),v=>cur().s.cy=v/100);P.append(ctl.str.r,ctl.zoom.r,ctl.cx.r,ctl.cy.r);
  P.append(el('h4','','匯出設定'));const er=el('div','srow');er.innerHTML='<label>大小</label><select id="expSide"><option value="99999">原尺寸</option><option value="2048">長邊 2048</option><option value="1350">長邊 1350</option><option value="1080">長邊 1080</option></select><select id="expFmt"><option value="image/jpeg">JPG</option><option value="image/png">PNG</option></select>';P.append(er);
  document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
  const pick=()=>$('#fIn').click();$('#bAdd').onclick=pick;$('#wOpen').onclick=pick;$('#fIn').onchange=e=>{addFiles([...e.target.files]);e.target.value='';};
  $('#bExport').onclick=()=>exportAll(false);$('#bExportAll').onclick=()=>exportAll(true);$('#bUndo').onclick=undo;$('#bRedo').onclick=redo;$('#bReset').onclick=()=>act('develop.reset',{});$('#bAutoFix').onclick=()=>act('develop.auto',{});$('#bSync').onclick=()=>{if(L.photos.length<2)return toast('要有 2 張以上才需要套用到全部');act('sync.all',{});toast('已把這張的調色套用到全部照片');};
  $('#bCopy').onclick=()=>{const p=cur();if(p){L.clip=cps(p.s);toast('已複製這張的調色');}};$('#bPaste').onclick=()=>{const p=cur();if(!p||!L.clip)return toast('先在另一張按「複製調色」');const g={asp:p.s.asp,rot:p.s.rot,flip:p.s.flip,str:p.s.str,zoom:p.s.zoom,cx:p.s.cx,cy:p.s.cy};p.s=Object.assign(cps(L.clip),g);commit();render();syncUI();};
  const bf=$('#bBefore'),on=v=>{L.before=v;render();};bf.onpointerdown=()=>on(true);bf.onpointerup=()=>on(false);bf.onpointerleave=()=>L.before&&on(false);
  $('#bAI').onclick=openAI;$('#aiOk').onclick=saveAI;const go=()=>{const v=$('#aiCmd').value.trim();if(!v)return toast('先打你想要的感覺');if(!cur())return toast('請先加入照片');aiRun($('#aiCmdGo'),async()=>{await aiCommand(v);$('#aiCmd').value='';});};$('#aiCmdGo').onclick=go;$('#aiCmd').addEventListener('keydown',e=>{if(e.key==='Enter')go();});
  addEventListener('dragover',e=>{if([...e.dataTransfer.types].includes('Files'))e.preventDefault();});addEventListener('drop',e=>{if(e.dataTransfer.files.length){e.preventDefault();addFiles([...e.dataTransfer.files]);}});
  addEventListener('paste',e=>{const fs=[...e.clipboardData.files].filter(f=>f.type.startsWith('image/'));if(fs.length){e.preventDefault();addFiles(fs);}});
  addEventListener('keydown',e=>{const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox')return;if(document.querySelector('dialog[open]'))return;const k=rabyKey(e),mod=e.ctrlKey||e.metaKey;
    if((!mod&&k==='a'||mod&&k==='u')&&!e.repeat){e.preventDefault();const b=$('#bAutoFix');if(b&&cur())b.click();}else if(mod&&k==='z'){e.preventDefault();e.shiftKey?redo():undo();}else if(mod&&k==='y'){e.preventDefault();redo();}else if(k==='\\'&&!e.repeat){L.before=true;render();}
    else if(e.key==='ArrowRight'||e.key==='ArrowLeft'){if(ae.type==='range')return;const i=L.photos.findIndex(p=>p.id===L.cur),j=clamp(i+(e.key==='ArrowRight'?1:-1),0,L.photos.length-1);if(L.photos[j]){L.cur=L.photos[j].id;buildStrip();syncUI();render();}}});
  addEventListener('keyup',e=>{if(rabyKey(e)==='\\'){L.before=false;render();}});
  window.RABY_BTNKEYS=[['#bAdd','Ctrl+Shift+I','ctrl+shift+i'],['#bAdd','Ctrl+O','ctrl+o'],['#bExport','Ctrl+Shift+E','ctrl+shift+e'],['#bExportAll','Ctrl+Alt+E','ctrl+alt+e'],['#bUndo','Ctrl+Z'],['#bRedo','Ctrl+Shift+Z'],['#bAutoFix','Ctrl+U'],['#bBefore','\\'],['#bReset','Ctrl+Shift+R','ctrl+shift+r'],['#bReset','Shift+R','shift+r'],['#bCopy','Ctrl+Shift+C','ctrl+shift+c'],['#bPaste','Ctrl+Shift+V','ctrl+shift+v'],['#bSync','Ctrl+Shift+S','ctrl+shift+s'],['#aiCmdGo','/']];
  window.RABY_KEYS=[['Ctrl+Shift+I','匯入照片（Ctrl+O 也可以）'],['Ctrl+Shift+E','匯出這張'],['Ctrl+Alt+E','匯出全部（我們自己定的）'],['Ctrl+Shift+C／Ctrl+Shift+V','複製調色／貼上調色（跟 Lightroom 一樣）'],['Ctrl+Shift+S','同步：把調色套用到全部照片'],['Ctrl+Shift+R','還原這張（Shift+R 也可以，因為瀏覽器會把 Ctrl+Shift+R 當重新整理）'],['Ctrl+U','自動調整（一鍵變好看，A 也可以）'],['\\','按住看修改前，放開回來'],['← →','上一張／下一張'],['Ctrl+Z／Ctrl+Shift+Z','復原／重做'],['/','跳到「叫 AI 調」輸入框（我們獨有）']];
  commit();buildStrip();syncUI();render();
})();
window.RABY_EXPORT=async()=>{const p=cur();if(!p){toast('還沒有加入照片');return null;}return renderBlob(p);};
window.RABY_IMPORT=f=>addFiles([f]);
window.raby={run:act,batch:runBatch,commands:CMDS,summary};
window.__lr={L,addFiles,render,geom,exportOne};

/* ---------- 自動存檔（存在這台電腦的瀏覽器裡） ---------- */
const auto=rabyAuto('lr',{save:()=>!L.photos.length?null:{data:{cur:L.photos.findIndex(p=>p.id===L.cur),s:L.photos.map(p=>cps(p.s))},files:L.photos.map(p=>p.file)},
  load:async s=>{const n0=L.photos.length;await addFiles(s.files);const added=L.photos.slice(n0);if(added.length===s.data.s.length)added.forEach((p,i)=>{p.s=Object.assign(cps(D),s.data.s[i]);});if(added[s.data.cur])L.cur=added[s.data.cur].id;geoKey='';commit();render();syncUI();buildStrip();}});
{const _c=commit;commit=function(){_c();auto.touch();};}
window.__lr.auto=auto;
