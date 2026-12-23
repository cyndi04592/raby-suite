/* v449 相機原檔（RAW）讀取：自己寫的，不用任何套件。這個檔同時是背景程式（Worker）和主畫面用的 rabyRaw。
   直接解原始感光資料：Sony ARW（壓縮、無壓縮、無失真壓縮）、DNG（無壓縮、無失真 JPEG；一般 CFA 和已經補好色的 linear raw）。
   其他廠牌（CR2 CR3 NEF RAF ORF RW2…）只拿檔案裡相機自己存的大張 JPG 來用（r.jpgOnly＝true，介面要照實講）。
   rabyRawCore.parse(ArrayBuffer) → 檔頭資料；.decode(buf,info) → Uint16Array 感光資料；.half／.full → 三色（相機原生顏色、0-1、half float）。 */
(function(self){
const SZ={1:1,2:1,3:2,4:4,5:8,6:1,7:1,8:2,9:4,10:8,11:4,12:8,13:4};
/* 相機顏色矩陣（XYZ → 相機，D65，×10000），數值跟公開的 DNG 色彩資料一樣；比對用「開頭最長的」 */
const SONY={'ZV-1':[8280,-2987,-703,-3531,11645,2133,-550,1542,5312],'ZV-E10M2':[6972,-2408,-600,-4330,12101,2515,-388,1277,5847],'ZV-E10':[6355,-2067,-490,-3653,11542,2400,-406,1258,5506],'ZV-E1':[6912,-2127,-469,-4470,12175,2587,-398,1478,6492],
'DSC-RX100M7':[10315,-4390,-937,-4859,12734,2365,-734,1537,5997],'DSC-RX100M6':[7325,-2321,-596,-3494,11674,2055,-668,1562,5031],'DSC-RX100M5A':[11176,-4700,-965,-4004,12184,2032,-763,1726,5876],'DSC-RX100M':[6596,-2079,-562,-4782,13016,1933,-970,1581,5181],'DSC-RX100':[8651,-2754,-1057,-3464,12207,1373,-568,1398,4434],'DSC-RX10M4':[7699,-2566,-629,-2967,11270,1928,-378,1286,4807],'DSC-RX10':[6679,-1825,-745,-5047,13256,1953,-1580,2422,5183],'DSC-RX1RM2':[6629,-1900,-483,-4618,12349,2550,-622,1381,6514],'DSC-RX1':[6344,-1612,-462,-4863,12477,2681,-865,1786,6899],'DSC-RX0':[9396,-3507,-843,-2497,11111,1572,-343,1355,5089],
'ILCA-68':[6435,-1903,-536,-4722,12449,2550,-663,1363,6517],'ILCA-77M2':[5991,-1732,-443,-4100,11989,2381,-704,1467,5992],'ILCA-99M2':[6660,-1918,-471,-4613,12398,2485,-649,1433,6447],'ILCE-1':[8161,-2947,-739,-4811,12668,2389,-437,1229,6524],'ILCE-7RM5':[8200,-2976,-719,-4296,12053,2532,-429,1282,5774],'ILCE-7RM4':[7662,-2686,-660,-5240,12965,2530,-796,1508,6167],'ILCE-7RM3':[6640,-1847,-503,-5238,13010,2474,-993,1673,6527],'ILCE-7RM2':[6629,-1900,-483,-4618,12349,2550,-622,1381,6514],'ILCE-7R':[4913,-541,-202,-6130,13513,2906,-1564,2151,7183],'ILCE-7SM3':[6912,-2127,-469,-4470,12175,2587,-398,1478,6492],'ILCE-7S':[5838,-1430,-246,-3497,11477,2297,-748,1885,5778],'ILCE-7CR':[8200,-2976,-719,-4296,12053,2532,-429,1282,5774],'ILCE-7CM2':[7460,-2365,-588,-5687,13442,2474,-624,1156,6584],'ILCE-7C':[7374,-2389,-551,-5435,13162,2519,-1006,1795,6552],'ILCE-7M5':[7460,-2365,-588,-5687,13442,2474,-624,1156,6584],'ILCE-7M4':[7460,-2365,-588,-5687,13442,2474,-624,1156,6584],'ILCE-7M3':[7374,-2389,-551,-5435,13162,2519,-1006,1795,6552],'ILCE-7':[5271,-712,-347,-6153,13653,2763,-1601,2366,7242],'ILCE-9M3':[9811,-3908,-752,-3704,11577,2417,-73,950,5980],'ILCE-9':[6389,-1703,-378,-4562,12265,2587,-670,1489,6550],'ILCE-6100':[7657,-2847,-607,-4083,11966,2389,-684,1418,5844],'ILCE-6300':[5973,-1695,-419,-3826,11797,2293,-639,1398,5789],'ILCE-6400':[7657,-2847,-607,-4083,11966,2389,-684,1418,5844],'ILCE-6500':[5973,-1695,-419,-3826,11797,2293,-639,1398,5789],'ILCE-6600':[7657,-2847,-607,-4083,11966,2389,-684,1418,5844],'ILCE-6700':[6972,-2408,-600,-4330,12101,2515,-388,1277,5847],'ILCE-':[5991,-1456,-455,-4764,12135,2980,-707,1425,6701],'ILME-FX30':[6972,-2408,-600,-4330,12101,2515,-388,1277,5847],'ILME-FX3':[6912,-2127,-469,-4470,12175,2587,-398,1478,6492],'ILME-FX2':[7460,-2365,-588,-5687,13442,2474,-624,1156,6584],'ILX-LR1':[8200,-2976,-719,-4296,12053,2532,-429,1282,5774],
'NEX-5R':[6129,-1545,-418,-4930,12490,2743,-977,1693,6615],'NEX-5T':[6129,-1545,-418,-4930,12490,2743,-977,1693,6615],'NEX-3N':[6129,-1545,-418,-4930,12490,2743,-977,1693,6615],'NEX-6':[6129,-1545,-418,-4930,12490,2743,-977,1693,6615],'NEX-7':[5491,-1192,-363,-4951,12342,2948,-911,1722,7192],'NEX-':[5991,-1456,-455,-4764,12135,2980,-707,1425,6701],'SLT-A65':[5491,-1192,-363,-4951,12342,2948,-911,1722,7192],'SLT-A77':[5491,-1192,-363,-4951,12342,2948,-911,1722,7192],'SLT-A99':[6344,-1612,-462,-4863,12477,2681,-865,1786,6899],'SLT-A':[5986,-1618,-415,-4557,11820,3120,-681,1404,6971]};
const sonyMat=m=>{let k='';for(const n in SONY)if(m.startsWith(n)&&n.length>k.length)k=n;return SONY[k||'ILCE-'].map(v=>v/1e4);};

/* ---------- TIFF 檔頭 ---------- */
function ifds(b){const d=new DataView(b),n=b.byteLength,le=d.getUint16(0)===0x4949;const out=[];const seen=new Set();
  const num=(ty,p)=>ty===3?d.getUint16(p,le):ty===4||ty===13?d.getUint32(p,le):ty===8?d.getInt16(p,le):ty===9?d.getInt32(p,le):ty===5?d.getUint32(p,le)/(d.getUint32(p+4,le)||1):ty===10?d.getInt32(p,le)/(d.getInt32(p+4,le)||1):ty===6?d.getInt8(p):ty===11?d.getFloat32(p,le):ty===12?d.getFloat64(p,le):d.getUint8(p);
  function one(o,kind){if(o<8||o+6>n||seen.has(o)||seen.size>60)return;seen.add(o);const c=d.getUint16(o,le);if(c>600||o+2+c*12>n)return;const t={kind,off:o,raw:{}};
    for(let i=0;i<c;i++){const q=o+2+i*12,id=d.getUint16(q,le),ty=d.getUint16(q+2,le),k=d.getUint32(q+4,le),s=(SZ[ty]||1)*k,p=s<=4?q+8:d.getUint32(q+8,le);if(p+s>n)continue;t.raw[id]={ty,k,p};}
    t.v=(id,def)=>{const e=t.raw[id];return e?num(e.ty,e.p):def;};t.a=id=>{const e=t.raw[id];if(!e)return null;const r=[];for(let i=0;i<e.k&&i<200000;i++)r.push(num(e.ty,e.p+i*SZ[e.ty]));return r;};t.s=id=>{const e=t.raw[id];if(!e)return'';let r='';for(let i=0;i<e.k;i++){const c=d.getUint8(e.p+i);if(!c)break;r+=String.fromCharCode(c);}return r.trim();};
    out.push(t);for(const id of[0x14a,0x8769])if(t.raw[id])for(const p of t.a(id).slice(0,12))one(p,id===0x14a?'sub':'exif');const e=o+2+c*12;if(e+4<=n&&kind!=='exif')one(d.getUint32(e,le),'next');}
  one(d.getUint32(4,le),'ifd0');return{le,d,list:out};}
const isTiff=b=>{if(b.byteLength<16)return false;const u=new Uint8Array(b,0,4);return(u[0]===0x49&&u[1]===0x49)||(u[0]===0x4d&&u[1]===0x4d);};

/* 檔案裡相機自己存的 JPG：找最大張的（照 TIFF 目錄找，找不到就整個檔掃 JPG 開頭） */
function jpegs(b,T){const u=new Uint8Array(b),r=[];const add=(p,l)=>{if(p>0&&l>2000&&p+l<=u.length&&u[p]===0xff&&u[p+1]===0xd8){const s=jpgSize(u,p,p+l);if(s&&!s.lossless&&s.bits===8)r.push({p,l,w:s.w,h:s.h});}};
  if(T)for(const t of T.list){if(t.raw[0x201])add(t.v(0x201),t.v(0x202,0));if(t.raw[0x2e]&&t.raw[0x2e].k>9000)add(t.raw[0x2e].p,t.raw[0x2e].k);const c=t.v(0x103,0);if((c===6||c===7)&&t.raw[0x111]&&t.a(0x111).length===1)add(t.v(0x111),t.v(0x117,0));}
  if(!r.length||Math.max(...r.map(q=>q.w))<1200){for(let i=0;i<u.length-4;i++){i=u.indexOf(0xff,i);if(i<0||i>u.length-4)break;if(u[i+1]===0xd8&&u[i+2]===0xff&&(u[i+3]>=0xc0&&u[i+3]!==0xff)){const s=jpgSize(u,i,u.length);if(s&&!s.lossless&&s.bits===8&&s.w>300){let e=s.end;for(;;){e=u.indexOf(0xff,e);if(e<0||e>=u.length-1){e=u.length-2;break;}if(u[e+1]===0xd9)break;e++;}r.push({p:i,l:e+2-i,w:s.w,h:s.h});i=e+1;}}}}
  return r.sort((a,b)=>b.w*b.h-a.w*a.h)[0]||null;}
function jpgSize(u,p,end){let i=p+2,z=null;while(i<end-9){if(u[i]!==0xff)return z&&{...z,end:i};const m=u[i+1];if(m===0xff){i++;continue;}const l=u[i+2]<<8|u[i+3];if(m>=0xc0&&m<=0xcf&&m!==0xc4&&m!==0xc8&&m!==0xcc)z={bits:u[i+4],h:u[i+5]<<8|u[i+6],w:u[i+7]<<8|u[i+8],lossless:m===0xc3};if(m===0xda)return z&&{...z,end:i+2+l};if(l<2)return null;i+=2+l;}return null;}

/* Sony 舊機種把白平衡、黑位放在加密的一塊（DNGPrivateData） */
function sr2(b,T){const p=T.list[0].raw[0xc634];if(!p)return null;const d=T.d,le=T.le;let o=d.getUint32(p.p,le);if(p.k*(SZ[p.ty]||1)<=4&&p.ty!==4)o=d.getUint32(p.p,le);if(o<8||o+2>b.byteLength)return null;const c=d.getUint16(o,le);if(c>100)return null;let off=0,len=0,key=0;
  for(let i=0;i<c;i++){const q=o+2+i*12,id=d.getUint16(q,le),v=d.getUint32(q+8,le);if(id===0x7200)off=v;if(id===0x7201)len=v;if(id===0x7221)key=v;}
  if(!off||!len||off+len>b.byteLength)return null;const n=len>>2,pad=new Uint32Array(128);let k=key>>>0;for(let i=0;i<4;i++)pad[i]=k=(Math.imul(k,48828125)+1)>>>0;pad[3]=(pad[3]<<1|(pad[0]^pad[2])>>>31)>>>0;for(let i=4;i<127;i++)pad[i]=((pad[i-4]^pad[i-2])<<1|(pad[i-3]^pad[i-1])>>>31)>>>0;
  /* 密碼表是大端序 */const out=new DataView(new ArrayBuffer(n*4));let j=127;for(let i=0;i<n;i++,j++){const x=(pad[(j+1)&127]^pad[(j+65)&127])>>>0;pad[j&127]=x;out.setUint32(i*4,(d.getUint32(off+i*4)^x)>>>0);}
  const z=out,m=z.getUint16(0,le);if(m>200)return null;const r={};for(let i=0;i<m;i++){const q=2+i*12;if(q+12>n*4)break;const id=z.getUint16(q,le),ty=z.getUint16(q+2,le),kk=z.getUint32(q+4,le),s=(SZ[ty]||1)*kk;let P=s<=4?q+8:z.getUint32(q+8,le)-off;if(P<0||P+s>n*4)continue;if(ty===3||ty===8)r[id]=Array.from({length:Math.min(kk,64)},(_,a)=>ty===3?z.getUint16(P+a*2,le):z.getInt16(P+a*2,le));}
  return r;}

function exifOf(T){const g=(id,s)=>{for(const t of T.list)if(t.raw[id]&&(t.kind==='exif'||t===T.list[0]||id<0x200))return s?t.s(id):t.v(id);return null;},o={};const put=(k,v)=>{if(v)o[k]=v;};
  put('make',g(0x10f,1));put('model',g(0x110,1));put('lens',g(0xa434,1));put('fl',g(0x920a));put('fl35',g(0xa405));put('f',g(0x829d));put('t',g(0x829a));put('iso',g(0x8827));const ev=g(0x9204);if(ev!=null)o.ev=ev;put('date',g(0x9003,1));return Object.keys(o).length?o:null;}
/* ---------- 讀檔頭 ---------- */
function parse(b){const tf=isTiff(b),T=tf?ifds(b):null,r={make:'',model:'',orient:1};if(T&&T.list.length){for(const t of T.list){r.make=r.make||t.s(0x10f);r.model=r.model||t.s(0x110);}r.orient=T.list[0].v(0x112,1)||1;}
  r.jpg=jpegs(b,T);r.exif=T?exifOf(T):null;const only=why=>{r.jpgOnly=true;r.why=why;return r;};if(!tf)return only('format');const dng=T.list[0].raw[0xc612];
  if(dng){let best=null;for(const t of T.list){const ph=t.v(0x106,0);if((ph===32803||ph===34892)&&(!best||t.v(0x100,0)*t.v(0x101,0)>best.v(0x100,0)*best.v(0x101,0)))best=t;}if(!best)return only('dng');
    const t=best,I=T.list[0],c=t.v(0x103,1),spp=t.v(0x115,1),bits=t.v(0x102,16);r.W=t.v(0x100);r.H=t.v(0x101);r.spp=spp;r.bits=bits;r.comp=c;r.le=T.le;if(c!==1&&c!==7)return only('comp'+c);if(bits>16||(t.v(0x153,1)===3))return only('float');
    if(spp===1){const dim=t.a(0x828d);if(!dim||dim[0]!==2||dim[1]!==2)return only('cfa');r.cfa=t.a(0x828e);if(r.cfa.some(v=>v>2))return only('cfa');}else if(spp!==3)return only('spp');
    if(t.raw[0x144]){r.tiles={w:t.v(0x142),h:t.v(0x143),o:t.a(0x144),n:t.a(0x145)};}else r.tiles={w:r.W,h:t.v(0x116,r.H)||r.H,o:t.a(0x111),n:t.a(0x117)};if(!r.tiles.o)return only('tiles');
    r.lin=t.a(0xc618);const bl=t.a(0xc61a)||[0],bd=t.a(0xc619)||[1,1];r.white=(t.a(0xc61d)||[(1<<bits)-1])[0];if(spp===3)r.black=[bl[0],bl[1]??bl[0],bl[2]??bl[0],0];else{const A=t.a(0xc68d)||[0,0];r.black=[0,1,2,3].map(i=>{const y=((i>>1)+bd[0]*1000-A[0])%bd[0],x=((i&1)+bd[1]*1000-A[1])%bd[1];return bl[(y*bd[1]+x)]??bl[0];});}
    const A=t.a(0xc68d)||[0,0,r.H,r.W],co=t.a(0xc61f)||[0,0],cs=t.a(0xc620)||[A[3]-A[1],A[2]-A[0]];r.crop=[A[1]+Math.round(co[0]),A[0]+Math.round(co[1]),Math.round(cs[0]),Math.round(cs[1])];
    if(r.cfa&&(A[0]||A[1])){/* CFA 從有效範圍左上角算起 */const f=r.cfa;r.cfa=[0,1,2,3].map(i=>f[(((i>>1)+A[0])&1)*2+(((i&1)+A[1])&1)]);}
    const il1=I.v(0xc65a,0),il2=I.v(0xc65b,0),m1=I.a(0xc621),m2=I.a(0xc622),D=[21,20,23,1,22,19,18],rk=x=>{const i=D.indexOf(x);return i<0?99:i;};r.mat=m2&&rk(il2)<=rk(il1)?m2:m1;if(!r.mat||r.mat.length!==9)return only('mat');
    const an=I.a(0xc628);r.wb=an&&an.length===3&&an.every(v=>v>0)?[an[1]/an[0],1,an[1]/an[2]]:null;if(!r.wb){const q=wbOf(r.mat);r.wb=q;}r.be=I.v(0xc62a,0)||0;r.kind='dng';}
  else if(/sony/i.test(r.make)){const t=T.list.find(t=>t.v(0x106,0)===32803&&t.v(0x100,0)>1000);if(!t)return only('sony');const c=t.v(0x103,1);r.W=t.v(0x100);r.H=t.v(0x101);r.comp=c;r.le=T.le;r.spp=1;r.cfa=t.a(0x828e)||[0,1,1,2];r.bits=t.v(0x102,14);let S=null;try{S=t.raw[0x7313]&&t.raw[0x7037]?null:sr2(b,T);}catch(e){}
    if(c===7){if(!t.raw[0x144])return only('sony7');r.tiles={w:t.v(0x142),h:t.v(0x143),o:t.a(0x144),n:t.a(0x145)};r.quad=true;}else if(c===1||c===32767){r.tiles={w:r.W,h:r.H,o:t.a(0x111),n:t.a(0x117)};if(!r.tiles.o||r.tiles.o.length>1)return only('sony');const n=r.tiles.n[0];if(c===32767&&n!==r.W*r.H)return only('sonyold');if(c===1&&n<r.W*r.H*2)return only('sony1');}else return only('comp'+c);
    r.curve=t.a(0x7010);const bl=t.a(0x7310)||(S&&S[0x7310]),wb=t.a(0x7313)||(S&&(S[0x7313]||S[0x7303]));r.black=bl?bl.slice(0,4):[512,512,512,512];if(r.black.length<4)r.black=[0,1,2,3].map(()=>bl[0]);r.white=t.v(0xc61d,0)||(S&&S[0x787f]?S[0x787f][0]:0)||16380;
    if(wb&&wb.length>=4&&wb[0]>0){/* 0x7313＝RGGB、0x7303＝GRBG */const g=(t.raw[0x7313]||(S&&S[0x7313]))&&wb[1]===wb[2];r.wb=g?[wb[0]/wb[1],1,wb[3]/wb[1]]:[wb[1]/wb[0],1,wb[2]/wb[0]];}
    const o=t.a(0xc61f)||[0,0],s=t.a(0xc620)||[r.W-(r.W%32?0:32),r.H];r.crop=[o[0],o[1],Math.min(s[0],r.W-o[0]),Math.min(s[1],r.H-o[1])];r.mat=sonyMat(r.model);if(!r.wb)r.wb=wbOf(r.mat);r.be=0;r.kind='sony';
    
    /* 鏡頭變形校正：檔案裡就有這支鏡頭的數值，照相機裡的設定做（0、16、255＝相機沒開） */
    const ds=t.a(0x7037)||(S&&S[0x7982]),df=t.v(0x7036,S&&S[0x7981]?S[0x7981][0]:255),ca=t.a(0x7035)||(S&&S[0x7980]),cf=t.v(0x7034,S&&S[0x797f]?S[0x797f][0]:255);if(ds&&ds[0]>1&&ds[0]<=16&&df!==0&&df!==16&&df!==255)r.lens={d:ds.slice(1,ds[0]+1).map(v=>v/16384+1),c:ca&&cf===1&&ca[0]===ds[0]*2?ca.slice(1,ca[0]+1).map(v=>v/2097152+1):null};}
  else return only('brand');
  r.crop[0]&=~1;r.crop[1]&=~1;r.crop[2]&=~1;r.crop[3]&=~1;r.w=r.crop[2];r.h=r.crop[3];r.rgb=camToRgb(r.mat);return r;}
const X=[[.4124564,.3575761,.1804375],[.2126729,.7151522,.072175],[.0193339,.119192,.9503041]];
function rows(m){const c=[0,1,2].map(i=>[0,1,2].map(j=>m[i*3]*X[0][j]+m[i*3+1]*X[1][j]+m[i*3+2]*X[2][j]));return c;}
function wbOf(m){const s=rows(m).map(r=>r[0]+r[1]+r[2]);return[s[1]/s[0],1,s[1]/s[2]];}
/* 白平衡後的相機顏色 → sRGB（線性）；白色維持白色 */
function camToRgb(m){const c=rows(m).map(r=>{const s=r[0]+r[1]+r[2];return r.map(v=>v/s);}),[a,b,d]=c,D=a[0]*(b[1]*d[2]-b[2]*d[1])-a[1]*(b[0]*d[2]-b[2]*d[0])+a[2]*(b[0]*d[1]-b[1]*d[0]);
  return[(b[1]*d[2]-b[2]*d[1])/D,(a[2]*d[1]-a[1]*d[2])/D,(a[1]*b[2]-a[2]*b[1])/D,(b[2]*d[0]-b[0]*d[2])/D,(a[0]*d[2]-a[2]*d[0])/D,(a[2]*b[0]-a[0]*b[2])/D,(b[0]*d[1]-b[1]*d[0])/D,(a[1]*d[0]-a[0]*d[1])/D,(a[0]*b[1]-a[1]*b[0])/D];}

/* ---------- 無失真 JPEG ---------- */
function ljpeg(u,p,end){let i=p+2,prec=0,h=0,w=0,n=0,ps=1,pt=0,rst=0;const HT=[],ci=[];if(u[p]!==0xff||u[p+1]!==0xd8)throw new Error('不是無失真 JPEG');
  for(;;){if(i>=end)throw new Error('原檔資料不完整');if(u[i]!==0xff){i++;continue;}const m=u[i+1];if(m===0xff){i++;continue;}const l=u[i+2]<<8|u[i+3],s=i+4;if(m===0xc3){prec=u[s];h=u[s+1]<<8|u[s+2];w=u[s+3]<<8|u[s+4];n=u[s+5];}else if(m>=0xc0&&m<=0xc2)throw new Error('這種壓縮還不支援');
    else if(m===0xc4){let q=s;while(q<i+2+l){const id=u[q++]&15,ct=u.subarray(q,q+16);q+=16;const T=new Uint16Array(65536);let code=0,k=q;for(let b=1;b<=16;b++){for(let j=0;j<ct[b-1];j++){const v=u[k++],a=code<<(16-b),z=1<<(16-b);T.fill(v<<8|b,a,a+z);code++;}code<<=1;}q=k;HT[id]=T;}}
    else if(m===0xdd)rst=u[s]<<8|u[s+1];else if(m===0xda){for(let j=0;j<u[s];j++)ci.push(u[s+2+j*2]>>4);ps=u[s+1+u[s]*2];pt=u[s+3+u[s]*2]&15;i+=2+l;break;}i+=2+l;}
  const out=new Uint16Array(w*h*n),W=w*n;let acc=0,nb=0,pos=i;const base=1<<(prec-pt-1),tabs=Array.from({length:n},(_,c)=>HT[ci[c]]||HT[0]);
  const fill=()=>{while(nb<=16){let v=pos<end?u[pos++]:0;if(v===0xff){const x=pos<end?u[pos]:0xd9;if(x===0)pos++;else{pos--;v=0;}}acc=(acc<<8|v)&0xffffff;nb+=8;}};
  const bits=k=>{let r=0;if(nb<k)fill();r=(acc>>>(nb-k))&((1<<k)-1);nb-=k;return r;};
  const diff=T=>{if(nb<16)fill();const e=T[(acc>>>(nb-16))&0xffff];nb-=e&255;const s=e>>8;if(!s)return 0;if(s===16)return 32768;const v=bits(s);return v<1<<(s-1)?v-(1<<s)+1:v;};
  let left=rst||Infinity,first=true;
  for(let y=0;y<h;y++){const o=y*W;for(let x=0;x<w;x++){if(left===0){nb=0;acc=0;while(pos<end-1&&!(u[pos]===0xff&&u[pos+1]>=0xd0&&u[pos+1]<=0xd7))pos++;pos+=2;left=rst;first=true;}
      for(let c=0;c<n;c++){const q=o+x*n+c;let pr;if(first)pr=base;else if(y===0||(rst&&left>rst-w&&left>=rst-x&&y*w+x<w))pr=out[q-n];else if(x===0)pr=out[q-W];else{const a=out[q-n];if(ps===1)pr=a;else{const b=out[q-W],d=out[q-W-n];pr=ps===2?b:ps===3?d:ps===4?a+b-d:ps===5?a+((b-d)>>1):ps===6?b+((a-d)>>1):ps===7?(a+b)>>1:0;}}
        out[q]=pr+diff(tabs[c]);}first=false;left--;}}
  if(pt)for(let k=0;k<out.length;k++)out[k]<<=pt;return{w,h,n,data:out};}

/* ---------- 解原始感光資料 ---------- */
function sonyCurve(t){const c=new Uint16Array(0x1001);const p=[0,...(t||[8000,10400,12900,14100]).slice(0,4).map(v=>v>>2&0xfff),4095];for(let i=0;i<5;i++)for(let j=p[i]+1;j<=p[i+1];j++)c[j]=c[j-1]+(1<<i);return c;}
function decode(b,r){const u=new Uint8Array(b),{W,H,spp}=r,T=r.tiles,out=new Uint16Array(W*H*spp);
  if(r.kind==='sony'&&r.comp===32767){const c=sonyCurve(r.curve),L=new Uint16Array(2048);for(let i=0;i<2048;i++)L[i]=c[i<<1];let p=T.o[0];if(p+W*H>u.length)throw new Error('原檔資料不完整');
    for(let y=0;y<H;y++){const o=y*W;for(let x=0;x<W;x+=32)for(let k=0;k<2;k++,p+=16){const v=u[p]|u[p+1]<<8|u[p+2]<<16|u[p+3]<<24,mx=v&0x7ff,mn=v>>11&0x7ff,ix=v>>22&15,im=v>>26&15;let s=0;while(s<4&&(0x80<<s)<=mx-mn)s++;let bit=30,q=o+x+k;
        for(let i=0;i<16;i++,q+=2){let z;if(i===ix)z=mx;else if(i===im)z=mn;else{const a=p+(bit>>3);z=(((u[a]|u[a+1]<<8)>>(bit&7)&0x7f)<<s)+mn;if(z>0x7ff)z=0x7ff;bit+=7;}out[q]=L[z];}}}return out;}
  const cols=Math.ceil(W/T.w);
  for(let i=0;i<T.o.length;i++){const tx=i%cols*T.w,ty=Math.floor(i/cols)*T.h;if(ty>=H)break;const p=T.o[i],n=T.n?T.n[i]:u.length-p,cw=Math.min(T.w,W-tx),ch=Math.min(T.h,H-ty);
    if(r.comp===7){const j=ljpeg(u,p,Math.min(u.length,p+n)),D=j.data;if(r.quad){/* Sony 無失真：一個點帶 2×2 四格 */if(j.n!==4)throw new Error('這種 Sony 壓縮還不支援');for(let y=0;y<j.h&&y*2<ch;y++)for(let x=0;x<j.w&&x*2<cw;x++){const s=(y*j.w+x)*4,q=(ty+y*2)*W+tx+x*2;out[q]=D[s];out[q+1]=D[s+1];out[q+W]=D[s+2];out[q+W+1]=D[s+3];}}
      else{const sw=T.w*spp,jw=j.w*j.n;if(jw===sw)for(let y=0;y<ch&&y<j.h;y++)out.set(D.subarray(y*jw,y*jw+cw*spp),((ty+y)*W+tx)*spp);else for(let k=0,N=Math.min(D.length,sw*T.h);k<N;k++){const y=Math.floor(k/sw),x=k-y*sw;if(y<ch&&x<cw*spp)out[((ty+y)*W+tx)*spp+x]=D[k];}}}
    else{const bp=r.kind==='sony'?16:r.bits;if(bp===16){const lo=r.le?0:1;for(let y=0;y<ch;y++){let s=p+y*T.w*spp*2,q=((ty+y)*W+tx)*spp;for(let x=0;x<cw*spp;x++,s+=2)out[q++]=lo?u[s]<<8|u[s+1]:u[s]|u[s+1]<<8;}}
      else if(bp===8)for(let y=0;y<ch;y++)out.set(u.subarray(p+y*T.w*spp,p+y*T.w*spp+cw*spp),((ty+y)*W+tx)*spp);
      else{const rb=Math.ceil(T.w*spp*bp/8),mk=(1<<bp)-1;for(let y=0;y<ch;y++){let s=p+y*rb,a=0,k=0,q=((ty+y)*W+tx)*spp;for(let x=0;x<cw*spp;x++){while(k<bp){a=(a<<8|u[s++])&0xffffff;k+=8;}out[q++]=a>>>(k-bp)&mk;k-=bp;}}}}}
  if(r.lin){const L=r.lin,m=L.length-1;for(let k=0;k<out.length;k++)out[k]=L[out[k]>m?m:out[k]];}return out;}

/* 數字 → half float（顯示卡吃得下、可以內插） */
const HB=new Uint16Array(512),HS=new Uint8Array(512),fv=new Float32Array(1),iv=new Uint32Array(fv.buffer);
for(let i=0;i<256;i++){const e=i-127;let b,s;if(e<-24){b=0;s=24;}else if(e<-14){b=0x400>>(-e-14);s=-e-1;}else if(e<=15){b=(e+15)<<10;s=13;}else{b=0x7bff;s=24;}HB[i]=b;HB[i|256]=b|0x8000;HS[i]=HS[i|256]=s;}
const half=f=>{fv[0]=f;const x=iv[0],e=x>>>23&0x1ff;return HB[e]+((x&0x7fffff)>>HS[e]);};
/* 每個位置（2×2）一張表：減黑、除白 */
function tables(r){const W=r.white;return[0,1,2,3].map(i=>{const b=r.black[i]||0,k=1/(W-b),t=new Float32Array(65536);for(let v=0;v<65536;v++)t[v]=Math.min(1,(v-b)*k);return t;});}
/* 一半大小：每 2×2 變一個點（不用猜顏色），預覽用 */
function toHalf(d,r){const[cx,cy,cw,ch]=r.crop,w=cw>>1,h=ch>>1,out=new Uint16Array(w*h*4).fill(0x3c00),T=tables(r);let o=0;
  if(r.spp===3){const t=[0,1,2].map(c=>{const b=r.black[c]||0,k=1/(r.white-b);return v=>Math.min(1,(v-b)*k);});for(let y=0;y<h;y++)for(let x=0;x<w;x++){const q=((cy+y*2)*r.W+cx+x*2)*3,n=r.W*3;for(let c=0;c<3;c++)out[o++]=half((t[c](d[q+c])+t[c](d[q+3+c])+t[c](d[q+n+c])+t[c](d[q+n+3+c]))*.25);o++;}return{w,h,data:out};}
  const f=r.cfa,R=f.indexOf(0),B=f.indexOf(2),G=[0,1,2,3].filter(i=>f[i]===1),of=i=>(i>>1)*r.W+(i&1),a=of(R),b=of(G[0]),c=of(G[1]),e=of(B),tr=T[R],t1=T[G[0]],t2=T[G[1]],tb=T[B];
  for(let y=0;y<h;y++){let q=(cy+y*2)*r.W+cx;for(let x=0;x<w;x++,q+=2){out[o++]=half(tr[d[q+a]]);out[o++]=half((t1[d[q+b]]+t2[d[q+c]])*.5);out[o++]=half(tb[d[q+e]]);o++;}}return{w,h,data:out};}
/* 完整大小：每個點只有一種顏色，另外兩種照「直的、橫的哪邊比較順」去補（自己寫的方向權重法：先算直橫兩種綠減色差，再用四個方向的平順程度加權）。y0、n＝只做這幾列（好幾個背景程式分著做） */
function toFull(d,r,y0,n){const[cx,cy,w,ch]=r.crop,out=new Uint16Array(w*n*3),W=r.W,H=r.H;
  if(r.spp===3){const t=[0,1,2].map(c=>{const b=r.black[c]||0;return[b,1/(r.white-b)];});let o=0;for(let y=0;y<n;y++){let q=((cy+y0+y)*W+cx)*3;for(let x=0;x<w;x++)for(let c=0;c<3;c++)out[o++]=half(Math.min(1,(d[q++]-t[c][0])*t[c][1]));}return out;}
  const T=tables(r),P=10,S=128,tw=w+P*2,f=r.cfa,wr=r.wb[0],wb=r.wb[2],gain=[wr,1,wb];const N=tw*(S+P*2),a=new Float32Array(N),dh=new Float32Array(N),dv=new Float32Array(N),gh=new Float32Array(N),gv=new Float32Array(N),bh=new Float32Array(N),bv=new Float32Array(N),dl=new Float32Array(N),g=new Float32Array(N),col=new Float32Array(tw);
  const box=(s,o,R)=>{/* 5×5 加總 */col.fill(0);for(let y=0;y<5;y++)for(let x=0;x<tw;x++)col[x]+=s[y*tw+x];for(let y=2;y<R-2;y++){let k=col[0]+col[1]+col[2]+col[3]+col[4];const q=y*tw;for(let x=2;x<tw-2;x++){o[q+x]=k;k+=(x+3<tw?col[x+3]:0)-col[x-2];}if(y<R-3)for(let x=0;x<tw;x++)col[x]+=s[(y+3)*tw+x]-s[(y-2)*tw+x];}};
  for(let ty=0;ty<n;ty+=S){const th=Math.min(S,n-ty),R=th+P*2;
    /* 先乘白平衡：三色在灰的地方一樣高，色差才平順 */
    for(let y=0;y<R;y++){let ry=cy+y0+ty+y-P;while(ry<0)ry+=2;while(ry>=H)ry-=2;const o=ry*W,q=y*tw;for(let x=0;x<tw;x++){let rx=cx+x-P;while(rx<0)rx+=2;while(rx>=W)rx-=2;const i=(ry&1)*2+(rx&1);a[q+x]=T[i][d[o+rx]]*gain[f[i]];}}
    const isG=(y,x)=>f[((cy+y0+ty+y-P)&1)*2+((cx+x-P)&1)]===1;
    for(let y=2;y<R-2;y++){const q=y*tw;let sg=isG(y,2)?1:-1;for(let x=2;x<tw-2;x++){const i=q+x,v=a[i];dh[i]=sg*(v-(a[i-1]+a[i+1])*.5-(v*2-a[i-2]-a[i+2])*.25);dv[i]=sg*(v-(a[i-tw]+a[i+tw])*.5-(v*2-a[i-tw*2]-a[i+tw*2])*.25);sg=-sg;}}
    for(let y=3;y<R-3;y++){const q=y*tw;for(let x=3;x<tw-3;x++){const i=q+x;gh[i]=Math.abs(dh[i-1]-dh[i+1]);gv[i]=Math.abs(dv[i-tw]-dv[i+tw]);}}
    box(gh,bh,R);box(gv,bv,R);
    for(let y=6;y<R-6;y++){const q=y*tw;for(let x=6;x<tw-6;x++){const i=q+x;if(isG(y,x)){g[i]=a[i];continue;}
        const e=1e-5;let wn=bv[i-tw*2]+e,ws=bv[i+tw*2]+e,ww=bh[i-2]+e,we=bh[i+2]+e;wn=1/(wn*wn);ws=1/(ws*ws);ww=1/(ww*ww);we=1/(we*we);
        const D=(wn*(dv[i]*.5+dv[i-tw]*.3+dv[i-tw*2]*.2)+ws*(dv[i]*.5+dv[i+tw]*.3+dv[i+tw*2]*.2)+ww*(dh[i]*.5+dh[i-1]*.3+dh[i-2]*.2)+we*(dh[i]*.5+dh[i+1]*.3+dh[i+2]*.2))/(wn+ws+ww+we);
        /* 過曝的地方不要補出奇怪的值 */dl[i]=D;g[i]=a[i]+D;}}
    for(let y=0;y<th;y++){let o=(ty+y)*w*3;const Y=y+P,q=Y*tw,oy=(cy+y0+ty+y)&1;for(let x=0;x<w;x++){const i=q+x+P,c=f[oy*2+((cx+x)&1)],G=g[i];let R1,B1;
        if(c===1){const hc=f[oy*2+((cx+x+1)&1)];const D1=(dl[i-1]+dl[i+1])*.5,D2=(dl[i-tw]+dl[i+tw])*.5;if(hc===0){R1=G-D1;B1=G-D2;}else{B1=G-D1;R1=G-D2;}}
        else{const n1=dl[i-tw-1],n2=dl[i+tw+1],n3=dl[i-tw+1],n4=dl[i+tw-1],w1=1/(Math.abs(n1-n2)+Math.abs(g[i-tw-1]-g[i+tw+1])*.5+.002),w2=1/(Math.abs(n3-n4)+Math.abs(g[i-tw+1]-g[i+tw-1])*.5+.002),D=((n1+n2)*w1+(n3+n4)*w2)*.5/(w1+w2);if(c===0){R1=a[i];B1=G-D;}else{B1=a[i];R1=G-D;}}
        out[o++]=half(R1<0?0:R1/wr>1?1:R1/wr);out[o++]=half(G<0?0:G>1?1:G);out[o++]=half(B1<0?0:B1/wb>1?1:B1/wb);}}}
  return out;}
self.rabyRawCore={sr2,parse,decode,toHalf,toFull,ljpeg,ifds,isTiff,sonyMat};
})(typeof self!=='undefined'?self:globalThis);

