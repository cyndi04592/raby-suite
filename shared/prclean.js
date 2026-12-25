/* 剪輯的聲音清理（v600）：降噪、減少房間回音、壓齒音、去電源嗡聲。不是 AI，全部在這台電腦的背景執行緒算，算的時候畫面不會卡住。
   window.rabyClean.run(AudioBuffer,{dn,rev,ess,hum},onProgress 0-1) → {buf,hum:找到的電源頻率或 0}
   dn 降噪 0-100（頻譜減法，跟 v136 同一套算法，結果一樣）
   rev 回音 0-100：每個頻率用「50 毫秒前的能量照房間殘響時間衰減」估計現在有多少是回音，扣掉它（只扣後面拖的尾巴，早期反射動不了）
   ess 齒音 0-100：4.5～15 kHz 突然比說話的音量大很多的那一瞬間（ㄙ、ㄘ、ㄕ、s）只把那一段頻率壓下來
   hum 電源聲 1＝自己找 50 或 60 Hz（找不到就不動）、50、60：基頻和倍頻各開一個很窄的缺口 */
(function(){
  function work(){
    function fft(re,im,inv){const n=re.length;for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t;}}
      for(let len=2;len<=n;len<<=1){const a=(inv?2:-2)*Math.PI/len,wr=Math.cos(a),wi=Math.sin(a);for(let i=0;i<n;i+=len){let cr=1,ci=0;for(let j=0;j<len/2;j++){const u=i+j,v=u+len/2,xr=re[v]*cr-im[v]*ci,xi=re[v]*ci+im[v]*cr;re[v]=re[u]-xr;im[v]=im[u]-xi;re[u]+=xr;im[u]+=xi;const t=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=t;}}}
      if(inv)for(let i=0;i<n;i++){re[i]/=n;im[i]/=n;}}
    const tone=(x,a,n,f,sr)=>{const w=2*Math.PI*f/sr,k=2*Math.cos(w);let s1=0,s2=0;for(let i=0;i<n;i++){const h=.5-.5*Math.cos(2*Math.PI*i/n),s=x[a+i]*h+k*s1-s2;s2=s1;s1=s;}return(s1*s1+s2*s2-k*s1*s2)/(n*n);};
    /* 一直都在（中位數）、比旁邊的頻率明顯突出，才算電源聲 */
    function findHum(x,sr){const n=Math.min(x.length,sr),B=Math.max(1,Math.min(24,Math.floor(x.length/n))),med=f=>{const v=[];for(let i=0;i<B;i++)v.push(tone(x,Math.floor(i*(x.length-n)/Math.max(1,B-1||1)),n,f,sr));v.sort((a,b)=>a-b);return v[v.length>>1];};
      let best=0,bs=0;for(const f of[50,60]){let hit=0,p=0;for(const k of[1,2,3,4]){const c=med(f*k),s=(med(f*k-4.5)+med(f*k+4.5))/2;if(c>s*12&&c>1e-10){hit++;p+=c;}}if(hit&&p>bs&&(hit>1||med(f)>1e-8)){bs=p;best=f;}}return best;}
    function notch(x,f,sr){const w=2*Math.PI*f/sr,al=Math.sin(w)/(2*Math.max(12,f/2.2)),a0=1+al,b0=1/a0,b1=-2*Math.cos(w)/a0,a2=(1-al)/a0;let x1=0,x2=0,y1=0,y2=0;for(let i=0;i<x.length;i++){const v=x[i],y=b0*v+b1*x1+b0*x2-b1*y1-a2*y2;x2=x1;x1=v;y2=y1;y1=y;x[i]=y;}}
    function spec(x,sr,o,tick){const N=2048,H=512,B=N/2+1,L=x.length,F=Math.max(1,Math.ceil((L+N)/H)),amt=o.dn||0;const win=new Float64Array(N);for(let i=0;i<N;i++)win[i]=.5-.5*Math.cos(2*Math.PI*i/N);
      const re=new Float64Array(N),im=new Float64Array(N);
      const frame=f=>{const q=f*H-N;for(let i=0;i<N;i++){const k=q+i;re[i]=k>=0&&k<L?x[k]*win[i]:0;im[i]=0;}fft(re,im,false);};
      let N2=null;if(amt>0){const en=new Float32Array(F);for(let f=0;f<F;f++){frame(f);let e=0;for(let b=0;b<B;b++){const m=Math.fround(Math.hypot(re[b],im[b]));e+=m*m;}en[f]=e;if(!(f&255))tick(f/F*.45);}
        /* 底噪：整格能量最小的 15% 那些格子（安靜的時候），每個頻率平均功率 */
        const ord=[...en.keys()].sort((p,q)=>en[p]-en[q]),q=ord.slice(0,Math.max(1,Math.floor(F*.15)));N2=new Float64Array(B);
        /* 挑到的再算一次，不用把每一格都留在記憶體（半小時的訪談才放得下） */for(const f of q){frame(f);for(let b=0;b<B;b++){const m=Math.fround(Math.hypot(re[b],im[b]));N2[b]+=m*m;}}for(let b=0;b<B;b++)N2[b]/=q.length;}
      const al=1.5+amt/25,floor=Math.pow(10,-(6+amt*.24)/20),out=new Float32Array(L),g=new Float32Array(B),gp=new Float32Array(B).fill(1),gs=new Float32Array(B),Ps=new Float64Array(B);
      /* 回音 */const rv=(o.rev||0)/100,D=Math.max(3,Math.round(.05*sr/H)),T60=.35+.55*rv,dec=Math.pow(10,-6*D*H/sr/T60),RB=rv?Array.from({length:D},()=>new Float64Array(B)):null,Rp=rv?new Float64Array(B):null,rg=new Float32Array(B).fill(1),rfl=Math.pow(10,-(4+rv*16)/20),sm=.6;
      /* 齒音 */const es=(o.ess||0)/100,hz=f=>Math.min(B-1,Math.round(f*N/sr)),e0=hz(4500),e1=hz(14000),l0=hz(200),l1=hz(3500);let lev=0,eg=1;const ew=new Float32Array(B);if(es)for(let b=0;b<B;b++){const f=b*sr/N;ew[b]=f<3800||f>18000?0:f<4800?(f-3800)/1000:f>15000?(18000-f)/3000:1;}
      for(let f=0;f<F;f++){frame(f);if(!(f&255))tick((amt>0?.45:0)+f/F*(amt>0?.55:1));
        if(amt>0){for(let b=0;b<B;b++){const m=Math.fround(Math.hypot(re[b],im[b]));Ps[b]=f?Ps[b]*.5+m*m*.5:m*m;/* 功率在時間上平均一下再比，雜訊忽大忽小的「水聲」會少很多 */
            let v=Ps[b]>1e-20?Math.sqrt(Math.max(0,1-al*N2[b]/Ps[b])):0;v=Math.max(floor,v);
            /* 放開慢一點：比上一格小時只往下走 35%（聲音尾巴不會被切掉） */if(v<gp[b])v=gp[b]*.65+v*.35;g[b]=v;}
          for(let b=0;b<B;b++){gs[b]=(g[Math.max(0,b-1)]+g[b]+g[Math.min(B-1,b+1)])/3;gp[b]=g[b];}}else gs.fill(1);
        if(rv||es){let lo=0,hi=0;const old=rv?RB[f%D]:null;
          for(let b=0;b<B;b++){const p=(re[b]*re[b]+im[b]*im[b])*gs[b]*gs[b];
            if(rv){Rp[b]=Rp[b]*sm+p*(1-sm);/* 比 50 毫秒前還弱＝正在消退，多半是回音；一直一樣大聲的（拉長的母音）少扣 */const q=old[b]/Math.max(1e-20,Rp[b]),R=old[b]*dec*(1+2.2*rv)*(q<=1?.35:Math.min(1,.35+(q-1)*.65));old[b]=Rp[b];const v=Math.max(rfl,Math.sqrt(Math.max(0,1-R/Math.max(1e-20,Rp[b]))));rg[b]=v>rg[b]?v:rg[b]*.5+v*.5;}
            if(b>=l0&&b<=l1)lo+=p;else if(b>=e0&&b<=e1)hi+=p;}
          if(rv)for(let b=0;b<B;b++)gs[b]*=(rg[Math.max(0,b-1)]+rg[b]*2+rg[Math.min(B-1,b+1)])/4;
          if(es){lev=lo>lev?lev*.6+lo*.4:lev*.985+lo*.015;const lim=lev*(.27-.24*es),want=hi>lim&&hi>1e-9?Math.max(Math.pow(10,-(4+es*14)/20),Math.pow(lim/hi,.5*(.6+.4*es))):1;eg=want<eg?want:eg*.75+want*.25;if(eg<.995)for(let b=0;b<B;b++)gs[b]*=1-ew[b]*(1-eg);}}
        for(let b=0;b<B;b++){re[b]*=gs[b];im[b]*=gs[b];if(b>0&&b<N/2){re[N-b]=re[b];im[N-b]=-im[b];}}fft(re,im,true);
        const q=f*H-N;for(let i=0;i<N;i++){const k=q+i;if(k>=0&&k<L)out[k]+=re[i]*win[i]/1.5;}}
      return out;}
    return function(x,sr,o,hum,tick){if(o.hum&&hum==null)hum=+o.hum===1?findHum(x,sr):+o.hum;if(hum){x=Float32Array.from(x);for(let k=1;k<=10&&hum*k<sr/2-100;k++)notch(x,hum*k,sr);}
      if(o.dn>0||o.rev>0||o.ess>0)x=spec(x,sr,o,tick||(()=>{}));return{x,hum:hum||0};};
  }
  let url=null,live=0;const LIM=Math.max(1,Math.min(3,(navigator.hardwareConcurrency||4)-1)),wait=[];
  const next=()=>{while(live<LIM&&wait.length){live++;wait.shift()();}};
  function one(x,sr,o,hum,onP){return new Promise((res,rej)=>{wait.push(()=>{const end=f=>v=>{live--;next();f(v);};
    try{if(!url)url=URL.createObjectURL(new Blob(['const f=('+work+')();onmessage=e=>{const d=e.data,r=f(d.x,d.sr,d.o,d.hum,p=>postMessage({p}));postMessage(r,[r.x.buffer]);};'],{type:'text/javascript'}));
      const w=new Worker(url);w.onmessage=e=>{if(e.data.p!=null){onP&&onP(e.data.p);return;}w.terminate();end(res)(e.data);};w.onerror=e=>{w.terminate();end(rej)(new Error('聲音處理失敗：'+(e.message||'')));};w.postMessage({x,sr,o,hum},[x.buffer]);}catch(e){end(rej)(e);}});next();});}
  async function run(buf,o,onP){const n=buf.numberOfChannels,pr=new Array(n).fill(0),out=new AudioBuffer({length:buf.length,numberOfChannels:n,sampleRate:buf.sampleRate}),ch=c=>{const a=new Float32Array(buf.length);buf.copyFromChannel(a,c);return a;},tick=c=>p=>{pr[c]=p;onP&&onP(pr.reduce((a,b)=>a+b,0)/n);};
    /* 左右聲道用同一個電源頻率 */const r0=o.hum?await one(ch(0),buf.sampleRate,o,null,tick(0)):null,rs=await Promise.all(Array.from({length:n},(_,c)=>c===0&&r0?r0:one(ch(c),buf.sampleRate,o,r0?r0.hum:null,tick(c))));
    rs.forEach((r,c)=>out.copyToChannel(r.x,c));return{buf:out,hum:rs[0].hum};}
  window.rabyClean={run,_f:work};
})();
