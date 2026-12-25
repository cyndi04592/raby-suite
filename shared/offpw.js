'use strict';
/* 有密碼的 Office 檔案。全部在瀏覽器裡算，密碼不存、不外傳。
   rabyOffPw.is(Uint8Array)＝是不是加了密碼的新格式（.docx／.xlsx／.pptx）
   rabyOffPw.open(Uint8Array,密碼) → Uint8Array（解開的檔案）；密碼不對丟 {needPw:true}
   rabyOffPw.seal(Blob,密碼) → Blob（跟 Word、Excel 2013 以後一樣的 AES-256）
   rabyOffPw.xls(流,密碼)、doc(各個流,密碼)＝舊的 .xls／.doc */
window.rabyOffPw=(function(){
const W=n=>{const b=new Uint8Array(4);new DataView(b.buffer).setUint32(0,n>>>0,true);return b;};
const cat=(...L)=>{let n=0;for(const x of L)n+=x.length;const o=new Uint8Array(n);n=0;for(const x of L){o.set(x,n);n+=x.length;}return o;};
const u16=s=>{const o=new Uint8Array(s.length*2);for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);o[i*2]=c&255;o[i*2+1]=c>>8;}return o;};
const same=(a,b,n)=>{for(let i=0;i<n;i++)if(a[i]!==b[i])return false;return true;};
const b64=u=>btoa(String.fromCharCode(...u)),un64=s=>Uint8Array.from(atob(s||''),c=>c.charCodeAt(0));
const rnd=n=>crypto.getRandomValues(new Uint8Array(n));
const bad=()=>Object.assign(new Error('密碼不對'),{needPw:true});
/* ===== 雜湊：要連續算十萬次，瀏覽器內建的每次都要等，自己算快很多 ===== */
const PR=(()=>{const L=[];for(let n=2;L.length<80;n++)if(L.every(p=>n%p))L.push(n);return L;})();
const root=(p,k,bits)=>{/* p 的 k 次方根，小數部分的前 64 位元 */const N=BigInt(p)<<BigInt(64*k);let lo=0n,hi=BigInt(p+1)<<64n;while(hi-lo>1n){const m=(lo+hi)>>1n;let q=m;for(let i=1;i<k;i++)q*=m;if(q<=N)lo=m;else hi=m;}return lo&0xFFFFFFFFFFFFFFFFn;};
const K5=new Int32Array(160);PR.forEach((p,i)=>{const v=root(p,3);K5[i*2]=Number(v>>32n)|0;K5[i*2+1]=Number(v&0xFFFFFFFFn)|0;});
const iv5=L=>{const o=new Int32Array(16);L.forEach((v,i)=>{o[i*2]=Number(v>>32n)|0;o[i*2+1]=Number(v&0xFFFFFFFFn)|0;});return o;};
const I512=iv5(PR.slice(0,8).map(p=>root(p,2))),I384=iv5(PR.slice(8,16).map(p=>root(p,2))),I256=PR.slice(0,8).map(p=>Number(root(p,2)>>32n)|0),K2=PR.slice(0,64).map(p=>Number(root(p,3)>>32n)|0);
const pad=(m,bs,be,ln)=>{const n=Math.ceil((m.length+1+ln)/bs)*bs,o=new Uint8Array(n),d=new DataView(o.buffer);o.set(m);o[m.length]=128;if(be){d.setUint32(n-4,(m.length*8)>>>0);d.setUint32(n-8,Math.floor(m.length/536870912));}else{d.setUint32(n-8,(m.length*8)>>>0,true);d.setUint32(n-4,Math.floor(m.length/536870912),true);}return[o,d];};
const w5=new Int32Array(160);
function sha5(m,iv,len){const[,d]=pad(m,128,1,16),H=Int32Array.from(iv),n=d.byteLength,w=w5;
  for(let p=0;p<n;p+=128){for(let i=0;i<32;i++)w[i]=d.getInt32(p+i*4);
    for(let i=32;i<160;i+=2){const ah=w[i-30],al=w[i-29],bh=w[i-4],bl=w[i-3];
      const s0h=((ah>>>1)|(al<<31))^((ah>>>8)|(al<<24))^(ah>>>7),s0l=((al>>>1)|(ah<<31))^((al>>>8)|(ah<<24))^((al>>>7)|(ah<<25));
      const s1h=((bh>>>19)|(bl<<13))^((bl>>>29)|(bh<<3))^(bh>>>6),s1l=((bl>>>19)|(bh<<13))^((bh>>>29)|(bl<<3))^((bl>>>6)|(bh<<26));
      const l=(w[i-31]>>>0)+(s0l>>>0)+(w[i-13]>>>0)+(s1l>>>0);w[i+1]=l|0;w[i]=(w[i-32]+s0h+w[i-14]+s1h+Math.floor(l/4294967296))|0;}
    let[ah,al,bh,bl,ch,cl,dh,dl,eh,el,fh,fl,gh,gl,hh,hl]=H;
    for(let i=0;i<160;i+=2){const S1h=((eh>>>14)|(el<<18))^((eh>>>18)|(el<<14))^((el>>>9)|(eh<<23)),S1l=((el>>>14)|(eh<<18))^((el>>>18)|(eh<<14))^((eh>>>9)|(el<<23));
      const l1=(hl>>>0)+(S1l>>>0)+(((el&fl)^(~el&gl))>>>0)+(K5[i+1]>>>0)+(w[i+1]>>>0),t1l=l1|0,t1h=(hh+S1h+((eh&fh)^(~eh&gh))+K5[i]+w[i]+Math.floor(l1/4294967296))|0;
      const S0h=((ah>>>28)|(al<<4))^((al>>>2)|(ah<<30))^((al>>>7)|(ah<<25)),S0l=((al>>>28)|(ah<<4))^((ah>>>2)|(al<<30))^((ah>>>7)|(al<<25));
      const l2=(S0l>>>0)+(((al&bl)^(al&cl)^(bl&cl))>>>0),t2h=(S0h+((ah&bh)^(ah&ch)^(bh&ch))+Math.floor(l2/4294967296))|0;
      hh=gh;hl=gl;gh=fh;gl=fl;fh=eh;fl=el;const l3=(dl>>>0)+(t1l>>>0);eh=(dh+t1h+Math.floor(l3/4294967296))|0;el=l3|0;dh=ch;dl=cl;ch=bh;cl=bl;bh=ah;bl=al;const l4=(t1l>>>0)+((l2|0)>>>0);ah=(t1h+t2h+Math.floor(l4/4294967296))|0;al=l4|0;}
    const V=[ah,al,bh,bl,ch,cl,dh,dl,eh,el,fh,fl,gh,gl,hh,hl];for(let i=0;i<16;i+=2){const l=(H[i+1]>>>0)+(V[i+1]>>>0);H[i]=(H[i]+V[i]+Math.floor(l/4294967296))|0;H[i+1]=l|0;}}
  const o=new Uint8Array(64),q=new DataView(o.buffer);for(let i=0;i<16;i++)q.setInt32(i*4,H[i]);return len===64?o:o.slice(0,len);}