/* ---------- 背景程式 ---------- */
if(typeof window==='undefined'&&typeof importScripts==='function')self.onmessage=async e=>{const m=e.data,C=self.rabyRawCore;try{
  if(m.op==='info'){postMessage({id:m.id,info:C.parse(await m.file.arrayBuffer())});return;}
  if(m.op==='rows'){const d=C.toFull(m.d,m.r,m.y0,m.n);postMessage({id:m.id,data:d},[d.buffer]);return;}
  const b=await m.file.arrayBuffer(),r=C.parse(b);if(r.jpgOnly){postMessage({id:m.id,info:r});return;}
  let d;try{d=C.decode(b,r);}catch(x){r.jpgOnly=true;r.why=String(x.message||x);postMessage({id:m.id,info:r});return;}
  if(m.op==='mosaic')postMessage({id:m.id,info:r,d},[d.buffer]);else{const h=C.toHalf(d,r);postMessage({id:m.id,info:r,half:h},[h.data.buffer]);}}catch(x){postMessage({id:m.id,err:String(x&&x.message||x)});}};

/* ---------- 主畫面：把相機原檔變成看得到的照片 ----------
   rabyRaw.is(檔)、open(檔)＝讀進來（一半大小的原始資料放記憶體，R）、render(R,{exp,temp,tint,hi,sh},長邊)＝照設定沖成一張畫布、full(檔,R,設定)＝完整解析度。
   曝光、色溫、色調、亮部、陰影在這裡用原始資料算（拉亮、救亮部才不會斷階）；其他滑桿照舊在 lr.js 的著色器。 */
