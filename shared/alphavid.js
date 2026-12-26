/* 帶透明背景的影片（自己寫的封裝，零套件）：
   rabyAlpha.mov({w,h,fps,n,frame(i)→畫布,audio:AudioBuffer|null,onP})  ＝ QuickTime MOV，每格一張 PNG（完全不失真、帶透明），聲音 16 位元 PCM。給剪輯軟體用。
   給 enc（{tag,name,depth,ahead,snap(畫布),run(圖)}）就改存別的編碼：ProRes 在 prores.js。
   rabyAlpha.webm({…同上,bit})  ＝ WebM VP9＋透明（顏色一條、透明度另一條放在 BlockAdditions），聲音 Opus。給網頁、本套剪輯用，檔案小很多。 */
(function(){
  const enc=new TextEncoder(),cat=L=>{let n=0;for(const a of L)n+=a.length;const o=new Uint8Array(n);let p=0;for(const a of L){o.set(a,p);p+=a.length;}return o;};
  const u=(v,n)=>{const o=new Uint8Array(n);for(let i=n-1;i>=0;i--){o[i]=v%256;v=Math.floor(v/256);}return o;},s4=s=>enc.encode(s),
    box=(t,...a)=>{const b=cat(a);return cat([u(b.length+8,4),s4(t),b]);},z=n=>new Uint8Array(n);
  const png=c=>new Promise((r,j)=>c.toBlob(b=>b?r(b):j(new Error('這一格存不下來（畫面太大或記憶體不夠）')),'image/png'));
  const pcm=ab=>{const n=ab.length,L=ab.getChannelData(0),Rr=ab.numberOfChannels>1?ab.getChannelData(1):L,o=new Int16Array(n*2);for(let i=0;i<n;i++){o[i*2]=Math.max(-1,Math.min(1,L[i]))*32767;o[i*2+1]=Math.max(-1,Math.min(1,Rr[i]))*32767;}return o;};
  async function mov(o){const {w,h,fps,n}=o,E=o.enc,Q=[],parts=[],V=[],A=[];let pos=0,nx=0;const head=box('ftyp',s4('qt  '),u(0x20050300,4),s4('qt  '));const base=head.length+16;
    const P=o.audio?pcm(o.audio):null,sr=o.audio?o.audio.sampleRate:48000,aN=P?Math.min(P.length/2,Math.round(n/fps*sr)):0;let ai=0;
    const addA=to=>{to=Math.min(aN,to);if(to<=ai)return;const b=new Uint8Array(P.buffer,ai*4,(to-ai)*4);A.push([base+pos,to-ai]);parts.push(b);pos+=b.length;ai=to;};
    for(let i=0;i<n;i++){if(P&&i%Math.round(fps/2)===0)addA(Math.round((i+fps/2)/fps*sr));if(o.cancelled&&o.cancelled())throw new Error('cancel');let b;if(E){while(nx<n&&Q.length<E.ahead)Q.push(E.run(await E.snap(await o.frame(nx++))));b=new Blob([await Q.shift()]);}else b=await png(await o.frame(i));V.push([base+pos,b.size]);parts.push(b);pos+=b.size;o.onP&&o.onP((i+1)/n);}
    if(P)addA(aN);
    const mat=cat([u(0x10000,4),z(12),u(0x10000,4),z(12),u(0x40000000,4)]),nt=fps%1&&Math.abs(fps*1.001-Math.round(fps*1.001))<.002,ts=nt?Math.round(fps*1.001)*1000:fps%1?Math.round(fps*1000):fps*100,fd=nt?1001:fps%1?1000:100,dur=n*fd,big=base+pos>0xFFFFFFF0;
    const off=L=>big?box('co64',z(4),u(L.length,4),...L.map(x=>u(x[0],8))):box('stco',z(4),u(L.length,4),...L.map(x=>u(x[0],4)));
    const hd=(t,sub,nm)=>box('hdlr',z(4),s4(t),s4(sub),z(12),new Uint8Array([nm.length]),s4(nm));
    const dinf=box('dinf',box('dref',z(4),u(1,4),box('url ',u(1,4))));
    const trak=(id,vol,W,H,tsc,d,sub,nm,mh,stbl)=>box('trak',box('tkhd',u(15,4),z(8),u(id,4),z(4),u(Math.round(dur),4),z(8),z(4),u(vol,2),z(2),mat,u(W*65536,4),u(H*65536,4)),
      box('mdia',box('mdhd',z(12),u(tsc,4),u(d,4),z(4)),hd('mhlr',sub,nm),box('minf',mh,hd('dhlr','url ','DataHandler'),dinf,stbl)));
    const cn=s4(E?E.name:'PNG'),name=new Uint8Array(32);name[0]=cn.length;name.set(cn,1);
    const vst=box('stbl',box('stsd',z(4),u(1,4),box(E?E.tag:'png ',z(6),u(1,2),z(4),s4('raby'),u(512,4),u(512,4),u(w,2),u(h,2),u(0x480000,4),u(0x480000,4),z(4),u(1,2),name,u(E?E.depth:32,2),u(0xFFFF,2),...(E?[box('colr',s4('nclc'),u(1,2),u(1,2),u(1,2)),box('fiel',u(1,1),z(1))]:[]))),
      box('stts',z(4),u(1,4),u(n,4),u(fd,4)),box('stsc',z(4),u(1,4),u(1,4),u(1,4),u(1,4)),box('stsz',z(8),u(n,4),...V.map(x=>u(x[1],4))),off(V));
    const tr=[trak(1,0,w,h,ts,dur,'vide','VideoHandler',box('vmhd',u(1,4),u(0x40,2),u(0x8000,2),u(0x8000,2),u(0x8000,2)),vst)];
    if(aN){const sc=[];A.forEach((a,i)=>{if(!i||A[i-1][1]!==a[1])sc.push(u(i+1,4),u(a[1],4),u(1,4));});
      tr.push(trak(2,256,0,0,sr,aN,'soun','SoundHandler',box('smhd',z(8)),box('stbl',box('stsd',z(4),u(1,4),box('sowt',z(6),u(1,2),z(8),u(2,2),u(16,2),z(4),u(sr*65536,4))),
        box('stts',z(4),u(1,4),u(aN,4),u(1,4)),box('stsc',z(4),u(sc.length/3,4),...sc),box('stsz',z(4),u(4,4),u(aN,4)),off(A))));}
    const moov=box('moov',box('mvhd',z(12),u(ts,4),u(dur,4),u(0x10000,4),u(256,2),z(10),mat,z(24),u(3,4)),...tr);
    return new Blob([head,cat([u(1,4),s4('mdat'),u(pos+16,8)]),...parts,moov],{type:'video/quicktime'});}
  /* ---- WebM ---- */
  const vint=n=>{let k=1;while(n>=Math.pow(2,7*k)-1)k++;const o=u(n,k);o[0]|=1<<(8-k);return o;},el=(id,...a)=>{const b=cat(a);return cat([id,vint(b.length),b]);},H=s=>new Uint8Array(s.match(/../g).map(x=>parseInt(x,16)));
  const uv=v=>{let k=1;while(v>=Math.pow(256,k))k++;return u(v,k);},f8=v=>{const b=new Uint8Array(8);new DataView(b.buffer).setFloat64(0,v);return b;};
  /* 全透明的地方填旁邊的顏色（邊緣才不會有黑邊），再拆成顏色和透明度兩張 */
  function split(cv,S){const{w,h}=S;if(!S.c){S.c=document.createElement('canvas');S.c.width=w;S.c.height=h;S.x=S.c.getContext('2d',{willReadFrequently:true});S.m=document.createElement('canvas');S.mx=S.m.getContext('2d');}
    const x=S.x;x.globalCompositeOperation='source-over';x.clearRect(0,0,w,h);x.drawImage(cv,0,0,w,h);const d=x.getImageData(0,0,w,h).data,W2=(w+1)>>1,H2=(h+1)>>1,Y=new Uint8Array(w*h+2*W2*H2).fill(128);let part=false;for(let i=0,p=3;i<w*h;i++,p+=4){Y[i]=d[p];if(d[p]<255)part=true;}
    if(part){x.globalCompositeOperation='destination-over';x.imageSmoothingEnabled=true;for(let k=4;k<=1024;k*=4){const mw=Math.max(1,Math.ceil(w/k)),mh=Math.max(1,Math.ceil(h/k));S.m.width=mw;S.m.height=mh;S.mx.drawImage(S.c,0,0,mw,mh);for(let r=0;r<3;r++)S.mx.drawImage(S.m,0,0);x.drawImage(S.m,0,0,mw,mh,0,0,w,h);if(mw<3&&mh<3)break;}x.fillStyle='#000';x.fillRect(0,0,w,h);}
    return{Y,W2};}
  async function webm(o){const{w,h,fps,n}=o;if(typeof VideoEncoder==='undefined')throw new Error('這個瀏覽器不能做 WebM，請改用 MOV 或 PNG 序列');
    const bit=o.bit||Math.max(2e6,w*h*fps*.14),cfg=b=>({codec:'vp09.00.51.08',width:w,height:h,bitrate:Math.round(b),framerate:fps});
    const sup=await VideoEncoder.isConfigSupported(cfg(bit)).catch(()=>null);if(!sup||!sup.supported)throw new Error('這台電腦的瀏覽器不能做這個尺寸的 WebM，請改用 MOV');
    const C=new Map(),AA=new Map();let er=null;const mk=(M,b)=>{const e=new VideoEncoder({output:c=>{const d=new Uint8Array(c.byteLength);c.copyTo(d);M.set(Math.round(c.timestamp*fps/1e6),{d,key:c.type==='key'});},error:e=>er=e});e.configure(cfg(b));return e;};
    const ec=mk(C,bit),ea=mk(AA,bit*.5),S={w,h};
    try{for(let i=0;i<n;i++){if(er)throw er;const q=split(await o.frame(i),S),ts=Math.round(i*1e6/fps),du=Math.round(1e6/fps),k={keyFrame:i%Math.max(1,Math.round(fps*2))===0};
        const a=new VideoFrame(S.c,{timestamp:ts,duration:du,alpha:'discard'});ec.encode(a,k);a.close();const b=new VideoFrame(q.Y,{format:'I420',codedWidth:w,codedHeight:h,timestamp:ts,duration:du});ea.encode(b,k);b.close();
        while(ec.encodeQueueSize>4||ea.encodeQueueSize>4)await new Promise(r=>setTimeout(r,2));o.onP&&o.onP((i+1)/n);}
      await ec.flush();await ea.flush();if(er)throw er;}finally{for(const e of[ec,ea])if(e.state!=='closed')e.close();}
    const au=[];let oh=null;if(o.audio&&typeof AudioEncoder!=='undefined'){const ab=o.audio,e=new AudioEncoder({output:(c,m)=>{const d=new Uint8Array(c.byteLength);c.copyTo(d);au.push({t:c.timestamp/1e3,d});const q=m&&m.decoderConfig&&m.decoderConfig.description;if(q&&!oh)oh=new Uint8Array(q.buffer?q.buffer.slice(q.byteOffset,q.byteOffset+q.byteLength):q);},error:e=>er=e});
      e.configure({codec:'opus',sampleRate:48000,numberOfChannels:2,bitrate:160000});const P=pcm(ab),N=Math.min(P.length/2,Math.round(n/fps*48000));for(let i=0;i<N;i+=4800){const m=Math.min(4800,N-i),d=new AudioData({format:'s16',sampleRate:48000,numberOfFrames:m,numberOfChannels:2,timestamp:Math.round(i/48000*1e6),data:P.subarray(i*2,(i+m)*2)});e.encode(d);d.close();}await e.flush();e.close();if(er)throw er;
      if(!oh)oh=cat([s4('OpusHead'),new Uint8Array([1,2,0x38,1,0x80,0xBB,0,0,0,0,0])]);}
    const info=el(H('1549A966'),el(H('2AD7B1'),uv(1e6)),el(H('4489'),f8(n/fps*1000)),el(H('4D80'),s4('raby')),el(H('5741'),s4('raby')));
    const tv=el(H('AE'),el(H('D7'),uv(1)),el(H('73C5'),uv(1)),el(H('83'),uv(1)),el(H('9C'),uv(0)),el(H('86'),s4('V_VP9')),el(H('23E383'),uv(Math.round(1e9/fps))),el(H('55EE'),uv(1)),el(H('E0'),el(H('B0'),uv(w)),el(H('BA'),uv(h)),el(H('53C0'),uv(1))));
    const ta=oh?[el(H('AE'),el(H('D7'),uv(2)),el(H('73C5'),uv(2)),el(H('83'),uv(2)),el(H('9C'),uv(0)),el(H('86'),s4('A_OPUS')),el(H('56AA'),uv(6500000)),el(H('56BB'),uv(80000000)),el(H('63A2'),oh),el(H('E1'),el(H('B5'),f8(48000)),el(H('9F'),uv(2))))]:[];
    const trk=el(H('1654AE6B'),tv,...ta),CL=[],cues=[];let cur=null,j=0,pos=info.length+trk.length;
    const cut=()=>{if(!cur)return;const b=el(H('1F43B675'),el(H('E7'),uv(cur.t)),...cur.L);cues.push([cur.t,pos]);pos+=b.length;CL.push(b);cur=null;};
    for(let i=0;i<n;i++){const c=C.get(i),a=AA.get(i);if(!c||!a)throw new Error('第 '+(i+1)+' 格沒有做出來');const t=Math.round(i*1000/fps),key=c.key&&a.key;if(key){cut();cur={t,L:[],pt:t};}
      while(j<au.length&&au[j].t<t+1000/fps){const at=Math.max(0,Math.round(au[j].t)-cur.t);cur.L.push(el(H('A3'),vint(2),u(at,2),new Uint8Array([0x80]),au[j].d));j++;}
      const r=[el(H('A1'),vint(1),u(t-cur.t,2),z(1),c.d),el(H('75A1'),el(H('A6'),el(H('EE'),uv(1)),el(H('A5'),a.d)))];if(!key){const d=cur.pt-t;r.push(el(H('FB'),new Uint8Array([(d>>8)&255,d&255])));}cur.L.push(el(H('A0'),...r));cur.pt=t;}
    cut();const cu=el(H('1C53BB6B'),...cues.map(([t,p])=>el(H('BB'),el(H('B3'),uv(t)),el(H('B7'),el(H('F7'),uv(1)),el(H('F1'),uv(p))))));
    const hd=el(H('1A45DFA3'),el(H('4286'),uv(1)),el(H('42F7'),uv(1)),el(H('42F2'),uv(4)),el(H('42F3'),uv(8)),el(H('4282'),s4('webm')),el(H('4287'),uv(4)),el(H('4285'),uv(2)));
    const len=pos+cu.length,sz=u(len,8);sz[0]=1;return new Blob([hd,H('18538067'),sz,info,trk,...CL,cu],{type:'video/webm'});}
  window.rabyAlpha={mov,webm};
})();