const R=(x,n)=>(x<<n)|(x>>>(32-n));
function sha256(m){const[,d]=pad(m,64,1,8),H=[...I256],w=new Int32Array(64);for(let p=0;p<d.byteLength;p+=64){for(let i=0;i<16;i++)w[i]=d.getInt32(p+i*4);for(let i=16;i<64;i++){const a=w[i-15],b=w[i-2];w[i]=(w[i-16]+(R(a,25)^R(a,14)^(a>>>3))+w[i-7]+(R(b,15)^R(b,13)^(b>>>10)))|0;}
    let[a,b,c,e0,e,f,g,h]=H;for(let i=0;i<64;i++){const t=(h+(R(e,26)^R(e,21)^R(e,7))+((e&f)^(~e&g))+K2[i]+w[i])|0,u=((R(a,30)^R(a,19)^R(a,10))+((a&b)^(a&c)^(b&c)))|0;h=g;g=f;f=e;e=(e0+t)|0;e0=c;c=b;b=a;a=(t+u)|0;}[a,b,c,e0,e,f,g,h].forEach((v,i)=>H[i]=(H[i]+v)|0);}
  const o=new Uint8Array(32),q=new DataView(o.buffer);H.forEach((v,i)=>q.setInt32(i*4,v));return o;}
function sha1(m){const[,d]=pad(m,64,1,8),w=new Int32Array(80);let A=0x67452301,B=0xEFCDAB89|0,C=0x98BADCFE|0,D=0x10325476,E=0xC3D2E1F0|0;for(let p=0;p<d.byteLength;p+=64){for(let i=0;i<16;i++)w[i]=d.getInt32(p+i*4);for(let i=16;i<80;i++)w[i]=R(w[i-3]^w[i-8]^w[i-14]^w[i-16],1);
    let a=A,b=B,c=C,e=D,f=E;for(let i=0;i<80;i++){const t=(R(a,5)+f+w[i]+(i<20?((b&c)|(~b&e))+0x5A827999:i<40?(b^c^e)+0x6ED9EBA1:i<60?((b&c)|(b&e)|(c&e))+0x8F1BBCDC:(b^c^e)+0xCA62C1D6))|0;f=e;e=c;c=R(b,30);b=a;a=t;}A=(A+a)|0;B=(B+b)|0;C=(C+c)|0;D=(D+e)|0;E=(E+f)|0;}
  const o=new Uint8Array(20),q=new DataView(o.buffer);[A,B,C,D,E].forEach((v,i)=>q.setInt32(i*4,v));return o;}