if(typeof window!=='undefined')window.rabyRaw=(function(){
  const SRC=(document.currentScript&&document.currentScript.src)||'shared/raw.js',EXT=/\.(arw|sr2|srf|dng|cr2|cr3|crw|nef|nrw|raf|orf|rw2|pef|srw|rwl|3fr|iiq|erf|mrw|x3f)$/i,is=f=>!!f&&EXT.test(f.name||'');
  let pool=[],seq=0,idle=0;const wait=[];
  function run(m,tr){return new Promise((ok,no)=>{wait.push({m:{...m,id:++seq},tr,ok,no});next();});}
  function next(){clearTimeout(idle);const max=Math.max(2,Math.min(4,(navigator.hardwareConcurrency||4)-1));while(wait.length){let w=pool.find(w=>!w.job);if(!w&&pool.length<max){w=new Worker(SRC);pool.push(w);}if(!w)return;const q=w.job=wait.shift();const end=()=>{w.job=null;next();};
      w.onmessage=e=>{end();e.data.err?q.no(new Error(e.data.err)):q.ok(e.data);};w.onerror=e=>{pool=pool.filter(x=>x!==w);w.terminate();q.no(new Error('背景讀取失敗'));next();};w.postMessage(q.m,q.tr||[]);}
    idle=setTimeout(()=>{if(!wait.length&&!pool.some(w=>w.job)){pool.forEach(w=>w.terminate());pool=[];}},30000);}
  /* 顯示卡 */
  const FS=`#version 300 es
precision highp float;precision highp sampler2D;uniform sampler2D t,gf;uniform mat3 M;uniform vec3 wb;uniform float k,wn,hi,sh,ln,ls,cub;uniform float lr[16],lg[16],lb[16];uniform vec4 rg;uniform vec2 dim,ar,off;out vec4 o;
float kn(float f[16],float r){float x=r*(ln-1.)-.5;int i=int(clamp(floor(x),0.,ln-2.));return mix(f[i],f[i+1],clamp(x-float(i),0.,1.));}
vec3 tx(vec2 u){vec2 q=vec2(u.x,(u.y-rg.x)/rg.y);if(cub<.5)return texture(t,q).rgb;vec2 s=vec2(textureSize(t,0)),p=q*s-.5,f=fract(p),b=floor(p)+.5;vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2,a=(b-1.)/s,c=(b+w2/w12)/s,d=(b+2.)/s;
 vec3 r=texture(t,vec2(c.x,a.y)).rgb*w12.x*w0.y+texture(t,vec2(a.x,c.y)).rgb*w0.x*w12.y+texture(t,c).rgb*w12.x*w12.y+texture(t,vec2(d.x,c.y)).rgb*w3.x*w12.y+texture(t,vec2(c.x,d.y)).rgb*w12.x*w3.y;return clamp(r/(w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y),0.,1.);}
vec3 tone(vec3 z){z=z*z/(z+.011);vec3 y=z/sqrt(1.+z*z);return y*(1.+wn*y*y);}
float h1(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec2 g=gl_FragCoord.xy+off,u=g/dim;vec3 c;vec2 v=u;if(ln>1.){vec2 d=(u-.5)*ls;float r=length(d*ar);float a=kn(lg,r);v=.5+d*a;if(lr[0]==lg[0]&&lr[int(ln)-1]==lg[int(ln)-1])c=tx(.5+d*a);else c=vec3(tx(.5+d*kn(lr,r)).r,tx(.5+d*a).g,tx(.5+d*kn(lb,r)).b);}else c=tx(u);
 float mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b)),md=c.r+c.g+c.b-mx-mn,q=smoothstep(.9,1.,mx)*smoothstep(.35,.8,md);c*=wb;c=mix(c,vec3(max(c.r,max(c.g,c.b))),q);
 vec3 z=max(M*c,0.)*k;float L=dot(z,vec3(.2126,.7152,.0722))+1e-6,ev=log2(L/.2);
 if(hi!=0.||sh!=0.){/* 亮部、陰影看「附近一帶」的亮度決定，細節的明暗差才留得住（gf＝保留邊緣的平均，斜率＋位移） */vec2 q=texture(gf,v).rg;float n=log2(L/k),b=clamp(q.x*n+q.y,-30.,10.)+log2(k/.2),e=0.;
  if(hi!=0.)e+=hi*smoothstep(-1.2,3.4,b)*(hi<0.?2.1:1.2);if(sh!=0.)e+=sh*(1.-smoothstep(-5.2,.4,b))*(sh>0.?2.:1.6)*smoothstep(-12.,-7.,b);z*=exp2(e);L=dot(z,vec3(.2126,.7152,.0722))+1e-6;}
 vec3 p=tone(z),e=z*(tone(vec3(L)).x/L);p=mix(p,min(e,1.),.35);p=clamp(p,0.,1.);p=mix(p*12.92,1.055*pow(max(p,1e-6),vec3(1./2.4))-.055,step(.0031308,p));o=vec4(p+(h1(g)-.5)/255.,1.);}`;
  let GLX=null;function gx(){if(GLX!==null)return GLX;GLX=false;try{const cv=document.createElement('canvas'),gl=cv.getContext('webgl2',{alpha:false,antialias:false,depth:false,preserveDrawingBuffer:true});if(!gl)return false;if(!gl.getExtension('EXT_color_buffer_float')&&!gl.getExtension('EXT_color_buffer_half_float'))return false;
      const sh=(ty,s)=>{const x=gl.createShader(ty);gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(x));return x;},p=gl.createProgram();gl.attachShader(p,sh(gl.VERTEX_SHADER,'#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));gl.attachShader(p,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));gl.useProgram(p);
      const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);const l=gl.getAttribLocation(p,'p');gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,2,gl.FLOAT,false,0,0);const U={};GLX={cv,gl,max:gl.getParameter(gl.MAX_TEXTURE_SIZE),tex:[],U:n=>n in U?U[n]:(U[n]=gl.getUniformLocation(p,n))};cv.addEventListener('webglcontextlost',e=>{e.preventDefault();GLX=null;});}catch(e){console.warn('RAW',e);GLX=false;}return GLX;}
  /* 共用的設定；y 由下往上，所以畫的時候上下倒過來，貼到 2D 畫布再翻回來 */
  function setup(G,R,o,W,H){const{gl,U}=G,i=R.info,T=o.temp/100,N=o.tint/100,w3=[i.wb[0]*Math.pow(1+T*.22,2.2)*Math.pow(1+N*.06,2.2),Math.pow(1-N*.16,2.2),i.wb[2]*Math.pow(1-T*.22,2.2)*Math.pow(1+N*.06,2.2)],m=i.rgb;
    /* 色溫只改顏色、不改整體亮度 */const lm=w3[0]/i.wb[0]*.2126+w3[1]*.7152+w3[2]/i.wb[2]*.0722;gl.uniform3f(U('wb'),w3[0]/lm,w3[1]/lm,w3[2]/lm);gl.uniformMatrix3fv(U('M'),false,[m[0],m[3],m[6],m[1],m[4],m[7],m[2],m[5],m[8]]);
    gl.uniform1f(U('k'),R.k*Math.pow(2,o.exp/100));const s=R.k/Math.sqrt(1+R.k*R.k);gl.uniform1f(U('wn'),1/s-1);gl.uniform1f(U('hi'),o.hi/100);gl.uniform1f(U('sh'),o.sh/100);gl.uniform2f(U('dim'),W,H);
    const L=i.lens,n=L?L.d.length:0,D=Math.hypot(i.w,i.h)/2;gl.uniform2f(U('ar'),i.w/D,i.h/D);gl.uniform1f(U('ln'),n);if(n){const f=a=>{const r=new Float32Array(16).fill(a[n-1]);r.set(a);return r;},at=r=>{const x=r*(n-1)-.5,j=Math.max(0,Math.min(n-2,Math.floor(x)));return L.d[j]+(L.d[j+1]-L.d[j])*Math.max(0,Math.min(1,x-j));};
      /* 校正後放大到剛好不露邊（四邊取最外面那點） */let mx=0;for(let j=0;j<=20;j++){const q=j/20;mx=Math.max(mx,at(Math.hypot(i.w*q/2,i.h/2)/D),at(Math.hypot(i.w/2,i.h*q/2)/D));}gl.uniform1f(U('ls'),1/mx);
      gl.uniform1fv(U('lg'),f(L.d));gl.uniform1fv(U('lr'),f(L.c?L.d.map((v,j)=>v*L.c[j]):L.d));gl.uniform1fv(U('lb'),f(L.c?L.d.map((v,j)=>v*L.c[n+j]):L.d));}}
  function mkTex(gl,mip){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mip?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);return t;}
  /* 亮部、陰影用的「附近亮度」：縮到長邊 480，對數亮度做導向濾波，存成斜率 a、位移 b */
  const HF=v=>{const e=v>>10&31,f=v&1023;return v&32768?0:e?Math.pow(2,e-15)*(1+f/1024):f*5.96e-8;};
  function guide(R){if(R.gf)return R.gf;const h=R.half,m=R.info.rgb,q=Math.max(1,Math.ceil(Math.max(h.w,h.h)/480)),w=Math.max(1,Math.floor(h.w/q)),H=Math.max(1,Math.floor(h.h/q)),n=w*H,I=new Float32Array(n),st=Math.max(1,q>>1),wb=R.info.wb,Y=[0,1,2].map(k=>(.2126*m[k]+.7152*m[3+k]+.0722*m[6+k])*wb[k]);
    for(let y=0;y<H;y++)for(let x=0;x<w;x++){let s=0,c=0;for(let a=0;a<q;a+=st)for(let d=0;d<q;d+=st){const p=((y*q+a)*h.w+x*q+d)*4;s+=Y[0]*HF(h.data[p])+Y[1]*HF(h.data[p+1])+Y[2]*HF(h.data[p+2]);c++;}I[y*w+x]=Math.log2(Math.max(s/c,0)+1e-5);}
    const rad=Math.max(2,Math.round(Math.max(w,H)*.045)),box=(A)=>{const T=new Float32Array(n),O=new Float32Array(n);for(let y=0;y<H;y++){let s=0,c=0;const o=y*w;for(let x=0;x<Math.min(rad,w);x++){s+=A[o+x];c++;}for(let x=0;x<w;x++){if(x+rad<w){s+=A[o+x+rad];c++;}if(x-rad>0){s-=A[o+x-rad-1];c--;}T[o+x]=s/c;}}
      for(let x=0;x<w;x++){let s=0,c=0;for(let y=0;y<Math.min(rad,H);y++){s+=T[y*w+x];c++;}for(let y=0;y<H;y++){if(y+rad<H){s+=T[(y+rad)*w+x];c++;}if(y-rad>0){s-=T[(y-rad-1)*w+x];c--;}O[y*w+x]=s/c;}}return O;};
    const M=box(I),Q=box(I.map(v=>v*v)),a=new Float32Array(n),b=new Float32Array(n);for(let i=0;i<n;i++){const v=Math.max(0,Q[i]-M[i]*M[i]);a[i]=v/(v+1.1);b[i]=M[i]*(1-a[i]);}const A=box(a),B=box(b),d=new Float32Array(n*2);for(let i=0;i<n;i++){d[i*2]=A[i];d[i*2+1]=B[i];}return R.gf={w,h:H,d};}
  function gfTex(G,R){const{gl,U}=G;gl.activeTexture(gl.TEXTURE1);if(G.gr!==R){if(G.gt)gl.deleteTexture(G.gt);const g=guide(R);G.gt=mkTex(gl,false);gl.pixelStorei(gl.UNPACK_ALIGNMENT,4);gl.texImage2D(gl.TEXTURE_2D,0,gl.RG16F,g.w,g.h,0,gl.RG,gl.FLOAT,g.d);G.gr=R;}else gl.bindTexture(gl.TEXTURE_2D,G.gt);gl.activeTexture(gl.TEXTURE0);gl.uniform1i(U('gf'),1);}
  function texOf(G,R){const{gl}=G,x=G.tex.find(x=>x.R===R);if(x){G.tex=G.tex.filter(y=>y!==x);G.tex.push(x);gl.bindTexture(gl.TEXTURE_2D,x.t);return;}while(G.tex.length>=2)gl.deleteTexture(G.tex.shift().t);const t=mkTex(gl,true),h=R.half;gl.pixelStorei(gl.UNPACK_ALIGNMENT,2);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,h.w,h.h,0,gl.RGBA,gl.HALF_FLOAT,h.data);gl.generateMipmap(gl.TEXTURE_2D);G.tex.push({R,t});}
  /* 轉正：把沒轉的畫布照相機的方向貼到新畫布 */
  const OR={1:[1,0,0,1,0,0],2:[-1,0,0,1,1,0],3:[-1,0,0,-1,1,1],4:[1,0,0,-1,0,1],5:[0,1,1,0,0,0],6:[0,1,-1,0,1,0],7:[0,-1,-1,0,1,1],8:[0,-1,1,0,0,1]};
  const outCv=(R,w,h)=>{const sw=R.info.orient>4,c=document.createElement('canvas');c.width=sw?h:w;c.height=sw?w:h;const x=c.getContext('2d'),m=OR[R.info.orient]||OR[1];x.setTransform(m[0],m[1],m[2],m[3],m[4]*c.width,m[5]*c.height);return{c,x};};
  const Z={exp:0,temp:0,tint:0,hi:0,sh:0},norm=o=>{const r={};for(const k in Z)r[k]=+(o&&o[k])||0;return r;};
  function render(R,o,side){const G=gx();if(!G)return null;o=norm(o);const h=R.half,q=Math.min(1,(side||1e9)/Math.max(h.w,h.h)),w=Math.max(1,Math.round(h.w*q)),H=Math.max(1,Math.round(h.h*q)),key=JSON.stringify(o)+w;if(R.last&&R.last.key===key)return R.last.c;
    const{gl,cv,U}=G;if(cv.width!==w)cv.width=w;if(cv.height!==H)cv.height=H;gl.viewport(0,0,w,H);texOf(G,R);setup(G,R,o,w,H);if(o.hi||o.sh)gfTex(G,R);else gl.uniform1i(U('gf'),1);gl.uniform1f(U('cub'),0);gl.uniform2f(U('off'),0,0);gl.uniform4f(U('rg'),0,1,0,0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    const{c,x}=outCv(R,w,H);x.transform(1,0,0,-1,0,H);x.drawImage(cv,0,0);x.setTransform(1,0,0,1,0,0);R.last={key,c};return c;}
  /* 打開時的亮度跟相機螢幕上看到的一樣：拿檔案裡相機自己的小圖當標準，找一個倍數讓中間亮度對上 */
  async function level(R,file){const i=R.info;R.k=2.9*Math.pow(2,i.be||0);if(!i.jpg)return;try{const gw=48,gh=32,b=await createImageBitmap(file.slice(i.jpg.p,i.jpg.p+i.jpg.l,'image/jpeg'),{resizeWidth:gw,resizeHeight:gh,resizeQuality:'high',imageOrientation:'none'}),c=document.createElement('canvas');c.width=gw;c.height=gh;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(b,0,0);b.close();const px=x.getImageData(0,0,gw,gh).data,h=R.half,A=[],m=i.rgb;
      const f16=v=>{const e=v>>10&31,f=v&1023;return e?Math.pow(2,e-15)*(1+f/1024):f*5.96e-8;},lin=v=>v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);
      for(let y=2;y<gh-2;y++)for(let X=2;X<gw-2;X++){const s=[0,0,0],x0=X*h.w/gw,y0=y*h.h/gh;let n=0;for(let a=0;a<6;a++)for(let d=0;d<6;d++){const q=(Math.floor(y0+(a+.5)/6*h.h/gh)*h.w+Math.floor(x0+(d+.5)/6*h.w/gw))*4;for(let k=0;k<3;k++)s[k]+=f16(h.data[q+k]);n++;}const v=s.map((q,k)=>q/n*i.wb[k]),L=.2126*(m[0]*v[0]+m[1]*v[1]+m[2]*v[2])+.7152*(m[3]*v[0]+m[4]*v[1]+m[5]*v[2])+.0722*(m[6]*v[0]+m[7]*v[1]+m[8]*v[2]);
          const q=(y*gw+X)*4,Y=.2126*lin(px[q]/255)+.7152*lin(px[q+1]/255)+.0722*lin(px[q+2]/255);if(L>0&&L<.5&&Y>.015&&Y<.85)A.push([L,Y]);}
      if(A.length<60)return;const med=k=>{const r=A.map(([L,Y])=>{let z=L*k;z=z*z/(z+.011);let y=z/Math.sqrt(1+z*z);return Math.log(Y/y);}).sort((a,b)=>a-b);return r[r.length>>1];};let lo=.5,hi=16;for(let n=0;n<18;n++){const k=Math.sqrt(lo*hi);med(k)>0?lo=k:hi=k;}R.k=Math.sqrt(lo*hi);}catch(e){}}
  const shrink=async(b,c)=>{const k=c/Math.max(b.width,b.height);return k<1?createImageBitmap(b,{resizeWidth:Math.max(1,Math.round(b.width*k)),resizeHeight:Math.max(1,Math.round(b.height*k)),resizeQuality:'high'}):null;};
  /* 只能用相機存的 JPG 時 */
  async function jpgOf(file,i){if(!i.jpg)throw new Error('這種相機原檔讀不出來');let b=await createImageBitmap(file.slice(i.jpg.p,i.jpg.p+i.jpg.l,'image/jpeg'),{imageOrientation:'from-image'});if((i.orient===6||i.orient===8)&&b.width>b.height){const{c,x}=outCv({info:i},b.width,b.height);x.drawImage(b,0,0);b.close();b=await createImageBitmap(c);}return b;}
  async function open(file,cap,sm){const m=await run({op:'open',file}),i=m.info;let R=null,b;if(!i.jpgOnly&&gx()){R={info:i,half:m.half,k:1,last:null};await level(R,file);b=await createImageBitmap(render(R,Z));R.last=null;}else b=await jpgOf(file,i);
    const sw=i.orient>4,ow=R?(sw?i.h:i.w):b.width,oh=R?(sw?i.w:i.h):b.height;const c=await shrink(b,cap||4096);if(c){b.close();b=c;}return{bm:b,sm:sm?await shrink(b,sm):null,ow,oh,w:b.width,h:b.height,raw:R,exif:i.exif,jpgOnly:!R,why:i.why||''};}
  /* 完整解析度：補色分給好幾個背景程式，再一段一段交給顯示卡沖出來 */
  async function full(file,R,o){const G=gx();if(!G)return null;const m=await run({op:'mosaic',file}),i=m.info;if(i.jpgOnly)return null;const n=512,parts=[],P=16,W=i.W,sp=i.spp,k=R.k;
    if(i.w>G.max)return null;for(let y=0;y<i.h;y+=n){const c=Math.min(n,i.h-y);let a=Math.max(0,i.crop[1]+y-P)&~1,b=Math.min(i.H,i.crop[1]+y+c+P);const d=m.d.slice(a*W*sp,b*W*sp);parts.push(run({op:'rows',d,r:{...i,H:b-a,crop:[i.crop[0],i.crop[1]+y-a,i.w,c],lin:null,jpg:null},y0:0,n:c},[d.buffer]));}m.d=null;const D=(await Promise.all(parts)).map(q=>q.data);
    const{gl,cv,U}=G,{c:out,x}=outCv(R,i.w,i.h);o=norm(o);if(o.hi||o.sh)gfTex(G,R);else gl.uniform1i(U('gf'),1);const S=768,L=i.lens,mg=L?Math.ceil(Math.max(...L.d.map(v=>Math.abs(v-1)))*2.2*Math.hypot(i.w,i.h)/2)+8:4;
    for(let y=0;y<i.h;y+=S){const c=Math.min(S,i.h-y),a=Math.max(0,y-mg),b=Math.min(i.h,y+c+mg),t=mkTex(gl,false);gl.pixelStorei(gl.UNPACK_ALIGNMENT,2);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGB16F,i.w,b-a);for(let j=Math.floor(a/n);j*n<b;j++){const f=Math.max(a,j*n),e=Math.min(b,(j+1)*n,i.h);gl.texSubImage2D(gl.TEXTURE_2D,0,0,f-a,i.w,e-f,gl.RGB,gl.HALF_FLOAT,D[j].subarray((f-j*n)*i.w*3,(e-j*n)*i.w*3));}
      cv.width=i.w;cv.height=c;gl.viewport(0,0,i.w,c);setup(G,{info:i,k},o,i.w,i.h);gl.uniform1f(U('cub'),L?1:0);gl.uniform2f(U('off'),0,y);gl.uniform4f(U('rg'),a/i.h,(b-a)/i.h,0,0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);x.save();x.transform(1,0,0,-1,0,y+c);x.drawImage(cv,0,0);x.restore();gl.deleteTexture(t);if(y)await new Promise(r=>setTimeout(r));}
    cv.width=cv.height=1;return out;}
  /* 匯出 JPG 用的拍攝資訊（EXIF APP1） */
  function exifSeg(e){const A=[],B=[],asc=s=>{const u=new TextEncoder().encode(String(s));const r=new Uint8Array(u.length+1);r.set(u);return r;},rat=(v,sg)=>{const r=new Uint8Array(8),d=new DataView(r.buffer);let n,q;if(v>0&&v<.4){n=1000;q=Math.round(1000/v);if(Math.abs(1/v-Math.round(1/v))<.05){n=1;q=Math.round(1/v);}}else{q=100;n=Math.round(v*100);}sg?d.setInt32(0,n,true):d.setUint32(0,n,true);d.setUint32(4,q,true);return r;},sh=v=>new Uint8Array([v&255,v>>8&255]);
    if(e.make)A.push([0x10f,2,asc(e.make)]);if(e.model)A.push([0x110,2,asc(e.model)]);A.push([0x112,3,sh(1)]);if(e.t)B.push([0x829a,5,rat(e.t)]);if(e.f)B.push([0x829d,5,rat(e.f)]);if(e.iso)B.push([0x8827,3,sh(Math.min(65535,e.iso))]);if(e.date)B.push([0x9003,2,asc(e.date)]);if(e.ev!=null)B.push([0x9204,10,rat(e.ev,1)]);if(e.fl)B.push([0x920a,5,rat(e.fl)]);if(e.fl35)B.push([0xa405,3,sh(e.fl35)]);if(e.lens)B.push([0xa434,2,asc(e.lens)]);
    const out=[];const w=(p,n,v)=>{for(let i=0;i<n;i++)out[p+i]=v>>>(8*i)&255;},ifd=(L,o)=>{let x=o+2+L.length*12+4;w(o,2,L.length);L.forEach(([id,ty,d],i)=>{const p=o+2+i*12;w(p,2,id);w(p+2,2,ty);w(p+4,4,ty===2?d.length:ty===4?1:d.length/(ty===3?2:8));if(ty===4)w(p+8,4,d);else if(d.length<=4){w(p+8,4,0);d.forEach((v,j)=>out[p+8+j]=v);}else{w(p+8,4,x);d.forEach((v,j)=>out[x+j]=v);x+=d.length;if(x&1)out[x++]=0;}});w(o+2+L.length*12,4,0);return x;};
    w(0,2,0x4949);w(2,2,42);w(4,4,8);A.push([0x8769,4,0]);const end=ifd(A,8);A[A.length-1][2]=end;ifd(A,8);const n=ifd(B,end);for(let i=0;i<n;i++)out[i]=out[i]||0;const len=n+8,r=new Uint8Array(len+2);r.set([255,0xe1,len>>8,len&255,69,120,105,102,0,0]);r.set(out,10);return r;}
  /* 給其他工具：沖成一張原尺寸的 JPG（帶拍攝資訊） */
  async function toJpg(file){const q=await open(file,1e9,0);let c=null;if(q.raw)c=await full(file,q.raw,null);if(!c){c=document.createElement('canvas');c.width=q.w;c.height=q.h;c.getContext('2d').drawImage(q.bm,0,0);}q.bm.close();
    const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.95));c.width=c.height=1;let P=[b];if(q.exif){const d=new Uint8Array(await b.arrayBuffer()),at=d[2]===255&&d[3]===0xe0?4+(d[4]<<8|d[5]):2;P=[d.subarray(0,at),exifSeg(q.exif),d.subarray(at)];}return new File(P,file.name.replace(/\.[^.]+$/,'')+'.jpg',{type:'image/jpeg',lastModified:file.lastModified});}
  return{is,toJpg,exifSeg,info:async f=>(await run({op:'info',file:f})).info,open,render,full,EXT,ZERO:Z,ready:()=>!!gx(),accept:'.arw,.sr2,.dng,.cr2,.cr3,.nef,.nrw,.raf,.orf,.rw2,.pef,.srw'};})();