const S5=[7,12,17,22,5,9,14,20,4,11,16,23,6,10,15,21],T5=Array.from({length:64},(_,i)=>Math.floor(Math.abs(Math.sin(i+1))*4294967296)|0);
function md5(m){const[,d]=pad(m,64,0,8);let A=0x67452301,B=0xEFCDAB89|0,C=0x98BADCFE|0,D=0x10325476;for(let p=0;p<d.byteLength;p+=64){let a=A,b=B,c=C,e=D;for(let i=0;i<64;i++){const r=i>>4,f=r===0?(b&c)|(~b&e):r===1?(e&b)|(~e&c):r===2?b^c^e:c^(b|~e),g=r===0?i:r===1?(5*i+1)&15:r===2?(3*i+5)&15:(7*i)&15,t=e;e=c;c=b;b=(b+R((a+f+T5[i]+d.getInt32(p+g*4,true))|0,S5[r*4+(i&3)]))|0;a=t;}A=(A+a)|0;B=(B+b)|0;C=(C+c)|0;D=(D+e)|0;}
  const o=new Uint8Array(16),q=new DataView(o.buffer);[A,B,C,D].forEach((v,i)=>q.setInt32(i*4,v,true));return o;}
const HF={SHA512:m=>sha5(m,I512,64),SHA384:m=>sha5(m,I384,48),SHA256:sha256,SHA1:sha1,MD5:md5};
/* 一直算 n 次；每算一段就讓畫面動一下 */
async function spin(H,h,n){const L=h.length,b=new Uint8Array(4+L),d=new DataView(b.buffer);for(let i=0;i<n;i++){d.setUint32(0,i,true);b.set(h,4);h=H(b);if((i&16383)===16383)await new Promise(r=>setTimeout(r,0));}return h;}
/* ===== AES（CBC、不補位；瀏覽器內建的一定要補位，所以繞一下） ===== */
const key=(k,u)=>crypto.subtle.importKey('raw',k,'AES-CBC',false,u),Z16=new Uint8Array(16);
const enc=async(k,iv,x)=>new Uint8Array(await crypto.subtle.encrypt({name:'AES-CBC',iv},k,x)).subarray(0,x.length);
const dec=async(k,iv,x)=>{const n=x.length&~15;if(!n)return new Uint8Array(0);const l=x.subarray(n-16,n),p=new Uint8Array(await crypto.subtle.encrypt({name:'AES-CBC',iv:l},k,new Uint8Array(16).fill(16))).subarray(0,16);return new Uint8Array(await crypto.subtle.decrypt({name:'AES-CBC',iv},k,cat(x.subarray(0,n),p)));};
const fit=(h,n)=>{const o=new Uint8Array(n).fill(0x36);o.set(h.subarray(0,n));return o;};
const BK={vi:[0xfe,0xa7,0xd2,0x76,0x3b,0x4b,0x9e,0x79],vh:[0xd7,0xaa,0x0f,0x6d,0x30,0x61,0x34,0x4e],kv:[0x14,0x6e,0x0b,0xe7,0xab,0xac,0xd0,0xd6],hk:[0x5f,0xb2,0xad,0x01,0x0c,0xb9,0xe1,0xf6],hv:[0xa0,0x67,0x7f,0x02,0xb2,0x2c,0x84,0x33]};for(const k in BK)BK[k]=new Uint8Array(BK[k]);
async function segs(k,H,salt,x,fn,step){const o=new Uint8Array(x.length);for(let p=0,i=0;p<x.length;i+=64){const L=[];for(let j=0;j<64&&p<x.length;j++,p+=4096)L.push([p,fn(k,fit(H(cat(salt,W(i+j))),16),x.subarray(p,p+4096))]);for(const[q,r]of L)o.set(await r,q);}return o;}
const top=u=>window.rabyOld.cfb(u);
const is=u=>{if(u.length<512||u[0]!==0xD0||u[1]!==0xCF)return false;try{return top(u).has('EncryptedPackage');}catch(e){return false;}};
async function open(u,pw){const F=top(u),I=F.get('EncryptionInfo'),P=F.get('EncryptedPackage');if(!I||!P)throw new Error('檔案壞掉了，打不開');const d=new DataView(I.buffer,I.byteOffset,I.byteLength),a=d.getUint16(0,true),b=d.getUint16(2,true),size=new DataView(P.buffer,P.byteOffset,8).getUint32(0,true),body=P.subarray(8),P2=u16(pw||'');
  if(a===4&&b===4){const x=new DOMParser().parseFromString(new TextDecoder().decode(I.subarray(8)),'application/xml'),E=n=>x.getElementsByTagNameNS('*',n)[0],kd=E('keyData'),ek=E('encryptedKey');if(!kd||!ek)throw new Error('這份不是用密碼鎖的（例如公司的權限管理），這裡打不開');
    const A=(e,n)=>e.getAttribute(n),HN=e=>HF[(A(e,'hashAlgorithm')||'').replace('-','').toUpperCase()],H=HN(ek),HD=HN(kd);if(!H||!HD||A(ek,'cipherAlgorithm')!=='AES'||A(kd,'cipherAlgorithm')!=='AES'||!/CBC/.test(A(ek,'cipherChaining'))||!/CBC/.test(A(kd,'cipherChaining')))throw new Error('這份用了少見的加密方式，這裡還打不開');
    const salt=un64(A(ek,'saltValue')),kl=+A(ek,'keyBits')/8,iv=fit(salt,16),n=+A(ek,'spinCount');if(!(n>=0&&n<=1e7))throw new Error('檔案壞掉了，打不開');const h=await spin(H,H(cat(salt,P2)),n),D=async(bk,v)=>dec(await key(fit(H(cat(h,bk)),kl),['encrypt','decrypt']),iv,un64(A(ek,v)));
    const vi=await D(BK.vi,'encryptedVerifierHashInput'),vh=await D(BK.vh,'encryptedVerifierHashValue'),ch=H(vi.subarray(0,+A(ek,'saltSize')||16));if(!same(ch,vh,ch.length))throw bad();
    const k=await key((await D(BK.kv,'encryptedKeyValue')).slice(0,+A(kd,'keyBits')/8),['encrypt','decrypt']);return(await segs(k,HD,un64(A(kd,'saltValue')),body.subarray(0,body.length&~15),dec)).subarray(0,size);}
  if(b===2&&a>=2&&a<=4){const hs=d.getUint32(8,true),alg=d.getUint32(20,true),kb=d.getUint32(28,true)||128,v=12+hs,salt=I.subarray(v+4,v+20),ev=I.subarray(v+20,v+36),eh=I.subarray(v+40,v+72);if(alg<0x660E||alg>0x6610)throw new Error('這份用了少見的加密方式，這裡還打不開');
    const h=sha1(cat(await spin(sha1,sha1(cat(salt,P2)),50000),W(0))),X=c=>{const o=new Uint8Array(64).fill(c);for(let i=0;i<20;i++)o[i]^=h[i];return sha1(o);},k=await key(cat(X(0x36),X(0x5C)).slice(0,kb/8),['encrypt','decrypt']);
    /* 每塊各自加密（ECB）＝用 CBC 解完再跟前一塊抵銷 */const ecb=async x=>{x=x.subarray(0,x.length&~15);const o=await dec(k,Z16,x);for(let i=16;i<o.length;i++)o[i]^=x[i-16];return o;};
    const c=sha1(await ecb(ev));if(!same(c,await ecb(eh),20))throw bad();return(await ecb(body)).subarray(0,size);}
  throw new Error('這份用了少見的加密方式，這裡還打不開');}
/* ===== 加密碼 ===== */
async function seal(blob,pw){const src=new Uint8Array(await blob.arrayBuffer()),H=HF.SHA512,ks=rnd(16),ps=rnd(16),sk=rnd(32),N=100000,h=await spin(H,H(cat(ps,u16(pw))),N),K=await key(sk,['encrypt']),z=(x,n)=>{const o=new Uint8Array(Math.ceil(x.length/n)*n);o.set(x);return o;};
  const E=async(bk,v)=>b64(await enc(await key(fit(H(cat(h,bk)),32),['encrypt']),ps,v)),vi=rnd(16),ei=await E(BK.vi,vi),eh=await E(BK.vh,H(vi)),ek=await E(BK.kv,sk);
  const body=await segs(K,H,ks,z(src,16),enc),pk=cat(W(src.length),W(Math.floor(src.length/4294967296)),body),mk=rnd(64),mac=new Uint8Array(await crypto.subtle.sign('HMAC',await crypto.subtle.importKey('raw',mk,{name:'HMAC',hash:'SHA-512'},false,['sign']),pk));
  const ik=b64(await enc(K,fit(H(cat(ks,BK.hk)),16),mk)),iv=b64(await enc(K,fit(H(cat(ks,BK.hv)),16),mac)),at='saltSize="16" blockSize="16" keyBits="256" hashSize="64" cipherAlgorithm="AES" cipherChaining="ChainingModeCBC" hashAlgorithm="SHA512"';
  const xml=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n<encryption xmlns="http://schemas.microsoft.com/office/2006/encryption" xmlns:p="http://schemas.microsoft.com/office/2006/keyEncryptor/password" xmlns:c="http://schemas.microsoft.com/office/2006/keyEncryptor/certificate"><keyData ${at} saltValue="${b64(ks)}"/><dataIntegrity encryptedHmacKey="${ik}" encryptedHmacValue="${iv}"/><keyEncryptors><keyEncryptor uri="http://schemas.microsoft.com/office/2006/keyEncryptor/password"><p:encryptedKey spinCount="${N}" ${at} saltValue="${b64(ps)}" encryptedVerifierHashInput="${ei}" encryptedVerifierHashValue="${eh}" encryptedKeyValue="${ek}"/></keyEncryptor></keyEncryptors></encryption>`;
  const P4=s=>{const b=u16(s),p=(4-b.length%4)%4;return cat(W(b.length),b,new Uint8Array(p));},V1=cat(new Uint8Array([1,0,0,0])),T='StrongEncryptionTransform',DS='StrongEncryptionDataSpace';
  const ver=cat(P4('Microsoft.Container.DataSpaces'),V1,V1,V1),ent=cat(W(1),W(0),P4('EncryptedPackage'),P4(DS)),map=cat(W(8),W(1),W(ent.length+4),ent),def=cat(W(8),W(1),P4(T)),id=P4('{FF9A3F03-56EF-4613-BDD5-5A41C1D07246}'),prim=cat(W(8+id.length),W(1),id,P4('Microsoft.Container.EncryptionTransform'),V1,V1,V1,W(0),W(0),W(0),W(4));
  return new Blob([cfb([['\x06DataSpaces',[['Version',ver],['DataSpaceMap',map],['DataSpaceInfo',[[DS,def]]],['TransformInfo',[[T,[['\x06Primary',prim]]]]]]],['EncryptionInfo',cat(new Uint8Array([4,0,4,0,0x40,0,0,0]),new TextEncoder().encode(xml))],['EncryptedPackage',pk]])],{type:blob.type});}
/* ===== 做一個複合檔。樹：[名字, 內容 或 子項目陣列] ===== */
function cfb(tree){const SS=512,E=[],END=0xFFFFFFFE,NO=0xFFFFFFFF,cmp=(a,b)=>a.name.length-b.name.length||(a.name.toUpperCase()<b.name.toUpperCase()?-1:1);
  const mk=(name,v,t)=>{const e={i:E.length,name,t,l:NO,r:NO,c:NO,s:0,n:0};E.push(e);if(Array.isArray(v)){const K=v.map(([n,x])=>mk(n,x,Array.isArray(x)?1:2)).sort(cmp);const bal=(a,b)=>{if(a>b)return NO;const m=(a+b)>>1;K[m].l=bal(a,m-1);K[m].r=bal(m+1,b);return K[m].i;};e.c=bal(0,K.length-1);}else e.d=v;return e;};
  const rt=mk('Root Entry',tree,5),fat=[],out=[],mf=[],mini=[];let ml=0;const put=x=>{const n=Math.ceil(x.length/SS);if(!n)return END;const s=fat.length;for(let i=0;i<n;i++)fat.push(i<n-1?s+i+1:END);out.push([x,n*SS]);return s;};
  for(const e of E)if(e.d){e.n=e.d.length;if(e.n>=4096)e.s=put(e.d);else if(e.n){e.s=ml;const n=Math.ceil(e.n/64);for(let i=0;i<n;i++)mf.push(i<n-1?ml+i+1:END);const b=new Uint8Array(n*64);b.set(e.d);mini.push(b);ml+=n;}else e.s=END;}
  const mn=cat(...mini);rt.s=put(mn);rt.n=mn.length;while(mf.length%128)mf.push(NO);const mfs=put(new Uint8Array(Uint32Array.from(mf).buffer)),dir=new Uint8Array(Math.ceil(E.length/4)*SS),dd=new DataView(dir.buffer);
  for(let i=0;i<dir.length/128;i++){const p=i*128,e=E[i];if(!e){for(const q of[68,72,76])dd.setUint32(p+q,NO,true);continue;}dir.set(u16(e.name),p);dd.setUint16(p+64,(e.name.length+1)*2,true);dir[p+66]=e.t;dir[p+67]=1;dd.setUint32(p+68,e.l,true);dd.setUint32(p+72,e.r,true);dd.setUint32(p+76,e.c,true);dd.setUint32(p+116,e.t===1?0:e.s,true);dd.setUint32(p+120,e.n,true);}
  const ds=put(dir),nd=fat.length;let nf=0,nx=0;for(;;){const f=Math.ceil((nd+nf+nx)/128),x=f>109?Math.ceil((f-109)/127):0;if(f===nf&&x===nx)break;nf=f;nx=x;}
  for(let i=0;i<nf;i++)fat.push(0xFFFFFFFD);for(let i=0;i<nx;i++)fat.push(0xFFFFFFFC);while(fat.length<nf*128)fat.push(NO);
  const u=new Uint8Array((1+nd+nf+nx)*SS),d=new DataView(u.buffer);u.set([0xD0,0xCF,0x11,0xE0,0xA1,0xB1,0x1A,0xE1]);[[24,0x3E],[26,3],[28,0xFFFE],[30,9],[32,6]].forEach(([p,v])=>d.setUint16(p,v,true));[[44,nf],[48,ds],[56,4096],[60,mf.length?mfs:END],[64,mf.length/128],[68,nx?nd+nf:END],[72,nx]].forEach(([p,v])=>d.setUint32(p,v,true));
  for(let i=0;i<109;i++)d.setUint32(76+i*4,i<nf?nd+i:NO,true);let p=SS;for(const[x,n]of out){u.set(x,p);p+=n;}for(let i=0;i<nf*128;i++)d.setUint32((1+nd)*SS+i*4,fat[i],true);
  for(let k=0;k<nx;k++){const q=(1+nd+nf+k)*SS;for(let i=0;i<127;i++){const j=109+k*127+i;d.setUint32(q+i*4,j<nf?nd+j:NO,true);}d.setUint32(q+508,k<nx-1?nd+nf+k+1:END,true);}
  return u;}
/* ===== 舊的 .xls／.doc（RC4） ===== */
function rc4(k){const S=new Uint8Array(256);for(let i=0;i<256;i++)S[i]=i;for(let i=0,j=0;i<256;i++){j=(j+S[i]+k[i%k.length])&255;const t=S[i];S[i]=S[j];S[j]=t;}let i=0,j=0;return()=>{i=(i+1)&255;const t=S[i];j=(j+t)&255;S[i]=S[j];S[j]=t;return S[(S[i]+t)&255];};}
/* h＝加密說明（從版本號開始）→ 第幾塊用哪把鑰匙 */
function old(h,pw){const d=new DataView(h.buffer,h.byteOffset,h.byteLength),a=d.getUint16(0,true),b=d.getUint16(2,true),P=u16(pw);let K,H,ev,eh;
  if(a===1&&b===1){const s=h.subarray(4,20),t=md5(P).subarray(0,5),L=[];for(let i=0;i<16;i++)L.push(t,s);const q=md5(cat(...L)).slice(0,5);K=n=>md5(cat(q,W(n)));H=md5;ev=h.subarray(20,36);eh=h.subarray(36,52);}
  else if(b===2&&a>=2&&a<=4){const hs=d.getUint32(8,true),kb=d.getUint32(28,true)||40,v=12+hs,q=sha1(cat(h.subarray(v+4,v+20),P));if(d.getUint32(20,true)!==0x6801)throw new Error('這份用了少見的加密方式，這裡還打不開');K=n=>{const k=sha1(cat(q,W(n))).slice(0,kb/8);return kb===40?cat(k,new Uint8Array(11)):k;};H=sha1;ev=h.subarray(v+20,v+36);eh=h.subarray(v+40,v+60);}
  else throw new Error('這份用了少見的加密方式，這裡還打不開');
  const g=rc4(K(0)),V=ev.map(x=>x^g()),E=eh.map(x=>x^g()),c=H(V);if(!same(c,E,c.length))throw bad();return K;}
const run=(x,K,bs,skip)=>{const o=new Uint8Array(x.length);let g;for(let i=0;i<x.length;i++){if(i%bs===0)g=rc4(K(i/bs));const k=g();o[i]=skip&&skip(i)?x[i]:x[i]^k;}return o;};
function xls(b,pw){const d=new DataView(b.buffer,b.byteOffset,b.byteLength),PL=new Set([0x809,0x2F,0xE1,0x194,0x195,0x138,0x139]),M=new Uint8Array(b.length);let K=null;for(let p=0;p+4<=b.length;){const t=d.getUint16(p,true),n=d.getUint16(p+2,true),q=p+4;if(!t&&!n)break;if(t===0x2F&&!K){if(!d.getUint16(q,true))throw new Error('這份 .xls 用的是很舊的加密方式（Excel 95），請先在 Excel 拿掉密碼再打開');K=old(b.subarray(q+2,q+n),pw);}
    M.fill(1,p,q);if(PL.has(t))M.fill(1,q,q+n);else if(t===0x85)M.fill(1,q,q+4);p=q+n;}
  if(!K)return b;const o=run(b,K,1024,i=>M[i]);/* 解開以後把「有密碼」的記號改成沒有用的記號 */const e=new DataView(o.buffer);for(let p=0;p+4<=o.length;){const t=d.getUint16(p,true),n=d.getUint16(p+2,true);if(!t&&!n)break;if(t===0x2F)e.setUint16(p,0x5D7F,true);p+=4+n;}return o;}
function doc(W0,T,D,pw){const fl=W0[10]|W0[11]<<8;if(fl&0x8000)throw new Error('這份 .doc 用的是很舊的加密方式（Word 95），請先在 Word 拿掉密碼再打開');const K=old(T,pw),w=run(W0,K,512,i=>i<68);w[11]&=~1;return{W:w,T:run(T,K,512),D:D?run(D,K,512):D};}
/* ===== 問密碼，最多三次；回傳 [結果, 密碼] ===== */
async function ask(name,fn){for(const p of['','VelvetSweatshop']){try{return[await fn(p),''];}catch(e){if(!e.needPw)throw e;}}
  for(let i=0;i<3;i++){const p=await window.rabyAsk('「'+name+'」有密碼','',{pw:1,ok:'打開',hint:i?'密碼不對，再試一次（注意大小寫）。':'輸入打開這份檔案的密碼。密碼只在這台電腦上用，不會存、不會傳出去。'});if(p==null)throw new Error('沒有輸入密碼，所以沒有打開');try{return[await fn(p),p];}catch(e){if(!e.needPw)throw e;}}throw new Error('密碼不對，沒有打開「'+name+'」');}
return{is,open,seal,xls,doc,ask,cfb,_h:HF};})();
