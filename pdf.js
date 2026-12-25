'use strict';
const $=s=>document.querySelector(s);
const el=(t,c,txt)=>{const e=document.createElement(t);if(c)e.className=c;if(txt!=null)e.textContent=txt;return e;};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function toast(m){const t=$('#toast');t.textContent=window.rabyKeyText?rabyKeyText(m):m;t.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('on'),3000);}

/* ============ PDF 讀取 ============ */
const WS=new Set([0,9,10,12,13,32]),DL=new Set([40,41,60,62,91,93,123,125,47,37]);
class Ref{constructor(n,g){this.n=n;this.g=g;}}
class NewRef{constructor(n){this.n=n;}}
class Name{constructor(s){this.s=s;}}
class Str{constructor(raw){this.raw=raw;}}
class Stream{constructor(dict,data){this.dict=dict;this.data=data;}}
const latin=new TextDecoder('latin1');
const enc=s=>{const a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i)&255;return a;};
const nameIs=(v,s)=>v instanceof Name&&v.s===s;
function findBytes(b,pat,from){outer:for(let i=from;i<=b.length-pat.length;i++){for(let j=0;j<pat.length;j++)if(b[i+j]!==pat[j])continue outer;return i;}return-1;}
const ENDSTREAM=enc('endstream');
class Lexer{
  constructor(b,p){this.b=b;this.p=p||0;}
  skip(){const b=this.b;for(;;){const c=b[this.p];if(WS.has(c))this.p++;else if(c===37){while(this.p<b.length&&b[this.p]!==10&&b[this.p]!==13)this.p++;}else break;}}
  tok(){const b=this.b,s=this.p;while(this.p<b.length&&!WS.has(b[this.p])&&!DL.has(b[this.p]))this.p++;return latin.decode(b.subarray(s,this.p));}
  value(){this.skip();const b=this.b,c=b[this.p];if(c===undefined)throw new Error('檔案不完整');
    if(c===47){this.p++;return new Name(this.tok());}
    if(c===60){if(b[this.p+1]===60){this.p+=2;const m=new Map();for(;;){this.skip();if(b[this.p]===62&&b[this.p+1]===62){this.p+=2;break;}if(b[this.p]!==47)throw new Error('字典格式錯誤');this.p++;const k=this.tok();m.set(k,this.value());}return m;}
      const s=this.p;while(this.p<b.length&&b[this.p]!==62)this.p++;this.p++;return new Str(b.slice(s,this.p));}
    if(c===40){const s=this.p;let d=0;for(;this.p<b.length;this.p++){const x=b[this.p];if(x===92)this.p++;else if(x===40)d++;else if(x===41){d--;if(!d){this.p++;break;}}}return new Str(b.slice(s,this.p));}
    if(c===91){this.p++;const a=[];for(;;){this.skip();if(b[this.p]===93){this.p++;break;}if(this.p>=b.length)throw new Error('陣列格式錯誤');a.push(this.value());}return a;}
    const t=this.tok();if(t==='')throw new Error('無法辨識的內容');
    if(t==='true')return true;if(t==='false')return false;if(t==='null')return null;
    const n=Number(t);if(isNaN(n))throw new Error('無法辨識：'+t.slice(0,20));
    if(Number.isInteger(n)&&n>=0){const save=this.p;this.skip();const t2=this.tok();if(/^\d+$/.test(t2)){this.skip();if(b[this.p]===82&&(this.p+1>=b.length||WS.has(b[this.p+1])||DL.has(b[this.p+1]))){this.p++;return new Ref(n,+t2);}}this.p=save;}
    return n;}
}
function parseIndirect(b,off,doc){const lx=new Lexer(b,off);lx.skip();const n=lx.tok();lx.skip();lx.tok();lx.skip();if(lx.tok()!=='obj')throw new Error('物件位置錯誤');
  const v=lx.value();lx.skip();
  if(v instanceof Map&&latin.decode(b.subarray(lx.p,lx.p+6))==='stream'){let p=lx.p+6;if(b[p]===13)p++;if(b[p]===10)p++;
    let len=v.get('Length');if(len instanceof Ref){try{len=doc.get(len.n);}catch(e){len=null;}}
    let end=typeof len==='number'?p+len:-1;
    const okEnd=e=>{let q=e;while(WS.has(b[q]))q++;return latin.decode(b.subarray(q,q+9))==='endstream';};
    if(end<0||end>b.length||!okEnd(end)){const i=findBytes(b,ENDSTREAM,p);if(i<0)throw new Error('資料流不完整');end=i;if(b[end-1]===10)end--;if(b[end-1]===13)end--;}
    return{num:+n,val:new Stream(v,b.subarray(p,end))};}
  return{num:+n,val:v};}
async function pipe(u8,ts){return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(ts)).arrayBuffer());}
const inflate=u8=>pipe(u8,new DecompressionStream('deflate'));
const deflate=u8=>pipe(u8,new CompressionStream('deflate'));
/* v57：自己加上去的內容（改字、簽名、註解…）用 Flate 壓縮，以前沒壓，300 頁每頁都改字的檔會變大 5 倍 */
async function zStream(W,txt){const u=enc(txt);if(u.length<256)return W.stream('',u);return W.stream('/Filter /FlateDecode',await deflate(u));}

/* ============ 解密（標準密碼保護：RC4 40／128、AES 128、AES 256） ============
   很多公司檔案只有「權限密碼」（可以打開、不能改），開啟密碼是空的，這種直接讀得進來；
   要開啟密碼的檔案，會請使用者輸入一次（只放在這個分頁的記憶體裡，不會存起來）。 */
function md5(u8){const K=new Int32Array(64),S=[7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21];
  for(let i=0;i<64;i++)K[i]=Math.floor(Math.abs(Math.sin(i+1))*4294967296)|0;
  const n=u8.length,len=((n+8>>6)+1)<<6,m=new Uint8Array(len);m.set(u8);m[n]=128;const bits=n*8;for(let i=0;i<4;i++)m[len-8+i]=(bits>>>(8*i))&255;m[len-4]=Math.floor(n/536870912)&255;
  let a0=0x67452301,b0=0xefcdab89|0,c0=0x98badcfe|0,d0=0x10325476;const W=new Int32Array(16);
  for(let o=0;o<len;o+=64){for(let i=0;i<16;i++)W[i]=m[o+i*4]|m[o+i*4+1]<<8|m[o+i*4+2]<<16|m[o+i*4+3]<<24;let A=a0,B=b0,C=c0,D=d0;
    for(let i=0;i<64;i++){let F,g;if(i<16){F=(B&C)|(~B&D);g=i;}else if(i<32){F=(D&B)|(~D&C);g=(5*i+1)&15;}else if(i<48){F=B^C^D;g=(3*i+5)&15;}else{F=C^(B|~D);g=(7*i)&15;}
      F=(F+A+K[i]+W[g])|0;A=D;D=C;C=B;B=(B+((F<<S[i])|(F>>>(32-S[i]))))|0;}
    a0=(a0+A)|0;b0=(b0+B)|0;c0=(c0+C)|0;d0=(d0+D)|0;}
  const out=new Uint8Array(16);[a0,b0,c0,d0].forEach((v,i)=>{for(let j=0;j<4;j++)out[i*4+j]=(v>>>(8*j))&255;});return out;}
function rc4(key,data){const S=new Uint8Array(256);for(let i=0;i<256;i++)S[i]=i;for(let i=0,j=0;i<256;i++){j=(j+S[i]+key[i%key.length])&255;const t=S[i];S[i]=S[j];S[j]=t;}
  const out=new Uint8Array(data.length);for(let k=0,i=0,j=0;k<data.length;k++){i=(i+1)&255;j=(j+S[i])&255;const t=S[i];S[i]=S[j];S[j]=t;out[k]=data[k]^S[(S[i]+S[j])&255];}return out;}
const cat=(...a)=>{const n=a.reduce((s,x)=>s+x.length,0),o=new Uint8Array(n);let p=0;for(const x of a){o.set(x,p);p+=x.length;}return o;};
const PADPW=new Uint8Array([0x28,0xBF,0x4E,0x5E,0x4E,0x75,0x8A,0x41,0x64,0x00,0x4E,0x56,0xFF,0xFA,0x01,0x08,0x2E,0x2E,0x00,0xB6,0xD0,0x68,0x3E,0x80,0x2F,0x0C,0xA9,0xFE,0x64,0x53,0x69,0x7A]);
async function aesKey(k,use){return crypto.subtle.importKey('raw',k,'AES-CBC',false,[use]);}
/* 沒有補位的 AES-CBC 解密：先自己做一個合法的補位區塊接在後面，瀏覽器才肯解 */
async function aesDecNoPad(key,iv,data){const ek=await aesKey(key,'encrypt'),dk=await aesKey(key,'decrypt'),last=data.length?data.subarray(data.length-16):iv;
  const pad=new Uint8Array(await crypto.subtle.encrypt({name:'AES-CBC',iv:last},ek,new Uint8Array(16).fill(16))).subarray(0,16);
  return new Uint8Array(await crypto.subtle.decrypt({name:'AES-CBC',iv},dk,cat(data,pad)));}
async function aesEncNoPad(key,iv,data){const ek=await aesKey(key,'encrypt');return new Uint8Array(await crypto.subtle.encrypt({name:'AES-CBC',iv},ek,data)).subarray(0,data.length);}
async function aesDec(key,data){if(data.length<32)return new Uint8Array(0);const iv=data.subarray(0,16),body=data.subarray(16,16+((data.length-16)&~15));
  try{return new Uint8Array(await crypto.subtle.decrypt({name:'AES-CBC',iv},await aesKey(key,'decrypt'),body));}catch(e){const d=await aesDecNoPad(key,iv,body),p=d[d.length-1];return p>0&&p<=16?d.subarray(0,d.length-p):d;}}
const sha=async(alg,u8)=>new Uint8Array(await crypto.subtle.digest(alg,u8));
async function hash2B(pw,salt,udata,R){let K=await sha('SHA-256',cat(pw,salt,udata));if(R<6)return K;
  for(let i=0;;i++){const K1=new Uint8Array(64*(pw.length+K.length+udata.length));const one=cat(pw,K,udata);for(let j=0;j<64;j++)K1.set(one,j*one.length);
    const E=await aesEncNoPad(K.subarray(0,16),K.subarray(16,32),K1);let m=0;for(let j=0;j<16;j++)m+=E[j];m%=3;K=await sha(m===0?'SHA-256':m===1?'SHA-384':'SHA-512',E);
    if(i>=63&&E[E.length-1]<=i-31)break;}return K.subarray(0,32);}
function strBytes(raw){if(raw[0]===60){const h=latin.decode(raw.subarray(1,raw.length-1)).replace(/[^0-9a-fA-F]/g,'');const o=new Uint8Array((h.length+1)>>1);for(let i=0;i<o.length;i++)o[i]=parseInt((h.substr(i*2,2)+'0').slice(0,2),16);return o;}
  const o=[];for(let i=1;i<raw.length-1;i++){let c=raw[i];if(c===92){c=raw[++i];const m={110:10,114:13,116:9,98:8,102:12};if(m[c]!=null)o.push(m[c]);else if(c>=48&&c<=55){let v=c-48,k=0;while(k<2&&raw[i+1]>=48&&raw[i+1]<=55){v=v*8+raw[++i]-48;k++;}o.push(v&255);}else if(c===13){if(raw[i+1]===10)i++;}else if(c===10){}else o.push(c);}else if(c===13){o.push(10);if(raw[i+1]===10)i++;}else o.push(c);}return new Uint8Array(o);}
const hexStr=u8=>new Str(enc('<'+Array.from(u8,b=>b.toString(16).padStart(2,'0')).join('')+'>'));
async function setupCrypt(doc,pwStr){const E=doc.res(doc.trailer.get('Encrypt'));if(!(E instanceof Map))throw new Error('密碼設定讀不懂');
  const flt=doc.res(E.get('Filter'));if(!nameIs(flt,'Standard'))throw new Error('這個 PDF 用的是特殊的保護方式（不是一般密碼），目前打不開');
  const V=doc.res(E.get('V'))||0,R=doc.res(E.get('R'))||2,O=strBytes(doc.res(E.get('O')).raw),U=strBytes(doc.res(E.get('U')).raw),P=doc.res(E.get('P'))|0;
  const pwRaw=new TextEncoder().encode((pwStr||'').normalize('NFKC'));
  let method='RC4';if(V>=4){const cf=doc.res(E.get('CF')),sm=doc.res(E.get('StmF'));const f=cf instanceof Map&&sm instanceof Name?doc.res(cf.get(sm.s)):null;const cfm=f instanceof Map?doc.res(f.get('CFM')):null;method=nameIs(cfm,'AESV2')?'AES':nameIs(cfm,'AESV3')?'AES256':nameIs(cfm,'None')?'None':'RC4';if(sm instanceof Name&&sm.s==='Identity')method='None';}
  if(R>=5){const pw=pwRaw.subarray(0,127),tryUser=async()=>{const h=await hash2B(pw,U.subarray(32,40),new Uint8Array(0),R);if(h.every((x,i)=>x===U[i])){const k=await hash2B(pw,U.subarray(40,48),new Uint8Array(0),R);return aesDecNoPad(k,new Uint8Array(16),strBytes(doc.res(E.get('UE')).raw).subarray(0,32));}return null;};
    const tryOwner=async()=>{const u48=U.subarray(0,48),h=await hash2B(pw,O.subarray(32,40),u48,R);if(h.every((x,i)=>x===O[i])){const k=await hash2B(pw,O.subarray(40,48),u48,R);return aesDecNoPad(k,new Uint8Array(16),strBytes(doc.res(E.get('OE')).raw).subarray(0,32));}return null;};
    const key=(await tryUser())||(pwStr?await tryOwner():null);if(!key)throw needPw();return{key,method:'AES256',R};}
  const n=R===2?5:Math.max(5,Math.min(16,(doc.res(E.get('Length'))||40)/8|0));
  const ids=doc.res(doc.trailer.get('ID')),id0=Array.isArray(ids)&&doc.res(ids[0])instanceof Str?strBytes(doc.res(ids[0]).raw):new Uint8Array(0);
  const padded=pw=>{const o=new Uint8Array(32);const b=latin.decode(pw).length?enc(pwStr):new Uint8Array(0);o.set(b.subarray(0,32));o.set(PADPW.subarray(0,32-Math.min(32,b.length)),Math.min(32,b.length));return o;};
  const keyFor=pw=>{const em=doc.res(E.get('EncryptMetadata'));let h=md5(cat(pw,O.subarray(0,32),new Uint8Array([P&255,P>>8&255,P>>16&255,P>>>24&255]),id0,R>=4&&em===false?new Uint8Array([255,255,255,255]):new Uint8Array(0)));
    if(R>=3)for(let i=0;i<50;i++)h=md5(h.subarray(0,n));return h.subarray(0,n);};
  const checkU=key=>{if(R===2){const u=rc4(key,PADPW);return u.every((x,i)=>x===U[i]);}let u=md5(cat(PADPW,id0));for(let i=0;i<20;i++){const k=key.map(x=>x^i);u=rc4(k,u);}return u.subarray(0,16).every((x,i)=>x===U[i]);};
  const pwB=padded(pwRaw);let key=keyFor(pwB);
  if(!checkU(key)){/* 也許輸入的是擁有者密碼：先還原出使用者密碼 */let ok=false;if(pwStr){let ok0=md5(pwB);if(R>=3)for(let i=0;i<50;i++)ok0=md5(ok0);ok0=ok0.subarray(0,n);let up=O.subarray(0,32);if(R===2)up=rc4(ok0,up);else for(let i=19;i>=0;i--)up=rc4(ok0.map(x=>x^i),up);key=keyFor(up);ok=checkU(key);}if(!ok)throw needPw();}
  return{key,method,R};}
function needPw(){const e=new Error('這個 PDF 需要開啟密碼');e.needPw=true;return e;}
async function decryptAll(doc,cr){if(cr.method==='None')return;const encNum=doc.trailer.get('Encrypt') instanceof Ref?doc.trailer.get('Encrypt').n:-1;
  const objKey=(num,gen)=>{if(cr.method==='AES256')return cr.key;const k=md5(cat(cr.key,new Uint8Array([num&255,num>>8&255,num>>16&255,gen&255,gen>>8&255]),cr.method==='AES'?enc('sAlT'):new Uint8Array(0)));return k.subarray(0,Math.min(cr.key.length+5,16));};
  const dec=async(k,u8)=>cr.method==='RC4'?rc4(k,u8):aesDec(k,u8);
  const walk=async(v,k)=>{if(v instanceof Str)return hexStr(await dec(k,strBytes(v.raw)));if(Array.isArray(v)){for(let i=0;i<v.length;i++)v[i]=await walk(v[i],k);return v;}
    if(v instanceof Map){for(const[a,b]of v)v.set(a,await walk(b,k));return v;}if(v instanceof Stream){await walk(v.dict,k);return v;}return v;};
  for(const[num,e]of doc.x){if(e.t!==1||num===encNum)continue;const v=doc.get(num);if(v==null)continue;const k=objKey(num,e.g||0);
    if(v instanceof Stream){if(nameIs(v.dict.get('Type'),'XRef'))continue;await walk(v.dict,k);if(!nameIs(v.dict.get('Type'),'Metadata')||doc.res(doc.res(doc.trailer.get('Encrypt')).get('EncryptMetadata'))!==false)v.data=await dec(k,v.data);}
    else await walk(v,k);}}
class PDFDoc{
  static async load(buf,name,pw){const d=new PDFDoc();d.b=new Uint8Array(buf);d.name=name;d.x=new Map();d.cache=new Map();d.trailer=new Map();d.scanned=false;
    if(latin.decode(d.b.subarray(0,1024)).indexOf('%PDF-')<0)throw new Error('這不是 PDF 檔');
    try{await d.readXref();if(!d.trailer.get('Root'))throw new Error('no root');}catch(e){d.x.clear();d.cache.clear();d.trailer=new Map();d.scan();}
    if(d.trailer.get('Encrypt')){const cr=await setupCrypt(d,pw);await decryptAll(d,cr);d.trailer.delete('Encrypt');d.wasEncrypted=true;}
    await d.loadObjStms();
    d.collectPages();return d;}
  async readXref(){const b=this.b,tail=latin.decode(b.subarray(Math.max(0,b.length-2048))),m=tail.lastIndexOf('startxref');if(m<0)throw new Error('startxref');let off=parseInt(tail.slice(m+9));const seen=new Set();
    while(off!=null&&!isNaN(off)&&!seen.has(off)){seen.add(off);const lx=new Lexer(b,off);lx.skip();let tr;
      if(latin.decode(b.subarray(lx.p,lx.p+4))==='xref'){lx.p+=4;
        for(;;){lx.skip();if(b[lx.p]===116)break;const start=+lx.tok();lx.skip();const cnt=+lx.tok();if(isNaN(start)||isNaN(cnt)||lx.p>=b.length)throw new Error('xref');
          for(let i=0;i<cnt;i++){lx.skip();const o=+lx.tok();lx.skip();const g=+lx.tok();lx.skip();const f=lx.tok();if(this.x.has(start+i))continue;this.x.set(start+i,f==='n'?{t:1,off:o,g}:{t:0});}}
        lx.tok();tr=lx.value();if(!(tr instanceof Map))throw new Error('trailer');
        const xs=tr.get('XRefStm');if(typeof xs==='number')await this.xrefStream(xs);
      }else tr=await this.xrefStream(off);
      for(const[k,v]of tr)if(!this.trailer.has(k))this.trailer.set(k,v);
      off=tr.get('Prev');if(typeof off!=='number')off=null;}}
  async xrefStream(off){const o=parseIndirect(this.b,off,this).val;if(!(o instanceof Stream))throw new Error('xref stream');const d=o.dict,data=await decodeStream(o),W=d.get('W'),idx=d.get('Index')||[0,d.get('Size')],w0=W[0],w1=W[1],w2=W[2];let p=0;
    const rd=n=>{let v=0;for(let i=0;i<n;i++)v=v*256+data[p++];return v;};
    for(let s=0;s<idx.length;s+=2)for(let i=0;i<idx[s+1];i++){const t=w0?rd(w0):1,a=rd(w1),c=rd(w2),num=idx[s]+i;if(this.x.has(num))continue;this.x.set(num,t===1?{t:1,off:a,g:c}:t===2?{t:2,stm:a,idx:c}:{t:0});}
    return d;}
  scan(){this.scanned=true;const s=latin.decode(this.b),re=/(\d+)\s+(\d+)\s+obj\b/g;let m;while((m=re.exec(s)))this.x.set(+m[1],{t:1,off:m.index,g:+m[2]});
    const tr=/trailer\s*<</g;while((m=tr.exec(s))){try{const d=new Lexer(this.b,m.index+7).value();for(const[k,v]of d)this.trailer.set(k,v);}catch(e){}}}
  get(num){if(this.cache.has(num))return this.cache.get(num);const e=this.x.get(num);let v=null;this.cache.set(num,null);if(e&&e.t===1){try{v=parseIndirect(this.b,e.off,this).val;}catch(err){v=null;}}this.cache.set(num,v);return v;}
  res(v){return v instanceof Ref?this.get(v.n):v;}
  async loadObjStms(){const stms=new Set();for(const e of this.x.values())if(e.t===2)stms.add(e.stm);
    if(this.scanned)for(const num of[...this.x.keys()]){const o=this.get(num);if(!(o instanceof Stream))continue;const ty=o.dict.get('Type');if(nameIs(ty,'ObjStm'))stms.add(num);else if(nameIs(ty,'XRef'))for(const[k,v]of o.dict)if(k==='Root'||k==='Encrypt'||k==='Info')this.trailer.set(k,v);}
    for(const sn of stms){const o=this.get(sn);if(!(o instanceof Stream))continue;let data;try{data=await decodeStream(o);}catch(e){continue;}
      const n=o.dict.get('N'),first=o.dict.get('First'),lx=new Lexer(data,0),pairs=[];for(let i=0;i<n;i++){lx.skip();const num=+lx.tok();lx.skip();pairs.push([num,+lx.tok()]);}
      for(const[num,off]of pairs){const e=this.x.get(num);if(this.scanned?!!e:!(e&&e.t===2&&e.stm===sn))continue;let v=null;try{v=new Lexer(data,first+off).value();}catch(err){}this.cache.set(num,v);if(this.scanned)this.x.set(num,{t:2,stm:sn});}}}
  collectPages(){let root=this.res(this.trailer.get('Root'));
    if(!(root instanceof Map))for(const num of this.x.keys()){const o=this.get(num);if(o instanceof Map&&nameIs(o.get('Type'),'Catalog')){root=o;break;}}
    if(!(root instanceof Map))throw new Error('讀不懂這個 PDF 的結構，檔案可能損壞');
    this.pages=[];const seen=new Set(),INH=['Resources','MediaBox','CropBox','Rotate'];
    const walk=(ref,inh,depth)=>{const node=this.res(ref);if(!(node instanceof Map)||depth>64)return;if(ref instanceof Ref){if(seen.has(ref.n))return;seen.add(ref.n);}
      const cur=Object.assign({},inh);for(const k of INH)if(node.has(k))cur[k]=node.get(k);const kids=this.res(node.get('Kids'));
      if(Array.isArray(kids)&&!nameIs(node.get('Type'),'Page'))kids.forEach(k=>walk(k,cur,depth+1));else this.pages.push({doc:this,num:ref instanceof Ref?ref.n:null,dict:node,inh:cur});};
    walk(root.get('Pages'),{},0);if(!this.pages.length)throw new Error('這個 PDF 裡沒有頁面');}
  box(pg){const num=v=>{v=this.res(v);return typeof v==='number'?v:0;},arr=v=>{v=this.res(v);return Array.isArray(v)&&v.length>=4?v.slice(0,4).map(num):null;};
    const mb=arr(pg.inh.MediaBox)||[0,0,612,792],cb=arr(pg.inh.CropBox);return{mb,cb,rot:((num(pg.inh.Rotate)%360)+360)%360};}
}

const CFF_STD='.notdef space exclam quotedbl numbersign dollar percent ampersand quoteright parenleft parenright asterisk plus comma hyphen period slash zero one two three four five six seven eight nine colon semicolon less equal greater question at A B C D E F G H I J K L M N O P Q R S T U V W X Y Z bracketleft backslash bracketright asciicircum underscore quoteleft a b c d e f g h i j k l m n o p q r s t u v w x y z braceleft bar braceright asciitilde exclamdown cent sterling fraction yen florin section currency quotesingle quotedblleft guillemotleft guilsinglleft guilsinglright fi fl endash dagger daggerdbl periodcentered paragraph bullet quotesinglbase quotedblbase quotedblright guillemotright ellipsis perthousand questiondown grave acute circumflex tilde macron breve dotaccent dieresis ring cedilla hungarumlaut ogonek caron emdash AE ordfeminine Lslash Oslash OE ordmasculine ae dotlessi lslash oslash oe germandbls onesuperior logicalnot mu trademark Eth onehalf plusminus Thorn onequarter divide brokenbar degree thorn threequarters twosuperior registered minus eth multiply threesuperior copyright Aacute Acircumflex Adieresis Agrave Aring Atilde Ccedilla Eacute Ecircumflex Edieresis Egrave Iacute Icircumflex Idieresis Igrave Ntilde Oacute Ocircumflex Odieresis Ograve Otilde Scaron Uacute Ucircumflex Udieresis Ugrave Yacute Ydieresis Zcaron aacute acircumflex adieresis agrave aring atilde ccedilla eacute ecircumflex edieresis egrave iacute icircumflex idieresis igrave ntilde oacute ocircumflex odieresis ograve otilde scaron uacute ucircumflex udieresis ugrave yacute ydieresis zcaron exclamsmall Hungarumlautsmall dollaroldstyle dollarsuperior ampersandsmall Acutesmall parenleftsuperior parenrightsuperior twodotenleader onedotenleader zerooldstyle oneoldstyle twooldstyle threeoldstyle fouroldstyle fiveoldstyle sixoldstyle sevenoldstyle eightoldstyle nineoldstyle commasuperior threequartersemdash periodsuperior questionsmall asuperior bsuperior centsuperior dsuperior esuperior isuperior lsuperior msuperior nsuperior osuperior rsuperior ssuperior tsuperior ff ffi ffl parenleftinferior parenrightinferior Circumflexsmall hyphensuperior Gravesmall Asmall Bsmall Csmall Dsmall Esmall Fsmall Gsmall Hsmall Ismall Jsmall Ksmall Lsmall Msmall Nsmall Osmall Psmall Qsmall Rsmall Ssmall Tsmall Usmall Vsmall Wsmall Xsmall Ysmall Zsmall colonmonetary onefitted rupiah Tildesmall exclamdownsmall centoldstyle Lslashsmall Scaronsmall Zcaronsmall Dieresissmall Brevesmall Caronsmall Dotaccentsmall Macronsmall figuredash hypheninferior Ogoneksmall Ringsmall Cedillasmall questiondownsmall oneeighth threeeighths fiveeighths seveneighths onethird twothirds zerosuperior foursuperior fivesuperior sixsuperior sevensuperior eightsuperior ninesuperior zeroinferior oneinferior twoinferior threeinferior fourinferior fiveinferior sixinferior seveninferior eightinferior nineinferior centinferior dollarinferior periodinferior commainferior Agravesmall Aacutesmall Acircumflexsmall Atildesmall Adieresissmall Aringsmall AEsmall Ccedillasmall Egravesmall Eacutesmall Ecircumflexsmall Edieresissmall Igravesmall Iacutesmall Icircumflexsmall Idieresissmall Ethsmall Ntildesmall Ogravesmall Oacutesmall Ocircumflexsmall Otildesmall Odieresissmall OEsmall Oslashsmall Ugravesmall Uacutesmall Ucircumflexsmall Udieresissmall Yacutesmall Thornsmall Ydieresissmall 001.000 001.001 001.002 001.003 Black Bold Book Light Medium Regular Roman Semibold'.split(' ');
const ENC_STD='_ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ space exclam quotedbl numbersign dollar percent ampersand quoteright parenleft parenright asterisk plus comma hyphen period slash zero one two three four five six seven eight nine colon semicolon less equal greater question at A B C D E F G H I J K L M N O P Q R S T U V W X Y Z bracketleft backslash bracketright asciicircum underscore quoteleft a b c d e f g h i j k l m n o p q r s t u v w x y z braceleft bar braceright asciitilde _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ exclamdown cent sterling fraction yen florin section currency quotesingle quotedblleft guillemotleft guilsinglleft guilsinglright fi fl _ endash dagger daggerdbl periodcentered _ paragraph bullet quotesinglbase quotedblbase quotedblright guillemotright ellipsis perthousand _ questiondown _ grave acute circumflex tilde macron breve dotaccent dieresis _ ring cedilla _ hungarumlaut ogonek caron emdash _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ AE _ ordfeminine _ _ _ _ Lslash Oslash OE ordmasculine _ _ _ _ _ ae _ _ _ dotlessi _ _ lslash oslash oe germandbls _ _ _ _'.split(' '),ENC_MAC='NUL Eth eth Lslash lslash Scaron scaron Yacute yacute HT LF Thorn thorn CR Zcaron zcaron DLE DC1 DC2 DC3 DC4 onehalf onequarter onesuperior threequarters threesuperior twosuperior brokenbar minus multiply RS US space exclam quotedbl numbersign dollar percent ampersand quotesingle parenleft parenright asterisk plus comma hyphen period slash zero one two three four five six seven eight nine colon semicolon less equal greater question at A B C D E F G H I J K L M N O P Q R S T U V W X Y Z bracketleft backslash bracketright asciicircum underscore grave a b c d e f g h i j k l m n o p q r s t u v w x y z braceleft bar braceright asciitilde DEL Adieresis Aring Ccedilla Eacute Ntilde Odieresis Udieresis aacute agrave acircumflex adieresis atilde aring ccedilla eacute egrave ecircumflex edieresis iacute igrave icircumflex idieresis ntilde oacute ograve ocircumflex odieresis otilde uacute ugrave ucircumflex udieresis dagger degree cent sterling section bullet paragraph germandbls registered copyright trademark acute dieresis notequal AE Oslash infinity plusminus lessequal greaterequal yen mu partialdiff summation product pi integral ordfeminine ordmasculine Omega ae oslash questiondown exclamdown logicalnot radical florin approxequal Delta guillemotleft guillemotright ellipsis nbspace Agrave Atilde Otilde OE oe endash emdash quotedblleft quotedblright quoteleft quoteright divide lozenge ydieresis Ydieresis fraction currency guilsinglleft guilsinglright fi fl daggerdbl periodcentered quotesinglbase quotedblbase perthousand Acircumflex Ecircumflex Aacute Edieresis Egrave Iacute Icircumflex Idieresis Igrave Oacute Ocircumflex apple Ograve Uacute Ucircumflex Ugrave dotlessi circumflex tilde macron breve dotaccent ring cedilla hungarumlaut ogonek caron'.split(' '),ENC_WIN='_ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ space exclam quotedbl numbersign dollar percent ampersand quotesingle parenleft parenright asterisk plus comma hyphen period slash zero one two three four five six seven eight nine colon semicolon less equal greater question at A B C D E F G H I J K L M N O P Q R S T U V W X Y Z bracketleft backslash bracketright asciicircum underscore grave a b c d e f g h i j k l m n o p q r s t u v w x y z braceleft bar braceright asciitilde _ Euro _ quotesinglbase florin quotedblbase ellipsis dagger daggerdbl circumflex perthousand Scaron guilsinglleft OE _ Zcaron _ _ quoteleft quoteright quotedblleft quotedblright bullet endash emdash tilde trademark scaron guilsinglright oe _ zcaron Ydieresis space exclamdown cent sterling currency yen brokenbar section dieresis copyright ordfeminine guillemotleft logicalnot hyphen registered macron degree plusminus _ _ acute mu paragraph periodcentered cedilla _ ordmasculine guillemotright onequarter onehalf threequarters questiondown Agrave Aacute Acircumflex Atilde Adieresis Aring AE Ccedilla Egrave Eacute Ecircumflex Edieresis Igrave Iacute Icircumflex Idieresis Eth Ntilde Ograve Oacute Ocircumflex Otilde Odieresis multiply Oslash Ugrave Uacute Ucircumflex Udieresis Yacute Thorn germandbls agrave aacute acircumflex atilde adieresis aring ae ccedilla egrave eacute ecircumflex edieresis igrave iacute icircumflex idieresis eth ntilde ograve oacute ocircumflex otilde odieresis divide oslash ugrave uacute ucircumflex udieresis yacute thorn ydieresis'.split(' ');
ENC_WIN[127]='bullet';/* v362：WinAnsi 沒定義的 \177 照 poppler 的做法當項目符號 */
const AGL=new Map('A:41 AE:c6 Aacute:c1 Acircumflex:c2 Adieresis:c4 Agrave:c0 Aring:c5 Atilde:c3 B:42 C:43 Ccedilla:c7 D:44 Delta:2206 E:45 Eacute:c9 Ecircumflex:ca Edieresis:cb Egrave:c8 Eth:d0 Euro:20ac F:46 G:47 H:48 I:49 Iacute:cd Icircumflex:ce Idieresis:cf Igrave:cc J:4a K:4b L:4c Lslash:141 M:4d N:4e Ntilde:d1 O:4f OE:152 Oacute:d3 Ocircumflex:d4 Odieresis:d6 Ograve:d2 Omega:2126 Oslash:d8 Otilde:d5 P:50 Q:51 R:52 S:53 Scaron:160 T:54 Thorn:de U:55 Uacute:da Ucircumflex:db Udieresis:dc Ugrave:d9 V:56 W:57 X:58 Y:59 Yacute:dd Ydieresis:178 Z:5a Zcaron:17d a:61 aacute:e1 acircumflex:e2 acute:b4 adieresis:e4 ae:e6 agrave:e0 ampersand:26 approxequal:2248 aring:e5 asciicircum:5e asciitilde:7e asterisk:2a at:40 atilde:e3 b:62 backslash:5c bar:7c braceleft:7b braceright:7d bracketleft:5b bracketright:5d breve:2d8 brokenbar:a6 bullet:2022 c:63 caron:2c7 ccedilla:e7 cedilla:b8 cent:a2 circumflex:2c6 colon:3a colonmonetary:20a1 comma:2c copyright:a9 currency:a4 d:64 dagger:2020 daggerdbl:2021 degree:b0 dieresis:a8 divide:f7 dollar:24 dotaccent:2d9 dotlessi:131 e:65 eacute:e9 ecircumflex:ea edieresis:eb egrave:e8 eight:38 ellipsis:2026 emdash:2014 endash:2013 equal:3d eth:f0 exclam:21 exclamdown:a1 f:66 figuredash:2012 five:35 fiveeighths:215d florin:192 four:34 fraction:2044 g:67 germandbls:df grave:60 greater:3e greaterequal:2265 guillemotleft:ab guillemotright:bb guilsinglleft:2039 guilsinglright:203a h:68 hungarumlaut:2dd hyphen:2d i:69 iacute:ed icircumflex:ee idieresis:ef igrave:ec infinity:221e integral:222b j:6a k:6b l:6c less:3c lessequal:2264 logicalnot:ac lozenge:25ca lslash:142 m:6d macron:af minus:2212 mu:b5 multiply:d7 n:6e nine:39 notequal:2260 ntilde:f1 numbersign:23 o:6f oacute:f3 ocircumflex:f4 odieresis:f6 oe:153 ogonek:2db ograve:f2 one:31 onedotenleader:2024 oneeighth:215b onehalf:bd onequarter:bc onethird:2153 ordfeminine:aa ordmasculine:ba oslash:f8 otilde:f5 p:70 paragraph:b6 parenleft:28 parenright:29 partialdiff:2202 percent:25 period:2e periodcentered:b7 perthousand:2030 pi:3c0 plus:2b plusminus:b1 product:220f q:71 question:3f questiondown:bf quotedbl:22 quotedblbase:201e quotedblleft:201c quotedblright:201d quoteleft:2018 quoteright:2019 quotesinglbase:201a quotesingle:27 r:72 radical:221a registered:ae ring:2da s:73 scaron:161 section:a7 semicolon:3b seven:37 seveneighths:215e six:36 slash:2f space:20 sterling:a3 summation:2211 t:74 thorn:fe three:33 threeeighths:215c threequarters:be tilde:2dc trademark:2122 two:32 twodotenleader:2025 twothirds:2154 u:75 uacute:fa ucircumflex:fb udieresis:fc ugrave:f9 underscore:5f v:76 w:77 x:78 y:79 yacute:fd ydieresis:ff yen:a5 z:7a zcaron:17e zero:30'.split(' ').map(p=>{const i=p.lastIndexOf(':');return[p.slice(0,i),parseInt(p.slice(i+1),16)];}));
/* ============ PDF 畫出：自己寫的頁面繪製（不用別人的套件） ============
   拆內容 parseContent → 執行 runOps（線條、顏色、圖片、文字、表單群組）→ 畫在 canvas。
   字型自己讀：TrueType（glyf）、CFF（Type2 字形程式）、Type1（加密字形程式）、Type3；沒有內嵌的字用電腦內建相近字型。 */
const mmul=(m,n)=>[m[0]*n[0]+m[1]*n[2],m[0]*n[1]+m[1]*n[3],m[2]*n[0]+m[3]*n[2],m[2]*n[1]+m[3]*n[3],m[4]*n[0]+m[5]*n[2]+n[4],m[4]*n[1]+m[5]*n[3]+n[5]];
const mapp=(m,x,y)=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]];
const minv=m=>{const d=m[0]*m[3]-m[1]*m[2]||1e-9;return[m[3]/d,-m[1]/d,-m[2]/d,m[0]/d,(m[2]*m[5]-m[3]*m[4])/d,(m[1]*m[4]-m[0]*m[5])/d];};
const MID=[1,0,0,1,0,0];
const nnum=(v,d)=>typeof v==='number'?v:d;
function narr(doc,v){v=doc.res(v);return Array.isArray(v)?v.map(x=>nnum(doc.res(x),0)):null;}
function nmatrix(doc,v){const a=narr(doc,v);return a&&a.length>=6?a.slice(0,6):null;}

/* ---------- 解壓縮：Flate、LZW、ASCIIHex、ASCII85、RunLength；圖片用的 DCT/JPX/CCITT/JBIG2 交給圖片處理 ---------- */
const FABBR={Fl:'FlateDecode',AHx:'ASCIIHexDecode',A85:'ASCII85Decode',LZW:'LZWDecode',RL:'RunLengthDecode',DCT:'DCTDecode',CCF:'CCITTFaxDecode'};
const IMGF=new Set(['DCTDecode','JPXDecode','CCITTFaxDecode','JBIG2Decode']);
function unPredict(d,pm){const P=pm instanceof Map?(pm.get('Predictor')||1):1;if(P<2)return d;const cols=pm.get('Columns')||1,colors=pm.get('Colors')||1,bpc=pm.get('BitsPerComponent')||8,bpp=Math.max(1,colors*bpc>>3),rl=(cols*colors*bpc+7)>>3;
  if(P===2){if(bpc!==8)return d;const out=new Uint8Array(d);for(let r=0;r*rl<out.length;r++)for(let k=bpp;k<rl;k++){const i=r*rl+k;if(i<out.length)out[i]=(out[i]+out[i-bpp])&255;}return out;}
  const rows=Math.floor(d.length/(rl+1)),out=new Uint8Array(rows*rl);
  for(let r=0;r<rows;r++){const ft=d[r*(rl+1)],src=r*(rl+1)+1,dst=r*rl;for(let k=0;k<rl;k++){const x=d[src+k],a=k>=bpp?out[dst+k-bpp]:0,up=r?out[dst-rl+k]:0,c=(r&&k>=bpp)?out[dst-rl+k-bpp]:0;let v;
      if(ft===0)v=x;else if(ft===1)v=x+a;else if(ft===2)v=x+up;else if(ft===3)v=x+((a+up)>>1);else{const pp=a+up-c,pa=Math.abs(pp-a),pb=Math.abs(pp-up),pc=Math.abs(pp-c);v=x+(pa<=pb&&pa<=pc?a:pb<=pc?up:c);}out[dst+k]=v&255;}}
  return out;}
function lzwDec(d,early){let o=new Uint8Array(Math.max(1024,d.length*4)),ol=0,pos=0,buf=0,bits=0,cw=9,dict,prev=null;const put=a=>{if(ol+a.length>o.length){const n=new Uint8Array((o.length+a.length)*2);n.set(o.subarray(0,ol));o=n;}o.set(a,ol);ol+=a.length;};
  const reset=()=>{dict=[];for(let i=0;i<256;i++)dict.push(Uint8Array.of(i));dict.push(null,null);cw=9;prev=null;};reset();
  for(;;){while(bits<cw){if(pos>=d.length)return o.slice(0,ol);buf=((buf<<8)|d[pos++])&0xffffff;bits+=8;}const code=(buf>>(bits-cw))&((1<<cw)-1);bits-=cw;
    if(code===256){reset();continue;}if(code===257)break;let e;if(code<dict.length&&dict[code])e=dict[code];else if(prev){e=new Uint8Array(prev.length+1);e.set(prev);e[prev.length]=prev[0];}else break;
    put(e);if(prev){const n=new Uint8Array(prev.length+1);n.set(prev);n[prev.length]=e[0];dict.push(n);}prev=e;if(dict.length+early>=(1<<cw)&&cw<12)cw++;}
  return o.slice(0,ol);}
function a85Dec(d){let out=new Uint8Array(Math.ceil(d.length*4/5)+16),p=0,v=0,n=0;for(let i=0;i<d.length;i++){const c=d[i];if(c===126)break;if(c===122&&!n){if(p+4>out.length){const o=new Uint8Array(out.length*2+16);o.set(out);out=o;}p+=4;continue;}if(c<33||c>117)continue;v=v*85+c-33;
    if(++n===5){if(p+4>out.length){const o=new Uint8Array(out.length*2+16);o.set(out);out=o;}out[p]=v>>>24;out[p+1]=v>>>16;out[p+2]=v>>>8;out[p+3]=v;p+=4;v=n=0;}}
  if(n>1){const k=n-1;for(;n<5;n++)v=v*85+84;const g=[v>>>24,v>>>16,v>>>8,v];if(p+4>out.length){const o=new Uint8Array(p+4);o.set(out.subarray(0,p));out=o;}for(let i=0;i<k;i++)out[p++]=g[i];}return out.slice(0,p);}
function ahxDec(d){const h=[];for(const c of d){if(c===62)break;const v=c>=48&&c<=57?c-48:c>=65&&c<=70?c-55:c>=97&&c<=102?c-87:-1;if(v>=0)h.push(v);}if(h.length&1)h.push(0);const o=new Uint8Array(h.length>>1);for(let i=0;i<o.length;i++)o[i]=h[2*i]*16+h[2*i+1];return o;}
function rlDec(d){const out=[];for(let i=0;i<d.length;){const n=d[i++];if(n===128)break;if(n<128){for(let k=0;k<=n&&i<d.length;k++)out.push(d[i++]);}else{const v=d[i++];for(let k=0;k<257-n;k++)out.push(v);}}return new Uint8Array(out);}
async function decodeFull(o,dict){dict=dict||o.dict;let f=dict.get('Filter');if(f instanceof Ref)f=null;const fs=f?(Array.isArray(f)?f:[f]):[],pm0=dict.get('DecodeParms')||dict.get('DP'),ps=Array.isArray(pm0)?pm0:[pm0];let d=o.data;
  for(let i=0;i<fs.length;i++){const nm=fs[i]instanceof Name?(FABBR[fs[i].s]||fs[i].s):'',pm=ps[i];
    if(IMGF.has(nm))return{data:d,img:nm,parms:pm instanceof Map?pm:null};
    if(nm==='FlateDecode')d=unPredict(await inflateLoose(d),pm);
    else if(nm==='LZWDecode')d=unPredict(lzwDec(d,pm instanceof Map&&pm.get('EarlyChange')===0?0:1),pm);
    else if(nm==='ASCII85Decode')d=a85Dec(d);else if(nm==='ASCIIHexDecode')d=ahxDec(d);else if(nm==='RunLengthDecode')d=rlDec(d);
    else throw new Error('不支援的壓縮方式');}
  return{data:d,img:null};}
/* 有些檔案壓縮資料尾巴壞掉：盡量把解得出來的部分留下 */
async function inflateLoose(d){try{return await inflate(d);}catch(e){const ds=new DecompressionStream('deflate'),w=ds.writable.getWriter(),r=ds.readable.getReader(),parts=[];w.write(d).catch(()=>{});w.close().catch(()=>{});
    try{for(;;){const{value,done}=await r.read();if(done)break;parts.push(value);}}catch(err){}if(!parts.length)throw e;const n=parts.reduce((a,p)=>a+p.length,0),o=new Uint8Array(n);let k=0;for(const p of parts){o.set(p,k);k+=p.length;}return o;}}
async function decodeStream(o){const r=await decodeFull(o);if(r.img)throw new Error('不支援的壓縮方式');return r.data;}
async function sBytes(doc,v){v=doc.res(v);if(!(v instanceof Stream))return null;const c=doc._sb||(doc._sb=new WeakMap());if(c.has(v))return c.get(v);let d=null;try{d=await decodeStream(v);}catch(e){}c.set(v,d);return d;}

/* ---------- 拆內容：運算元＋運算子 ---------- */
function parseContent(b){const lx=new Lexer(b,0),ops=[];let args=[],s=-1;
  for(;;){lx.skip();if(lx.p>=b.length)break;const c=b[lx.p],st=lx.p;
    if(c===47||c===40||c===60||c===91){if(s<0)s=st;try{args.push(lx.value());}catch(e){lx.p++;}continue;}
    if((c>=48&&c<=57)||c===43||c===45||c===46){if(s<0)s=st;const t=lx.tok();args.push(+t||0);if(lx.p===st)lx.p++;continue;}
    if(c===93||c===41||c===62||c===123||c===125){lx.p++;continue;}
    const op=lx.tok();if(!op){lx.p++;continue;}
    if(op==='true'||op==='false'||op==='null'){if(s<0)s=st;args.push(op==='true'?true:op==='false'?false:null);continue;}
    if(op==='BI'){const d=new Map();for(;;){lx.skip();if(lx.p>=b.length)break;if(b[lx.p]===47){const k=lx.value().s;d.set(k,lx.value());}else{const t=lx.tok();if(t==='ID'||!t)break;}}
      let p=lx.p+1,e=-1;for(let q=p;q<b.length-1;q++)if(b[q]===69&&b[q+1]===73&&WS.has(b[q-1])&&(q+2>=b.length||WS.has(b[q+2])||DL.has(b[q+2]))){e=q;break;}
      if(e<0)e=b.length;let de=e-1;if(b[de]===10)de--;if(b[de]===13)de--;ops.push({op:'BI',a:[d,b.subarray(p,de+1)],s:s<0?st:s,e:Math.min(b.length,e+2)});lx.p=e+2;args=[];s=-1;continue;}
    ops.push({op,a:args,s:s<0?st:s,e:lx.p});args=[];s=-1;}
  return ops;}

/* ---------- 顏色空間、函數 ---------- */
/* 印刷四色轉螢幕顏色（v484 改準）：美規銅版紙印出來的顏色對照表，青、洋紅、黃各 6 格，黑 5 格，中間內插。
   以前只用八個角的顏色內插，中間色偏淡（例如 C70 M15 會少一截青色）。 */
const CKT0=(()=>{const b=atob('////x+r7jtj4Q8j1ALnyAK7v+tXlx8TilbbfXandAJ7bAJXa9q3Nx6DLm5XJbIzHIITGAH3F8oe2x361nna0dnCzQmqzAGaz71uhxlegoVShfFGhUk+hB06i7ACMxhaNoyOOgSmQXC2RLjCS//zVzOfTltXRVcXQALfOAKzN/NPBy8PAnLS+Z6i9B528AJS796uty5+sn5WscourMoOqAHyq84Wbyn2aonaaenCaSWqbAGab8FqJyVeJpFSKf1KLVlCMEk6M7QZ3yBp4pSR6gyt8Xi9+MjJ///muz+Wum9OuX8OtALWtAKqt/tCezsGfn7OfbaafE5ueAJKe+aqPzJ6QopSQdouQO4KRAHyR9IWAy32Bo3aCfHCDTWqEAGaE8FtyyVhzpVV1gFJ2WFB4G0557RBkyB9mpShogy1qXzFsMzNu//aE0uKIn9GKZ8GMALSNAKiO/8570L99orGAcqWBJJqCAJGD+ahwzp1ypJN1eYp2QoJ3AHt49YRmzHxopXVqfm9sUGptAGVu8VtbylhepVVggVNiWVFkIE9l7RZRyCJUpipXhC9ZYDJbNDVc//RQ1eFbo89ibcBnC7JqAKdt/8xO0r1WpbBcdqRgMpljAJBm+qdKz5xRppJWfIlZR4FcAHpe9YNFzXtLpnVPgG9TU2lVAGVX8VpAy1hFplVJg1NMW1FPJE9Q7Ro6ySQ/pitDhTBGYDNINTVJ//IA198jps44cb9EEbFLAKZQ/8sE070pp684eaNCOZlIAJBM+qYa0Jssp5E3fog/S4BEAHpI9YIfznssp3Q2gW48VWlAAmVD8Voiy1csp1UzhFM4XFA8KE8+7RwkySUrpywxhTA1YTQ4NjY5x8jKnbnIcKvFNp/DAJTBAIu/xKi3npy1d5GzSoexAH+vAHeuwYmjnoCifHihVnCgGWmfAGOevmqRnmORfl6QXlmQNFSQAFCPvEWAnkKAgECAYz6BQTyBBDuCugBvnQFwgg9xZxdzSR10IyB2ycaroLepdqqoQ56mAJOlAIqkxqeboZuae5CZUYeYBX6XAHeWwoiLoH+KfneKWm+JJmmJAGOIv2l8oGN8gV58YFl8OVR8AFB8vUZtn0NtgkFuZT9vQz1wDDxwuwBenglggxRhaBpjSx9kJiJly8SLorWLeqiLSpyLAJGLAIiKxqV/opl/fo9/VYV/DH1/AHV/w4ZyoX5zgHZzXW9zLWhzAGJ0wGhmoGNngV1oYlhoO1RpAFBpvUZan0RbgkJdZT9eRD5fETxfugFOnhBQgxhSaB1USyFVJiNWy8JrpLNtfKZuT5pwAJBxAIdyx6Nio5hkf41lWYRnFnxoAHRpw4VZon1bgXVcX25dMmdfAGJgwGhQoGJSgl1UY1hVPVRWAFBXvUZHn0RJg0JLZkBNRT5OFjxPugk+nhRAgxtDaB9FSyJGJyRIzMBCprFIf6RNVJlSBY9VAIZYyKE+pJZDgYxIW4NMIntOAHRRw4Q6o3w+gnRCYW1FNmdIAGFKwGc1oWI5g1w9ZFhAQFNCAE9EvUYxn0Q0g0I3Z0A6Rz48GTw+ug8snhcugx0xaCE0TCQ2KCU4zL4Ap7AbgaMrV5g1C448AIZByKAHpZUegosqXYIyKXo4AHM8xIMRo3sfg3MoYmwuOGYzAGE3wGcVoWEfhFwmZVcrQVMvAE8yvUcYoEQehEIkZ0AoSD4rHDwuuhMZnhkdgx8haSIlTCQnKiYpk5WYdIqWUoCVIneTAG+SAGmRkn2JdXWIWGyHNGWGAF6FAFmEkGV7dl56XFh5PlJ4Ck14AEh3j01tdkhsXkNsRD9sIjtsADhsjS5fdixfYCpgSShgLSdhACVhjABSdgBSYQBUTABVNQNXFAhYlZSAdol/Vn9+LHZ9AG59AGh8k3x0d3NzWmxzOWRyAV5yAFhxkWRnd15nXVhnQVJnFE1mAEhmj0xcd0hcX0RcRkBcJjxcADldjS9Qdy1QYCxRSipSLyhTACdTjABEdgBFYQBHTANINQhKFQxLlpJneIdoWH1oMXVoAG1oAGdok3peeHJeXGpePGNfA11fAFhfkWNUd11UXldVQlJVGk1WAEhWj0xKd0dLX0NMR0BNJzxNADlOjTBAdi5CYCxDSitELylFAShGiwA3dgA4YQI6TAg8NQw9FQ8+lpBOeIVQWnxSNXNTAGxUAGZVk3lHeHFJXWlKPmJMB1xNAFdNkWJAeFxBXlZDQ1FEHUxFAEhGj0s4d0c6YEM8R0A9KTw+ADk/jTAwdi4zYC00Sis2MCo3Ayg5iwApdQErYQctTAwvNQ8xFhEylo4ueYQzW3o4OHI7AGs+AGVAk3gqeG8vXWgzP2E2C1s4AFY6kWEmeFsqX1UuRFAwIEwzAEg1j0sid0clYEMpSD8rKjwtADkvjTAddi8gYC0kSiwmMCooBSgqiwAYdQQbYAoeTA4hNREjFxMklo0AeYMNXHobOnIkAGsqAGUuk3cAeW8OXmcZQWEgEFsmAFYpkWAAeFoOX1UXRVAdIkshAEclj0oBd0YMYEMUSD8aKzwdADkgjTEDdi8LYC0RSiwWMSoaCCkciwIEdQcJYA0OTBASNRMWFxQXY2RmTFxlMlVlCE9kAEpjAEVjYlNcTkxbN0dbGkFaADxaADhZYkBRTjxROzdRJDJQAC5QACtQYS1HTypHPSZHKSJHCh9HABxIYBI9Tw89Pww+LQo/Fgg/AAZAXwAyTwAzQAA1MAA2HQA4AAA4Y2JVTVtVNFRUD05UAElUAEVUYlFMTkxMOEZMHUFMAD1MADlMYUBDTztDOzdDJTNDAS9DACxDYC06Tyo6PSc7KiM7DSA8AB48YBQxTxIyPxAzLQ40Fws0AAo1XwAnTwApQAAqMAAsHQAtAAAuY2FDTlpENlNEFE1EAEhFAERFYlA7Tks8OUU9H0A9ADw9ADg+YT80Tzs1PDc1JjM2Ay83ACw3YC0sTyotPScuKiQvDiEwAB4wXxUkTxMmPhInLRAoFw4pAAwqXgAbTgAePwAgLwAhHAAjAAAkY2AwTlkyN1IzF001AEg2AEQ2Yk8qTkosOkUtIUAvADwwADgwYT4kTjolPDYnJzIoBC8pACwqYC0dTiofPSchKiQjDyIkAB8lXxYWThUYPhMaLREcFxAeAA4fXgANTgARPwATLwAWHAAYAAAZY14WTlcbN1EfGkwiAEckAEQmYk8RTkkXOkQaIkAdADwfADghYT4MTjoRPDYVJzIYBS8aACwcYC0GTioLPScPKiUSECIUACAWXhcDThYGPhQJLRMMFxEOAA8QXgAATgACPgAELgAGGwAIAAAKY14ATlcAOFEEG0sMAEcSAEMWYk4ATkgAOkMCIz8IADsNADgRYT0ATjkAPDYAJzIDBi8IACwLXy0ATioAPScAKiUBECIDACAGXhgAThYAPhUALRMAFxIBABACXgAATgAAPgAALgAAGwAAAAAAIx8gERshABciABQjABEjAA4jIxEXFAwZAQcaAAMbAAEcAAAcIwAOFgARBAATAAAUAAAVAAAWIwADFwAHCAAKAAAMAAAOAAAPIwAAGAAACwACAAAEAAAGAAAIIwAAGQAADQAAAAAAAAAAAAABIR4VDxoWABcXABQYABIZABAZIRELEgwNAAgPAAQQAAIRAAESIgABFQADAwAGAAAIAAAJAAAKIwAAFgAABwAAAAABAAACAAADIwAAFwAACgAAAAAAAAAAAAAAIwAAGAAADAAAAAAAAAAAAAAAHxwGDRkJABYLABQMABINABEOIBAAEQwBAAgCAAYDAAMEAAIFIQAAFAAAAQAAAAAAAAAAAAAAIgAAFQAABQAAAAAAAAAAAAAAIgAAFwAACQAAAAAAAAAAAAAAIwAAGAAACwAAAAAAAAAAAAAAHRsACxgAABYAABQAABMAABEBHw8AEAwAAAkAAAYAAAUAAAMAIAAAEwAAAQAAAAAAAAAAAAAAIQAAFQAABQAAAAAAAAAAAAAAIgAAFgAACAAAAAAAAAAAAAAAIwAAFwAACgAAAAAAAAAAAAAAHBoACRgAABYAABQAABMAABIAHg4ADwwAAAkAAAcAAAYAAAUAIAAAEgAAAQAAAAAAAAAAAAAAIQAAFAAABAAAAAAAAAAAAAAAIgAAFgAABwAAAAAAAAAAAAAAIwAAFwAACQAAAAAAAAAAAAAAGxoACBgAABYAABQAABMAABIAHg4ADgsAAAkAAAgAAAYAAAUAHwAAEgAAAAAAAAAAAAAAAAAAIQAAFAAAAwAAAAAAAAAAAAAAIgAAFgAABwAAAAAAAAAAAAAAIgAAFwAACQAAAAAAAAAAAAAA'),t=new Uint8Array(b.length);for(let i=0;i<b.length;i++)t[i]=b.charCodeAt(i);return t;})();
function cmykRgb(c,m,y,k){const v=[clamp(c,0,1)*5,clamp(m,0,1)*5,clamp(y,0,1)*5,clamp(k,0,1)*4],ci=Math.min(4,v[0]|0),mi=Math.min(4,v[1]|0),yi=Math.min(4,v[2]|0),ki=Math.min(3,v[3]|0),fc=v[0]-ci,fm=v[1]-mi,fy=v[2]-yi,fk=v[3]-ki;let r=0,g=0,b=0;
  for(let q=0;q<16;q++){const w=(q&1?fc:1-fc)*(q&2?fm:1-fm)*(q&4?fy:1-fy)*(q&8?fk:1-fk);if(!w)continue;const p=((((ki+(q>>3&1))*6+yi+(q>>2&1))*6+mi+(q>>1&1))*6+ci+(q&1))*3;r+=w*CKT0[p];g+=w*CKT0[p+1];b+=w*CKT0[p+2];}return[r/255,g/255,b/255];}
const CSG={n:1,rgb:c=>[c[0],c[0],c[0]],nm:'G'},CSRGB={n:3,rgb:c=>[c[0],c[1],c[2]],nm:'RGB'},CSCMYK={n:4,rgb:c=>cmykRgb(c[0],c[1],c[2],c[3]),nm:'CMYK'};
function labRgb(L,a,b){let y=(L+16)/116,x=y+a/500,z=y-b/200;const f=t=>t>6/29?t*t*t:3*(6/29)*(6/29)*(t-4/29);x=.9505*f(x);y=f(y);z=1.089*f(z);
  const g=v=>v<=.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055;return[g(3.2406*x-1.5372*y-.4986*z),g(-.9689*x+1.8758*y+.0415*z),g(.0557*x-.204*y+1.057*z)].map(v=>clamp(v,0,1));}
async function getCS(doc,v,res,depth=0){v=doc.res(v);if(depth>6)return CSG;
  if(v instanceof Name){switch(v.s){case'DeviceGray':case'G':case'CalGray':return CSG;case'DeviceRGB':case'RGB':case'CalRGB':return CSRGB;case'DeviceCMYK':case'CMYK':return CSCMYK;case'Pattern':return{n:1,pat:true,rgb:()=>[0,0,0]};}
    const d=res instanceof Map?doc.res(res.get('ColorSpace')):null;if(d instanceof Map&&d.has(v.s))return getCS(doc,d.get(v.s),null,depth+1);return CSG;}
  if(!Array.isArray(v)||!v.length)return CSG;const t=doc.res(v[0]),nm=t instanceof Name?t.s:'';
  if(nm==='CalGray')return CSG;if(nm==='CalRGB')return CSRGB;if(nm==='CalCMYK')return CSCMYK;
  if(nm==='ICCBased'){const st=doc.res(v[1]),N=st instanceof Stream?nnum(doc.res(st.dict.get('N')),3):3;return N===1?CSG:N===4?CSCMYK:CSRGB;}
  if(nm==='Lab'){return{n:3,lab:true,rgb:c=>labRgb(c[0],c[1],c[2])};}
  if(nm==='Indexed'||nm==='I'){const base=await getCS(doc,v[1],res,depth+1),hi=nnum(doc.res(v[2]),255),lk0=doc.res(v[3]),lk=lk0 instanceof Str?strBytes(lk0.raw):lk0 instanceof Stream?(await sBytes(doc,lk0)||new Uint8Array(0)):new Uint8Array(0),bn=base.n,pal=[];
    for(let i=0;i<=hi;i++){const c=[];for(let k=0;k<bn;k++)c.push((lk[i*bn+k]||0)/255);if(base.lab){c[0]*=100;c[1]=c[1]*255-128;c[2]=c[2]*255-128;}pal.push(base.rgb(c));}
    return{n:1,indexed:true,hival:hi,pal,rgb:c=>pal[clamp(Math.round(c[0]),0,hi)]||[0,0,0]};}
  if(nm==='Separation'||nm==='DeviceN'){const names=nm==='Separation'?[doc.res(v[1])]:(doc.res(v[1])||[]).map(x=>doc.res(x)),alt=await getCS(doc,v[2],res,depth+1),fn=await getFn(doc,v[3]);
    if(nm==='Separation'&&names[0]instanceof Name&&names[0].s==='None')return{n:1,none:true,rgb:()=>null};
    if(nm==='Separation'&&names[0]instanceof Name&&names[0].s==='All')return{n:1,rgb:c=>[1-c[0],1-c[0],1-c[0]]};
    return{n:names.length||1,rgb:c=>{let o=fn(c);if(alt.lab)o=[o[0],o[1],o[2]];return alt.rgb(o);}};}
  if(nm==='Pattern')return{n:v[1]?(await getCS(doc,v[1],res,depth+1)).n:1,pat:true,under:v[1]?await getCS(doc,v[1],res,depth+1):null,rgb:()=>[0,0,0]};
  return getCS(doc,t,res,depth+1);}
function psCompile(src){const toks=src.match(/[{}]|[^\s{}]+/g)||[];let i=0;const blk=()=>{const out=[];while(i<toks.length){const t=toks[i++];if(t==='{')out.push(blk());else if(t==='}')return out;else out.push(isNaN(+t)?t:+t);}return out;};
  const top=blk();return top.length===1&&Array.isArray(top[0])?top[0]:top;}
function psRun(code,st){for(let i=0;i<code.length;i++){const t=code[i];if(typeof t==='number'||Array.isArray(t)){st.push(t);continue;}let a,b;
    switch(t){case'add':b=st.pop();a=st.pop();st.push(a+b);break;case'sub':b=st.pop();a=st.pop();st.push(a-b);break;case'mul':b=st.pop();a=st.pop();st.push(a*b);break;case'div':b=st.pop();a=st.pop();st.push(b?a/b:0);break;
      case'idiv':b=st.pop();a=st.pop();st.push(b?Math.trunc(a/b):0);break;case'mod':b=st.pop();a=st.pop();st.push(b?a%b:0);break;case'neg':st.push(-st.pop());break;case'abs':st.push(Math.abs(st.pop()));break;
      case'ceiling':st.push(Math.ceil(st.pop()));break;case'floor':st.push(Math.floor(st.pop()));break;case'round':st.push(Math.round(st.pop()));break;case'truncate':case'cvi':st.push(Math.trunc(st.pop()));break;case'cvr':break;
      case'sqrt':st.push(Math.sqrt(Math.max(0,st.pop())));break;case'sin':st.push(Math.sin(st.pop()*Math.PI/180));break;case'cos':st.push(Math.cos(st.pop()*Math.PI/180));break;
      case'atan':b=st.pop();a=st.pop();{let r=Math.atan2(a,b)*180/Math.PI;if(r<0)r+=360;st.push(r);}break;case'exp':b=st.pop();a=st.pop();st.push(Math.pow(a,b));break;case'ln':st.push(Math.log(st.pop()));break;case'log':st.push(Math.log10(st.pop()));break;
      case'eq':b=st.pop();a=st.pop();st.push(a===b);break;case'ne':b=st.pop();a=st.pop();st.push(a!==b);break;case'gt':b=st.pop();a=st.pop();st.push(a>b);break;case'ge':b=st.pop();a=st.pop();st.push(a>=b);break;case'lt':b=st.pop();a=st.pop();st.push(a<b);break;case'le':b=st.pop();a=st.pop();st.push(a<=b);break;
      case'and':b=st.pop();a=st.pop();st.push(typeof a==='boolean'?a&&b:a&b);break;case'or':b=st.pop();a=st.pop();st.push(typeof a==='boolean'?a||b:a|b);break;case'xor':b=st.pop();a=st.pop();st.push(typeof a==='boolean'?a!==b:a^b);break;case'not':a=st.pop();st.push(typeof a==='boolean'?!a:~a);break;
      case'bitshift':b=st.pop();a=st.pop();st.push(b>=0?a<<b:a>>-b);break;case'true':st.push(true);break;case'false':st.push(false);break;
      case'dup':st.push(st[st.length-1]);break;case'pop':st.pop();break;case'exch':b=st.pop();a=st.pop();st.push(b,a);break;case'copy':{const n=st.pop();st.push(...st.slice(st.length-n));}break;
      case'index':{const n=st.pop();st.push(st[st.length-1-n]);}break;case'roll':{const j=st.pop(),n=st.pop();if(n>0){const part=st.splice(st.length-n,n),k=((j%n)+n)%n;st.push(...part.slice(n-k),...part.slice(0,n-k));}}break;
      case'if':{const p=st.pop(),c=st.pop();if(c)psRun(p,st);}break;case'ifelse':{const p2=st.pop(),p1=st.pop(),c=st.pop();psRun(c?p1:p2,st);}break;default:break;}}}
async function getFn(doc,v){v=doc.res(v);if(Array.isArray(v)){const fs=[];for(const x of v)fs.push(await getFn(doc,x));return x=>fs.map(f=>f(x)[0]);}
  const d=v instanceof Stream?v.dict:v;if(!(d instanceof Map))return x=>x;const T=doc.res(d.get('FunctionType')),dom=narr(doc,d.get('Domain'))||[0,1],rng=narr(doc,d.get('Range'));
  const cl=(x,i)=>clamp(+x||0,dom[2*i],dom[2*i+1]),clR=o=>rng?o.map((y,j)=>j*2<rng.length?clamp(y,rng[2*j],rng[2*j+1]):y):o;
  if(T===2){const C0=narr(doc,d.get('C0'))||[0],C1=narr(doc,d.get('C1'))||[1],N=nnum(doc.res(d.get('N')),1);return x=>{const t=Math.pow(cl(x[0],0),N);return clR(C0.map((c,j)=>c+t*((C1[j]??1)-c)));};}
  if(T===3){const fs=[];for(const f of doc.res(d.get('Functions'))||[])fs.push(await getFn(doc,f));const B=narr(doc,d.get('Bounds'))||[],E=narr(doc,d.get('Encode'))||[];
    return x=>{const t=cl(x[0],0);let k=0;while(k<B.length&&t>=B[k])k++;k=Math.min(k,fs.length-1);const a=k?B[k-1]:dom[0],b=k<B.length?B[k]:dom[1],e0=E[2*k]??0,e1=E[2*k+1]??1,u=b===a?e0:e0+(t-a)/(b-a)*(e1-e0);return clR(fs[k]?fs[k]([u]):[u]);};}
  if(T===0&&v instanceof Stream){const data=await sBytes(doc,v)||new Uint8Array(0),size=narr(doc,d.get('Size'))||[2],bps=nnum(doc.res(d.get('BitsPerSample')),8),m=size.length,n=(rng||[0,1]).length/2,enc=narr(doc,d.get('Encode'))||size.flatMap(s=>[0,s-1]),dec=narr(doc,d.get('Decode'))||rng||[0,1],mx=Math.pow(2,bps)-1;
    const samp=idx=>{const out=[];for(let j=0;j<n;j++){const bit=(idx*n+j)*bps;let val=0;if(bps===8)val=data[bit>>3]||0;else if(bps===16)val=((data[bit>>3]||0)<<8)|(data[(bit>>3)+1]||0);else{for(let q=0;q<bps;q++){const bb=bit+q;val=(val<<1)|(((data[bb>>3]||0)>>(7-(bb&7)))&1);}}out.push(dec[2*j]+val/mx*(dec[2*j+1]-dec[2*j]));}return out;};
    return x=>{const e=[];for(let i=0;i<m;i++){const xi=cl(x[i],i),t=enc[2*i]+(xi-dom[2*i])/((dom[2*i+1]-dom[2*i])||1)*(enc[2*i+1]-enc[2*i]);e.push(clamp(t,0,size[i]-1));}
      if(m===1){const i0=Math.floor(e[0]),i1=Math.min(size[0]-1,i0+1),f=e[0]-i0,a=samp(i0),b=samp(i1);return clR(a.map((y,j)=>y+(b[j]-y)*f));}
      let idx=0,mul=1;for(let i=0;i<m;i++){idx+=Math.round(e[i])*mul;mul*=size[i];}return clR(samp(idx));};}
  if(T===4&&v instanceof Stream){const code=psCompile(latin.decode(await sBytes(doc,v)||new Uint8Array(0)));return x=>{const st=x.map((y,i)=>cl(y,i));try{psRun(code,st);}catch(e){}const n=rng?rng.length/2:st.length;return clR(st.slice(Math.max(0,st.length-n)).map(y=>+y||0));};}
  return x=>x;}
/* ---------- 字型：自己讀字形外框 ---------- */
function sfnt(b,face){if(b.length<12)return null;const dv=new DataView(b.buffer,b.byteOffset,b.byteLength);let base=0;if(latin.decode(b.subarray(0,4))==='ttcf')base=face||dv.getUint32(12);
  const n=dv.getUint16(base+4),T={};for(let i=0;i<n;i++){const p=base+12+16*i;if(p+16>b.length)break;T[latin.decode(b.subarray(p,p+4))]={o:dv.getUint32(p+8),l:dv.getUint32(p+12)};}
  return{dv,T,b,otto:latin.decode(b.subarray(base,base+4))==='OTTO'};}
function readCmaps(s){const{dv,T}=s,out={};if(!T.cmap)return out;const c0=T.cmap.o;try{const n=dv.getUint16(c0+2);
  for(let i=0;i<n;i++){const pid=dv.getUint16(c0+4+i*8),eid=dv.getUint16(c0+6+i*8),off=c0+dv.getUint32(c0+8+i*8),fmt=dv.getUint16(off),m=new Map(),key=pid*10+eid;if(out[key])continue;
    if(fmt===0){for(let k=0;k<256;k++){const g=dv.getUint8(off+6+k);if(g)m.set(k,g);}}
    else if(fmt===4){const sx2=dv.getUint16(off+6),seg=sx2/2,eP=off+14,sP=eP+sx2+2,dP=sP+sx2,rP=dP+sx2;
      for(let k=0;k<seg;k++){const e=dv.getUint16(eP+2*k),st=dv.getUint16(sP+2*k),dl=dv.getInt16(dP+2*k),ro=dv.getUint16(rP+2*k);if(st>e)continue;
        for(let ch=st;ch<=e&&ch!==0xFFFF;ch++){let g;if(!ro)g=(ch+dl)&0xFFFF;else{const a=rP+2*k+ro+2*(ch-st);if(a+2>dv.byteLength)break;g=dv.getUint16(a);if(g)g=(g+dl)&0xFFFF;}if(g)m.set(ch,g);}}}
    else if(fmt===6){const f=dv.getUint16(off+6),cnt=dv.getUint16(off+8);for(let k=0;k<cnt;k++){const g=dv.getUint16(off+10+2*k);if(g)m.set(f+k,g);}}
    else if(fmt===12){const ng=dv.getUint32(off+12);for(let k=0;k<ng&&k<70000;k++){const p=off+16+12*k,a=dv.getUint32(p),e=dv.getUint32(p+4),g=dv.getUint32(p+8);for(let ch=a;ch<=e&&ch-a<70000;ch++)m.set(ch,g+ch-a);}}
    else continue;out[key]=m;}}catch(e){}return out;}
function parseTT(b,face){const s=sfnt(b,face);if(!s)return null;const{dv,T}=s;
  if(s.otto&&T['CFF ']){const cff=parseCFF(b.subarray(T['CFF '].o,T['CFF '].o+T['CFF '].l));if(cff)cff.cmaps=readCmaps(s);return cff;}
  if(!T.glyf||!T.loca||!T.head)return null;const upm=dv.getUint16(T.head.o+18)||1000,lf=dv.getInt16(T.head.o+50),ng=T.maxp?dv.getUint16(T.maxp.o+4):0,loca=[];
  const cnt=lf?T.loca.l/4:T.loca.l/2;for(let i=0;i<cnt;i++)loca.push(lf?dv.getUint32(T.loca.o+4*i):dv.getUint16(T.loca.o+2*i)*2);
  return{kind:'tt',dv,glyf:T.glyf.o,glyfEnd:T.glyf.o+T.glyf.l,loca,ng:Math.max(ng,loca.length-1),k:1000/upm,cmaps:readCmaps(s),cache:new Map()};}
function ttCmds(f,gid,depth){if(depth>8||gid+1>=f.loca.length)return[];const a=f.glyf+f.loca[gid],e=f.glyf+f.loca[gid+1];if(e<=a||e>f.glyfEnd)return[];const dv=f.dv,nc=dv.getInt16(a);
  if(nc>=0){const ends=[];let q=a+10;for(let i=0;i<nc;i++){ends.push(dv.getUint16(q));q+=2;}const np=nc?ends[nc-1]+1:0;q+=2+dv.getUint16(q);const fl=[];
    while(fl.length<np){const v=dv.getUint8(q++);fl.push(v);if(v&8){let r=dv.getUint8(q++);while(r--&&fl.length<np)fl.push(v);}}
    const xs=new Array(np),ys=new Array(np);let x=0;for(let i=0;i<np;i++){const v=fl[i];if(v&2){const d=dv.getUint8(q++);x+=v&16?d:-d;}else if(!(v&16)){x+=dv.getInt16(q);q+=2;}xs[i]=x;}
    let y=0;for(let i=0;i<np;i++){const v=fl[i];if(v&4){const d=dv.getUint8(q++);y+=v&32?d:-d;}else if(!(v&32)){y+=dv.getInt16(q);q+=2;}ys[i]=y;}
    const out=[];let s=0;for(const en of ends){const n=en-s+1;if(n<2){s=en+1;continue;}const P=i=>{const j=s+((i%n)+n)%n;return[xs[j],ys[j],fl[j]&1];};
      let st=0;while(st<n&&!P(st)[2])st++;let start;if(st===n){const a0=P(0),a1=P(1);start=[(a0[0]+a1[0])/2,(a0[1]+a1[1])/2];st=0;}else start=P(st);
      out.push(['M',start[0],start[1]]);let ctrl=null;
      for(let k=1;k<=n;k++){const p=P(st+k);if(p[2]){if(ctrl){out.push(['Q',ctrl[0],ctrl[1],p[0],p[1]]);ctrl=null;}else out.push(['L',p[0],p[1]]);}
        else{if(ctrl){const mx=(ctrl[0]+p[0])/2,my=(ctrl[1]+p[1])/2;out.push(['Q',ctrl[0],ctrl[1],mx,my]);}ctrl=p;}}
      if(ctrl)out.push(['Q',ctrl[0],ctrl[1],start[0],start[1]]);out.push(['Z']);s=en+1;}
    return out;}
  const out=[];let q=a+10,flags;do{flags=dv.getUint16(q);const gi=dv.getUint16(q+2);q+=4;let dx,dy;if(flags&1){dx=dv.getInt16(q);dy=dv.getInt16(q+2);q+=4;}else{dx=dv.getInt8(q);dy=dv.getInt8(q+1);q+=2;}if(!(flags&2))dx=dy=0;
    let A=1,B=0,C=0,D=1;const f2=p=>dv.getInt16(p)/16384;if(flags&8){A=D=f2(q);q+=2;}else if(flags&0x40){A=f2(q);D=f2(q+2);q+=4;}else if(flags&0x80){A=f2(q);B=f2(q+2);C=f2(q+4);D=f2(q+6);q+=8;}
    for(const c of ttCmds(f,gi,depth+1)){const o=[c[0]];for(let i=1;i<c.length;i+=2)o.push(A*c[i]+C*c[i+1]+dx,B*c[i]+D*c[i+1]+dy);out.push(o);}}while(flags&0x20);
  return out;}
function cmdPath(cmds,m){const p=new Path2D();let any=false;for(const c of cmds){const t=(i)=>[m[0]*c[i]+m[2]*c[i+1]+m[4],m[1]*c[i]+m[3]*c[i+1]+m[5]];
    if(c[0]==='M'){p.moveTo(...t(1));any=true;}else if(c[0]==='L')p.lineTo(...t(1));else if(c[0]==='Q')p.quadraticCurveTo(...t(1),...t(3));else if(c[0]==='C')p.bezierCurveTo(...t(1),...t(3),...t(5));else p.closePath();}
  return any?p:null;}
function parseCFF(b){try{const u16=p=>(b[p]<<8)|b[p+1];
  const idx=p=>{const n=u16(p);if(!n)return{items:[],end:p+2};const os=b[p+2];let q=p+3;const rd=()=>{let v=0;for(let i=0;i<os;i++)v=v*256+b[q++];return v;};const offs=[];for(let i=0;i<=n;i++)offs.push(rd());const base=q-1;return{items:offs.slice(0,n).map((o,i)=>b.subarray(base+o,base+offs[i+1])),end:base+offs[n]};};
  const dict=d=>{const m=new Map();let ops=[];for(let i=0;i<d.length;){const v=d[i];
      if(v<=21){let k=v;i++;if(v===12)k=1200+d[i++];m.set(k,ops);ops=[];}
      else if(v===28){ops.push(((d[i+1]<<8)|d[i+2])<<16>>16);i+=3;}else if(v===29){ops.push((d[i+1]<<24)|(d[i+2]<<16)|(d[i+3]<<8)|d[i+4]);i+=5;}
      else if(v===30){let s='';i++;const nib='0123456789.E?-?-';for(;;){const x=d[i++];if(x===undefined)break;let stop=false;for(const n of[x>>4,x&15]){if(n===15){stop=true;break;}s+=n===12?'E-':n===14?'-':nib[n];}if(stop)break;}ops.push(parseFloat(s)||0);}
      else if(v>=32&&v<=246){ops.push(v-139);i++;}else if(v>=247&&v<=250){ops.push((v-247)*256+d[i+1]+108);i+=2;}else if(v>=251&&v<=254){ops.push(-(v-251)*256-d[i+1]-108);i+=2;}else i++;}
    return m;};
  const nameI=idx(b[2]),topI=idx(nameI.end),strI=idx(topI.end),gsI=idx(strI.end),top=dict(topI.items[0]||new Uint8Array(0)),strs=strI.items.map(x=>latin.decode(x));
  const csOff=(top.get(17)||[])[0];if(!csOff)return null;const cs=idx(csOff).items,ng=cs.length,sid=s=>s<391?CFF_STD[s]:strs[s-391];
  const privOf=dd=>{const pv=dd.get(18);if(!pv||pv.length<2)return{subrs:[]};const[sz,off]=pv,pd=dict(b.subarray(off,off+sz)),so=(pd.get(19)||[])[0];return{subrs:so?idx(off+so).items:[]};};
  const isCID=top.has(1230),cf={kind:'cff',cs,ng,gsubrs:gsI.items,isCID,fm:top.get(1207)||(isCID?null:[.001,0,0,.001,0,0]),priv:privOf(top),cache:new Map()};
  const csOffset=(top.get(15)||[0])[0],gidOf=[0];
  if(csOffset>2){const f=b[csOffset];let p=csOffset+1;if(f===0){for(let g=1;g<ng;g++){gidOf.push(u16(p));p+=2;}}else{while(gidOf.length<ng){const first=u16(p),nl=f===1?b[p+2]:u16(p+2);p+=f===1?3:4;for(let k=0;k<=nl&&gidOf.length<ng;k++)gidOf.push(first+k);}}}
  else for(let g=1;g<ng;g++)gidOf.push(g);
  if(isCID){cf.byCid=new Map();gidOf.forEach((c,g)=>cf.byCid.set(c,g));const fa=(top.get(1236)||[])[0],fsel=(top.get(1237)||[])[0];
    cf.fds=fa?idx(fa).items.map(x=>{const dd=dict(x);const pv=privOf(dd);pv.fm=dd.get(1207)||null;return pv;}):[cf.priv];
    if(fsel){const f=b[fsel];if(f===0)cf.fdSel=g=>b[fsel+1+g];else if(f===3){const nr=u16(fsel+1),rs=[];for(let i=0;i<nr;i++)rs.push([u16(fsel+3+3*i),b[fsel+5+3*i]]);cf.fdSel=g=>{let fd=0;for(const[s,f2]of rs){if(s<=g)fd=f2;else break;}return fd;};}}
    const tm=cf.fm||[1,0,0,1,0,0];cf.fmOf=g=>{const fd=cf.fds[cf.fdSel?cf.fdSel(g):0];return fd&&fd.fm?mmul(fd.fm,tm):(cf.fm||[.001,0,0,.001,0,0]);};}
  else{cf.byName=new Map();gidOf.forEach((s,g)=>cf.byName.set(sid(s),g));cf.nameOf=g=>sid(gidOf[g]);
    const eo=(top.get(16)||[0])[0],enc=new Map();if(eo===0){ENC_STD.forEach((n,c)=>{if(n!=='_'&&cf.byName.has(n))enc.set(c,cf.byName.get(n));});}
    else if(eo>1){const f=b[eo];let p=eo+1;if((f&127)===0){const n=b[p++];for(let i=1;i<=n;i++)enc.set(b[p++],i);}else{const nr=b[p++];let g=1;for(let i=0;i<nr;i++){const first=b[p],nl=b[p+1];p+=2;for(let k=0;k<=nl;k++)enc.set(first+k,g++);}}
      if(f&128){const ns=b[p++];for(let i=0;i<ns;i++){const c=b[p],s=u16(p+1);p+=3;const g=cf.byName.get(sid(s));if(g!=null)enc.set(c,g);}}}
    cf.enc=enc;}
  return cf;}catch(e){return null;}}
function t2Cmds(cf,gid,depth=0){const code=cf.cs[gid];if(!code||depth>3)return[];const fd=cf.fds?cf.fds[cf.fdSel?cf.fdSel(gid):0]||cf.fds[0]:cf.priv,ls=(fd&&fd.subrs)||[],gs=cf.gsubrs;
  const bias=n=>n<1240?107:n<33900?1131:32768;const cmds=[];let st=[],ns=0,x=0,y=0,open=false,wd=false,end=false;
  const mv=(dx,dy)=>{if(open)cmds.push(['Z']);x+=dx;y+=dy;cmds.push(['M',x,y]);open=true;},ln=(dx,dy)=>{x+=dx;y+=dy;cmds.push(['L',x,y]);};
  const cv=(a,b2,c,d,e,f)=>{const x1=x+a,y1=y+b2,x2=x1+c,y2=y1+d;x=x2+e;y=y2+f;cmds.push(['C',x1,y1,x2,y2,x,y]);};
  const stems=()=>{if(st.length&1&&!wd)st.shift();wd=true;ns+=st.length>>1;st=[];};
  const run=(c,dp)=>{if(dp>12)return;let i=0;while(i<c.length&&!end){const v=c[i++];
      if(v>=32){if(v<=246)st.push(v-139);else if(v<=250)st.push((v-247)*256+c[i++]+108);else if(v<=254)st.push(-(v-251)*256-c[i++]-108);else{st.push(((c[i]<<24)|(c[i+1]<<16)|(c[i+2]<<8)|c[i+3])/65536);i+=4;}continue;}
      if(v===28){st.push(((c[i]<<8)|c[i+1])<<16>>16);i+=2;continue;}
      switch(v){case 1:case 3:case 18:case 23:stems();break;case 19:case 20:stems();i+=(ns+7)>>3;break;
        case 21:if(st.length>2&&!wd)st.shift();wd=true;mv(st[0]||0,st[1]||0);st=[];break;case 22:if(st.length>1&&!wd)st.shift();wd=true;mv(st[0]||0,0);st=[];break;case 4:if(st.length>1&&!wd)st.shift();wd=true;mv(0,st[0]||0);st=[];break;
        case 5:for(let k=0;k+1<st.length;k+=2)ln(st[k],st[k+1]);st=[];break;
        case 6:case 7:{let h=v===6;for(let k=0;k<st.length;k++){h?ln(st[k],0):ln(0,st[k]);h=!h;}st=[];break;}
        case 8:for(let k=0;k+5<st.length;k+=6)cv(st[k],st[k+1],st[k+2],st[k+3],st[k+4],st[k+5]);st=[];break;
        case 24:{let k=0;for(;k+5<st.length-2;k+=6)cv(st[k],st[k+1],st[k+2],st[k+3],st[k+4],st[k+5]);ln(st[k],st[k+1]);st=[];break;}
        case 25:{let k=0;for(;k+1<st.length-6;k+=2)ln(st[k],st[k+1]);cv(st[k],st[k+1],st[k+2],st[k+3],st[k+4],st[k+5]);st=[];break;}
        case 26:{let k=0,d1=0;if(st.length&1){d1=st[0];k=1;}for(;k+3<st.length;k+=4){cv(d1,st[k],st[k+1],st[k+2],0,st[k+3]);d1=0;}st=[];break;}
        case 27:{let k=0,d1=0;if(st.length&1){d1=st[0];k=1;}for(;k+3<st.length;k+=4){cv(st[k],d1,st[k+1],st[k+2],st[k+3],0);d1=0;}st=[];break;}
        case 30:case 31:{let h=v===31,k=0;while(k+3<st.length){const last=st.length-k===5;if(h)cv(st[k],0,st[k+1],st[k+2],last?st[k+4]:0,st[k+3]);else cv(0,st[k],st[k+1],st[k+2],st[k+3],last?st[k+4]:0);k+=last?5:4;h=!h;}st=[];break;}
        case 10:{const n=st.pop()+bias(ls.length);if(ls[n])run(ls[n],dp+1);break;}case 29:{const n=st.pop()+bias(gs.length);if(gs[n])run(gs[n],dp+1);break;}
        case 11:return;
        case 14:{if((st.length===1||st.length===5)&&!wd)st.shift();wd=true;if(st.length>=4&&cf.byName){const[adx,ady,bc,ac]=st,bg=cf.byName.get(ENC_STD[bc]),ag=cf.byName.get(ENC_STD[ac]);
            if(bg!=null)for(const c2 of t2Cmds(cf,bg,depth+1))cmds.push(c2);if(ag!=null)for(const c2 of t2Cmds(cf,ag,depth+1)){const o=[c2[0]];for(let j=1;j<c2.length;j+=2)o.push(c2[j]+adx,c2[j+1]+ady);cmds.push(o);}}
          end=true;break;}
        case 12:{const e=c[i++],s=st;if(e===35){cv(s[0],s[1],s[2],s[3],s[4],s[5]);cv(s[6],s[7],s[8],s[9],s[10],s[11]);st=[];}
          else if(e===34){cv(s[0],0,s[1],s[2],s[3],0);cv(s[4],0,s[5],-s[2],s[6],0);st=[];}
          else if(e===36){cv(s[0],s[1],s[2],s[3],s[4],0);cv(s[5],0,s[6],s[7],s[8],-(s[1]+s[3]+s[7]));st=[];}
          else if(e===37){const dx=s[0]+s[2]+s[4]+s[6]+s[8],dy=s[1]+s[3]+s[5]+s[7]+s[9];cv(s[0],s[1],s[2],s[3],s[4],s[5]);if(Math.abs(dx)>Math.abs(dy))cv(s[6],s[7],s[8],s[9],s[10],-dy);else cv(s[6],s[7],s[8],s[9],-dx,s[10]);st=[];}
          else{let a2,b3;switch(e){case 9:st.push(Math.abs(st.pop()));break;case 10:b3=st.pop();a2=st.pop();st.push(a2+b3);break;case 11:b3=st.pop();a2=st.pop();st.push(a2-b3);break;case 12:b3=st.pop();a2=st.pop();st.push(b3?a2/b3:0);break;
              case 14:st.push(-st.pop());break;case 18:st.pop();break;case 27:st.push(st[st.length-1]);break;case 28:b3=st.pop();a2=st.pop();st.push(b3,a2);break;case 24:b3=st.pop();a2=st.pop();st.push(a2*b3);break;case 26:st.push(Math.sqrt(st.pop()));break;default:st=[];}}
          break;}
        default:st=[];}}};
  run(code,0);if(open)cmds.push(['Z']);return cmds;}
function t1Decrypt(d,r,skip){const o=new Uint8Array(Math.max(0,d.length-skip));for(let i=0;i<d.length;i++){const c=d[i],p=c^(r>>8);r=((c+r)*52845+22719)&0xFFFF;if(i>=skip)o[i-skip]=p;}return o;}
function parseT1(b,len1){try{if(b[0]===0x80){const seg=[];let p=0;while(p<b.length&&b[p]===0x80&&b[p+1]!==3){const n=b[p+2]|(b[p+3]<<8)|(b[p+4]<<16)|(b[p+5]<<24);seg.push(b.subarray(p+6,p+6+n));p+=6+n;}if(seg.length>=2){len1=seg[0].length;const nb=new Uint8Array(seg[0].length+seg[1].length);nb.set(seg[0]);nb.set(seg[1],seg[0].length);b=nb;}}
    let ee=findBytes(b,enc('eexec'),0);if(ee<0)return null;if(!len1||len1>b.length||len1<ee)len1=ee+5;let s0=ee+5;while(WS.has(b[s0]))s0++;
    const clear=latin.decode(b.subarray(0,ee)),f={kind:'t1',cs:new Map(),subrs:[],cache:new Map(),enc:null,fm:[.001,0,0,.001,0,0]};
    const fm=clear.match(/\/FontMatrix\s*\[([^\]]*)\]/);if(fm){const a=fm[1].trim().split(/\s+/).map(Number);if(a.length===6&&a.every(x=>!isNaN(x)))f.fm=a;}
    if(/\/Encoding\s+StandardEncoding/.test(clear))f.enc=ENC_STD.slice();else{const e=[];const re=/dup\s+(\d+)\s*\/([^\s\/\[\]{}()<>]+)\s+put/g;let m;while((m=re.exec(clear)))e[+m[1]]=m[2];if(e.length)f.enc=e;}
    let raw=b.subarray(s0);const hex=[...raw.subarray(0,4)].every(c=>/[0-9a-fA-F]/.test(String.fromCharCode(c)));if(hex)raw=ahxDec(raw);
    const d=t1Decrypt(raw,55665,4),txt=latin.decode(d),liv=txt.match(/\/lenIV\s+(-?\d+)/),lenIV=liv?+liv[1]:4;
    const cs=x=>lenIV<0?x:t1Decrypt(x,4330,lenIV);
    const sp=txt.indexOf('/Subrs');if(sp>=0){const re=/dup\s+(\d+)\s+(\d+)\s+(\S+)\s/y;let p=txt.indexOf('dup',sp);for(;;){re.lastIndex=p;const m=re.exec(txt);if(!m)break;const st=re.lastIndex,n=+m[2];f.subrs[+m[1]]=cs(d.subarray(st,st+n));p=st+n;const nx=txt.indexOf('dup',p),ce=txt.indexOf('/CharStrings',p);if(nx<0||(ce>=0&&ce<nx))break;p=nx;}}
    const cp=txt.indexOf('/CharStrings');if(cp>=0){const re=/\/([^\s\/\[\]{}()<>]+)\s+(\d+)\s+(\S+)\s/y;let p=txt.indexOf('/',cp+12);for(let guard=0;guard<70000;guard++){re.lastIndex=p;const m=re.exec(txt);if(!m)break;const st=re.lastIndex,n=+m[2];f.cs.set(m[1],cs(d.subarray(st,st+n)));p=txt.indexOf('/',st+n);if(p<0)break;const endp=txt.indexOf('end',st+n);if(endp>=0&&endp<p&&!/^\s*$/.test(txt.slice(st+n,endp).replace(/\b(ND|\|-|noaccess|def|put)\b/g,'')))break;}}
    return f.cs.size?f:null;}catch(e){return null;}}
function t1Cmds(f,name,depth=0){const code=f.cs.get(name);if(!code||depth>3)return[];const cmds=[];let st=[],x=0,y=0,open=false,flex=null,ps=[],sbx=0,end=false;
  const mv=(nx,ny)=>{x=nx;y=ny;if(flex){flex.push([x,y]);return;}if(open)cmds.push(['Z']);cmds.push(['M',x,y]);open=true;};
  const cv=(a,b2,c,d,e,g)=>{const x1=x+a,y1=y+b2,x2=x1+c,y2=y1+d;x=x2+e;y=y2+g;cmds.push(['C',x1,y1,x2,y2,x,y]);};
  const run=(c,dp)=>{if(dp>12)return;let i=0;while(i<c.length&&!end){const v=c[i++];
      if(v>=32){if(v<=246)st.push(v-139);else if(v<=250)st.push((v-247)*256+c[i++]+108);else if(v<=254)st.push(-(v-251)*256-c[i++]-108);else{st.push((c[i]<<24)|(c[i+1]<<16)|(c[i+2]<<8)|c[i+3]);i+=4;}continue;}
      switch(v){case 13:sbx=st[0]||0;x=sbx;y=0;st=[];break;case 21:mv(x+st[0],y+st[1]);st=[];break;case 22:mv(x+st[0],y);st=[];break;case 4:mv(x,y+st[0]);st=[];break;
        case 5:x+=st[0];y+=st[1];cmds.push(['L',x,y]);st=[];break;case 6:x+=st[0];cmds.push(['L',x,y]);st=[];break;case 7:y+=st[0];cmds.push(['L',x,y]);st=[];break;
        case 8:cv(st[0],st[1],st[2],st[3],st[4],st[5]);st=[];break;case 30:cv(0,st[0],st[1],st[2],st[3],0);st=[];break;case 31:cv(st[0],0,st[1],st[2],0,st[3]);st=[];break;
        case 9:if(open){cmds.push(['Z']);open=false;}st=[];break;case 10:{const n=st.pop();if(f.subrs[n])run(f.subrs[n],dp+1);break;}case 11:return;case 14:end=true;break;case 1:case 3:st=[];break;
        case 12:{const e=c[i++];if(e===7){x=st[0];y=st[1];sbx=x;st=[];}else if(e===6){const[asb,adx,ady,bc,ac]=st;st=[];const bn=ENC_STD[bc],an=ENC_STD[ac];for(const c2 of t1Cmds(f,bn,depth+1))cmds.push(c2);
              for(const c2 of t1Cmds(f,an,depth+1)){const o=[c2[0]];for(let j=1;j<c2.length;j+=2)o.push(c2[j]+sbx+adx-asb,c2[j+1]+ady);cmds.push(o);}end=true;}
            else if(e===12){const b3=st.pop(),a2=st.pop();st.push(b3?a2/b3:0);}
            else if(e===16){const n=st.pop(),cnt=st.pop(),args=st.splice(Math.max(0,st.length-cnt),cnt);
              if(n===1){flex=[];}else if(n===0&&flex){const p=flex;flex=null;if(p.length>=7){cmds.push(['C',...p[1],...p[2],...p[3]],['C',...p[4],...p[5],...p[6]]);x=p[6][0];y=p[6][1];}ps=[y,x];}
              else if(n===3)ps=[3];else if(n!==2)ps=args.slice();}
            else if(e===17){st.push(ps.length?ps.pop():0);}else if(e===33){x=st[0];y=st[1];st=[];}else st=[];break;}
        default:st=[];}}};
  run(code,0);if(open)cmds.push(['Z']);return cmds;}
/* ToUnicode／編碼 CMap */
function u16str(h){let s='';for(let i=0;i+3<h.length+3;i+=4){const v=parseInt(h.substr(i,4).padEnd(4,'0'),16);if(!isNaN(v))s+=String.fromCharCode(v);}return s;}
function parseToUni(s){const m=new Map();let r;const bc=/beginbfchar([\s\S]*?)endbfchar/g;while((r=bc.exec(s))){const re=/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]*)>/g;let x;while((x=re.exec(r[1])))m.set(parseInt(x[1],16),u16str(x[2]));}
  const br=/beginbfrange([\s\S]*?)endbfrange/g;while((r=br.exec(s))){const re=/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(<[0-9a-fA-F]*>|\[[^\]]*\])/g;let x;while((x=re.exec(r[1]))){const lo=parseInt(x[1],16),hi=Math.min(parseInt(x[2],16),lo+65535);
      if(x[3][0]==='['){const ls=x[3].match(/<([0-9a-fA-F]*)>/g)||[];for(let c=lo;c<=hi&&c-lo<ls.length;c++)m.set(c,u16str(ls[c-lo].slice(1,-1)));}
      else{const h=x[3].slice(1,-1),base=u16str(h);if(!base)continue;for(let c=lo;c<=hi;c++){const k=c-lo;m.set(c,base.slice(0,-1)+String.fromCharCode(base.charCodeAt(base.length-1)+k));}}}}
  return m;}
const hexBytes=h=>{const o=[];for(let i=0;i<h.length;i+=2)o.push(parseInt(h.substr(i,2),16));return o;};
function predefCMap(nm){const R=(n,lo,hi)=>({n,lo,hi});const all2=[R(2,[0,0],[255,255])];
  if(/^Identity-[HV]$/.test(nm))return{ranges:all2,id:true};
  if(/UCS2/.test(nm))return{ranges:all2,uni:c=>String.fromCharCode(c)};
  if(/UTF16/.test(nm))return{ranges:[R(2,[0,0],[0xD7,255]),R(4,[0xD8,0,0xDC,0],[0xDB,255,0xDF,255]),R(2,[0xE0,0],[255,255])],uni:(c,n)=>n===4?String.fromCharCode(c>>>16,c&0xFFFF):String.fromCharCode(c)};
  const lead=(a,b)=>[R(1,[0],[0x80]),R(2,[a,0x40],[b,0xFE])];
  if(/B5|ETen|HKscs|CNS-EUC/i.test(nm))return{ranges:lead(0x81,0xFE),dec:'big5'};
  if(/GB|GBK/i.test(nm))return{ranges:lead(0x81,0xFE),dec:'gbk'};
  if(/RKSJ/.test(nm))return{ranges:[R(1,[0],[0x80]),R(1,[0xA0],[0xDF]),R(2,[0x81,0x40],[0x9F,0xFC]),R(2,[0xE0,0x40],[0xFC,0xFC])],dec:'shift_jis'};
  if(/KSC|UHC|Hangul/i.test(nm))return{ranges:lead(0x81,0xFE),dec:'euc-kr'};
  if(/EUC/.test(nm))return{ranges:[R(1,[0],[0x80]),R(2,[0x8E,0xA0],[0xFE,0xFE])],dec:'euc-jp'};
  return{ranges:all2,id:true};}
function parseEncCMap(s){const out={ranges:[],cid:new Map(),cr:[]};let r;const cs=/begincodespacerange([\s\S]*?)endcodespacerange/g;while((r=cs.exec(s))){const re=/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g;let x;while((x=re.exec(r[1])))out.ranges.push({n:x[1].length>>1,lo:hexBytes(x[1]),hi:hexBytes(x[2])});}
  const cr=/begincidrange([\s\S]*?)endcidrange/g;while((r=cr.exec(s))){const re=/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(\d+)/g;let x;while((x=re.exec(r[1])))out.cr.push([parseInt(x[1],16),parseInt(x[2],16),+x[3]]);}
  const cc=/begincidchar([\s\S]*?)endcidchar/g;while((r=cc.exec(s))){const re=/<([0-9a-fA-F]+)>\s*(\d+)/g;let x;while((x=re.exec(r[1])))out.cid.set(parseInt(x[1],16),+x[2]);}
  const use=s.match(/\/([\w.-]+)\s+usecmap/);if(use){const p=predefCMap(use[1]);if(!out.ranges.length)out.ranges=p.ranges;if(p.id&&!out.cr.length&&!out.cid.size)out.id=true;if(p.dec)out.dec=p.dec;if(p.uni)out.uni=p.uni;}
  if(!out.ranges.length)out.ranges=[{n:2,lo:[0,0],hi:[255,255]}];if(!out.cr.length&&!out.cid.size&&!use)out.id=true;return out;}
function splitCodes(cm,b){const out=[];for(let i=0;i<b.length;){let hit=0;for(let n=1;n<=4&&!hit;n++){if(i+n>b.length)break;for(const r of cm.ranges){if(r.n!==n)continue;let ok=true;for(let k=0;k<n;k++)if(b[i+k]<r.lo[k]||b[i+k]>r.hi[k]){ok=false;break;}if(ok){hit=n;break;}}}
    const n=hit||Math.min(b.length-i,(cm.ranges[0]&&cm.ranges[0].n)||1);let v=0;for(let k=0;k<n;k++)v=v*256+b[i+k];out.push([v,n]);i+=n;}return out;}
const FAMS={sans:'Arial,"Liberation Sans","Microsoft JhengHei","Noto Sans TC","Noto Sans CJK TC","PingFang TC","WenQuanYi Zen Hei",sans-serif',serif:'"Times New Roman","Liberation Serif",PMingLiU,"Noto Serif TC","Noto Serif CJK TC","Songti TC","AR PL UMing TW",serif',mono:'"Courier New","Liberation Mono",monospace',
  csans:'"Microsoft JhengHei","Noto Sans TC","Noto Sans CJK TC","PingFang TC","WenQuanYi Zen Hei",sans-serif',cserif:'PMingLiU,MingLiU,"Noto Serif TC","Noto Serif CJK TC","Songti TC","AR PL UMing TW","WenQuanYi Zen Hei",serif'};
const encByName=n=>n==='WinAnsiEncoding'?ENC_WIN:n==='MacRomanEncoding'?ENC_MAC:n==='StandardEncoding'?ENC_STD:null;
function glyphUni(n){if(!n||n==='_'||n==='.notdef')return'';if(AGL.has(n))return String.fromCodePoint(AGL.get(n));let m=n.match(/^uni([0-9A-Fa-f]{4,})/);if(m){let s='';for(let i=0;i+4<=m[1].length;i+=4)s+=String.fromCharCode(parseInt(m[1].substr(i,4),16));return s;}
  m=n.match(/^u([0-9A-Fa-f]{4,6})$/);if(m)return String.fromCodePoint(parseInt(m[1],16));if(n.length===1)return n;m=n.match(/^([A-Za-z]+)\.(sc|alt|\w+)$/);if(m)return glyphUni(m[1]);return'';}
const winDec=new TextDecoder('windows-1252');
async function getFont(doc,ref){const fd=doc.res(ref);const c=doc._fc||(doc._fc=new Map());if(!(fd instanceof Map))return null;if(c.has(fd))return c.get(fd);const p=buildFont(doc,fd).catch(e=>null);c.set(fd,p);return p;}
async function buildFont(doc,fd){const R=v=>doc.res(v),sub=(R(fd.get('Subtype'))||{}).s||'Type1',F={sub,cache:new Map(),wcache:new Map()};
  const dname=x=>x instanceof Name?x.s:x instanceof Str?latin.decode(strBytes(x.raw)):'';
  let desc=fd;if(sub==='Type0'){const ds=R(fd.get('DescendantFonts'));desc=R(Array.isArray(ds)?ds[0]:ds);if(!(desc instanceof Map))desc=new Map();}
  const fdesc=R(desc.get('FontDescriptor')),fl=fdesc instanceof Map?nnum(R(fdesc.get('Flags')),0):0;
  F.name=dname(R(fd.get('BaseFont'))||R(desc.get('BaseFont'))).replace(/^[A-Z]{6}\+/,'');const nm=F.name.toLowerCase(),fw=fdesc instanceof Map?nnum(R(fdesc.get('FontWeight')),0):0;
  F.bold=/bold|black|heavy|semibold|demi|w[5-9]\b|粗|黑體/.test(nm)||fw>=600||!!(fl&262144);F.italic=/italic|oblique/.test(nm)||!!(fl&64);F.mono=/courier|mono|consol/.test(nm)||!!(fl&1);
  F.serif=/times|serif|roman|ming|song|sung|mincho|明|宋|garamond|georgia|cambria|book|kai|楷/.test(nm.replace(/sans/g,''))||(!!(fl&2)&&!/sans|gothic|hei|arial|helvet|黑/.test(nm));
  F.symbolic=!!(fl&4)&&!(fl&32);
  const tu=R(fd.get('ToUnicode'));if(tu instanceof Stream){const t=await sBytes(doc,tu);if(t)F.tu=parseToUni(latin.decode(t));}
  if(sub==='Type3'){F.t3={procs:R(fd.get('CharProcs')),fm:nmatrix(doc,fd.get('FontMatrix'))||[.001,0,0,.001,0,0],res:R(fd.get('Resources'))};}
  /* 內嵌字型 */
  let ff=null,ffKind='';if(fdesc instanceof Map)for(const k of['FontFile2','FontFile3','FontFile']){const s=R(fdesc.get(k));if(s instanceof Stream){ff=s;ffKind=k;break;}}
  if(ff){const data=await sBytes(doc,ff);if(data){const st=R(ff.dict.get('Subtype'));
      if(ffKind==='FontFile2'||(st&&st.s==='OpenType'))F.prog=parseTT(data);else if(ffKind==='FontFile3')F.prog=(st&&st.s==='OpenType')?parseTT(data):parseCFF(data);else F.prog=parseT1(data,nnum(R(ff.dict.get('Length1')),0));
      if(!F.prog&&ffKind!=='FontFile'){F.prog=parseTT(data)||parseCFF(data);}
      F.embedded=true;if(!F.prog)F.progFail=true;}}
  if(sub==='Type0'){const ev=R(fd.get('Encoding'));let cm=ev instanceof Name?predefCMap(ev.s):ev instanceof Stream?parseEncCMap(latin.decode(await sBytes(doc,ev)||new Uint8Array(0))):predefCMap('Identity-H');
    F.vert=ev instanceof Name?/-V$/.test(ev.s):/\/WMode\s+1/.test(ev instanceof Stream?latin.decode(await sBytes(doc,ev)||new Uint8Array(0)):'');
    const si=R(desc.get('CIDSystemInfo')),ord=si instanceof Map?dname(R(si.get('Ordering'))):'';F.ord=ord;F.cjk=/CNS|GB|Japan|Korea/.test(ord)||!!cm.dec||(!!cm.uni&&!F.embedded);
    const dec=cm.dec?new TextDecoder(cm.dec):null;F.codes=b=>splitCodes(cm,b);
    F.cid=(c)=>cm.id?c:cm.cid&&cm.cid.has(c)?cm.cid.get(c):(()=>{if(cm.cr)for(const[a,b,s]of cm.cr)if(c>=a&&c<=b)return s+c-a;return cm.uni||cm.dec?null:c;})();
    F.dw=nnum(R(desc.get('DW')),1000);const W=new Map(),wa=R(desc.get('W'));if(Array.isArray(wa)){for(let i=0;i<wa.length;){const a=R(wa[i]),b=R(wa[i+1]);if(Array.isArray(b)){b.forEach((w,k)=>W.set(a+k,nnum(R(w),F.dw)));i+=2;}else{const w=nnum(R(wa[i+2]),F.dw);for(let c=a;c<=b&&c-a<70000;c++)W.set(c,w);i+=3;}}}
    const dw2=narr(doc,desc.get('DW2'))||[880,-1000];F.vy=dw2[0];F.w1=dw2[1];
    F.w=c=>{const cid=F.cid(c);if(cid==null)return W.size?null:F.dw;return W.has(cid)?W.get(cid):F.dw;};
    F.uniRaw=(c,n)=>cm.uni?cm.uni(c,n):dec?dec.decode(new Uint8Array(n===2?[c>>8,c&255]:[c&255])):'';
    let c2g=null;const cg=R(desc.get('CIDToGIDMap'));if(cg instanceof Stream){const d=await sBytes(doc,cg);if(d)c2g=cid=>cid*2+1<d.length?(d[cid*2]<<8)|d[cid*2+1]:0;}
    F.gid=c=>{const cid=F.cid(c);if(cid==null||!F.prog)return null;if(F.prog.kind==='cff'){if(F.prog.isCID)return F.prog.byCid.get(cid)??0;return c2g?c2g(cid):cid;}return c2g?c2g(cid):cid;};}
  else{let base=null;const diffs=new Map(),ev=R(fd.get('Encoding'));
    if(ev instanceof Name)base=encByName(ev.s);else if(ev instanceof Map){F.encDict=true;const be=R(ev.get('BaseEncoding'));if(be instanceof Name)base=encByName(be.s);const d=R(ev.get('Differences'));if(Array.isArray(d)){let k=0;for(const x of d){const v=R(x);if(typeof v==='number')k=v;else if(v instanceof Name){diffs.set(k,v.s);k++;}}}}
    const prog=F.prog;const builtin=prog&&prog.kind==='t1'?prog.enc:null;
    if(!base&&!(prog&&(prog.kind==='t1'||prog.kind==='cff')&&F.symbolic))base=sub==='TrueType'&&F.symbolic?null:(sub==='TrueType'?ENC_WIN:(prog&&prog.kind!=='tt'&&F.symbolic?null:ENC_STD));
    F.diffs=diffs;F.base=base;F.codes=b=>{const o=[];for(const x of b)o.push([x,1]);return o;};
    F.gname=c=>{const d=diffs.get(c);if(d)return d;if(base&&base[c]&&base[c]!=='_')return base[c];if(builtin&&builtin[c])return builtin[c];return null;};
    const fc=nnum(R(fd.get('FirstChar')),0),wa=R(fd.get('Widths')),mw=fdesc instanceof Map?nnum(R(fdesc.get('MissingWidth')),0):0;
    if(Array.isArray(wa)){const ws=wa.map(x=>nnum(R(x),0));F.w=c=>{const i=c-fc;return i>=0&&i<ws.length?ws[i]:mw;};}else F.w=()=>null;
    if(F.t3){const fm=F.t3.fm;const ow=F.w;F.w=c=>{const v=ow(c);return v==null?null:v*fm[0]*1000;};}
    F.uniRaw=c=>{const g=F.gname(c);const u=glyphUni(g);if(u)return u;if(!g&&!F.symbolic&&c>=32)return winDec.decode(new Uint8Array([c]));if(prog&&prog.kind==='tt'&&F.symbolic&&c>=32&&!F.encDict)return winDec.decode(new Uint8Array([c]));return'';};
    if(prog&&prog.kind==='tt'){const cm=prog.cmaps,c31=cm[31],c30=cm[30],c10=cm[10];
      F.gid=c=>{const g=F.gname(c);let id;if(c31&&(!F.symbolic||diffs.size||F.base)){const u=glyphUni(g)||(!g?winDec.decode(new Uint8Array([c])):'');if(u)id=c31.get(u.codePointAt(0));}
        if(!id&&c30)id=c30.get(0xF000+c)||c30.get(c)||c30.get(0xF100+c)||c30.get(0xF200+c);if(!id&&c10){const mi=g?ENC_MAC.indexOf(g):-1;id=c10.get(mi>=0?mi:c);}
        if(!id&&c31)id=c31.get(c)||c31.get(0xF000+c);if(id==null&&!c31&&!c30&&!c10)id=c;return id||0;};}
    else if(prog&&prog.kind==='cff'){F.gid=c=>{const g=F.gname(c);let id=g&&prog.byName?prog.byName.get(g):undefined;if(id==null&&prog.enc)id=prog.enc.get(c);if(id==null&&prog.byName){const u=F.uniRaw(c);if(u){for(const[n2,gg]of prog.byName)if(glyphUni(n2)===u){id=gg;break;}}}return id||0;};}
    else if(prog&&prog.kind==='t1'){F.gid=c=>{let g=F.gname(c);if(g&&prog.cs.has(g))return g;g=builtin&&builtin[c];return g&&prog.cs.has(g)?g:0;};}}
  F.uni=(c,n)=>{if(F.tu&&F.tu.has(c))return F.tu.get(c);let u=F.uniRaw(c,n);if(!u&&F.prog&&F.prog.cmaps&&F.prog.cmaps[31]&&F.gid){const g=F.gid(c);if(g){const r=F.rev31||(F.rev31=(()=>{const m=new Map();for(const[k,v]of F.prog.cmaps[31])if(!m.has(v))m.set(v,k);return m;})());if(r.has(g))u=String.fromCodePoint(r.get(g));}}return u;};
  /* 字形外框（1000 單位＝一個字高，y 向上），找不到就回傳 undefined 改用電腦字型 */
  F.path=c=>{if(!F.prog||!F.gid)return undefined;if(F.cache.has(c))return F.cache.get(c);const g=F.gid(c);let p=null;
    try{const pr=F.prog;if(g!==0&&g!=null){if(pr.kind==='tt'){const k=pr.k;p=cmdPath(ttCmds(pr,g,0),[k,0,0,k,0,0]);}else if(pr.kind==='cff'){const fm=pr.fmOf?pr.fmOf(g):(pr.fm||[.001,0,0,.001,0,0]);p=cmdPath(t2Cmds(pr,g),fm.map(v=>v*1000));}else if(pr.kind==='t1'){p=cmdPath(t1Cmds(pr,g),pr.fm.map(v=>v*1000));}}}catch(e){p=null;}
    F.cache.set(c,p);return p;};
  F.has=c=>{if(!F.prog)return!F.embedded;const g=F.gid(c);return!!g;};
  const fam=F.mono?FAMS.mono:F.cjk?(F.serif?FAMS.cserif:FAMS.csans):F.serif?FAMS.serif:FAMS.sans;F.css=(F.italic?'italic ':'')+(F.bold?'700 ':'400 ')+'100px '+fam;
  if(F.embedded&&!F.prog&&!F.t3)F.note='有一種內嵌字型讀不出來，改用相近字型顯示';
  return F;}
/* ---------- 圖片 ---------- */
const IABBR={W:'Width',H:'Height',BPC:'BitsPerComponent',CS:'ColorSpace',D:'Decode',F:'Filter',DP:'DecodeParms',IM:'ImageMask',I:'Interpolate',L:'Length'};
const CSABBR={G:'DeviceGray',RGB:'DeviceRGB',CMYK:'DeviceCMYK',I:'Indexed'};
function mkCanvas(w,h){const c=document.createElement('canvas');c.width=Math.max(1,w|0);c.height=Math.max(1,h|0);return c;}
/* v491：傳真 G3／G4、JBIG2、JPEG 2000 的圖（shared/scanimg.js，用到才載入）→ 變成一般的點資料，後面照普通圖片處理 */
let scanP=null;function needScan(){if(window.rabyScan)return Promise.resolve();if(!scanP)scanP=new Promise((ok,no)=>{const e=document.createElement('script'),v=[...document.scripts].map(x=>/\?v=\d+/.exec(x.src)).find(Boolean);e.src='shared/scanimg.js'+(v?v[0]:'');e.onload=ok;e.onerror=()=>{scanP=null;no(new Error('讀不到 scanimg.js'));};document.head.append(e);});return scanP;}
async function scanImg(R,df,dict,w,h){await needScan();const doc=R.doc,p=df.parms,g=(k,d)=>{const v=p?doc.res(p.get(k)):undefined;return v==null?d:v;};
  if(df.img==='CCITTFaxDecode')return{data:rabyScan.ccitt(df.data,{K:nnum(g('K'),0),Columns:nnum(g('Columns'),1728),Rows:h||nnum(g('Rows'),0),BlackIs1:g('BlackIs1',false)===true,EncodedByteAlign:g('EncodedByteAlign',false)===true}).data,img:null,bpc:1,cols:nnum(g('Columns'),1728)};
  if(df.img==='JBIG2Decode'){const G=p&&doc.res(p.get('JBIG2Globals'));let gb=null;if(G instanceof Stream)gb=(await decodeFull(G)).data;return{data:rabyScan.jbig2(df.data,gb,w,h).data,img:null,bpc:1};}
  const j=await rabyScan.jpx(df.data);return{data:j.data,img:null,bpc:8,jpx:j};}
async function decodeImage(R,st,res,inl){const doc=R.doc;let dict=st?st.dict:new Map([...inl[0]].map(([k,v])=>[IABBR[k]||k,v instanceof Name&&CSABBR[v.s]?new Name(CSABBR[v.s]):v]));
  const g=k=>doc.res(dict.get(k)),w=nnum(g('Width'),0)|0,h=nnum(g('Height'),0)|0;if(w<=0||h<=0||w*h>6e7)return null;
  const isMask=g('ImageMask')===true,dec0=narr(doc,dict.get('Decode'));let bpc=isMask?1:nnum(g('BitsPerComponent'),8);
  let df=await decodeFull(st||{data:inl[1]},dict);
  let jp=null;if(df.img==='JPXDecode'||df.img==='CCITTFaxDecode'||df.img==='JBIG2Decode'){const nm=df.img;try{df=await scanImg(R,df,dict,w,h);bpc=df.bpc;jp=df.jpx||null;if(jp&&(jp.w!==w||jp.h!==h)){/* 檔案寫的大小跟圖不一樣：照圖的 */const o=new Uint8Array(w*h*jp.n);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const q=(Math.floor(y*jp.h/h)*jp.w+Math.floor(x*jp.w/w))*jp.n;for(let k=0;k<jp.n;k++)o[(y*w+x)*jp.n+k]=jp.data[q+k];}df.data=o;}if(df.cols&&df.cols!==w){/* 傳真的一列比圖寬 */const a=(df.cols+7)>>3,b=(w+7)>>3,o=new Uint8Array(b*h);for(let y=0;y<h;y++)o.set(df.data.subarray(y*a,y*a+Math.min(a,b)),y*b);df.data=o;}}
    catch(e){console.warn(nm,e);R.notes.add('有一張 '+({JPXDecode:'JPEG 2000',CCITTFaxDecode:'傳真',JBIG2Decode:'JBIG2'})[nm]+' 格式的圖片壞掉或太特別，畫不出來（以灰色框代替）');const c=mkCanvas(2,2),x=c.getContext('2d');x.fillStyle='#ddd';x.fillRect(0,0,2,2);return{img:c,w,h};}}
  if(isMask){const inv=dec0&&dec0[0]===1,c=mkCanvas(w,h),x=c.getContext('2d'),id=x.createImageData(w,h),rb=(w+7)>>3,d=df.data;
    for(let y=0;y<h;y++)for(let xx=0;xx<w;xx++){const bit=((d[y*rb+(xx>>3)]||0)>>(7-(xx&7)))&1;if((bit===0)!==inv)id.data[(y*w+xx)*4+3]=255;}x.putImageData(id,0,0);return{img:c,w,h,mask:true};}
  let cs=await getCS(doc,dict.get('ColorSpace')||new Name(jp?jp.n>=4&&jp.alpha<0?'DeviceCMYK':jp.n>=3?'DeviceRGB':'DeviceGray':'DeviceGray'),res);let img,c=null;const jn=jp?jp.n:0;
  if(jp){if(jp.cs===18&&jn>=3){/* YCC */const d=df.data;for(let i=0;i<d.length;i+=jn){const y=d[i],u=d[i+1]-128,v=d[i+2]-128;d[i]=Math.max(0,Math.min(255,y+1.402*v));d[i+1]=Math.max(0,Math.min(255,y-.344*u-.714*v));d[i+2]=Math.max(0,Math.min(255,y+1.772*u));}}if(cs.n>jn)cs=await getCS(doc,new Name(jn>=3?'DeviceRGB':'DeviceGray'),res);if(jn>cs.n){/* 多的色版（透明）拿掉 */const o=new Uint8Array(w*h*cs.n);for(let i=0;i<w*h;i++)for(let k=0;k<cs.n;k++)o[i*cs.n+k]=df.data[i*jn+k];jp.al=jp.alpha>=0&&nnum(g('SMaskInData'),0)>0?df.data:null;df.data=o;}}
  if(df.img==='DCTDecode'){try{img=await createImageBitmap(new Blob([df.data],{type:'image/jpeg'}));}catch(e){return null;}
    if(cs===CSCMYK&&dec0&&dec0[0]===1){}}
  else{const n=cs.n,d=df.data,rb=Math.ceil(w*n*bpc/8),mx=(1<<bpc)-1;c=mkCanvas(w,h);const x=c.getContext('2d'),id=x.createImageData(w,h),o=id.data;
    const dflt=cs.indexed?[0,mx]:cs.lab?[0,100,-100,100,-100,100]:null,dc=dec0||dflt;
    const comp=(v,k)=>dc?dc[2*k]+v*(dc[2*k+1]-dc[2*k])/(cs.indexed?mx:mx):v/mx;
    const rd=(y,i)=>{if(bpc===8)return d[y*rb+i]||0;if(bpc===16)return d[y*rb+i*2]||0;const bit=i*bpc,byte=d[y*rb+(bit>>3)]||0;return(byte>>(8-bpc-(bit&7)))&mx;};
    const sc=bpc===16?255:mx;
    if(n===1){const lut=new Uint8Array((sc+1)*3);for(let v=0;v<=sc;v++){const vv=bpc===16?v*257/65535*mx:v;const r=cs.rgb([dc?dc[0]+vv*(dc[1]-dc[0])/mx:vv/mx])||[1,1,1];lut[v*3]=r[0]*255;lut[v*3+1]=r[1]*255;lut[v*3+2]=r[2]*255;}
      for(let y=0;y<h;y++)for(let i=0;i<w;i++){const v=rd(y,i),p=(y*w+i)*4;o[p]=lut[v*3];o[p+1]=lut[v*3+1];o[p+2]=lut[v*3+2];o[p+3]=255;}}
    else if(bpc===8&&!dec0&&cs===CSRGB){for(let y=0;y<h;y++)for(let i=0;i<w;i++){const s=y*rb+i*3,p=(y*w+i)*4;o[p]=d[s];o[p+1]=d[s+1];o[p+2]=d[s+2];o[p+3]=255;}}
    else{const cache=new Map();for(let y=0;y<h;y++)for(let i=0;i<w;i++){let key=0;const vs=[];for(let k=0;k<n;k++){const v=rd(y,i*n+k);vs.push(v);key=key*256+v;}let r=cache.get(key);if(!r){r=cs.rgb(vs.map((v,k)=>bpc===16?comp(v*257/65535*mx,k):comp(v,k)))||[1,1,1];if(cache.size<200000)cache.set(key,r);}
        const p=(y*w+i)*4;o[p]=r[0]*255;o[p+1]=r[1]*255;o[p+2]=r[2]*255;o[p+3]=255;}}
    /* 指定顏色當透明（Mask 陣列） */
    const mk=doc.res(dict.get('Mask'));if(Array.isArray(mk)){const rg=mk.map(v=>nnum(doc.res(v),0));for(let y=0;y<h;y++)for(let i=0;i<w;i++){let hit=true;for(let k=0;k<n;k++){const v=rd(y,i*n+k);if(v<rg[2*k]||v>rg[2*k+1]){hit=false;break;}}if(hit)o[(y*w+i)*4+3]=0;}}
    if(jp&&jp.al)for(let i=0;i<w*h;i++)o[i*4+3]=jp.al[i*jn+jp.alpha];
    x.putImageData(id,0,0);img=c;}
  /* 半透明遮罩（SMask）或黑白遮罩（Mask 圖） */
  const sm=doc.res(dict.get('SMask')),mk=doc.res(dict.get('Mask')),ms=sm instanceof Stream?sm:mk instanceof Stream?mk:null;
  if(ms){const a=await decodeImage(R,ms,res,null);if(a){if(!c){c=mkCanvas(w,h);c.getContext('2d').drawImage(img,0,0);}const x=c.getContext('2d'),id=x.getImageData(0,0,w,h),t=mkCanvas(w,h),tx=t.getContext('2d');tx.imageSmoothingEnabled=true;tx.drawImage(a.img,0,0,w,h);const ad=tx.getImageData(0,0,w,h).data;
      for(let i=0;i<w*h;i++)id.data[i*4+3]=ms===sm?ad[i*4]:(a.mask?ad[i*4+3]:255-ad[i*4]);x.putImageData(id,0,0);img=c;}}
  else if(st&&sm===undefined&&false){}
  return{img,w,h,smaskSrc:ms===sm};}
async function getImage(R,st,res){const c=R.doc._ic||(R.doc._ic=new WeakMap());if(c.has(st))return c.get(st);const p=decodeImage(R,st,res,null).catch(()=>null);c.set(st,p);return p;}
/* 半透明遮罩（ExtGState 的 SMask，例如網頁陰影）：先把遮罩畫成一張透明度圖 */
/* v483：假畫布（向量匯入）看得懂的透明遮罩（一個漸層）直接變成有透明度的漸層，不用變成圖片 */
const maskOf=async(R,sm)=>R.ctx.__sm&&await R.ctx.__sm(R,sm)?null:getMask(R,sm);
async function getMask(R,sm){const doc=R.doc,key=sm;R._mk=R._mk||new Map();if(R._mk.has(key))return R._mk.get(key);let out=null;
  try{const d=sm.d,G=doc.res(d.get('G'));if(G instanceof Stream){const lum=!nameIs(doc.res(d.get('S')),'Alpha'),c=mkCanvas(R.W,R.H),x=c.getContext('2d');
      if(lum){const bc=narr(doc,d.get('BC'));x.fillStyle=bc&&bc.length===1?rgbCss([bc[0],bc[0],bc[0]]):bc&&bc.length===3?rgbCss(bc):'#000';x.fillRect(0,0,R.W,R.H);}
      const fm=nmatrix(doc,G.dict.get('Matrix'))||MID,bb=narr(doc,G.dict.get('BBox')),sub=Object.assign({},R,{ctx:x,depth:R.depth+1,collect:false,gs:Object.assign(gs0(),{ctm:mmul(fm,sm.ctm)}),stack:[],hide:0,gm:1,_mk:R._mk});
      setCT(sub);if(bb){x.beginPath();x.rect(bb[0],bb[1],bb[2]-bb[0],bb[3]-bb[1]);x.clip();x.beginPath();}
      await runOps(sub,await opsOf(doc,G),doc.res(G.dict.get('Resources'))||R.res,sub.gs.ctm,false);
      const id=x.getImageData(0,0,R.W,R.H),p=id.data;for(let i=0;i<p.length;i+=4){const a=lum?(p[i]*.3+p[i+1]*.59+p[i+2]*.11):p[i+3];p[i]=p[i+1]=p[i+2]=255;p[i+3]=a;}
      const m=mkCanvas(R.W,R.H);m.getContext('2d').putImageData(id,0,0);out=m;}}catch(e){out=null;}
  R._mk.set(key,out);return out;}
function maskInto(R,draw,mk){const t=mkCanvas(R.W,R.H),x=t.getContext('2d');draw(x);x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.globalCompositeOperation='destination-in';x.drawImage(mk,0,0);
  const c=R.ctx;c.save();c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.drawImage(t,0,0);c.restore();}
function drawImg(R,im,mk){const{ctx,gs}=R;if(!im)return;if(R.collect&&R.imgs){const q=[[0,0],[1,0],[0,1],[1,1]].map(q=>mapp(gs.ctm,q[0],q[1]));q.oi=R._oi==null?-1:R._oi;q.ctm=gs.ctm.slice();q.iw=im.w;q.ih=im.h;R.imgs.push(q);}const M=mmul([1/im.w,0,0,-1/im.h,0,1],mmul(gs.ctm,R.base));let src=im.img;
  if(im.mask){const key=gs.fcss;im.col=im.col||new Map();src=im.col.get(key);if(!src){src=mkCanvas(im.w,im.h);const x=src.getContext('2d');x.fillStyle=gs.fcss||'#000';x.fillRect(0,0,im.w,im.h);x.globalCompositeOperation='destination-in';x.drawImage(im.img,0,0);if(im.col.size<8)im.col.set(key,src);}}
  const put=x=>{x.save();x.setTransform(M[0],M[1],M[2],M[3],M[4],M[5]);x.globalAlpha=gs.fa*(R.gm||1);x.globalCompositeOperation=mk?'source-over':gs.bm;const sx=Math.hypot(M[0],M[1]);x.imageSmoothingEnabled=!(sx>4&&im.w<=64);x.imageSmoothingQuality='high';x.drawImage(src,0,0);x.restore();};
  if(mk)maskInto(R,put,mk);else put(ctx);}

/* ---------- 漸層、花紋 ---------- */
/* 網格漸層（v499，第 4～7 種）：讀成三角形 [[x,y,r,g,b]×3…]。o＝{t,b 資料,bc 座標幾位元,bk 顏色幾位元,bf 旗標幾位元,dec,vpr 一列幾點,nc 顏色幾個數字,rgb(數字)→[0-255×3],fn 有沒有顏色函式} */
function meshTris(o){const b=o.b,end=b.length*8,D=o.dec,T=[];let p=0;const bits=n=>{let v=0;while(n>0){const k=Math.min(n,8-(p&7));v=v*(1<<k)+((b[p>>3]>>(8-(p&7)-k))&((1<<k)-1));p+=k;n-=k;}return v;},al=()=>{p=(p+7)&~7;},mc=Math.pow(2,o.bc)-1,mk=Math.pow(2,o.bk)-1;
  const pt=()=>{const x=bits(o.bc),y=bits(o.bc);return[D[0]+x/mc*(D[1]-D[0]),D[2]+y/mc*(D[3]-D[2])];},co=()=>{const c=[];for(let i=0;i<o.nc;i++)c.push(D[4+2*i]+bits(o.bk)/mk*(D[5+2*i]-D[4+2*i]));return c;},mix=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k);
  const put=(A,B,C,n)=>{/* 有顏色函式的三角形切小一點，顏色才會照函式走 */if(n){const m=(P,Q)=>[mix(P[0],Q[0],.5),mix(P[1],Q[1],.5)],x=m(A,B),y=m(B,C),z=m(C,A);put(A,x,z,n-1);put(x,B,y,n-1);put(z,y,C,n-1);put(x,y,z,n-1);return;}T.push([A,B,C].map(q=>[q[0][0],q[0][1],...o.rgb(q[1])]));},sub=o.fn?3:0;
  if(o.t===4){let a,c,d;while(p+o.bf+2*o.bc+o.nc*o.bk<=end&&T.length<4e5){const f=bits(o.bf)&3,v=[pt(),co()];al();if(f===1&&d){a=c;c=d;d=v;}else if(f===2&&d){c=d;d=v;}else{a=v;const nx=()=>{bits(o.bf);const q=[pt(),co()];al();return q;};if(p+2*(o.bf+2*o.bc)>end)break;c=nx();d=nx();}put(a,c,d,sub);}}
  else if(o.t===5){const n=Math.max(2,o.vpr),R=[];while(p+2*o.bc+o.nc*o.bk<=end&&R.length<1e6){R.push([pt(),co()]);al();}for(let j=0;(j+2)*n<=R.length;j++)for(let i=0;i+1<n;i++){const k=j*n+i;put(R[k],R[k+1],R[k+n],sub);put(R[k+1],R[k+n+1],R[k+n],sub);}}
  else{const O=[[0,0],[0,1],[0,2],[0,3],[1,3],[2,3],[3,3],[3,2],[3,1],[3,0],[2,0],[1,0],[1,1],[1,2],[2,2],[2,1]],np=o.t===7?16:12,EP={1:[[0,3],[1,3],[2,3],[3,3]],2:[[3,3],[3,2],[3,1],[3,0]],3:[[3,0],[2,0],[1,0],[0,0]]},EC={1:[1,2],2:[2,3],3:[3,0]};const nP=end/(o.bf+np*2*o.bc+4*o.nc*o.bk),N=nP<40?24:nP<250?14:8;let L=null,LC=null,cnt=0;
    while(p+o.bf+(np-4)*2*o.bc+2*o.nc*o.bk<=end&&cnt++<20000){let f=bits(o.bf)&3;if(f&&!L)f=0;const P=[[],[],[],[]],C=[];let s=0;if(f){EP[f].forEach((q,i)=>{P[O[i][0]][O[i][1]]=L[q[0]][q[1]];});C[0]=LC[EC[f][0]];C[1]=LC[EC[f][1]];s=4;}if(p+(np-s)*2*o.bc>end)break;for(let i=s;i<np;i++)P[O[i][0]][O[i][1]]=pt();for(let i=f?2:0;i<4;i++)C[i]=co();al();
      if(np===12){const w=(a,b)=>P[a][b],z=(q,...k)=>q.map((_,i)=>k.reduce((s,[c,a,b])=>s+c*P[a][b][i],0)/9),r=[0,0];P[1][1]=z(r,[-4,0,0],[6,0,1],[6,1,0],[-2,0,3],[-2,3,0],[3,3,1],[3,1,3],[-1,3,3]);P[1][2]=z(r,[-4,0,3],[6,0,2],[6,1,3],[-2,0,0],[-2,3,3],[3,3,2],[3,1,0],[-1,3,0]);P[2][1]=z(r,[-4,3,0],[6,3,1],[6,2,0],[-2,3,3],[-2,0,0],[3,0,1],[3,2,3],[-1,0,3]);P[2][2]=z(r,[-4,3,3],[6,3,2],[6,2,3],[-2,3,0],[-2,0,3],[3,0,2],[3,2,0],[-1,0,0]);}
      L=P;LC=C;const B=t=>{const u=1-t;return[u*u*u,3*u*u*t,3*u*t*t,t*t*t];},g=[];for(let i=0;i<=N;i++){const bu=B(i/N),r=[];for(let j=0;j<=N;j++){const bv=B(j/N);let x=0,y=0;for(let a=0;a<4;a++)for(let c=0;c<4;c++){const w=bu[a]*bv[c];x+=P[a][c][0]*w;y+=P[a][c][1]*w;}const u=i/N,v=j/N;r.push([[x,y],mix(mix(C[0],C[1],v),mix(C[3],C[2],v),u)]);}g.push(r);}
      for(let i=0;i<N;i++)for(let j=0;j<N;j++){put(g[i][j],g[i+1][j],g[i][j+1],0);put(g[i+1][j],g[i+1][j+1],g[i][j+1],0);}}}
  return T;}
/* 三角形畫成畫布：M＝換到畫面的矩陣，W、H＝畫面大小，k＝要畫幾倍細 → {cv,x,y,k} */
function meshCv(T,M,W,H,k){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;const Q=T.map(t=>t.map(v=>{const x=M[0]*v[0]+M[2]*v[1]+M[4],y=M[1]*v[0]+M[3]*v[1]+M[5];x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);return[x,y,v[2],v[3],v[4]];}));x0=Math.max(0,Math.floor(x0));y0=Math.max(0,Math.floor(y0));x1=Math.min(W,Math.ceil(x1));y1=Math.min(H,Math.ceil(y1));if(!(x1>x0&&y1>y0))return null;
  k=Math.min(k||1,Math.sqrt(1.2e7/((x1-x0)*(y1-y0))));const w=Math.max(1,Math.ceil((x1-x0)*k)),h=Math.max(1,Math.ceil((y1-y0)*k)),c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d'),I=g.createImageData(w,h),d=I.data,e=-.002;
  for(const t of Q){const[A,B,C]=t,ax=(A[0]-x0)*k,ay=(A[1]-y0)*k,bx=(B[0]-x0)*k,by=(B[1]-y0)*k,cx=(C[0]-x0)*k,cy=(C[1]-y0)*k,q=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);if(Math.abs(q)<1e-9)continue;const X0=Math.max(0,Math.floor(Math.min(ax,bx,cx)-.5)),X1=Math.min(w-1,Math.ceil(Math.max(ax,bx,cx))),Y0=Math.max(0,Math.floor(Math.min(ay,by,cy)-.5)),Y1=Math.min(h-1,Math.ceil(Math.max(ay,by,cy)));
    for(let y=Y0;y<=Y1;y++)for(let x=X0;x<=X1;x++){const px=x+.5-cx,py=y+.5-cy,l=((by-cy)*px+(cx-bx)*py)/q,m=((cy-ay)*px+(ax-cx)*py)/q,n=1-l-m;if(l<e||m<e||n<e)continue;const i=(y*w+x)*4;d[i]=l*A[2]+m*B[2]+n*C[2];d[i+1]=l*A[3]+m*B[3]+n*C[3];d[i+2]=l*A[4]+m*B[4]+n*C[4];d[i+3]=255;}}
  g.putImageData(I,0,0);return{cv:c,x:x0,y:y0,k};}
/* 是網格漸層就畫出來（ctx 已經剪裁、設好透明度），回傳有沒有畫 */
async function meshPaint(R,ctx,sh,M,bg){const doc=R.doc;sh=doc.res(sh);if(!(sh instanceof Stream))return false;const d=sh.dict,t=nnum(doc.res(d.get('ShadingType')),2);if(t<4||t>7)return false;let T=(R.doc._mesh||(R.doc._mesh=new WeakMap())).get(sh);
  if(!T){const cs=await getCS(doc,d.get('ColorSpace'),R.res),fv=d.get('Function'),fn=fv?await getFn(doc,fv):null,dec=narr(doc,d.get('Decode'));if(!dec)return false;const n=k=>nnum(doc.res(d.get(k)),0);T=meshTris({t,b:await sBytes(doc,sh),bc:n('BitsPerCoordinate'),bk:n('BitsPerComponent'),bf:n('BitsPerFlag'),dec,vpr:n('VerticesPerRow'),nc:fn?1:dec.length/2-2,fn:!!fn,rgb:c=>(cs.rgb(fn?fn([c[0]]):c)||[1,1,1]).map(v=>Math.max(0,Math.min(255,v*255)))});R.doc._mesh.set(sh,T);}
  if(bg){const g=narr(doc,d.get('Background'));if(g){const cs=await getCS(doc,d.get('ColorSpace'),R.res),r=cs.rgb(g)||[1,1,1];ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle=`rgb(${r.map(v=>Math.round(v*255)).join()})`;ctx.fillRect(0,0,R.W,R.H);}}
  const q=meshCv(T,M,R.W,R.H,ctx.__mesh||1);if(q){ctx.setTransform(1/q.k,0,0,1/q.k,q.x,q.y);ctx.drawImage(q.cv,0,0);}return true;}
async function shadeStyle(R,sh){const doc=R.doc;sh=doc.res(sh);const d=sh instanceof Stream?sh.dict:sh;if(!(d instanceof Map))return null;const t=nnum(doc.res(d.get('ShadingType')),2),cs=await getCS(doc,d.get('ColorSpace'),R.res),co=narr(doc,d.get('Coords'))||[],dom=narr(doc,d.get('Domain'))||[0,1];
  const fnv=d.get('Function'),fn=fnv?await getFn(doc,fnv):null,css=c=>{const r=cs.rgb(c)||[1,1,1];return`rgb(${r[0]*255},${r[1]*255},${r[2]*255})`;};
  if((t===2||t===3)&&fn){const g=t===2?R.ctx.createLinearGradient(co[0],co[1],co[2],co[3]):R.ctx.createRadialGradient(co[0],co[1],Math.max(0,co[2]),co[3],co[4],Math.max(0,co[5]));for(let i=0;i<=32;i++){const u=i/32;g.addColorStop(u,css(fn([dom[0]+(dom[1]-dom[0])*u])));}return g;}
  R.notes.add('有特殊漸層用單色近似顯示');const bg=narr(doc,d.get('Background'));if(bg)return css(bg);if(fn)return css(fn([(dom[0]+dom[1])/2]));return'#ccc';}
function devBounds(R,M){const iv=minv(M),pts=[[0,0],[R.W,0],[0,R.H],[R.W,R.H]].map(p=>mapp(iv,p[0],p[1])),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);return[Math.min(...xs),Math.min(...ys),Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys)];}
/* 漸層又有透明遮罩：先畫在暫存的畫布，乘上遮罩再放回來（以前遮罩沒作用，整塊都是不透明的） */
async function shadeMasked(R,sh,M,mk){const t=mkCanvas(R.W,R.H),x=t.getContext('2d');if(await meshPaint(R,x,sh,M,false)){maskInto(R,c=>{c.globalAlpha=R.gs.fa*(R.gm||1);c.drawImage(t,0,0);},mk);return;}const st=await shadeStyle(Object.assign({},R,{ctx:x}),sh);if(!st)return;maskInto(R,c=>{c.globalAlpha=R.gs.fa*(R.gm||1);c.setTransform(M[0],M[1],M[2],M[3],M[4],M[5]);c.fillStyle=st;const b=devBounds(R,M);c.fillRect(b[0],b[1],b[2],b[3]);},mk);}
/* 線條用漸層（v483，以前一律灰色）：漸層的點換到目前的座標；花紋線條還是灰色 */
async function strokePat(R){const{gs,doc}=R,p=gs.spat,pd=p.obj instanceof Stream?p.obj.dict:p.obj;if(nnum(doc.res(pd.get('PatternType')),1)!==2)return null;const sh=doc.res(pd.get('Shading')),d=sh instanceof Stream?sh.dict:sh,t=d instanceof Map?nnum(doc.res(d.get('ShadingType')),2):0,co=narr(doc,d&&d.get('Coords'));if((t!==2&&t!==3)||!co)return null;
  const M=mmul(mmul(nmatrix(doc,pd.get('Matrix'))||MID,mmul(R.patBase,R.base)),minv(mmul(gs.ctm,R.base))),k=Math.sqrt(Math.abs(M[0]*M[3]-M[1]*M[2])),n=t===2?[...mapp(M,co[0],co[1]),...mapp(M,co[2],co[3])]:[...mapp(M,co[0],co[1]),co[2]*k,...mapp(M,co[3],co[4]),co[5]*k];const nd=new Map(d);nd.set('Coords',n);return shadeStyle(R,nd);}
async function fillPattern(R,rule,stroke){const{ctx,gs,doc}=R,p=gs.pat;if(!p)return;const pd=p.obj instanceof Stream?p.obj.dict:p.obj,pt=nnum(doc.res(pd.get('PatternType')),1),pm=nmatrix(doc,pd.get('Matrix'))||MID,M=mmul(pm,mmul(R.patBase,R.base));
  ctx.save();if(rule)ctx.clip(rule);ctx.globalAlpha=gs.fa*(R.gm||1);ctx.globalCompositeOperation=gs.bm;
  if(pt===2){const mk=gs.smask?await maskOf(R,gs.smask):null;if(mk){await shadeMasked(R,pd.get('Shading'),M,mk);ctx.restore();return;}if(await meshPaint(R,ctx,pd.get('Shading'),M,true)){ctx.restore();return;}const st=await shadeStyle(R,pd.get('Shading'));if(st){ctx.setTransform(M[0],M[1],M[2],M[3],M[4],M[5]);ctx.fillStyle=st;const b=devBounds(R,M);ctx.fillRect(b[0],b[1],b[2],b[3]);}}
  else if(p.obj instanceof Stream&&(R.pdepth||0)<3){const bb=narr(doc,pd.get('BBox'))||[0,0,1,1],xs=Math.abs(nnum(doc.res(pd.get('XStep')),bb[2]-bb[0]))||1,ys=Math.abs(nnum(doc.res(pd.get('YStep')),bb[3]-bb[1]))||1;
    let k=Math.sqrt(Math.abs(M[0]*M[3]-M[1]*M[2]));k=Math.min(k,2048/xs,2048/ys);if(k*xs<1||k*ys<1)k=Math.max(1/xs,1/ys);const cw=Math.max(1,Math.round(xs*k)),ch=Math.max(1,Math.round(ys*k)),cell=mkCanvas(cw,ch);
    const sub=Object.assign({},R,{ctx:cell.getContext('2d'),base:[k,0,0,-k,-bb[0]*k,ch+bb[1]*k],W:cw,H:ch,depth:R.depth+1,pdepth:(R.pdepth||0)+1,collect:false,uncolored:nnum(doc.res(pd.get('PaintType')),1)===2?gs.fcss:null});
    sub.gs=Object.assign(gs0(),{fcss:gs.fcss});sub.stack=[];try{const ops=await opsOf(doc,p.obj);await runOps(sub,ops,doc.res(pd.get('Resources'))||R.res,MID);}catch(e){}
    const pat=ctx.createPattern(cell,'repeat'),C=mmul([1/k,0,0,-1/k,bb[0],ch/k+bb[1]],M);pat.setTransform(new DOMMatrix(C));ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle=pat;ctx.fillRect(0,0,R.W,R.H);}
  ctx.restore();}

/* ---------- 執行內容 ---------- */
async function opsOf(doc,st){const c=doc._pc||(doc._pc=new WeakMap());if(c.has(st))return c.get(st);const b=await sBytes(doc,st);const ops=b?parseContent(b):[];c.set(st,ops);return ops;}
const BMS={Normal:'source-over',Compatible:'source-over',Multiply:'multiply',Screen:'screen',Overlay:'overlay',Darken:'darken',Lighten:'lighten',ColorDodge:'color-dodge',ColorBurn:'color-burn',HardLight:'hard-light',SoftLight:'soft-light',Difference:'difference',Exclusion:'exclusion',Hue:'hue',Saturation:'saturation',Color:'color',Luminosity:'luminosity'};
const rgbCss=r=>r?`rgb(${Math.round(r[0]*255)},${Math.round(r[1]*255)},${Math.round(r[2]*255)})`:null;
function gs0(){return{ctm:MID,fcs:CSG,scs:CSG,fc:[0,0,0],sc:[0,0,0],fcss:'rgb(0,0,0)',scss:'rgb(0,0,0)',pat:null,spat:null,lw:1,lc:0,lj:0,ml:10,dash:[],dph:0,fa:1,sa:1,bm:'source-over',font:null,fs:0,tc:0,tw:0,th:1,tl:0,tmode:0,rise:0};}
function setCT(R){const M=mmul(R.gs.ctm,R.base);R.ctx.setTransform(M[0],M[1],M[2],M[3],M[4],M[5]);}
const textCtx=mkCanvas(4,4).getContext('2d');
function fbWidth(F,u){if(!u)return .5;const k=F.css+'|'+u;let w=F.wcache.get(k);if(w==null){textCtx.font=F.css;w=textCtx.measureText(u).width/100;F.wcache.set(k,w);}return w;}
/* 一段文字：每個字畫出來，並記下位置（改字用） */
async function showText(R,bytes,opId,isTop){const{gs,ctx}=R,F=gs.font;if(!F||!(bytes instanceof Uint8Array))return;const fs=gs.fs,th=gs.th,rec=R.collect&&!R.inT3?{id:opId,top:isTop,form:R.depth>0,F,fname:gs.fname,fref:gs.fref,fs,tc:gs.tc,tw:gs.tw,th,tmode:gs.tmode,color:gs.fcss,g:[],adv:0,m0:mmul(R.tm,gs.ctm)}:null;
  const draw=!R.hide&&gs.tmode!==3&&gs.tmode!==7&&!(isTop&&R.skip&&R.skip.has(opId));
  if(draw&&ctx.__txt)ctx.__txt(R);/* v482：向量工具用同一套程式把 PDF 變成形狀（shared/vecin.js），這裡告訴它一段字的開始和結束 */
  if(draw){ctx.globalAlpha=gs.fa*(R.gm||1);ctx.globalCompositeOperation=gs.bm;ctx.fillStyle=gs.fcss||'#000';ctx.strokeStyle=gs.scss||'#000';}
  for(const[code,nb]of F.codes(bytes)){let w0=F.w(code);const u=F.uni(code,nb);if(w0==null)w0=F.t3?0:fbWidth(F,u)*1000;const adv=w0/1000;
    const Tm=R.tm,G=mmul([fs*th,0,0,fs,0,gs.rise],mmul(Tm,gs.ctm));let Gv=G;if(F.vert){const vx=-w0/2/1000*fs,vy=-(F.vy/1000)*fs;Gv=mmul([1,0,0,1,vx,vy],G);}
    if(draw)await drawGlyph(R,F,code,u,Gv,adv);
    const gi=rec?rec.g.push({x:0,y:0,u,c:code,nb,o:0,t:0})-1:-1;if(rec){const o=mapp(Gv,0,0);Object.assign(rec.g[gi],{x:o[0],y:o[1],o:rec.adv});}
    if(F.vert){const ty=((F.w1/1000)*fs+gs.tc+(nb===1&&code===32?gs.tw:0));R.tm=mmul([1,0,0,1,0,ty],Tm);}
    else{const tx=(adv*fs+gs.tc+(nb===1&&code===32?gs.tw:0))*th;R.tm=mmul([1,0,0,1,tx,0],Tm);if(rec){rec.adv+=tx;rec.g[gi].t=tx;}}}
  if(rec){rec.m1=mmul(R.tm,gs.ctm);R.cur&&R.cur.push(rec);}
  if(draw&&ctx.__txt)ctx.__txt(R,rec);if(draw)setCT(R);return rec;}
async function drawGlyph(R,F,code,u,G,adv){const{ctx,gs}=R;
  if(F.t3){const nm=F.gname(code),pr=F.t3.procs instanceof Map?R.doc.res(F.t3.procs.get(nm)):null;if(!(pr instanceof Stream)||(R.t3d||0)>3)return;const ops=await opsOf(R.doc,pr),sv={gs:R.gs,stack:R.stack,tm:R.tm,tlm:R.tlm,uncolored:R.uncolored,res:R.res};
    R.gs=Object.assign({},gs,{ctm:mmul(F.t3.fm,G)});R.stack=[];R.inT3=true;R.t3d=(R.t3d||0)+1;ctx.save();setCT(R);try{await runOps(R,ops,F.t3.res||R.res,R.gs.ctm,false);}catch(e){}while(R.stack.length){R.stack.pop();ctx.restore();}ctx.restore();R.t3d--;R.inT3=R.t3d>0;Object.assign(R,sv);return;}
  const p=F.path(code),B=mmul(G,R.base),mode=gs.tmode%4;
  if(p){ctx.setTransform(B[0]/1000,B[1]/1000,B[2]/1000,B[3]/1000,B[4],B[5]);if(mode===0||mode===2)ctx.fill(p);if(mode===1||mode===2){ctx.lineWidth=gs.lw*1000/(Math.abs(gs.fs)||1);ctx.stroke(p);}return;}
  if(p===null&&F.embedded&&F.prog)return;
  if(!u||u===' '||u==='\u00a0')return;
  ctx.font=F.css;const mw=ctx.measureText(u).width/100,sx=mw>0&&adv>0?clamp(adv/mw,.55,1.6):1;
  const Q=mmul([sx/100,0,0,-1/100,0,0],B);ctx.setTransform(Q[0],Q[1],Q[2],Q[3],Q[4],Q[5]);if(mode===1)ctx.strokeText(u,0,0);else ctx.fillText(u,0,0);}
async function setColor(R,stroke,args,op){const gs=R.gs;if(R.uncolored)return;let cs=stroke?gs.scs:gs.fcs;
  if(op==='g'||op==='G'){cs=CSG;}else if(op==='rg'||op==='RG'){cs=CSRGB;}else if(op==='k'||op==='K'){cs=CSCMYK;}
  const last=args[args.length-1];let pat=null,comps=args.filter(a=>typeof a==='number');
  if(last instanceof Name){const pd=R.doc.res(R.res&&R.doc.res(R.res.get('Pattern'))),po=pd instanceof Map?R.doc.res(pd.get(last.s)):null;if(po)pat={obj:po};if(cs.under)comps=comps;}
  const rgb=pat?(cs.under?cs.under.rgb(comps):[0,0,0]):cs.none?null:cs.rgb(comps.length?comps:[0,0,0,0]);
  if(stroke){gs.scs=cs;gs.scss=rgbCss(rgb);gs.spat=pat;}else{gs.fcs=cs;gs.fcss=rgbCss(rgb);gs.pat=pat;}}
function initCol(cs){if(cs.none)return null;if(cs===CSCMYK)return cs.rgb([0,0,0,1]);if(cs===CSG||cs===CSRGB||cs.lab||cs.indexed||cs.pat)return cs.rgb([0,0,0]);return cs.rgb(new Array(cs.n).fill(1));}
function lwFix(R){const M=mmul(R.gs.ctm,R.base),s=Math.sqrt(Math.abs(M[0]*M[3]-M[1]*M[2]))||1,lw=R.gs.lw;return lw*s<1?1/s:lw;}
async function doPaint(R,fill,stroke,eo,close){const{ctx,gs}=R;if(close)ctx.closePath();
  if(!R.hide){if(fill){const rule=eo?'evenodd':'nonzero';if(gs.pat&&!R.uncolored)await fillPattern(R,rule);else{const col=R.uncolored||gs.fcss;if(col){const mk=gs.smask?await maskOf(R,gs.smask):null;if(mk){ctx.save();ctx.clip(rule);maskInto(R,x=>{x.setTransform(1,0,0,1,0,0);x.globalAlpha=gs.fa*(R.gm||1);x.fillStyle=col;x.fillRect(0,0,R.W,R.H);},mk);ctx.restore();}else{ctx.globalAlpha=gs.fa*(R.gm||1);ctx.globalCompositeOperation=gs.bm;ctx.fillStyle=col;ctx.fill(rule);}}}}
    if(stroke){const col=R.uncolored||gs.scss;if(col){ctx.globalAlpha=gs.sa*(R.gm||1);ctx.globalCompositeOperation=gs.bm;ctx.strokeStyle=gs.spat?(await strokePat(R)||'#888'):col;ctx.lineWidth=lwFix(R);ctx.lineCap=['butt','round','square'][gs.lc]||'butt';ctx.lineJoin=['miter','round','bevel'][gs.lj]||'miter';ctx.miterLimit=Math.max(1,gs.ml);
        const ok=gs.dash.length&&gs.dash.every(v=>v>=0)&&gs.dash.some(v=>v>0);ctx.setLineDash(ok?gs.dash:[]);ctx.lineDashOffset=gs.dph;ctx.stroke();}}}
  if(R.clip){ctx.clip(R.clip);R.clip=null;}ctx.beginPath();}
async function doXObject(R,name,res){const{doc,gs,ctx}=R,xd=doc.res(res&&doc.res(res.get('XObject'))),x=xd instanceof Map?doc.res(xd.get(name)):null;if(!(x instanceof Stream))return;const st=doc.res(x.dict.get('Subtype'));
  const oc=x.dict.get('OC');if(oc instanceof Ref&&R.ocOff.has(oc.n))return;
  if(st&&st.s==='Image'){if(R.hide)return;drawImg(R,await getImage(R,x,res),gs.smask?await getMask(R,gs.smask):null);return;}
  if(st&&st.s==='Form'){if(R.depth>14)return;const fm=nmatrix(doc,x.dict.get('Matrix'))||MID,bb=narr(doc,x.dict.get('BBox')),grp=doc.res(x.dict.get('Group'))instanceof Map;ctx.save();const sv={gs:R.gs,stack:R.stack,res:R.res,pb:R.patBase,gm:R.gm};R.gs=Object.assign({},gs,{ctm:mmul(fm,gs.ctm)});if(grp){R.gm=(R.gm||1)*gs.fa;R.gs.fa=1;R.gs.sa=1;}R.stack=[];setCT(R);
    if(bb&&bb.length>=4){ctx.beginPath();ctx.rect(bb[0],bb[1],bb[2]-bb[0],bb[3]-bb[1]);ctx.clip();ctx.beginPath();}
    R.depth++;R.patBase=R.gs.ctm;try{await runOps(R,await opsOf(doc,x),doc.res(x.dict.get('Resources'))||res,R.gs.ctm,false);}catch(e){}while(R.stack.length){R.stack.pop();ctx.restore();}R.depth--;ctx.restore();R.gs=sv.gs;R.stack=sv.stack;R.res=sv.res;R.patBase=sv.pb;R.gm=sv.gm;}}
async function runOps(R,ops,res,ctm0,isTop){const{doc,ctx}=R;R.res=res;R.gs.ctm=ctm0||R.gs.ctm;setCT(R);ctx.beginPath();let cx=0,cy=0,sx=0,sy=0;const mc=[];
  const fontsD=()=>doc.res(res&&doc.res(res.get('Font')));
  for(let oi=0;oi<ops.length;oi++){const{op,a}=ops[oi],gs=R.gs;R.res=res;
    if(R.deadline&&(oi&255)===0&&performance.now()>R.deadline){R.notes.add('這頁內容太多，只畫出一部分');break;}
    switch(op){
      case'q':R.stack.push(gs);R.gs=Object.assign({},gs);ctx.save();break;
      case'Q':if(R.stack.length){R.gs=R.stack.pop();ctx.restore();}break;
      case'cm':if(a.length>=6){gs.ctm=mmul(a.slice(0,6),gs.ctm);setCT(R);}break;
      case'w':gs.lw=+a[0]||0;break;case'J':gs.lc=a[0]|0;break;case'j':gs.lj=a[0]|0;break;case'M':gs.ml=+a[0]||10;break;
      case'd':gs.dash=Array.isArray(a[0])?a[0].map(v=>+doc.res(v)||0):[];gs.dph=+a[1]||0;break;
      case'gs':{const eg=doc.res(res&&doc.res(res.get('ExtGState'))),e=eg instanceof Map&&a[0]instanceof Name?doc.res(eg.get(a[0].s)):null;if(e instanceof Map)for(const[k,v0]of e){const v=doc.res(v0);
          if(k==='LW')gs.lw=+v||0;else if(k==='LC')gs.lc=v|0;else if(k==='LJ')gs.lj=v|0;else if(k==='ML')gs.ml=+v||10;else if(k==='D'&&Array.isArray(v)){gs.dash=(doc.res(v[0])||[]).map(x=>+doc.res(x)||0);gs.dph=+v[1]||0;}
          else if(k==='CA')gs.sa=clamp(+v,0,1);else if(k==='ca')gs.fa=clamp(+v,0,1);else if(k==='BM'){const b=Array.isArray(v)?doc.res(v[0]):v;gs.bm=b instanceof Name&&BMS[b.s]||'source-over';}
          else if(k==='SMask'){gs.smask=v instanceof Map?{d:v,ctm:gs.ctm}:null;}
          else if(k==='Font'&&Array.isArray(v)){gs.fref=v[0];gs.font=await getFont(doc,v[0]);gs.fs=+doc.res(v[1])||0;}}}break;
      case'm':cx=sx=+a[0];cy=sy=+a[1];ctx.moveTo(cx,cy);break;case'l':cx=+a[0];cy=+a[1];ctx.lineTo(cx,cy);break;
      case'c':ctx.bezierCurveTo(a[0],a[1],a[2],a[3],a[4],a[5]);cx=a[4];cy=a[5];break;case'v':ctx.bezierCurveTo(cx,cy,a[0],a[1],a[2],a[3]);cx=a[2];cy=a[3];break;case'y':ctx.bezierCurveTo(a[0],a[1],a[2],a[3],a[2],a[3]);cx=a[2];cy=a[3];break;
      case'h':ctx.closePath();cx=sx;cy=sy;break;case're':ctx.rect(+a[0],+a[1],+a[2],+a[3]);cx=sx=+a[0];cy=sy=+a[1];break;
      case'S':await doPaint(R,0,1,0,0);break;case's':await doPaint(R,0,1,0,1);break;case'f':case'F':await doPaint(R,1,0,0,0);break;case'f*':await doPaint(R,1,0,1,0);break;
      case'B':await doPaint(R,1,1,0,0);break;case'B*':await doPaint(R,1,1,1,0);break;case'b':await doPaint(R,1,1,0,1);break;case'b*':await doPaint(R,1,1,1,1);break;case'n':await doPaint(R,0,0,0,0);break;
      case'W':R.clip='nonzero';break;case'W*':R.clip='evenodd';break;
      case'CS':gs.scs=await getCS(doc,a[0],res);gs.scss=rgbCss(initCol(gs.scs));gs.spat=null;break;
      case'cs':gs.fcs=await getCS(doc,a[0],res);gs.fcss=rgbCss(initCol(gs.fcs));gs.pat=null;break;
      case'SC':case'SCN':case'G':case'RG':case'K':await setColor(R,true,a,op);break;case'sc':case'scn':case'g':case'rg':case'k':await setColor(R,false,a,op);break;
      case'sh':if(!R.hide&&a[0]instanceof Name){const sd=doc.res(res&&doc.res(res.get('Shading'))),sh=sd instanceof Map?sd.get(a[0].s):null;if(sh){const mk=gs.smask?await maskOf(R,gs.smask):null;if(mk){await shadeMasked(R,sh,mmul(gs.ctm,R.base),mk);break;}{ctx.save();ctx.globalAlpha=gs.fa*(R.gm||1);ctx.globalCompositeOperation=gs.bm;const ok=await meshPaint(R,ctx,sh,mmul(gs.ctm,R.base),false);ctx.restore();if(ok)break;}const st=await shadeStyle(R,sh);if(st){ctx.save();ctx.globalAlpha=gs.fa*(R.gm||1);ctx.globalCompositeOperation=gs.bm;ctx.fillStyle=st;const M=mmul(gs.ctm,R.base);const b=devBounds(R,M);ctx.fillRect(b[0],b[1],b[2],b[3]);ctx.restore();}}}break;
      case'Do':if(a[0]instanceof Name&&!R.hide){const top=isTop&&!R.depth,ix=top&&R.imgx?R.imgx.get(oi):undefined;if(ix==='del')break;R._oi=top?oi:-1;let sv=null;if(Array.isArray(ix)){sv=R.gs.ctm;R.gs.ctm=mmul(ix,R.gs.ctm);}try{await doXObject(R,a[0].s,res);}finally{if(sv)R.gs.ctm=sv;R._oi=-1;}}break;
      case'BI':if(!R.hide){const im=await decodeImage(R,null,res,a).catch(()=>null);drawImg(R,im,gs.smask?await getMask(R,gs.smask):null);}break;
      case'BT':R.tm=MID;R.tlm=MID;R.cur=isTop?R.runs:R.collect?R.runs:null;break;case'ET':setCT(R);break;
      case'Tc':gs.tc=+a[0]||0;break;case'Tw':gs.tw=+a[0]||0;break;case'Tz':gs.th=(+a[0]||0)/100;break;case'TL':gs.tl=+a[0]||0;break;case'Tr':gs.tmode=a[0]|0;break;case'Ts':gs.rise=+a[0]||0;break;
      case'Tf':{const fd=fontsD();gs.fname=a[0]instanceof Name?a[0].s:'';gs.fref=fd instanceof Map&&a[0]instanceof Name?fd.get(a[0].s):null;gs.font=fd instanceof Map&&a[0]instanceof Name?await getFont(doc,fd.get(a[0].s)):null;if(!gs.font&&!R.fbFont)R.fbFont=await buildFont(doc,new Map([['Subtype',new Name('Type1')],['BaseFont',new Name('Helvetica')]]));if(!gs.font)gs.font=R.fbFont;gs.fs=+a[1]||0;break;}
      case'Td':R.tlm=mmul([1,0,0,1,+a[0]||0,+a[1]||0],R.tlm||MID);R.tm=R.tlm;break;case'TD':gs.tl=-(+a[1]||0);R.tlm=mmul([1,0,0,1,+a[0]||0,+a[1]||0],R.tlm||MID);R.tm=R.tlm;break;
      case'Tm':if(a.length>=6){R.tlm=a.slice(0,6).map(Number);R.tm=R.tlm;}break;case'T*':R.tlm=mmul([1,0,0,1,0,-gs.tl],R.tlm||MID);R.tm=R.tlm;break;
      case'Tj':if(R.tm&&a[0]instanceof Str){const r=await showText(R,strBytes(a[0].raw),oi,isTop);if(r)r.op='Tj';}break;
      case"'":case'"':if(R.tm){if(op==='"'){gs.tw=+a[0]||0;gs.tc=+a[1]||0;}R.tlm=mmul([1,0,0,1,0,-gs.tl],R.tlm);R.tm=R.tlm;const s=a[a.length-1];if(s instanceof Str){const r=await showText(R,strBytes(s.raw),oi,isTop);if(r)r.op=op;}}break;
      case'TJ':if(R.tm&&Array.isArray(a[0])){let rec=null;const F=gs.font,parts=[];for(const el of a[0]){if(el instanceof Str){const before=R.cur;let r;R.cur=null;r=await showText(R,strBytes(el.raw),oi,isTop);R.cur=before;if(r){if(!rec){rec=r;rec.op='TJ';}else{rec.g.push(...r.g);rec.adv+=r.adv;rec.m1=r.m1;}}}
            else if(typeof el==='number'){const d=-el/1000*gs.fs*gs.th;if(F&&F.vert)R.tm=mmul([1,0,0,1,0,-el/1000*gs.fs],R.tm);else{R.tm=mmul([1,0,0,1,d,0],R.tm);if(rec){rec.adv+=d;rec.m1=mmul(R.tm,gs.ctm);}}}}
          if(rec&&R.cur)R.cur.push(rec);}break;
      case'd0':break;case'd1':if(R.inT3)R.uncolored=R.gs.fcss||'#000';break;
      case'BMC':if(ctx.__mc)ctx.__mc(R,a,res);mc.push(false);break;
      case'BDC':{let hide=false;if(a[0]instanceof Name&&a[0].s==='OC'){const pr=a[1];let ref=null;if(pr instanceof Name){const pd=doc.res(res&&doc.res(res.get('Properties')));const v=pd instanceof Map?pd.get(pr.s):null;if(v instanceof Ref)ref=v;}
          if(ref){if(R.ocOff.has(ref.n))hide=true;else{const o=doc.res(ref);if(o instanceof Map&&nameIs(o.get('Type'),'OCMD')){const og=doc.res(o.get('OCGs'));const list=Array.isArray(og)?og:[og];if(list.length&&list.every(r=>r instanceof Ref&&R.ocOff.has(r.n)))hide=true;}}}}
        if(ctx.__mc)ctx.__mc(R,a,res);mc.push(hide);if(hide)R.hide++;break;}
      case'EMC':if(ctx.__mc)ctx.__mc();if(mc.length&&mc.pop())R.hide--;break;
      default:break;}}
  while(mc.length)if(mc.pop())R.hide--;}
function ocOffOf(doc){if(doc._oc)return doc._oc;const s=new Set();try{const root=doc.res(doc.trailer.get('Root')),ocp=root instanceof Map?doc.res(root.get('OCProperties')):null,d=ocp instanceof Map?doc.res(ocp.get('D')):null,off=d instanceof Map?doc.res(d.get('OFF')):null;if(Array.isArray(off))off.forEach(r=>{if(r instanceof Ref)s.add(r.n);});}catch(e){}return doc._oc=s;}
async function pageOps(pg){if(pg._ops)return pg._ops;const doc=pg.doc,c=doc.res(pg.dict.get('Contents')),list=Array.isArray(c)?c:[c],parts=[];
  for(const s of list){const b=await sBytes(doc,s);if(b)parts.push(b);}const n=parts.reduce((x,p)=>x+p.length+1,0),bytes=new Uint8Array(n);let k=0;for(const p of parts){bytes.set(p,k);k+=p.length;bytes[k++]=10;}
  pg._ops={bytes,ops:parseContent(bytes)};return pg._ops;}
function pageBase(pg,scale,extraRot){const b=pg.doc.box(pg),bx=b.cb?[Math.max(Math.min(b.cb[0],b.cb[2]),Math.min(b.mb[0],b.mb[2])),Math.max(Math.min(b.cb[1],b.cb[3]),Math.min(b.mb[1],b.mb[3])),Math.min(Math.max(b.cb[0],b.cb[2]),Math.max(b.mb[0],b.mb[2])),Math.min(Math.max(b.cb[1],b.cb[3]),Math.max(b.mb[1],b.mb[3]))]:b.mb;
  const x0=Math.min(bx[0],bx[2]),y0=Math.min(bx[1],bx[3]),x1=Math.max(bx[0],bx[2]),y1=Math.max(bx[1],bx[3]),rot=(((b.rot+(extraRot||0))%360)+360)%360,s=scale,pw=x1-x0||612,ph=y1-y0||792;
  const base=rot===0?[s,0,0,-s,-x0*s,y1*s]:rot===90?[0,s,s,0,-y0*s,-x0*s]:rot===180?[-s,0,0,s,x1*s,-y0*s]:[0,-s,-s,0,y1*s,x1*s];
  return{base,rot,box:[x0,y0,x1,y1],W:Math.max(1,Math.round((rot%180?ph:pw)*s)),H:Math.max(1,Math.round((rot%180?pw:ph)*s))};}
/* 畫一頁：回傳畫布和每段文字的位置 */
async function renderPage(pg,scale,opt={}){const doc=pg.doc,pb=pageBase(pg,scale,opt.rot),cv=opt.canvas||mkCanvas(pb.W,pb.H);cv.width=pb.W;cv.height=pb.H;const ctx=cv.getContext('2d');
  ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#fff';ctx.fillRect(0,0,pb.W,pb.H);
  const R={doc,ctx,base:pb.base,W:pb.W,H:pb.H,runs:[],imgs:[],notes:new Set(),skip:opt.skip||null,imgx:opt.imgx||null,_oi:-1,depth:0,hide:0,collect:opt.collect!==false,ocOff:ocOffOf(doc),gs:gs0(),stack:[],patBase:MID,deadline:performance.now()+(opt.timeout||20000)};
  const res=doc.res(pg.inh.Resources);let ops=[];try{ops=(await pageOps(pg)).ops;}catch(e){R.notes.add('這頁的內容讀取失敗');}
  ctx.save();try{await runOps(R,ops,res instanceof Map?res:new Map(),MID,true);}catch(e){R.notes.add('這頁有部分內容畫不出來');console.warn(e);}while(R.stack.length){R.stack.pop();ctx.restore();}ctx.restore();
  if(opt.annots!==false){const an=doc.res(pg.dict.get('Annots'));if(Array.isArray(an))for(const ar of an){const ad=doc.res(ar);if(!(ad instanceof Map))continue;const fl=nnum(doc.res(ad.get('F')),0),st=doc.res(ad.get('Subtype'));if(fl&2||fl&32||(st&&st.s==='Popup'))continue;
      let ap=doc.res(ad.get('AP'));ap=ap instanceof Map?doc.res(ap.get('N')):null;if(ap instanceof Map){const as=doc.res(ad.get('AS'));ap=as instanceof Name?doc.res(ap.get(as.s)):null;}if(!(ap instanceof Stream))continue;
      const rect=narr(doc,ad.get('Rect')),bb=narr(doc,ap.dict.get('BBox'))||[0,0,1,1],fm=nmatrix(doc,ap.dict.get('Matrix'))||MID;if(!rect)continue;
      const pts=[[bb[0],bb[1]],[bb[2],bb[1]],[bb[0],bb[3]],[bb[2],bb[3]]].map(p=>mapp(fm,p[0],p[1])),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),bx0=Math.min(...xs),by0=Math.min(...ys),bw=Math.max(...xs)-bx0||1,bh=Math.max(...ys)-by0||1;
      const rx0=Math.min(rect[0],rect[2]),ry0=Math.min(rect[1],rect[3]),A=[(Math.abs(rect[2]-rect[0]))/bw,0,0,(Math.abs(rect[3]-rect[1]))/bh,rx0-bx0*(Math.abs(rect[2]-rect[0]))/bw,ry0-by0*(Math.abs(rect[3]-rect[1]))/bh];
      const M=mmul(fm,A);ctx.save();R.gs=gs0();R.gs.ctm=M;R.stack=[];R.collect=false;setCT(R);ctx.beginPath();ctx.rect(bb[0],bb[1],bb[2]-bb[0],bb[3]-bb[1]);ctx.clip();ctx.beginPath();R.depth=1;
      try{await runOps(R,await opsOf(doc,ap),doc.res(ap.dict.get('Resources'))||res,M,false);}catch(e){}while(R.stack.length){R.stack.pop();ctx.restore();}ctx.restore();}}
  for(const f of doc._fc?doc._fc.values():[]){const F=await f;if(F&&F.note)R.notes.add(F.note);}
  if(opt.after){ctx.save();try{await opt.after(R,ctx);}catch(e){console.warn(e);}ctx.restore();}
  return{canvas:cv,base:pb.base,rot:pb.rot,box:pb.box,W:pb.W,H:pb.H,runs:R.runs,imgs:R.imgs,notes:[...R.notes],scale};}

/* ============ PDF 寫出 ============ */
function ser(v,out,mapRef){
  if(v===null||v===undefined)out.push('null');else if(v===true)out.push('true');else if(v===false)out.push('false');
  else if(typeof v==='number')out.push(Number.isInteger(v)?String(v):String(+v.toFixed(5)));
  else if(v instanceof Name)out.push('/'+v.s);else if(v instanceof Str)out.push(v.raw);
  else if(v instanceof NewRef)out.push(v.n+' 0 R');else if(v instanceof Ref)out.push(mapRef(v));
  else if(Array.isArray(v)){out.push('[');v.forEach((x,i)=>{if(i)out.push(' ');ser(x,out,mapRef);});out.push(']');}
  else if(v instanceof Map){out.push('<<');for(const[k,x]of v){out.push('/'+k+' ');ser(x,out,mapRef);out.push(' ');}out.push('>>');}
  else if(v instanceof Stream){const d=new Map(v.dict);d.set('Length',v.data.length);ser(d,out,mapRef);out.push('\nstream\n');out.push(v.data);out.push('\nendstream');}
  else out.push('null');}
class Writer{
  constructor(){this.objs=[null];}
  alloc(){this.objs.push(null);return this.objs.length-1;}
  set(n,chunks){this.objs[n]=chunks;}
  add(chunks){const n=this.alloc();this.objs[n]=chunks;return n;}
  stream(dictStr,bytes){return this.add([`<< ${dictStr} /Length ${bytes.length} >>\nstream\n`,bytes,'\nendstream']);}
  build(root,info,extra){const parts=[];let pos=0;const push=c=>{const u=typeof c==='string'?enc(c):c;parts.push(u);pos+=u.length;};push('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n');const offs=[0];
    for(let n=1;n<this.objs.length;n++){offs[n]=pos;push(n+' 0 obj\n');(this.objs[n]||['null']).forEach(push);push('\nendobj\n');}
    const xr=pos;let t='xref\n0 '+this.objs.length+'\n0000000000 65535 f \n';for(let n=1;n<this.objs.length;n++)t+=String(offs[n]).padStart(10,'0')+' 00000 n \n';
    push(t+`trailer\n<< /Size ${this.objs.length} /Root ${root} 0 R /Info ${info} 0 R ${extra||''}>>\nstartxref\n${xr}\n%%EOF\n`);return new Blob(parts,{type:'application/pdf'});}
}
/* ---------- 壓縮：圖片縮小重存成 JPG，沒壓縮的資料用 Flate 壓 ---------- */
const CMP={normal:{max:2000,q:.8},small:{max:1300,q:.6}};
async function jpegOf(src,w,h,cmp){const k=Math.min(1,cmp.max/Math.max(w,h)),W2=Math.max(1,Math.round(w*k)),H2=Math.max(1,Math.round(h*k)),c=mkCanvas(W2,H2),x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,W2,H2);x.imageSmoothingQuality='high';x.drawImage(src,0,0,W2,H2);
  const b=await new Promise(r=>c.toBlob(r,'image/jpeg',cmp.q));return{data:new Uint8Array(await b.arrayBuffer()),w:W2,h:H2};}
async function slimStream(doc,v,cmp,isMask){const d=v.dict,g=k=>doc.res(d.get(k));
  if(nameIs(g('Subtype'),'Image')&&!isMask&&g('ImageMask')!==true&&!Array.isArray(g('Mask'))){
    const w=nnum(g('Width'),0),h=nnum(g('Height'),0),bpc=nnum(g('BitsPerComponent'),8),f=g('Filter'),fl=(Array.isArray(f)?f:f?[f]:[]).map(x=>{x=doc.res(x);return x instanceof Name?x.s:'';});
    const odd=fl.some(x=>/JPX|CCITT|JBIG2/.test(x)),dct=fl.includes('DCTDecode');
    if(!odd&&w*h>=40000&&bpc>=8){try{const cs=await getCS(doc,d.get('ColorSpace')||new Name('DeviceGray'),new Map());
        if(!cs.indexed&&!(dct&&cs.n===4)){const nd=new Map(d);nd.delete('SMask');nd.delete('Mask');const im=await decodeImage({doc,notes:new Set()},new Stream(nd,v.data),new Map(),null);
          if(im&&!im.mask){const j=await jpegOf(im.img,w,h,cmp);if(j.data.length<v.data.length*.9){const out=new Map(d);for(const k of['Filter','DecodeParms','DP','Decode','Length','Intent'])out.delete(k);
              out.set('Width',j.w);out.set('Height',j.h);out.set('ColorSpace',new Name('DeviceRGB'));out.set('BitsPerComponent',8);out.set('Filter',new Name('DCTDecode'));return new Stream(out,j.data);}}}}catch(e){}}}
  if(!d.has('Filter')&&v.data.length>64){const z=await deflate(v.data);if(z.length<v.data.length){const out=new Map(d);out.set('Filter',new Name('FlateDecode'));return new Stream(out,z);}}
  return v;}
function makeCopier(W,doc,pageMap,cmp){const memo=new Map(),queue=[],masks=new Set(),over=new Map();
  const mapRef=r=>{const tgt=over.has(r.n)?over.get(r.n):doc.get(r.n);if(tgt===null||tgt===undefined)return'null';
    if(tgt instanceof Map){const ty=tgt.get('Type');if(nameIs(ty,'Page')){const nn=pageMap.get(r.n);return nn?nn+' 0 R':'null';}if(nameIs(ty,'Pages')||nameIs(ty,'Catalog'))return'null';}
    let nn=memo.get(r.n);if(!nn){nn=W.alloc();memo.set(r.n,nn);queue.push([nn,tgt,r.n]);}return nn+' 0 R';};
  return{mapRef,over,memo,async flush(){while(queue.length){let[nn,v,on]=queue.pop();const out=[];
    if(cmp&&v instanceof Stream){const sm=v.dict.get('SMask');if(sm instanceof Ref)masks.add(sm.n);if(v.dict.get('Mask') instanceof Ref)masks.add(v.dict.get('Mask').n);v=await slimStream(doc,v,cmp,masks.has(on));}
    ser(v,out,mapRef);W.set(nn,out);}}};}
const fx=v=>String(+v.toFixed(3));
/* ---------- 加密碼（AES-256，跟 Acrobat 相同的標準密碼保護）：密碼只在這次匯出用，不存 ---------- */
const rnd=n=>crypto.getRandomValues(new Uint8Array(n));
const hexOf=u8=>'<'+Array.from(u8,b=>b.toString(16).padStart(2,'0')).join('')+'>';
async function aesEnc(key,data){const iv=rnd(16);return cat(iv,new Uint8Array(await crypto.subtle.encrypt({name:'AES-CBC',iv},await aesKey(key,'encrypt'),data)));}
async function encryptPDF(blob,userPw,lock){const doc=await PDFDoc.load(await blob.arrayBuffer(),'enc');const W=new Writer(),fk=rnd(32),z16=new Uint8Array(16),te=new TextEncoder();
  const upw=te.encode(String(userPw||'').normalize('NFKC')).subarray(0,127),opw=lock&&typeof lock==='object'?te.encode(String(lock.owner||'').normalize('NFKC')).subarray(0,127):lock?rnd(32):upw;
  const uv=rnd(8),uk=rnd(8),U=cat(await hash2B(upw,uv,new Uint8Array(0),6),uv,uk),UE=await aesEncNoPad(await hash2B(upw,uk,new Uint8Array(0),6),z16,fk);
  const ov=rnd(8),ok=rnd(8),O=cat(await hash2B(opw,ov,U,6),ov,ok),OE=await aesEncNoPad(await hash2B(opw,ok,U,6),z16,fk);
  const P=lock&&typeof lock==='object'?pdfPermP(lock):lock?(0xFFFFFAC4|0):-4,pb=new Uint8Array(16);new DataView(pb.buffer).setInt32(0,P,true);pb.set([255,255,255,255],4);pb.set(enc('Tadb'),8);pb.set(rnd(4),12);const Perms=await aesEncNoPad(fk,z16,pb);
  const walk=async v=>{if(v instanceof Str)return new Str(enc(hexOf(await aesEnc(fk,strBytes(v.raw)))));if(Array.isArray(v)){const o=[];for(const x of v)o.push(await walk(x));return o;}
    if(v instanceof Map){const o=new Map();for(const[a,b]of v)o.set(a,await walk(b));return o;}if(v instanceof Stream)return new Stream(await walk(v.dict),await aesEnc(fk,v.data));return v;};
  let max=0;for(const[n]of doc.x)max=Math.max(max,n);while(W.objs.length<=max)W.alloc();
  for(const[n,e]of doc.x){if(e.t!==1&&e.t!==2)continue;const v=doc.get(n);if(v==null)continue;const out=[];ser(await walk(v),out,r=>r.n+' 0 R');W.set(n,out);}
  const en=W.add([`<< /Filter /Standard /V 5 /R 6 /Length 256 /CF << /StdCF << /AuthEvent /DocOpen /CFM /AESV3 /Length 32 >> >> /StmF /StdCF /StrF /StdCF /O ${hexOf(O)} /U ${hexOf(U)} /OE ${hexOf(OE)} /UE ${hexOf(UE)} /P ${P} /Perms ${hexOf(Perms)} /EncryptMetadata true >>`]);
  const id=hexOf(rnd(16));return W.build(doc.trailer.get('Root').n,doc.trailer.get('Info').n,`/Encrypt ${en} 0 R /ID [${id} ${id}] `);}
async function makeWatermark(W,o){if(o.img&&window.pdfWmImg)return pdfWmImg.make(W,o);const c=document.createElement('canvas'),x=c.getContext('2d'),font='900 120px "Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif';x.font=font;const lines=String(o.text).split('\n'),lh=150;let tw=10;lines.forEach(l=>tw=Math.max(tw,x.measureText(l).width));
  c.width=Math.ceil(tw)+40;c.height=lines.length*lh+20;x.font=font;x.textBaseline='middle';x.textAlign='center';x.fillStyle=o.color;lines.forEach((l,i)=>x.fillText(l,c.width/2,10+lh*(i+.5)));
  const d=x.getImageData(0,0,c.width,c.height).data,n=c.width*c.height,rgb=new Uint8Array(n*3),al=new Uint8Array(n),k=clamp(o.opacity,0,1);for(let i=0;i<n;i++){rgb[i*3]=d[i*4];rgb[i*3+1]=d[i*4+1];rgb[i*3+2]=d[i*4+2];al[i]=Math.round(d[i*4+3]*k);}
  const sm=W.stream(`/Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode`,await deflate(al));
  const num=W.stream(`/Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /SMask ${sm} 0 R`,await deflate(rgb));return{num,asp:c.height/c.width};}
function overlay(box,rot,idx,total,opt,wm){const[x0,y0,x1,y1]=box,cx=(x0+x1)/2,cy=(y0+y1)/2,R=rot*Math.PI/180,sw=rot%180!==0,vw=sw?y1-y0:x1-x0,vh=sw?x1-x0:y1-y0,cR=Math.cos(R),sR=Math.sin(R);
  const toPage=(ux,uy)=>[cx+ux*cR-uy*sR,cy+ux*sR+uy*cR];let s='';
  if(wm){const th=(opt.wm.angle+rot)*Math.PI/180,co=Math.cos(th),si=Math.sin(th),spots=opt.wm.tile?[[-.25,-.33],[.25,-.33],[-.25,0],[.25,0],[-.25,.33],[.25,.33]]:[[0,0]],ww=vw*opt.wm.size/100*(opt.wm.tile?.5:1),wh=ww*wm.asp;
    for(const[fx0,fy0]of spots){const[px,py]=toPage(fx0*vw,fy0*vh),a=ww*co,b=ww*si,c=-wh*si,d=wh*co;s+=`q ${fx(a)} ${fx(b)} ${fx(c)} ${fx(d)} ${fx(px-(a+c)/2)} ${fx(py-(b+d)/2)} cm /RabyWM Do Q\n`;}}
  const sk=Math.max(0,+opt.pn.skip||0),pnN=(+opt.pn.start||1)+idx-sk,pnT=(+opt.pn.start||1)+total-sk-1;
  if(opt.pn.on&&idx>=sk){const txt=opt.pn.fmt==='n'?String(pnN):opt.pn.fmt==='p'?`- ${pnN} -`:`${pnN} / ${pnT}`,fs=clamp(opt.pn.size||10,6,36);let w=0;for(const ch of txt)w+=(ch>='0'&&ch<='9'?.556:ch==='-'?.333:.278)*fs;
    const ux=opt.pn.pos==='l'?-vw/2+28:opt.pn.pos==='r'?vw/2-28-w:-w/2,[tx,ty]=toPage(ux,opt.pn.vpos==='t'?vh/2-22-fs*.75:-vh/2+22);s+=`BT /RabyF ${fs} Tf 0.25 g ${fx(cR)} ${fx(sR)} ${fx(-sR)} ${fx(cR)} ${fx(tx)} ${fx(ty)} Tm (${txt}) Tj ET\n`;}
  return s;}
/* ============ 改字、簽名、蓋章：頁面上的標記 ============
   標記存在每一頁的 it.marks（PDF 原始座標，單位 pt，y 向上）：
   edit＝改原本的字（ids：要拿掉的原文字指令）、text＝新加的字、img＝簽名照片／印章、ink＝手寫簽名（向量）、box＝白色遮蓋。
   改動時一律換新的陣列和新物件，不改舊的，復原才不會壞。 */
/* 把一段段文字併成「一行」，給使用者點選 */
function textLines(runs){const L=[];
  for(const r of runs){if(!r.g.length||!r.F)continue;const m=r.m0,cs=Math.hypot(m[0],m[1])||1,size=Math.abs(r.fs)*Math.hypot(m[2],m[3]);if(!(size>0.5))continue;const cos=m[0]/cs,sin=m[1]/cs,ox=r.g[0].x,oy=r.g[0].y,e=mapp(r.m1,0,0);
    const txt=r.g.map(g=>g.u).join(''),last=L[L.length-1];
    if(last&&!r.F.vert&&!last.vert&&Math.abs(last.cos-cos)<.02&&Math.abs(last.sin-sin)<.02&&Math.abs(last.size-size)<.2*size&&last.top===(r.top&&!r.form)){
      const dx=ox-last.x,dy=oy-last.y,u=dx*cos+dy*sin,v=-dx*sin+dy*cos,gap=u-last.len;
      if(Math.abs(v)<.3*size&&gap>-.5*size&&gap<1.2*size){const sp=gap>.22*size&&!/\s$/.test(last.text)&&!/^\s/.test(txt)?' ':'';last.text+=sp+txt;last.runs.push(r);const ue=(e[0]-last.x)*cos+(e[1]-last.y)*sin;last.len=Math.max(last.len,ue);continue;}}
    L.push({runs:[r],x:ox,y:oy,cos,sin,size,len:Math.max(0,(e[0]-ox)*cos+(e[1]-oy)*sin),text:txt,F:r.F,fref:r.fref,fname:r.fname,color:r.color||'rgb(0,0,0)',top:r.top&&!r.form,vert:!!r.F.vert,inv:r.tmode===3,th:r.th,tc:r.tc,fs:r.fs});}
  L.forEach(l=>{l.text=l.text.replace(/\s+$/,'');});return L.filter(l=>l.text.trim());}
function lineHit(l,px,py){const dx=px-l.x,dy=py-l.y,u=dx*l.cos+dy*l.sin,v=-dx*l.sin+dy*l.cos;return u>-.15*l.size&&u<l.len+.15*l.size&&v>-.3*l.size&&v<1.0*l.size;}
const lineKey=l=>l.runs.map(r=>r.id+(r.top?'':'f'+r.g.length+'@'+Math.round(r.g[0].x)+','+Math.round(r.g[0].y))).join('|');
/* 新字要用的字型：原本的字型裡有這個字就用原字型（一模一樣），沒有才用電腦內建的相近字型 */
function encMap(F){if(F._enc)return F._enc;const m=new Map(),add=(u,c,nb)=>{if(u&&[...u].length===1&&!m.has(u))m.set(u,[c,nb]);};
  if(F.tu)for(const[c,u]of F.tu)add(u,c,F.sub==='Type0'?2:1);
  if(F.sub!=='Type0'){for(let c=0;c<256;c++)add(F.uni(c,1),c,1);}
  else if(F.prog&&F.prog.cmaps&&F.prog.cmaps[31]&&F.cid&&F.cid(65)===65){for(const[u,g]of F.prog.cmaps[31])if(u<0x10000)add(String.fromCharCode(u),g,2);}
  return F._enc=m;}
function canUse(F,ch){if(!F||!F.codes||F.t3||F.vert)return null;const e=encMap(F).get(ch);
  if(!e){if(!F.embedded&&F.sub==='Type0'&&F.uniRaw&&ch.charCodeAt(0)<0x10000){try{if(F.uniRaw(ch.charCodeAt(0),2)===ch)return[ch.charCodeAt(0),2];}catch(err){}}return null;}
  if(F.embedded){if(!F.prog)return F.tu&&F.tu.size?e:null;const p=F.path(e[0]);if(p===null&&!/\s/.test(ch))return null;if(p===undefined)return null;}
  return e;}
/* ff＝檔案裡寫的字型名稱：這台電腦有裝就用真的那一套（字寬、斷行才會跟 Word 一樣），沒裝就用相近的 */const ffOk=n=>n?'"'+String(n).replace(/["\\;{}<>]/g,'')+'",'+(/^aptos/i.test(n)?/* 新版 Word 的預設英文字型是雲端字型，瀏覽器拿不到：用字寬最接近的 */'"Segoe UI",':/^calibri/i.test(n)?'Carlito,':/^cambria/i.test(n)?'Caladea,':''):'';
function fbCss(serif,bold,italic,latin,ff){return(italic?'italic ':'')+(bold?'700 ':'400 ')+'100px '+ffOk(ff)+(latin?(serif?FAMS.serif:FAMS.sans):(serif?FAMS.cserif:FAMS.csans));}
function measureCss(css,ch){textCtx.font=css;return textCtx.measureText(ch).width/100;}
/* Aptos（新版 Word 的預設英文字型）是雲端字型，瀏覽器用不到：字形用相近的，字寬照真的量出來的數字（千分之一字高，空白到 ~），斷行才會一樣 */
const APW=['199 290 370 539 530 829 643 210 290 290 459 539 289 340 289 339 534 530 539 530 530 530 530 539 530 530 289 289 530 530 539 501 897 589 611 692 689 559 520 708 707 260 320 568 500 790 709 732 577 732 609 560 479 681 589 892 553 540 529 290 340 290 539 460 552 531 558 528 561 527 301 489 551 239 239 487 250 850 551 548 561 561 330 470 323 559 471 739 449 469 438 294 270 299 539','203 290 420 539 530 841 677 232 290 299 459 530 300 340 300 389 534 530 539 539 539 530 530 539 530 530 300 300 539 530 530 518 900 620 629 700 712 570 539 718 729 294 350 623 512 829 719 739 609 739 630 590 509 699 619 940 599 591 549 337 390 337 530 460 552 540 586 549 591 559 320 519 579 268 268 530 290 889 581 573 589 580 369 500 359 582 509 779 499 509 460 337 270 337 530'].map(s=>s.split(' ').map(Number));let apHas=null;
function apW(o,ch){if(!o.ff||!/^aptos/i.test(o.ff))return null;if(apHas==null){const a=measureCss('100px "Aptos",monospace','iW'),b=measureCss('100px monospace','iW');apHas=Math.abs(a-b)>.001;}if(apHas)return null;const c=ch.charCodeAt(0);return c>=32&&c<127?APW[o.bold?1:0][c-32]/1000:null;}
/* 排字：每個字先找原本那一行用過的字型（一模一樣），都沒有才用電腦內建的相近字型 */
function layoutText(text,Fs,size,o){const th=o.th||1,tcPage=o.tcPage||0,segs=[];let x=0;const fb=fbCss(o.serif,o.bold,o.italic,o.latin,o.ff),miss=new Set();
  for(const ch of text){let e=null,fi=-1,w;for(let k=0;k<Fs.length&&!e;k++){e=canUse(Fs[k],ch);if(e)fi=k;}
    if(e){const F=Fs[fi];let w0=F.w(e[0]);if(w0==null)w0=fbWidth(F,ch)*1000;w=(w0/1000*size+tcPage+(ch===' '&&e[1]===1?(o.twPage||0):0))*th;}
    else{w=(apW(o,ch)??measureCss(fb,ch))*size*th+(o.tcF||0);if(!/\s/.test(ch))miss.add(ch);}
    const kind=e?'o'+fi:'f',last=segs[segs.length-1];if(!last||last.kind!==kind)segs.push({kind,fi,x,gl:[]});segs[segs.length-1].gl.push({ch,e,x,w});x+=w;}
  return{segs,width:x,miss:[...miss],fb,off:0};}
const styleOf=(m,Fs)=>m.k==='edit'?{serif:!!(Fs[0]&&Fs[0].serif),bold:!!(Fs[0]&&Fs[0].bold),italic:!!(Fs[0]&&Fs[0].italic),latin:!!(Fs[0]&&!Fs[0].cjk)}:{serif:m.font==='serif',bold:!!m.bold,italic:!!m.italic,latin:!!m.latin,tcF:m.tc||0,ff:m.ff};
function editLayout(m,Fs){const st=styleOf(m,Fs),lay=layoutText(m.text,Fs,m.size,{th:m.th,tcPage:m.tcPage,serif:st.serif,bold:st.bold,italic:st.italic,latin:st.latin});lay.off=m.align==='c'?(m.len-lay.width)/2:m.align==='r'?m.len-lay.width:0;return lay;}
const markLayout=(m,Fs)=>m.k==='edit'?editLayout(m,Fs):layoutText(m.text,[],m.size,styleOf(m,Fs));
const markCS=m=>{if(m.k==='edit')return[m.cos,m.sin];const t=-(m.a||0)*Math.PI/180;return[Math.cos(t),Math.sin(t)];};
async function markFonts(m,doc){if(m.k!=='edit'||!doc)return[];const out=[];for(const r of m.frefs||(m.fref?[m.fref]:[])){const F=await getFont(doc,toRef(r));if(F)out.push(F);}return out;}
async function drawTextMark(R,ctx,m,Fs,base){const lay=markLayout(m,Fs),[cos,sin]=markCS(m),th=m.th||1;
  if(m.k==='edit'&&m.cover){const pad=m.size*.12,B=mmul([cos,sin,-sin,cos,m.x,m.y],base);ctx.save();ctx.setTransform(B[0],B[1],B[2],B[3],B[4],B[5]);ctx.fillStyle=m.bg||'#fff';const x0=Math.min(0,lay.off)-pad,L=Math.max(m.len,lay.width+lay.off)+pad;ctx.fillRect(x0,-m.size*.28,L-x0,m.size*1.18);ctx.restore();}
  const fake=R||{doc:null,ctx,base,gs:gs0()},sv=[fake.ctx,fake.base,fake.gs];fake.ctx=ctx;fake.base=base;fake.gs=Object.assign({},gs0(),{tmode:0,lw:1,fs:m.size,fcss:m.color,scss:m.color});
  ctx.fillStyle=m.color||'#000';ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
  for(const s of lay.segs)for(const g of s.gl){const d=lay.off+g.x,G=[m.size*th*cos,m.size*th*sin,-m.size*sin,m.size*cos,m.x+d*cos,m.y+d*sin];
    if(s.kind!=='f'){const F=Lfont(Fs,s.fi);let w0=F.w(g.e[0]);if(w0==null)w0=fbWidth(F,g.ch)*1000;ctx.fillStyle=m.color||'#000';await drawGlyph(fake,F,g.e[0],g.ch,G,w0/1000);}
    else if(!/\s/.test(g.ch)){const B=mmul(G,base),Q=mmul([1/100,0,0,-1/100,0,0],B);ctx.setTransform(Q[0],Q[1],Q[2],Q[3],Q[4],Q[5]);ctx.font=lay.fb;ctx.fillStyle=m.color||'#000';ctx.fillText(g.ch,0,0);}}
  [fake.ctx,fake.base,fake.gs]=sv;ctx.setTransform(1,0,0,1,0,0);return lay;}
const Lfont=(Fs,i)=>Fs[i];
/* 拿掉原文字：同樣的移動距離，但不畫字，後面的字位置完全不變 */
function blankOp(op,o){const n=o.fs&&o.th?-o.adv/(o.fs*o.th)*1000:0,tj=`[${fx(n)}] TJ`;
  if(op.op==="'")return'T* '+tj;if(op.op==='"')return`${fx(+op.a[0]||0)} Tw ${fx(+op.a[1]||0)} Tc T* ${tj}`;return tj;}
const hex2=b=>b.toString(16).padStart(2,'0');
function codesHex(gl){let h='';for(const g of gl){const[c,nb]=g.e;h+=nb===2?hex2(c>>8)+hex2(c&255):hex2(c&255);}return'<'+h+'>';}
const cssRgb=c=>{if(!c)return[0,0,0];let m=c.match(/^#([0-9a-f]{6})$/i);if(m){const v=parseInt(m[1],16);return[(v>>16)/255,((v>>8)&255)/255,(v&255)/255];}m=c.match(/rgba?\(([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/);return m?[m[1]/255,m[2]/255,m[3]/255]:[0,0,0];};
/* 寫進 PDF 的文字指令；原字型沒有的字，用自己畫的「補字字型」（每個字是一張很清楚的小圖，各種看 PDF 的軟體顯示都一樣，也能搜尋、複製） */
function textOps(m,lay,names,t3){const[cos,sin]=markCS(m),th=m.th||1,col=cssRgb(m.color);let s=`BT ${col.map(fx).join(' ')} rg ${fx(th*100)} Tz 0 Tw\n`;
  const tm=d=>[m.size*cos,m.size*sin,-m.size*sin,m.size*cos,m.x+d*cos,m.y+d*sin].map(fx).join(' ');
  for(const sg of lay.segs){if(sg.kind!=='f'){s+=`/${names[sg.fi]} 1 Tf ${fx((m.tcPage||0)/m.size)} Tc ${tm(lay.off+sg.x)} Tm ${codesHex(sg.gl)} Tj\n`;continue;}
    /* 排版用的寬度跟補字字型的寬度不同時（例如電腦沒有 Aptos，用替代字畫），逐字補正，字才會站在排版算好的位置（v474） */let cur=null,buf='',x0=0,adj=false;const tc0=m.k==='text'&&m.tc?m.tc:0;const flush=()=>{if(cur&&buf)s+=`/${cur} 1 Tf ${fx(m.k==='text'&&m.tc?m.tc/m.size:0)} Tc ${tm(lay.off+x0)} Tm ${adj?`[<${buf}>] TJ`:`<${buf}> Tj`}\n`;buf='';adj=false;};
    for(const g of sg.gl){const[fn,code]=t3(g.ch,lay.fb,m.color);if(fn!==cur){flush();cur=fn;x0=g.x;}buf+=hex2(code);const ad=(measureCss(lay.fb,g.ch)*m.size*th+tc0-g.w)/(m.size*th)*1000;if(Math.abs(ad)>2){buf+=`> ${fx(ad)} <`;adj=true;}}flush();}
  return s+'ET\n';}
/* 補字字型（Type3）：等所有頁面都寫完，再把用到的字一次畫好放進檔案 */
function t3Pick(W,S,ch,css,color){const vk=css+'|'+color;let f=S.t3.find(x=>x.vk===vk&&(x.map.has(ch)||x.list.length<250));if(!f){f={vk,css,color,num:W.alloc(),map:new Map(),list:[],name:'RabyT'+(S.t3.length+1)};S.t3.push(f);}
  let c=f.map.get(ch);if(c==null){c=f.list.length+1;f.map.set(ch,c);f.list.push(ch);}return[f,c];}
async function t3Finish(W,S){const PX=256;for(const f of S.t3){const procs=[],xo=[],widths=[],col=cssRgb(f.color).map(v=>Math.round(v*255)),css=f.css.replace('100px',PX+'px');
    for(let i=0;i<f.list.length;i++){const ch=f.list[i],code=i+1,adv=measureCss(f.css,ch)*1000;widths.push(fx(adv));let proc=`${fx(adv)} 0 d0\n`;
      if(!/\s/.test(ch)){textCtx.font=css;const mt=textCtx.measureText(ch),L=Math.ceil(mt.actualBoundingBoxLeft||0)+3,Rr=Math.ceil(mt.actualBoundingBoxRight||PX*.6)+3,As=Math.ceil(mt.actualBoundingBoxAscent||PX*.8)+3,De=Math.ceil(mt.actualBoundingBoxDescent||PX*.2)+3,w=Math.max(1,L+Rr),h=Math.max(1,As+De);
        const c=mkCanvas(w,h),x=c.getContext('2d');x.font=css;x.fillStyle='#000';x.fillText(ch,L,As);const d=x.getImageData(0,0,w,h).data,al=new Uint8Array(w*h),rgb=new Uint8Array(w*h*3);for(let p=0;p<w*h;p++){al[p]=d[p*4+3];rgb[p*3]=col[0];rgb[p*3+1]=col[1];rgb[p*3+2]=col[2];}
        const sm=W.stream(`/Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceGray /BitsPerComponent 8 /Interpolate true /Filter /FlateDecode`,await deflate(al)),im=W.stream(`/Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Interpolate true /Filter /FlateDecode /SMask ${sm} 0 R`,await deflate(rgb));
        const k=1000/PX;xo.push(`/I${code} ${im} 0 R`);proc+=`q ${fx(w*k)} 0 0 ${fx(h*k)} ${fx(-L*k)} ${fx(-De*k)} cm /I${code} Do Q`;}
      procs.push(`/g${code} ${W.stream('',enc(proc))} 0 R`);}
    let tu='/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def /CMapName /RabyT3 def /CMapType 2 def 1 begincodespacerange <00> <FF> endcodespacerange\n'+f.list.length+' beginbfchar\n';
    f.list.forEach((ch,i)=>{let h='';for(const u of ch.split(''))h+=hex2(u.charCodeAt(0)>>8)+hex2(u.charCodeAt(0)&255);tu+=`<${hex2(i+1)}> <${h}>\n`;});tu+='endbfchar endcmap CMapName currentdict /CMap defineresource pop end end';
    const tun=W.stream('',enc(tu));W.set(f.num,[`<< /Type /Font /Subtype /Type3 /FontBBox [-300 -400 1300 1200] /FontMatrix [0.001 0 0 0.001 0 0] /CharProcs << ${procs.join(' ')} >> /Encoding << /Type /Encoding /Differences [1 ${f.list.map((_,i)=>'/g'+(i+1)).join(' ')}] >> /FirstChar 1 /LastChar ${f.list.length} /Widths [${widths.join(' ')}] /Resources << /XObject << ${xo.join(' ')} >> >> /ToUnicode ${tun} 0 R >>`]);}}
/* 標記寫進 PDF */
/* ---------- 註解：螢光筆／底線／刪除線、便利貼（匯出成真正的 PDF 註解，Acrobat 的留言清單看得到） ---------- */
const NOTE_OPS='1.5 16.5 m 1.5 17.3 2.2 17.8 3 17.8 c 15 17.8 l 15.8 17.8 16.5 17.3 16.5 16.5 c 16.5 6.5 l 16.5 5.7 15.8 5 15 5 c 7.5 5 l 3.5 1 l 4.5 5 l 3 5 l 2.2 5 1.5 5.7 1.5 6.5 c h B\n0.4 0.35 0.2 RG 1 w 4.5 14 m 13.5 14 l S 4.5 11 m 13.5 11 l S 4.5 8 m 10.5 8 l S\n';
const NOTE_PATH='M1.5 16.5 C1.5 17.3 2.2 17.8 3 17.8 L15 17.8 C15.8 17.8 16.5 17.3 16.5 16.5 L16.5 6.5 C16.5 5.7 15.8 5 15 5 L7.5 5 L3.5 1 L4.5 5 L3 5 C2.2 5 1.5 5.7 1.5 6.5 Z';
const pdfText=t=>'<FEFF'+[...String(t)].map(ch=>{const c=ch.codePointAt(0);if(c<0x10000)return c.toString(16).padStart(4,'0');const v=c-0x10000;return((0xD800+(v>>10)).toString(16)+(0xDC00+(v&1023)).toString(16));}).join('')+'>';
const pdfDate=()=>{const d=new Date(),z=n=>String(n).padStart(2,'0');return`(D:${d.getFullYear()}${z(d.getMonth()+1)}${z(d.getDate())}${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())})`;};
function quadOf(r){const M=markM(r),P=[[-r.w/2,r.h/2],[r.w/2,r.h/2],[-r.w/2,-r.h/2],[r.w/2,-r.h/2]].map(q=>mapp(M,q[0],q[1]));return P;}
async function annotObjs(W,it,pageNum){const out=[];
  for(const m of it.marks||[]){
    if(m.k==='hl'&&m.rs&&m.rs.length){const Q=m.rs.map(quadOf),all=Q.flat(),x0=Math.min(...all.map(p=>p[0]))-1,y0=Math.min(...all.map(p=>p[1]))-1,x1=Math.max(...all.map(p=>p[0]))+1,y1=Math.max(...all.map(p=>p[1]))+1,c=cssRgb(m.color).map(fx).join(' ');
      let ap='';for(const q of Q){if(m.type==='hl')ap+=`${fx(q[0][0])} ${fx(q[0][1])} m ${fx(q[1][0])} ${fx(q[1][1])} l ${fx(q[3][0])} ${fx(q[3][1])} l ${fx(q[2][0])} ${fx(q[2][1])} l h f\n`;
        else{const h=Math.hypot(q[0][0]-q[2][0],q[0][1]-q[2][1]),k=m.type==='ul'?.12:.45,a=[q[2][0]+(q[0][0]-q[2][0])*k,q[2][1]+(q[0][1]-q[2][1])*k],b=[q[3][0]+(q[1][0]-q[3][0])*k,q[3][1]+(q[1][1]-q[3][1])*k];ap+=`${fx(Math.max(.6,h/14))} w ${fx(a[0])} ${fx(a[1])} m ${fx(b[0])} ${fx(b[1])} l S\n`;}}
      const st=W.stream(`/Type /XObject /Subtype /Form /BBox [${fx(x0)} ${fx(y0)} ${fx(x1)} ${fx(y1)}] /Resources << /ExtGState << /G0 << /BM /Multiply /ca 1 /CA 1 >> >> >>`,enc(`/G0 gs ${c} rg ${c} RG\n`+ap));
      const sub={hl:'Highlight',ul:'Underline',so:'StrikeOut'}[m.type]||'Highlight';
      out.push(W.add([`<< /Type /Annot /Subtype /${sub} /Rect [${fx(x0)} ${fx(y0)} ${fx(x1)} ${fx(y1)}] /QuadPoints [${Q.map(q=>q.map(p=>fx(p[0])+' '+fx(p[1])).join(' ')).join(' ')}] /C [${c}] /F 4 /P ${pageNum} 0 R /M ${pdfDate()}${m.author?' /T '+pdfText(m.author):''} /Contents ${pdfText(m.comment||m.text||'')} /AP << /N ${st} 0 R >> >>`]));}
    else if(m.k==='fld'){const n=fldWidget(W,m,pageNum);out.push(n);(W._flds=W._flds||[]).push(n);}
    else if(m.k==='lnk'){const n=linkAnnot(W,m);if(n)out.push(n);}
    else if(m.k==='note'){const x0=m.cx-m.w/2,y0=m.cy-m.h/2,c=cssRgb(m.color||'#ffd43b').map(fx).join(' ');
      const st=W.stream(`/Type /XObject /Subtype /Form /BBox [0 0 18 18]`,enc(`${c} rg 0.25 0.22 0.1 RG 0.8 w\n${NOTE_OPS}`));
      out.push(W.add([`<< /Type /Annot /Subtype /Text /Name /Comment /Rect [${fx(x0)} ${fx(y0)} ${fx(x0+m.w)} ${fx(y0+m.h)}] /C [${c}] /F 28 /P ${pageNum} 0 R /M ${pdfDate()}${m.author?' /T '+pdfText(m.author):''} /Contents ${pdfText(m.text||'')} /Open false /AP << /N ${st} 0 R >> >>`]));}}
  return out;}
const markM=m=>{const t=-(m.a||0)*Math.PI/180,c=Math.cos(t),s=Math.sin(t);return[c,s,-s,c,m.cx,m.cy];};
const mtx=M=>M.map(fx).join(' ');
function loadImgURL(u){return new Promise((res,rej)=>{const im=new Image();im.onload=()=>res(im);im.onerror=()=>rej(new Error('圖片讀取失敗'));im.src=u;});}
async function assetObj(W,a,S){if(S.img.has(a))return S.img.get(a);const im=await loadImgURL(a.url),w=im.naturalWidth,h=im.naturalHeight,c=mkCanvas(w,h),x=c.getContext('2d');x.drawImage(im,0,0);const d=x.getImageData(0,0,w,h).data,n=w*h,rgb=new Uint8Array(n*3),al=new Uint8Array(n);
  for(let i=0;i<n;i++){rgb[i*3]=d[i*4];rgb[i*3+1]=d[i*4+1];rgb[i*3+2]=d[i*4+2];al[i]=d[i*4+3];}
  const sm=W.stream(`/Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode`,await deflate(al)),num=W.stream(`/Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /SMask ${sm} 0 R`,await deflate(rgb));S.img.set(a,num);return num;}
const toRef=r=>r&&typeof r.n==='number'?new Ref(r.n,r.g||0):null;
/* 文字辨識用的「看不見的字」字型：Identity-H，字碼＝Unicode（UTF-16），只用來搜尋和複製，不畫出來 */
function ocrFont(W,S){if(S.ocrF)return S.ocrF;const d=W.add(['<< /Type /FontDescriptor /FontName /RabyOCR /Flags 4 /FontBBox [0 -200 1000 800] /ItalicAngle 0 /Ascent 800 /Descent -200 /CapHeight 700 /StemV 80 >>']);
  const cid=W.add([`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /RabyOCR /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${d} 0 R /DW 1000 /CIDToGIDMap /Identity >>`]);
  let cm='/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n';
  for(let b=0;b<256;b+=100){const n=Math.min(100,256-b);cm+=`${n} beginbfrange\n`;for(let h=b;h<b+n;h++){const x=h.toString(16).padStart(2,'0');cm+=`<${x}00> <${x}ff> <${x}00>\n`;}cm+='endbfrange\n';}
  cm+='endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend';const tu=W.stream('',enc(cm));
  S.ocrF=W.add([`<< /Type /Font /Subtype /Type0 /BaseFont /RabyOCR /Encoding /Identity-H /DescendantFonts [${cid} 0 R] /ToUnicode ${tu} 0 R >>`]);return S.ocrF;}
async function marksOps(W,it,res,S,doc){let s='';const F=res.get('Font'),X=res.get('XObject'),G=res.get('ExtGState');let k=0;
  for(const m of it.marks||[]){k++;
    if(m.k==='edit'||m.k==='text'){const Fs=await markFonts(m,doc),lay=markLayout(m,Fs),refs=m.frefs||(m.fref?[m.fref]:[]),names=Fs.map((_,j)=>'RabyO'+k+'_'+j);
      lay.segs.forEach(g=>{if(g.kind!=='f')F.set(names[g.fi],toRef(refs[g.fi]));});
      if(m.k==='edit'&&m.cover){const pad=m.size*.12,L=Math.max(m.len,lay.width+lay.off)+pad,x0=Math.min(0,lay.off)-pad;s+=`q ${cssRgb(m.bg||'#fff').map(fx).join(' ')} rg ${mtx([m.cos,m.sin,-m.sin,m.cos,m.x,m.y])} cm ${fx(x0)} ${fx(-m.size*.28)} ${fx(L-x0)} ${fx(m.size*1.18)} re f Q\n`;}
      s+='q\n'+textOps(m,lay,names,(ch,css,color)=>{const[f,c]=t3Pick(W,S,ch,css,color||'#000');F.set(f.name,new NewRef(f.num));return[f.name,c];})+'Q\n';}
    else if(m.k==='img'){const a=(S.assets||new Map()).get(m.asset);if(!a)continue;const num=await assetObj(W,a,S),nm='RabyM'+num;X.set(nm,new NewRef(num));let g='';
      if(m.blend==='multiply'){if(!S.mul)S.mul=W.add(['<< /Type /ExtGState /BM /Multiply >>']);G.set('RabyMul',new NewRef(S.mul));g='/RabyMul gs ';}
      if(m.op!=null&&m.op<1){const ov=Math.max(0,Math.min(1,+m.op)).toFixed(3),kk='RabyOp'+ov.replace('.','_');if(!S.ops)S.ops={};if(!S.ops[kk])S.ops[kk]=W.add([`<< /Type /ExtGState /ca ${ov} /CA ${ov} >>`]);G.set(kk,new NewRef(S.ops[kk]));g+='/'+kk+' gs ';}
      s+=`q ${g}${mtx(mmul([m.w,0,0,m.h,-m.w/2,-m.h/2],markM(m)))} cm /${nm} Do Q\n`;}
    else if(m.k==='ink'){const col=cssRgb(m.color);s+=`q ${mtx(markM(m))} cm ${col.map(fx).join(' ')} RG ${fx(m.lw||1.6)} w 1 J 1 j\n`;
      for(const st of m.strokes||[]){for(let i=0;i<st.length;i+=2){const x=st[i]*m.w-m.w/2,y=m.h/2-st[i+1]*m.h;s+=`${fx(x)} ${fx(y)} ${i?'l':'m'} `;}if(st.length===2)s+=`${fx(st[0]*m.w-m.w/2+.01)} ${fx(m.h/2-st[1]*m.h)} l `;s+='S\n';}s+='Q\n';}
    else if(m.k==='box'){s+=`q ${cssRgb(m.color||'#fff').map(fx).join(' ')} rg ${mtx(markM(m))} cm ${fx(-m.w/2)} ${fx(-m.h/2)} ${fx(m.w)} ${fx(m.h)} re f Q\n`;}
    else if(m.k==='ocr'){const fn=ocrFont(W,S);F.set('RabyOCR',new NewRef(fn));s+='q BT 3 Tr\n';
      for(const l of m.lines||[]){const u=[...String(l.text||'')].map(ch=>{const c=ch.codePointAt(0);if(c<0x10000)return c.toString(16).padStart(4,'0');const v=c-0x10000;return((0xD800+(v>>10)).toString(16)+(0xDC00+(v&1023)).toString(16));}).join('');if(!u)continue;
        const n=u.length/4,fs=Math.max(1,l.h*.82),tz=Math.max(10,Math.min(1000,l.w/(n*fs)*100));s+=`/RabyOCR ${fx(fs)} Tf ${fx(tz)} Tz ${(l.m||[1,0,0,1,l.x||0,l.y||0]).map(v=>(+v).toFixed(5)).join(' ')} Tm <${u}> Tj\n`;}
      s+='ET Q\n';}}
  return s;}
/* 改字：把原本那幾段字的指令換成「只移動、不畫字」 */
/* ---------- 塗黑：把框裡的字真的從檔案刪掉 ----------
   最上層的字：改寫那一段文字指令，框裡的字換成同寬的空白位移，框外的字位置不變。
   框碰到圖片、表單裡的字、直排字：整頁改成圖片（才能保證刪乾淨），會告訴使用者。 */
const redactBoxes=marks=>(marks||[]).filter(m=>m.k==='box'&&m.redact);
function inBox(b,x,y,pad){const M=minv(markM(b)),q=mapp(M,x,y),p=pad||0;return Math.abs(q[0])<=b.w/2+p&&Math.abs(q[1])<=b.h/2+p;}
function quadHitsBox(b,pts){const M=minv(markM(b)),q=pts.map(p=>mapp(M,p[0],p[1])),xs=q.map(p=>p[0]),ys=q.map(p=>p[1]);return Math.max(...xs)>-b.w/2&&Math.min(...xs)<b.w/2&&Math.max(...ys)>-b.h/2&&Math.min(...ys)<b.h/2;}
function glyphCenter(r,g){const m=r.m0,sc=Math.hypot(m[0],m[1])||1,c=m[0]/sc,s=m[1]/sc,size=Math.abs(r.fs)*Math.hypot(m[2],m[3]),w=(g.t||0)*sc;return[g.x+c*w/2-s*size*.35,g.y+s*w/2+c*size*.35];}
function redactOp(op,r,kill){const k=r.fs*r.th;if(!k)return null;const parts=[];let cur=0;const num=d=>{const n=-d*1000/k;if(Math.abs(n)>.01)parts.push(fx(n));};
  r.g.forEach((g,i)=>{if(kill[i])return;num(g.o-cur);{let h='';for(let k=g.nb-1;k>=0;k--)h+=hex2((g.c>>(8*k))&255);parts.push('<'+h+'>');}cur=g.o+g.t;});num(r.adv-cur);const tj=`[${parts.join(' ')}] TJ`;
  if(op.op==="'")return'T* '+tj;if(op.op==='"')return`${fx(+op.a[0]||0)} Tw ${fx(+op.a[1]||0)} Tc T* ${tj}`;return tj;}
async function redactPlan(pg,marks,rot){const B=redactBoxes(marks);if(!B.length)return null;const r=await renderPage(pg,.2,{rot,annots:false});const rep=new Map();let flat=false,count=0;
  for(const run of r.runs){const kill=run.g.map(g=>{const c=glyphCenter(run,g);return B.some(b=>inBox(b,c[0],c[1]));});if(!kill.some(Boolean))continue;count+=kill.filter(Boolean).length;
    if(!run.top||run.form||run.F.vert||run.inT3){flat=true;continue;}rep.set(run.id,op=>redactOp(op,run,kill)||blankOp(op,run));}
  if(r.imgs.some(q=>B.some(b=>quadHitsBox(b,q))))flat=true;return{rep,flat,count,B};}
async function rewriteContent(pg,marks,extra){const po=await pageOps(pg),rep=new Map();for(const m of marks)if(m.k==='imgx'){const op=po.ops[m.oi];if(op&&op.op==='Do'){const orig=String.fromCharCode(...po.bytes.subarray(op.s,op.e));rep.set(m.oi,m.del?' ':'q '+m.T.map(v=>fx(v)).join(' ')+' cm '+orig+' Q ');}}for(const m of marks)if(m.k==='edit'&&m.top)for(const o of m.ids){const op=po.ops[o.id];if(op&&/^(Tj|TJ|'|")$/.test(op.op))rep.set(o.id,blankOp(op,o));}
  if(extra)for(const[id,f]of extra){const op=po.ops[id];if(op&&!rep.has(id)&&/^(Tj|TJ|'|")$/.test(op.op))rep.set(id,f(op));}
  if(!rep.size)return null;const parts=[];let p=0;const ids=[...rep.keys()].sort((a,b)=>po.ops[a].s-po.ops[b].s);for(const id of ids){const op=po.ops[id];parts.push(po.bytes.subarray(p,op.s),enc(rep.get(id)));p=op.e;}parts.push(po.bytes.subarray(p));
  const n=parts.reduce((a,b)=>a+b.length,0),out=new Uint8Array(n);let q=0;for(const x of parts){out.set(x,q);q+=x.length;}return out;}
async function buildPDF(items,opt){if(!items.length)throw new Error('沒有任何頁面');const W=new Writer(),pagesNum=W.alloc(),nums=items.map(()=>W.alloc()),pmaps=new Map(),copiers=new Map(),S={img:new Map(),t3:[],assets:opt.assets},cmp=CMP[opt.cmp]||null;
  items.forEach((it,i)=>{if(it.src.type!=='pdf')return;const d=it.src.page.doc;if(!pmaps.has(d))pmaps.set(d,new Map());const pm=pmaps.get(d),n=it.src.page.num;if(n!=null&&!pm.has(n))pm.set(n,nums[i]);});
  const fontNum=opt.pn.on?W.add(['<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>']):0,wm=(opt.wm.text.trim()||opt.wm.img)?await makeWatermark(W,opt.wm):null,imgObj=new Map();
  const flatPages=[];
  for(let i=0;i<items.length;i++){const it=items[i],dict=new Map();let box,rot,resources,contents,mapRef=()=>'null',cp=null,doc=null,noMarks=false;
    const plan=it.src.type==='pdf'&&!opt.noFlat?await redactPlan(it.src.page,it.marks,0):null;
    if(plan&&plan.flat){flatPages.push(i+1);const f=await flattenItem(it,opt),num=W.stream(`/Type /XObject /Subtype /Image /Width ${f.w} /Height ${f.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`,f.data);
      box=[0,0,f.PW,f.PH];rot=0;noMarks=true;dict.set('MediaBox',box);resources=new Map([['XObject',new Map([['RabyIm',new NewRef(num)]])],['Font',new Map()],['ExtGState',new Map()]]);
      contents=[new NewRef(W.stream('',enc(`q ${fx(f.PW)} 0 0 ${fx(f.PH)} 0 0 cm /RabyIm Do Q\n`)))];}
    else if(it.src.type==='pdf'){const pg=it.src.page;doc=pg.doc;cp=copiers.get(doc);if(!cp){cp=makeCopier(W,doc,pmaps.get(doc),cmp);copiers.set(doc,cp);if(formOf(doc)&&!opt.noForm){const pis=new Set(items.filter(x=>x.src.type==='pdf'&&x.src.page.doc===doc).map(x=>doc.pages.indexOf(x.src.page)));for(const[k,v]of await formOverrides(W,S,doc,pis,cp.mapRef))cp.over.set(k,v);}}mapRef=cp.mapRef;
      const b=doc.box(pg);box=b.cb||b.mb;rot=(b.rot+it.rot)%360;
      for(const[k,v]of pg.dict)if(!['Parent','Type','MediaBox','CropBox','Rotate','Resources','Contents','B','StructParents'].includes(k)&&!(cmp&&['Thumb','PieceInfo','Metadata'].includes(k)))dict.set(k,v);if(opt.clean&&window.pdfCleanPage)pdfCleanPage(doc,dict,opt.clean);
      dict.set('MediaBox',b.mb);if(b.cb)dict.set('CropBox',b.cb);const r=doc.res(pg.inh.Resources);resources=r instanceof Map?new Map(r):new Map();
      const c=pg.dict.get('Contents'),cr=doc.res(c);contents=Array.isArray(cr)?cr.slice():(c!=null&&cr!=null?[c]:[]);
      if(plan&&plan.B){const an=doc.res(dict.get('Annots'));if(Array.isArray(an))dict.set('Annots',an.filter(ar=>{const ad=doc.res(ar),rc=ad instanceof Map?narr(doc,ad.get('Rect')):null;return!(rc&&plan.B.some(b=>quadHitsBox(b,[[rc[0],rc[1]],[rc[2],rc[1]],[rc[0],rc[3]],[rc[2],rc[3]]])));}));}
      if(it.marks&&(it.marks.some(m=>(m.k==='edit'&&m.top)||m.k==='imgx')||(plan&&plan.rep.size))){const nb=await rewriteContent(pg,it.marks,plan&&plan.rep);if(nb)contents=[new NewRef(W.stream('/Filter /FlateDecode',await deflate(nb)))];}
      for(const k of['XObject','Font','ExtGState']){const sub=doc.res(resources.get(k));resources.set(k,sub instanceof Map?new Map(sub):new Map());}
    }else if(it.src.blank){box=[0,0,it.src.w,it.src.h];rot=it.rot%360;dict.set('MediaBox',box);resources=new Map([['XObject',new Map()],['Font',new Map()],['ExtGState',new Map()]]);contents=[];
    }else{const im=it.src;let num=imgObj.get(im);if(!num){let jd=im.jpeg,jw=im.w,jh=im.h;if(cmp){try{const bm=await createImageBitmap(new Blob([im.jpeg],{type:'image/jpeg'})),j=await jpegOf(bm,im.w,im.h,cmp);if(j.data.length<jd.length*.9){jd=j.data;jw=j.w;jh=j.h;}}catch(e){}}num=W.stream(`/Type /XObject /Subtype /Image /Width ${jw} /Height ${jh} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`,jd);imgObj.set(im,num);}
      const g=imgGeom(im,opt.img);box=[0,0,g.PW,g.PH];rot=it.rot%360;dict.set('MediaBox',box);resources=new Map([['XObject',new Map([['RabyIm',new NewRef(num)]])],['Font',new Map()],['ExtGState',new Map()]]);
      contents=[new NewRef(W.stream('',enc(`q ${fx(g.dw)} 0 0 ${fx(g.dh)} ${fx((g.PW-g.dw)/2)} ${fx((g.PH-g.dh)/2)} cm /RabyIm Do Q\n`)))];}
    if(window.pdfPageHook)pdfPageHook(dict,opt,it);
    if(it.crop&&window.cropCalc){box=cropCalc(box,rot,it.crop);dict.set('CropBox',box);}
    let fitT=null;if(it.fit&&window.fitCalc){fitT=fitCalc(box,rot,it.fit);dict.delete('CropBox');dict.set('MediaBox',fitT.box);dict.delete('Annots');}
    let fflat='';if(doc&&(opt.formFlat||fitT)&&formOf(doc)){const r=await flattenWidgets(W,doc,it.src.page,cp,resources,dict,S);fflat=r;}
    const mk=(!noMarks&&it.marks&&it.marks.length?await marksOps(W,it,resources,S,doc):'')+fflat;
    if(fitT){const[x0,y0,x1,y1]=box,ov2=overlay(fitT.box,rot,i,items.length,opt,wm);if(ov2){if(wm)resources.get('XObject').set('RabyWM',new NewRef(wm.num));if(fontNum)resources.get('Font').set('RabyF',new NewRef(fontNum));}
      contents=[new NewRef(W.stream('',enc(`q ${fitT.m.map(fx).join(' ')} cm ${fx(x0)} ${fx(y0)} ${fx(x1-x0)} ${fx(y1-y0)} re W n\nq\n`))),...contents,new NewRef(await zStream(W,'\nQ\n'+mk+'\nQ\n'+ov2))];box=fitT.box;}
    const ov=fitT?'':mk+overlay(box,rot,i,items.length,opt,wm);
    if(ov){if(wm)resources.get('XObject').set('RabyWM',new NewRef(wm.num));if(fontNum)resources.get('Font').set('RabyF',new NewRef(fontNum));
      contents=[new NewRef(W.stream('',enc('q\n'))),...contents,new NewRef(await zStream(W,'\nQ\n'+ov))];}
    if(!noMarks&&(it.marks||[]).some(m=>m.k==='hl'||m.k==='note'||m.k==='fld'||m.k==='lnk'||m.k==='msr'||m.k==='shp'||m.k==='rst'||m.k==='ftx')||(it.orep&&it.orep.length)){W._nums=nums;const nw=await annotObjs(W,fitT&&window.fitMarks?{...it,marks:fitMarks(it.marks,fitT.m)}:it,nums[i]),old=dict.get('Annots'),oa=doc&&old!=null?doc.res(old):null;dict.set('Annots',[...(Array.isArray(oa)?oa:[]),...nw.map(n=>new NewRef(n))]);}
    for(const k of['XObject','Font','ExtGState'])if(!resources.get(k).size)resources.delete(k);
    dict.set('Type',new Name('Page'));dict.set('Parent',new NewRef(pagesNum));dict.set('Rotate',rot);dict.set('Resources',resources);dict.set('Contents',contents);
    const out=[];ser(dict,out,mapRef);W.set(nums[i],out);if(cp)await cp.flush();}
  await t3Finish(W,S);W.set(pagesNum,[`<< /Type /Pages /Kids [${nums.map(n=>n+' 0 R').join(' ')}] /Count ${nums.length} >>`]);
  let afs='';if(!opt.formFlat&&!opt.noForm){const flds=[],extra=[];let da=null,dr=null;for(const[doc,cp]of copiers){const F=formOf(doc);if(!F)continue;const top=doc.res(F.af.get('Fields'));
      for(const r of Array.isArray(top)?top:[])if(r instanceof Ref)flds.push(cp.mapRef(r));
      if(!da&&F.af.get('DA')){const o=[];ser(F.af.get('DA'),o,cp.mapRef);da=o;}if(!dr&&F.af.get('DR')){const o=[];ser(F.af.get('DR'),o,cp.mapRef);dr=o;}await cp.flush();}
    fldFinish(W);const nf=W._flds||[];nf.forEach(n=>flds.push(n+' 0 R'));if(nf.length){const fo=fldFonts(W);if(!da)da=['(/Helv 0 Tf 0 g)'];if(!dr)dr=[`<< /Font << /Helv ${fo.helv} 0 R /ZaDb ${fo.zadb} 0 R >> >>`];}
    if(flds.length){const o=[`<< /Fields [${flds.join(' ')}]`];if(W._calc&&W._calc.length&&window.pdfFldCO)o.push(pdfFldCO(W._calc));if(da)o.push(' /DA ',...da);if(dr)o.push(' /DR ',...dr);o.push(' >>');afs=' /AcroForm '+W.add(o)+' 0 R';}}
  const ol=outlineObjs(W,items,nums,opt);
  const root=W.add([`<< /Type /Catalog /Pages ${pagesNum} 0 R${afs}${ol}${window.pdfMetaCat?pdfMetaCat(opt):''}${window.pdfAttachCat?await pdfAttachCat(W,items,opt,!!ol):''} >>`]),info=W.add([window.pdfInfoDict?pdfInfoDict(opt):'<< /Producer (Raby PDF) >>']);const out=W.build(root,info);out.flatPages=flatPages;return out;}
/* 整頁變圖片（塗黑碰到圖片時，才能保證底下的東西刪乾淨） */
async function flattenItem(it,opt){const tmp=await buildPDF([it],{...opt,cmp:null,noFlat:true,wm:{...opt.wm,text:'',img:''},pn:{...opt.pn,on:false}}),d=await PDFDoc.load(await tmp.arrayBuffer(),'flat'),k=200/72,r=await renderPage(d.pages[0],k,{});
  const b=await new Promise(res=>r.canvas.toBlob(res,'image/jpeg',.9)),data=new Uint8Array(await b.arrayBuffer());const w=r.canvas.width,h=r.canvas.height;r.canvas.width=1;return{data,w,h,PW:w/k,PH:h/k};}
function imgGeom(im,mode){let PW,PH,dw,dh;if(mode==='orig'){PW=dw=im.w*.75;PH=dh=im.h*.75;}else{const land=im.w>im.h;PW=land?841.89:595.28;PH=land?595.28:841.89;const m=mode==='a4m'?28:0,k=Math.min((PW-2*m)/im.w,(PH-2*m)/im.h);dw=im.w*k;dh=im.h*k;}return{PW,PH,dw,dh};}

/* ============ 填表單（v27）：讀 AcroForm 欄位、匯出時寫入值並重畫欄位外觀 ============ */
function txtOf(v){if(!(v instanceof Str))return v instanceof Name?v.s:'';const b=strBytes(v.raw);if(b[0]===0xFE&&b[1]===0xFF)return new TextDecoder('utf-16be').decode(b.subarray(2));if(b[0]===0xEF&&b[1]===0xBB&&b[2]===0xBF)return new TextDecoder().decode(b.subarray(3));return latin.decode(b);}
const pStr=t=>new Str(enc(pdfText(t)));
function formOf(doc){if(doc._form!==undefined)return doc._form;doc._form=null;
  try{const root=doc.res(doc.trailer.get('Root')),af=root instanceof Map?doc.res(root.get('AcroForm')):null;if(!(af instanceof Map))return null;
    const top=doc.res(af.get('Fields'));if(!Array.isArray(top))return null;const fields=[],seen=new Set(),annPage=new Map();
    (doc.pages||[]).forEach((pg,pi)=>{const an=doc.res(pg.dict.get('Annots'));if(Array.isArray(an))an.forEach(r=>{if(r instanceof Ref)annPage.set(r.n,pi);});});
    const walk=(ref,parent,inh,depth)=>{if(depth>30)return;const d=doc.res(ref);if(!(d instanceof Map))return;if(ref instanceof Ref){if(seen.has(ref.n))return;seen.add(ref.n);}
      const T=d.has('T')?txtOf(doc.res(d.get('T'))):null,name=T==null?parent:(parent?parent+'.'+T:T),I={...inh};
      for(const k of['FT','Ff','V','DA','Q','Opt','MaxLen','DV'])if(d.has(k))I[k]=doc.res(d.get(k));
      const kids=doc.res(d.get('Kids')),kf=Array.isArray(kids)?kids.filter(k=>{const kd=doc.res(k);return kd instanceof Map&&kd.has('T');}):[];
      if(kf.length){kids.forEach(k=>walk(k,name,I,depth+1));return;}
      const ws=Array.isArray(kids)&&kids.length?kids:[ref];const ft=I.FT instanceof Name?I.FT.s:'',ff=nnum(I.Ff,0);
      const f={name:name||('欄位'+(fields.length+1)),ref:ref instanceof Ref?ref:null,ft,ff,da:I.DA instanceof Str?txtOf(I.DA):(af.get('DA')?txtOf(doc.res(af.get('DA'))):''),q:nnum(I.Q,nnum(doc.res(af.get('Q')),0)),maxLen:nnum(I.MaxLen,0),widgets:[]};
      f.kind=ft==='Tx'?'text':ft==='Ch'?(ff&131072?'combo':'list'):ft==='Btn'?(ff&65536?'push':ff&32768?'radio':'check'):ft==='Sig'?'sig':'other';
      f.ro=!!(ff&1);f.multi=!!(ff&4096);f.pw=!!(ff&8192);f.comb=!!(ff&16777216)&&f.maxLen>0;
      if(f.kind==='combo'||f.kind==='list')f.opt=(Array.isArray(I.Opt)?I.Opt:[]).map(o=>{o=doc.res(o);if(Array.isArray(o))return[txtOf(doc.res(o[0])),txtOf(doc.res(o[1]))];const t=txtOf(o);return[t,t];});
      const V=I.V;f.value=f.kind==='check'||f.kind==='radio'?(V instanceof Name&&V.s!=='Off'?V.s:''):Array.isArray(V)?txtOf(doc.res(V[0])):txtOf(V);
      for(const w of ws){const wd=doc.res(w);if(!(wd instanceof Map))continue;const rect=narr(doc,wd.get('Rect'));if(!rect)continue;let pi=w instanceof Ref&&annPage.has(w.n)?annPage.get(w.n):-1;
        if(pi<0){const p=wd.get('P');if(p instanceof Ref)pi=(doc.pages||[]).findIndex(pg=>pg.num===p.n);}
        const ap=doc.res(wd.get('AP')),n=ap instanceof Map?doc.res(ap.get('N')):null,states=n instanceof Map?[...n.keys()].filter(k=>k!=='Off'):[];
        const mk=doc.res(wd.get('MK')),col=k=>{const a=mk instanceof Map?narr(doc,mk.get(k)):null;return a&&a.length?a:null;};
        f.widgets.push({ref:w instanceof Ref?w:null,dict:wd,rect:[Math.min(rect[0],rect[2]),Math.min(rect[1],rect[3]),Math.max(rect[0],rect[2]),Math.max(rect[1],rect[3])],pi,on:states[0]||'Yes',hidden:!!(nnum(doc.res(wd.get('F')),0)&2),bg:col('BG'),bc:col('BC'),rot:mk instanceof Map?nnum(doc.res(mk.get('R')),0):0});}
      if(f.widgets.length)fields.push(f);};
    top.forEach(r=>walk(r,'',{},0));
    doc._form={fields,af,xfa:af.has('XFA')};}catch(e){console.warn(e);doc._form=null;}
  return doc._form;}

/* 填完固定成頁面內容：每個欄位的外觀直接畫到頁面上，欄位拿掉（別人不能再改） */
async function flattenWidgets(W,doc,pg,cp,resources,dict,S){const an=doc.res(dict.get('Annots'));if(!Array.isArray(an))return'';let s='',k=0;const X=resources.get('XObject'),keep=[];
  for(const ar of an){const od=ar instanceof Ref&&cp.over.has(ar.n)?cp.over.get(ar.n):doc.res(ar);if(!(od instanceof Map)||!nameIs(doc.res(od.get('Subtype')),'Widget')){keep.push(ar);continue;}
    const fl=nnum(doc.res(od.get('F')),0);if(fl&2||fl&32)continue;let ap=doc.res(od.get('AP'));let n=ap instanceof Map?ap.get('N'):null;
    if(!(n instanceof NewRef)){const nn=doc.res(n);if(nn instanceof Map&&!(nn instanceof Stream)){const as=od.get('AS');n=as instanceof Name?nn.get(as.s):null;}}
    const st=n instanceof NewRef?(S.apS&&S.apS.get(n.n)):doc.res(n);if(!(st instanceof Stream))continue;
    const rect=narr(doc,od.get('Rect'));if(!rect)continue;const bb=narr(doc,st.dict.get('BBox'))||[0,0,1,1],fm=(Array.isArray(st.dict.get('Matrix'))?narr(doc,st.dict.get('Matrix')):null)||MID;
    const pts=[[bb[0],bb[1]],[bb[2],bb[1]],[bb[0],bb[3]],[bb[2],bb[3]]].map(p=>mapp(fm,p[0],p[1])),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),bx0=Math.min(...xs),by0=Math.min(...ys),bw=Math.max(...xs)-bx0||1,bh=Math.max(...ys)-by0||1;
    const rx0=Math.min(rect[0],rect[2]),ry0=Math.min(rect[1],rect[3]),sx=Math.abs(rect[2]-rect[0])/bw,sy=Math.abs(rect[3]-rect[1])/bh;
    const nm='RabyFF'+(++k);X.set(nm,n instanceof NewRef?n:(n instanceof Ref?n:null));if(!X.get(nm))continue;s+=`q ${[sx,0,0,sy,rx0-bx0*sx,ry0-by0*sy].map(fx).join(' ')} cm /${nm} Do Q\n`;}
  dict.set('Annots',keep);return s;}
/* 使用者填的值：A.fills 是 Map(doc → {欄位名稱: 值})，勾選框用 true/false，選項按鈕用選到的那一顆的名稱 */
const fillsOf=doc=>{let o=A.fills.get(doc);if(!o){o={};A.fills.set(doc,o);}return o;};
function fieldVal(doc,f){const o=A.fills.get(doc);if(o&&Object.prototype.hasOwnProperty.call(o,f.name))return o[f.name];return f.kind==='check'?!!f.value:f.value;}
function parseDA(da){const m=/\/([^\s/]+)\s+([\d.]+)\s+Tf/.exec(da||''),c=/([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+rg/.exec(da||''),g=/([\d.]+)\s+g(?:\s|$)/.exec(da||'');
  const col=c?'#'+[c[1],c[2],c[3]].map(v=>Math.round(clamp(+v,0,1)*255).toString(16).padStart(2,'0')).join(''):g?'#'+Math.round(clamp(+g[1],0,1)*255).toString(16).padStart(2,'0').repeat(3):'#000000';return{font:m?m[1]:null,size:m?+m[2]:0,color:col};}
const rgbOps=(a,op)=>a.length===1?`${fx(a[0])} ${op==='rg'?'g':'G'}`:a.length===4?`${a.map(fx).join(' ')} ${op==='rg'?'k':'K'}`:`${a.slice(0,3).map(fx).join(' ')} ${op}`;
/* 文字欄的外觀：原本表單指定的字型能用就用，沒有的字（例如中文）用補字字型 */
async function fieldAP(W,S,doc,f,w,val,shown){const wd=w.dict,R=w.rect;let bw=R[2]-R[0],bh=R[3]-R[1];if(w.rot%180){const t=bw;bw=bh;bh=t;}
  const da=parseDA(f.da),dr=doc.res((f.af||formOf(doc).af).get('DR')),fdict=dr instanceof Map?doc.res(dr.get('Font')):null,fref=fdict instanceof Map&&da.font?fdict.get(da.font):null;
  const Fs=[];if(fref){const F=await getFont(doc,fref);if(F)Fs.push(F);}const frefs=Fs.length?[{n:fref.n,g:fref.g||0}]:[];
  let txt=shown!=null?shown:String(val==null?'':val);if(f.pw)txt='*'.repeat([...txt].length);const pad=2;let size=da.size;
  const lines=f.multi?txt.split(/\r?\n/):[txt.replace(/\r?\n/g,' ')],fit=s=>lines.every(l=>layoutText(l,Fs,s,{}).width<=bw-2*pad);
  if(!(size>0)){size=f.multi?10:Math.min(12,Math.max(4,(bh-2*pad)*.72));if(!f.multi)while(size>4&&!fit(size))size-=.5;}
  if(f.kind!=='list'&&size>(bh-pad)*.82)size=Math.max(4,(bh-pad)*.82);
  const marks=[];
  if(f.comb){const cw=bw/f.maxLen;[...lines[0]].slice(0,f.maxLen).forEach((ch,i)=>{const lw=layoutText(ch,Fs,size,{}).width;marks.push({k:'edit',x:i*cw+(cw-lw)/2,y:(bh-size*.72)/2,cos:1,sin:0,size,th:1,len:lw,align:'l',text:ch,color:da.color,frefs});});}
  else if(f.kind==='list'){if(!(da.size>0))size=Math.min(12,Math.max(6,bh/Math.max(3,f.opt.length)/1.2));const lh=size*1.15,sel=f.opt.findIndex(p=>p[0]===String(val));
    f.opt.forEach((p,i)=>{const y=bh-pad-lh*(i+1)+size*.25;if(y<-size)return;const lw=layoutText(p[1],Fs,size,{}).width;if(i===sel)marks.push({hlRow:[0,bh-pad-lh*(i+1),bw,lh]});marks.push({k:'edit',x:pad,y,cos:1,sin:0,size,th:1,len:lw,align:'l',text:p[1],color:da.color,frefs});});}
  else if(f.multi){const out=[];for(const para of lines){let cur='';for(const ch of para){const t=cur+ch;if(cur&&layoutText(t,Fs,size,{}).width>bw-2*pad){const sp=cur.lastIndexOf(' ');if(sp>0&&/\S/.test(ch)){out.push(cur.slice(0,sp));cur=cur.slice(sp+1)+ch;}else{out.push(cur);cur=ch;}}else cur=t;}out.push(cur);}
    out.forEach((l,i)=>{const y=bh-pad-size*(i+1)*1.15+size*.2;if(y<-size)return;const lw=layoutText(l,Fs,size,{}).width;marks.push({k:'edit',x:f.q===1?(bw-lw)/2:f.q===2?bw-pad-lw:pad,y,cos:1,sin:0,size,th:1,len:lw,align:'l',text:l,color:da.color,frefs});});}
  else{const l=lines[0],lw=layoutText(l,Fs,size,{}).width;marks.push({k:'edit',x:f.q===1?(bw-lw)/2:f.q===2?bw-pad-lw:pad,y:(bh-size*.72)/2,cos:1,sin:0,size,th:1,len:lw,align:'l',text:l,color:da.color,frefs});}
  const res=new Map([['Font',new Map()],['XObject',new Map()],['ExtGState',new Map()]]);let s='';
  if(w.bg)s+=`q ${rgbOps(w.bg,'rg')} 0 0 ${fx(bw)} ${fx(bh)} re f Q\n`;if(w.bc)s+=`q ${rgbOps(w.bc,'RG')} 1 w .5 .5 ${fx(bw-1)} ${fx(bh-1)} re S Q\n`;
  for(const m of marks)if(m.hlRow)s+=`q .6 .75 .87 rg ${m.hlRow.map(fx).join(' ')} re f Q\n`;
  s+=`/Tx BMC q 1 1 ${fx(bw-2)} ${fx(bh-2)} re W n\n`+(await marksOps(W,{marks:marks.filter(m=>m.text)},res,S,doc))+'Q EMC\n';
  for(const k of['XObject','ExtGState'])if(!res.get(k).size)res.delete(k);
  const mx=w.rot===90?[0,1,-1,0,bh,0]:w.rot===180?[-1,0,0,-1,bw,bh]:w.rot===270?[0,-1,1,0,0,bw]:null;
  const d=new Map([['Type',new Name('XObject')],['Subtype',new Name('Form')],['BBox',[0,0,bw,bh]],['Resources',res],['Filter',new Name('FlateDecode')]]);if(mx)d.set('Matrix',mx);
  return new Stream(d,await deflate(enc(s)));}
/* 匯出：把填好的值寫進欄位（欄位和外觀都換成新的），回傳要換掉的物件 */
async function formOverrides(W,S,doc,pageIdx,mapRef){const F=formOf(doc),o=A.fills.get(doc);const over=new Map();if(!F||!o)return over;
  const put=(ref,fn)=>{if(!ref)return;const base=over.get(ref.n)||new Map(doc.get(ref.n));fn(base);over.set(ref.n,base);};
  for(const f of F.fields){if(!Object.prototype.hasOwnProperty.call(o,f.name))continue;const v=o[f.name];
    if(f.kind==='text'||f.kind==='combo'||f.kind==='list'){const sv=String(v??'');put(f.ref,d=>{d.set('V',pStr(sv));if(f.kind!=='text'){const i=f.opt.findIndex(p=>p[0]===sv);if(i>=0)d.set('I',[i]);else d.delete('I');}});
      for(const w of f.widgets){if(!pageIdx.has(w.pi)||!w.ref)continue;let shown=sv;if(f.kind!=='text'){const p=f.opt.find(p=>p[0]===sv);if(p)shown=p[1];}
        const st=await fieldAP(W,S,doc,f,w,sv,shown),num=W.alloc(),out=[];ser(st,out,mapRef);W.set(num,out);(S.apS||(S.apS=new Map())).set(num,st);
        put(w.ref,d=>{d.set('AP',new Map([['N',new NewRef(num)]]));});w._ap=num;}}
    else if(f.kind==='check'||f.kind==='radio'){const on=f.kind==='check'?(v?(f.widgets[0]||{}).on:null):(v||null);
      put(f.ref,d=>d.set('V',new Name(on||'Off')));for(const w of f.widgets)if(w.ref)put(w.ref,d=>d.set('AS',new Name(on&&w.on===on?on:'Off')));}}
  return over;}
/* ============ 比對兩個檔案（v27） ============
   文字：每頁的字照位置排好，切成「詞」（英文數字一組、中文一個字一組），兩份從頭到尾一起比（Myers 演算法），
   刪掉的標在舊版（紅）、新加的標在新版（綠）。
   畫面：兩頁一樣大時，把沒有字的地方逐格比像素，圖片、線條、色塊有變就框起來（橘）。字的顏色、字型改變不會標出。 */
const C={a:null,b:null,res:null,cur:-1,obs:null};
function cmpTokens(doc,pi,runs){const toks=[];const lines=textLines(runs).filter(l=>!l.vert);
  lines.sort((p,q)=>Math.abs(p.y-q.y)>Math.max(p.size,q.size)*.5?q.y-p.y:p.x-q.x);
  for(const l of lines){const G=lineGlyphs(l);let cur=null;const flush=()=>{if(cur){toks.push(cur);cur=null;}};
    let sp=true,lastEnd=-1e9;
    for(let gi=0;gi<G.length;gi++){const g=G[gi],ch=g.u;if(!ch||/^\s+$/.test(ch)){flush();sp=true;continue;}if(g.p-lastEnd>l.size*.22)sp=true;lastEnd=g.p+g.w;
      const word=/^[\p{L}\p{N}]$/u.test(ch)&&!/[\u2E80-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\u3040-\u30FF]/.test(ch),nx=G[gi+1],numGlue=/^[.,]$/.test(ch)&&cur&&/\d$/.test(cur.s)&&nx&&/^\d$/.test(nx.u)&&nx.p-(g.p+g.w)<l.size*.25;
      if((word||numGlue)&&cur&&cur.w&&!sp){cur.s+=ch;cur.p1=g.p+g.w;continue;}flush();cur={s:ch,w:word,sp,pi,l,p0:g.p,p1:g.p+Math.max(g.w,l.size*.3)};sp=false;if(!word)flush();}flush();}
  return toks;}
function myers(a,b,maxD){const N=a.length,M=b.length,tr=[];let prev=null;const lim=Math.min(maxD,N+M);
  for(let d=0;d<=lim;d++){const v=new Int32Array(2*d+1),get=k=>prev[k+d-1];
    for(let k=-d;k<=d;k+=2){let x=d===0?0:(k===-d||(k!==d&&get(k-1)<get(k+1)))?get(k+1):get(k-1)+1,y=x-k;while(x<N&&y<M&&a[x]===b[y]){x++;y++;}v[k+d]=x;
      if(x>=N&&y>=M){tr.push(v);let X=N,Y=M;const ops=[];
        for(let e=tr.length-1;e>0;e--){const pv=tr[e-1],g=k2=>pv[k2+e-1],kk=X-Y,down=kk===-e||(kk!==e&&g(kk-1)<g(kk+1)),pk=down?kk+1:kk-1,px=g(pk),py=px-pk,xs=down?px:px+1,ys=down?py+1:py;
          while(X>xs&&Y>ys){ops.push(['=',X-1,Y-1]);X--;Y--;}if(down)ops.push(['+',-1,Y-1]);else ops.push(['-',X-1,-1]);X=px;Y=py;}
        while(X>0&&Y>0){ops.push(['=',X-1,Y-1]);X--;Y--;}return ops.reverse();}}
    tr.push(v);prev=v;}return null;}
function diffTokens(A,B){const a=A.map(t=>t.s),b=B.map(t=>t.s);let s=0;while(s<a.length&&s<b.length&&a[s]===b[s])s++;let e=0;while(e<a.length-s&&e<b.length-s&&a[a.length-1-e]===b[b.length-1-e])e++;
  const mid=myers(a.slice(s,a.length-e),b.slice(s,b.length-e),4000);if(!mid)return null;const ops=[];for(let i=0;i<s;i++)ops.push(['=',i,i]);
  for(const o of mid)ops.push([o[0],o[1]<0?-1:o[1]+s,o[2]<0?-1:o[2]+s]);for(let i=e;i>0;i--)ops.push(['=',a.length-i,b.length-i]);return ops;}
const joinT=ts=>ts.reduce((s,t,i)=>s+(i&&(t.sp||(t.w&&ts[i-1].w))?' ':'')+t.s,'').trim();
function tokRects(ts){const out=[];for(const t of ts){const last=out[out.length-1];if(last&&last.l===t.l&&t.p0-last.p1<t.l.size*1.2){last.p1=Math.max(last.p1,t.p1);continue;}out.push({l:t.l,pi:t.pi,p0:t.p0,p1:t.p1});}
  return out.map(r=>{const l=r.l,cu=(r.p0+r.p1)/2,cv=l.size*.36;return{pi:r.pi,cx:l.x+l.cos*cu-l.sin*cv,cy:l.y+l.sin*cu+l.cos*cv,w:r.p1-r.p0,h:l.size*1.18,a:-Math.atan2(l.sin,l.cos)*180/Math.PI};});}
async function cmpDocs(da,db,prog){const K=.4,PA=[],PB=[],TA=[],TB=[];const n=Math.max(da.pages.length,db.pages.length);
  for(let i=0;i<n;i++){prog&&prog(i,n);for(const[d,P,T]of[[da,PA,TA],[db,PB,TB]]){const pg=d.pages[i];if(!pg){P.push(null);continue;}const r=await renderPage(pg,K,{});P.push(r);T.push(...cmpTokens(d,i,r.runs));}}
  let ops=diffTokens(TA,TB),coarse=false;
  if(!ops){coarse=true;ops=[];for(let i=0;i<n;i++){const a=TA.filter(t=>t.pi===i),b=TB.filter(t=>t.pi===i),o=diffTokens(a,b)||[...a.map(t=>['-',TA.indexOf(t),-1]),...b.map(t=>['+',-1,TB.indexOf(t)])];
      if(o)for(const x of o)ops.push([x[0],x[1]<0?-1:TA.indexOf(a[x[1]]),x[2]<0?-1:TB.indexOf(b[x[2]])]);}}
  const ch=[];let cur=null,lastA=0,lastB=0,tokB=null;
  for(const o of ops){if(o[0]==='='){if(cur){ch.push(cur);cur=null;}lastA=TA[o[1]].pi;lastB=TB[o[2]].pi;tokB=TB[o[2]];continue;}if(!cur)cur={del:[],ins:[],pa:lastA,pb:lastB,aB:tokB};if(o[0]==='-'){cur.del.push(TA[o[1]]);}else cur.ins.push(TB[o[2]]);}if(cur)ch.push(cur);
  const changes=ch.map(c=>{const pa=c.del.length?c.del[0].pi:c.pa,pb=c.ins.length?c.ins[0].pi:c.pb;return{kind:c.del.length&&c.ins.length?'mod':c.del.length?'del':'ins',del:joinT(c.del),ins:joinT(c.ins),pa,pb,ra:tokRects(c.del),rb:tokRects(c.ins),aB:c.aB&&c.aB.pi===pb?{x:c.aB.l.x,y:c.aB.l.y,size:c.aB.l.size}:null};}).filter(c=>(c.del+c.ins).trim());
  /* 畫面差異：只看沒有字的地方 */
  for(let i=0;i<n;i++){const ra=PA[i],rb=PB[i];if(!ra||!rb||Math.abs(ra.W-rb.W)>2||Math.abs(ra.H-rb.H)>2)continue;const W=Math.min(ra.W,rb.W),H=Math.min(ra.H,rb.H),cs=6,gw=Math.ceil(W/cs),gh=Math.ceil(H/cs);
    const ia=ra.canvas.getContext('2d').getImageData(0,0,W,H).data,ib=rb.canvas.getContext('2d').getImageData(0,0,W,H).data,txt=new Uint8Array(gw*gh),hit=new Uint8Array(gw*gh);
    for(const[r,T]of[[ra,TA],[rb,TB]])for(const t of T){if(t.pi!==i)continue;const l=t.l;const q=[[t.p0,-.35],[t.p1,-.35],[t.p0,1.1],[t.p1,1.1]].map(([u,v])=>mapp(r.base,l.x+l.cos*u-l.sin*v*l.size,l.y+l.sin*u+l.cos*v*l.size)),xs=q.map(p=>p[0]),ys=q.map(p=>p[1]);
      for(let gy=Math.max(0,Math.floor(Math.min(...ys)/cs)-1);gy<=Math.min(gh-1,Math.floor(Math.max(...ys)/cs)+1);gy++)for(let gx=Math.max(0,Math.floor(Math.min(...xs)/cs)-1);gx<=Math.min(gw-1,Math.floor(Math.max(...xs)/cs)+1);gx++)txt[gy*gw+gx]=1;}
    const cnt=new Uint16Array(gw*gh);for(let y=0;y<H;y++)for(let x=0;x<W;x++){const k=(y*W+x)*4;if(Math.abs(ia[k]-ib[k])+Math.abs(ia[k+1]-ib[k+1])+Math.abs(ia[k+2]-ib[k+2])>90)cnt[((y/cs)|0)*gw+((x/cs)|0)]++;}
    for(let g=0;g<gw*gh;g++)if(!txt[g]&&cnt[g]>=4)hit[g]=1;
    const seen=new Uint8Array(gw*gh),inv=minv(ra.base);for(let g=0;g<gw*gh;g++){if(!hit[g]||seen[g])continue;let x0=1e9,y0=1e9,x1=-1,y1=-1,n2=0;const st=[g];seen[g]=1;
      while(st.length){const c=st.pop(),cx=c%gw,cy=(c/gw)|0;n2++;x0=Math.min(x0,cx);x1=Math.max(x1,cx);y0=Math.min(y0,cy);y1=Math.max(y1,cy);for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const nx=cx+dx,ny=cy+dy;if(nx<0||ny<0||nx>=gw||ny>=gh)continue;const q=ny*gw+nx;if(hit[q]&&!seen[q]){seen[q]=1;st.push(q);}}}
      if(n2<2)continue;const p0=mapp(inv,x0*cs,y0*cs),p1=mapp(inv,(x1+1)*cs,(y1+1)*cs);changes.push({kind:'pic',pa:i,pb:i,del:'',ins:'',ra:[],rb:[],box:[Math.min(p0[0],p1[0]),Math.min(p0[1],p1[1]),Math.max(p0[0],p1[0]),Math.max(p0[1],p1[1])]});}}
  for(const r of[...PA,...PB])if(r){r.canvas.width=1;r.canvas.height=1;}
  changes.sort((p,q)=>(p.pb-q.pb)||(p.pa-q.pa));return{changes,coarse,na:da.pages.length,nb:db.pages.length,tokA:TA.length,tokB:TB.length};}
async function loadCmpFile(f){const buf=await f.arrayBuffer(),pk=f.name+'/'+f.size;let pw=PWS.get(pk),tries=0;for(;;){try{const d=await PDFDoc.load(buf,f.name,pw);if(pw)PWS.set(pk,pw);return d;}catch(e){if(!e.needPw||tries>=3)throw e;pw=await askPw(f.name,tries>0);if(pw==null)throw new Error('沒有輸入密碼');tries++;}}}
const loadedDocs=()=>[...new Set(A.items.filter(i=>i.src.type==='pdf').map(i=>i.src.page.doc))];
function cmpFill(){for(const[id,which]of[['#cmpA','a'],['#cmpB','b']]){const s=$(id);s.textContent='';const docs=loadedDocs(),cur=C[which];if(cur&&!docs.includes(cur))docs.push(cur);
    docs.forEach((d,i)=>{const o=el('option','',d.name+'（'+d.pages.length+' 頁）');o.value=String(i);o._d=d;s.append(o);});const o=el('option','','從電腦選一個 PDF…');o.value='pick';s.append(o);
    const want=cur||docs[which==='a'?0:1]||null;const idx=docs.indexOf(want);s.value=idx>=0?String(idx):'pick';if(idx>=0)C[which]=want;}}
function openCompare(){$('#cmpView').hidden=false;cmpFill();if(!C.res)$('#cmpBody').innerHTML='<p class="hint cmpEmpty">選好「舊版」和「新版」，按「開始比對」。<br>會找出改過的字（舊版標紅、新版標綠），也會框出圖片、線條有變的地方（橘色）。<br>字的顏色、字型改變不會標出來。</p>';}
function closeCompare(){$('#cmpView').hidden=true;if(C.obs)C.obs.disconnect();}
async function runCompare(){if(!C.a||!C.b)return toast('請先選好兩個 PDF');if(C.a===C.b)return toast('兩邊選到同一個檔案了');const bt=$('#cmpGo');bt.disabled=true;
  try{C.res=await cmpDocs(C.a,C.b,(i,n)=>{bt.textContent=`比對中 ${i+1}/${n} 頁…`;});C.cur=-1;cmpShow();}catch(e){console.warn(e);toast('比對失敗：'+e.message);}finally{bt.disabled=false;bt.textContent='開始比對';}}
function cmpLabel(c){const q=s=>'「'+(s.length>40?s.slice(0,40)+'…':s)+'」';return c.kind==='pic'?'圖片或圖形有變':c.kind==='mod'?q(c.del)+' 改成 '+q(c.ins):c.kind==='del'?'刪掉 '+q(c.del):'新增 '+q(c.ins);}
function cmpShow(){const R=C.res,body=$('#cmpBody'),list=$('#cmpList');body.textContent='';list.textContent='';if(C.obs)C.obs.disconnect();
  const txt=R.changes.filter(c=>c.kind!=='pic').length,pic=R.changes.length-txt;
  $('#cmpSum').textContent=R.changes.length?`找到 ${R.changes.length} 處不同（文字 ${txt}、圖片圖形 ${pic}）`:'兩個檔案的文字和圖片都一樣';
  const notes=[];if(R.na!==R.nb)notes.push(`頁數不同：舊版 ${R.na} 頁、新版 ${R.nb} 頁`);if(R.coarse)notes.push('改的地方太多，改成一頁一頁比');if(!R.tokA&&!R.tokB)notes.push('兩個檔案都沒有文字（可能是掃描的圖片），只比對了畫面');
  if(notes.length)list.append(el('p','hint',notes.join('；')));
  R.changes.forEach((c,i)=>{const b=el('button','cmpItem k-'+c.kind);b.append(el('b','','新版第 '+(c.pb+1)+' 頁'),el('span','',cmpLabel(c)));b.onclick=()=>cmpGo(i);list.append(b);});
  const n=Math.max(R.na,R.nb);C.obs=new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting&&!e.target._done){e.target._done=1;cmpDrawRow(e.target);}},{root:body,rootMargin:'600px'});
  for(let i=0;i<n;i++){const row=el('div','cmpRow');row.dataset.i=i;row.append(el('div','cmpPno','第 '+(i+1)+' 頁'));const a=el('div','cmpPg a'),b=el('div','cmpPg b');row.append(a,b);
    const ha=R.changes.some(c=>c.pa===i&&(c.ra.length||c.box)),hb=R.changes.some(c=>c.pb===i&&(c.rb.length||c.box));if(ha||hb)row.classList.add('chg');body.append(row);C.obs.observe(row);}}
async function cmpDrawRow(row){const i=+row.dataset.i,R=C.res,colW=Math.max(200,(row.clientWidth-30)/2),dpr=devicePixelRatio||1;
  for(const[side,doc,key,rk]of[['a',C.a,'pa','ra'],['b',C.b,'pb','rb']]){const box=row.querySelector('.cmpPg.'+side),pg=doc.pages[i];if(!pg){box.append(el('div','cmpNone',side==='a'?'舊版沒有這一頁':'新版沒有這一頁'));continue;}
    const b1=pageBase(pg,1,0),k=colW/b1.W,r=await renderPage(pg,k*dpr,{});const cv=r.canvas;cv.style.width=r.W/dpr+'px';cv.style.height=r.H/dpr+'px';const x=cv.getContext('2d');
    for(const c of R.changes){if(c[key]!==i)continue;const ci=R.changes.indexOf(c);
      for(const q of c[rk]){if(q.pi!==i)continue;const t=-q.a*Math.PI/180,co=Math.cos(t),si=Math.sin(t),pts=[[-q.w/2,-q.h/2],[q.w/2,-q.h/2],[q.w/2,q.h/2],[-q.w/2,q.h/2]].map(([u,v])=>mapp(r.base,q.cx+u*co-v*si,q.cy+u*si+v*co));
        x.save();x.globalAlpha=.35;x.fillStyle=side==='a'?'#ff3b30':'#20c05c';x.beginPath();pts.forEach((p,j)=>j?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1]));x.closePath();x.fill();x.globalAlpha=1;x.strokeStyle=side==='a'?'#d0021b':'#0a8f3c';x.lineWidth=1.5*dpr;if(side==='a'&&c.kind!=='ins'){x.beginPath();const m1=[(pts[0][0]+pts[3][0])/2,(pts[0][1]+pts[3][1])/2],m2=[(pts[1][0]+pts[2][0])/2,(pts[1][1]+pts[2][1])/2];x.moveTo(m1[0],m1[1]);x.lineTo(m2[0],m2[1]);x.stroke();}x.restore();}
      if(c.box){const p0=mapp(r.base,c.box[0],c.box[1]),p1=mapp(r.base,c.box[2],c.box[3]);x.save();x.strokeStyle='#ff9500';x.lineWidth=3*dpr;x.setLineDash([8*dpr,5*dpr]);x.strokeRect(Math.min(p0[0],p1[0])-3,Math.min(p0[1],p1[1])-3,Math.abs(p1[0]-p0[0])+6,Math.abs(p1[1]-p0[1])+6);x.restore();}}
    box.append(cv);}}
function cmpGo(i){const R=C.res;if(!R||!R.changes.length)return;C.cur=(i+R.changes.length)%R.changes.length;const c=R.changes[C.cur];
  document.querySelectorAll('.cmpItem').forEach((b,j)=>b.classList.toggle('on',j===C.cur));const it=document.querySelectorAll('.cmpItem')[C.cur];if(it)it.scrollIntoView({block:'nearest'});
  const row=document.querySelector(`.cmpRow[data-i="${c.pb}"]`);if(row)row.scrollIntoView({block:'start',behavior:'smooth'});}
/* 匯出：新版加上標記（新加的字用螢光筆、刪掉的字用便利貼寫出來），對方用 Acrobat 也看得到 */
async function cmpExport(){const R=C.res;if(!R)return toast('請先比對');const items=C.b.pages.map((pg,i)=>({id:-1-i,src:{type:'pdf',page:pg,name:C.b.name,idx:i},rot:0,marks:[]}));
  for(const c of R.changes){const it=items[c.pb];if(!it)continue;
    if(c.rb.length)it.marks.push({k:'hl',type:'hl',color:'#7ee787',rs:c.rb.filter(q=>q.pi===c.pb).map(q=>({cx:q.cx,cy:q.cy,w:q.w,h:q.h,a:q.a})),text:c.kind==='mod'?'原本是：'+c.del:'新增：'+c.ins});
    if(c.kind==='del'||c.box){let cx,cy;if(c.box){cx=c.box[2]+4;cy=c.box[3];}else{const b=pageBase(C.b.pages[c.pb],1,0),q=c.aB;cx=q?Math.max(12,q.x-14):24;cy=q?q.y-q.size*.6:(b.H-30);}
      it.marks.push({k:'note',cx,cy,w:18,h:18,color:c.box?'#ffb347':'#ff8a80',text:c.box?'這裡的圖片或圖形跟舊版不一樣':'這裡刪掉了：'+c.del});}}
  const blob=await buildPDF(items,{...A,cmp:null,wm:{...A.wm,text:'',img:''},pn:{...A.pn,on:false},noForm:false});download(blob,(C.b.name||'新版').replace(/\.pdf$/i,'')+'-比對標記-'+stamp()+'.pdf');toast('已匯出：新版加上標記（綠色＝新加或改過的字，便利貼＝刪掉的字和圖片變動）');}
/* ============ 狀態 ============ */
const A={items:[],sel:new Set(),wm:{text:'',size:60,angle:30,opacity:.18,color:'#888888',tile:false},pn:{on:false,fmt:'nt',pos:'c',size:10,skip:0,vpos:'b'},bm:true,img:'a4m',noWelcome:false,fills:new Map()};
let uid=1,hist=[],hi=-1,prevURL='',prevT=0;
const snap=()=>({items:A.items.map(i=>({...i})),wm:{...A.wm},pn:{...A.pn},img:A.img,fills:new Map([...A.fills].map(([d,o])=>[d,{...o}]))});
function commit(){hist=hist.slice(0,hi+1);hist.push(snap());if(hist.length>60)hist.shift();hi=hist.length-1;refresh();}
function restore(i){const h=hist[i];if(!h)return;hi=i;A.items=h.items.map(x=>({...x}));A.wm={...h.wm};A.pn={...h.pn};A.img=h.img;if(h.fills)A.fills=new Map([...h.fills].map(([d,o])=>[d,{...o}]));A.sel.clear();refresh();syncForm();}
const undo=()=>{if(hi>0)restore(hi-1);},redo=()=>{if(hi<hist.length-1)restore(hi+1);};
function viewSize(it){let w,h,r;if(it.src.type==='pdf'){const b=it.src.page.doc.box(it.src.page),bx=b.cb||b.mb;w=bx[2]-bx[0];h=bx[3]-bx[1];r=(b.rot+it.rot)%360;}else{w=it.src.w;h=it.src.h;r=it.rot%360;}return r%180?{w:h,h:w}:{w,h};}

/* ============ 匯入 ============ */
async function toJpeg(file){let bm;try{bm=await createImageBitmap(file,{imageOrientation:'from-image'});}catch(e){bm=await createImageBitmap(file);}
  const k=Math.min(1,3200/Math.max(bm.width,bm.height)),c=document.createElement('canvas');c.width=Math.round(bm.width*k);c.height=Math.round(bm.height*k);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(bm,0,0,c.width,c.height);
  const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.9)),t=document.createElement('canvas'),s=Math.min(1,220/Math.max(c.width,c.height));t.width=c.width*s;t.height=c.height*s;t.getContext('2d').drawImage(c,0,0,t.width,t.height);
  return{type:'img',jpeg:new Uint8Array(await blob.arrayBuffer()),w:c.width,h:c.height,name:file.name,thumb:t.toDataURL('image/jpeg',.7)};}
/* 開啟密碼只放在這個分頁的記憶體，不寫進任何地方 */
const PWS=new Map();
function askPw(name,wrong){return new Promise(res=>{const d=document.createElement('dialog');d.innerHTML='<h3>這個 PDF 有開啟密碼</h3><p class="hint"></p><input type="password" style="width:100%;margin:8px 0" autocomplete="off"><div class="foot" style="display:flex;gap:8px;justify-content:flex-end"><button>取消</button><button class="pri">打開</button></div>';
  d.querySelector('p').textContent=(wrong?'密碼不對，請再試一次。':'')+name;const inp=d.querySelector('input'),[no,ok]=d.querySelectorAll('button');let done=false;const fin=v=>{if(done)return;done=true;d.close();d.remove();res(v);};
  ok.onclick=()=>fin(inp.value);no.onclick=()=>fin(null);inp.onkeydown=e=>{if(e.key==='Enter')fin(inp.value);};d.addEventListener('close',()=>fin(null));document.body.append(d);d.showModal();inp.focus();});}
async function addFiles(files,o){let pages=0;const bad=[];const n0=A.items.length;o=o||{};
  for(const f of files){const fi=(A.files=A.files||[]).push(f)-1;try{
      if(f.type==='application/pdf'||/\.pdf$/i.test(f.name)){const buf=await f.arrayBuffer(),pk=f.name+'/'+f.size;let doc=null,pw=PWS.get(pk),tries=0;
        for(;;){try{doc=await PDFDoc.load(buf,f.name,pw);break;}catch(e){if(!e.needPw||tries>=3)throw e;pw=await askPw(f.name,tries>0);if(pw==null)throw new Error('沒有輸入密碼，所以沒有加入');tries++;}}
        if(pw)PWS.set(pk,pw);if(doc.wasEncrypted)setTimeout(()=>toast(f.name+' 原本有密碼保護，已解開加入；匯出的新檔不會再有密碼'),3400);doc.pages.forEach((pg,i)=>{A.items.push({id:uid++,src:{type:'pdf',page:pg,name:f.name,idx:i},rot:0,fi,pi:i});pages++;});
        {const F=formOf(doc),n=F?F.fields.filter(x=>x.kind!=='push').length:0;if(n)setTimeout(()=>toast(`${f.name} 有 ${n} 個可以填的欄位：打開頁面按 F（填表單）就能直接填`+(F.xfa?'（這是動態表單，只能填固定版的欄位）':'')),1800);}}
      else if(f.type.startsWith('image/')||/\.(jpe?g|png|webp|gif|bmp)$/i.test(f.name)){A.items.push({id:uid++,src:await toJpeg(f),rot:0,fi,pi:0});pages++;}
      else if(/\.docx$/i.test(f.name)){const r=await docxPages(f,A.assets),c=mkCanvas(2,2),x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,2,2);const th=c.toDataURL();
        r.pages.forEach((pg,i)=>{A.items.push({id:uid++,src:{type:'img',blank:true,w:pg.w,h:pg.h,name:f.name,thumb:th},rot:0,fi,pi:i,marks:pg.marks});pages++;});
        setTimeout(()=>toast(`${f.name} 轉成 ${r.pages.length} 頁。字型用電腦裡相近的字，換行可能跟 Word 有一點不同；點兩下頁面可以改字`+(r.notes.length?'。注意：'+r.notes.join('；'):''),),1200);A.lastDocxNotes=r.notes;}
      else if(/\.xlsx$/i.test(f.name)){const r=await xlsxPages(f,A.assets),c=mkCanvas(2,2),x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,2,2);const th=c.toDataURL();
        r.pages.forEach((pg,i)=>{A.items.push({id:uid++,src:{type:'img',blank:true,w:pg.w,h:pg.h,name:f.name,thumb:th},rot:0,fi,pi:i,marks:pg.marks});pages++;});
        setTimeout(()=>toast(`${f.name} 轉成 ${r.pages.length} 頁（每個工作表照列印的樣子排，太寬會縮小）`+(r.notes.length?'。注意：'+r.notes.join('；'):'')),1200);A.lastDocxNotes=r.notes;}
      else if(/\.pptx$/i.test(f.name)){const r=await pptxPages(f,A.assets),c=mkCanvas(2,2),x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,2,2);const th=c.toDataURL();
        r.pages.forEach((pg,i)=>{A.items.push({id:uid++,src:{type:'img',blank:true,w:pg.w,h:pg.h,name:f.name,thumb:th},rot:0,fi,pi:i,marks:pg.marks});pages++;});
        setTimeout(()=>toast(`${f.name} 轉成 ${r.pages.length} 頁（一張投影片一頁）。字型用電腦裡相近的字`+(r.notes.length?'。注意：'+r.notes.join('；'):'')),1200);A.lastDocxNotes=r.notes;}
      else if(/\.(doc|xls|ppt|odt)$/i.test(f.name))bad.push(f.name+(/\.doc$/i.test(f.name)?'（舊版 .doc 請先在 Word「另存新檔」成 .docx）':/\.xls$/i.test(f.name)?'（舊版 .xls 請先在 Excel「另存新檔」成 .xlsx）':/\.ppt$/i.test(f.name)?'（舊版 .ppt 請先在 PowerPoint「另存新檔」成 .pptx）':'（這種檔案還不能轉，請先在 Office 裡「匯出 PDF」）'));
      else bad.push(f.name+'（不支援這種檔案）');
    }catch(e){bad.push(f.name+'：'+e.message);}}
  if(pages&&(o.at!=null||o.replace)){const add=A.items.splice(n0);if(o.replace&&o.replace.length){const ids=new Set(o.replace);let at=A.items.findIndex(it=>ids.has(it.id));A.items=A.items.filter(it=>!ids.has(it.id));if(at<0)at=A.items.length;A.items.splice(at,0,...add);A.sel=new Set(add.map(it=>it.id));}
    else{const at=Math.max(0,Math.min(A.items.length,o.at|0));A.items.splice(at,0,...add);A.sel=new Set(add.map(it=>it.id));}}
  if(pages){A.noWelcome=true;commit();toast(`已加入 ${pages} 頁`+(bad.length?`；${bad.length} 個檔案沒成功`:''));}
  if(bad.length&&!pages)toast('沒有成功：'+bad[0]);else if(bad.length)setTimeout(()=>toast('沒成功的檔案：'+bad.join('、')),3200);}

/* ============ 指令系統：畫面按鈕、AI、外部程式共用 ============ */
const CMDS={};
function reg(id,label,params,run){CMDS[id]={id,label,params,run};}
function pagesOf(v){const n=A.items.length;if(v==null||v==='all')return A.items.map((_,i)=>i);if(v==='selected')return A.items.map((it,i)=>A.sel.has(it.id)?i:-1).filter(i=>i>=0);
  if(v==='odd'||v==='even')return A.items.map((_,i)=>i).filter(i=>(i%2===0)===(v==='odd'));
  const out=new Set();(Array.isArray(v)?v:String(v).split(/[,，、\s]+/)).forEach(part=>{const m=String(part).match(/^(\d+)\s*[-~–]\s*(\d+)$/);if(m){for(let a=+m[1];a<=+m[2];a++)if(a>=1&&a<=n)out.add(a-1);}else{const a=parseInt(part);if(a>=1&&a<=n)out.add(a-1);}});
  if(!out.size)throw new Error('頁碼不在範圍內（目前共 '+n+' 頁）');return[...out].sort((a,b)=>a-b);}
reg('pages.rotate','旋轉頁面','pages（例如 "1-3,5"、"all"、"odd"、"even"）, deg（90、180、270，順時針）',a=>{const d=((Math.round((+a.deg||90)/90)*90)%360+360)%360;pagesOf(a.pages).forEach(i=>{A.items[i].rot=(A.items[i].rot+d)%360;});});
reg('pages.delete','刪除頁面','pages',a=>{const s=new Set(pagesOf(a.pages));if(s.size>=A.items.length)throw new Error('不能把所有頁面都刪掉');A.items=A.items.filter((_,i)=>!s.has(i));A.sel.clear();});
reg('pages.keep','只保留指定的頁面，其他刪掉','pages',a=>{const s=pagesOf(a.pages);A.items=s.map(i=>A.items[i]);A.sel.clear();});
reg('pages.move','把一頁移到另一個位置','from（頁碼）, to（頁碼）',a=>{const f=clamp((+a.from|0)-1,0,A.items.length-1),t=clamp((+a.to|0)-1,0,A.items.length-1),it=A.items.splice(f,1)[0];A.items.splice(t,0,it);});
reg('pages.reverse','把頁面順序整個反過來','無',()=>{A.items.reverse();});
reg('pages.duplicate','複製頁面','pages',a=>{const s=pagesOf(a.pages);for(let k=s.length-1;k>=0;k--){const it=A.items[s[k]];A.items.splice(s[k]+1,0,{...it,id:uid++});}});
reg('watermark.set','設定浮水印（每一頁都會有）','text（文字，可換行）, size（寬度佔頁面百分比 10-100）, angle（角度）, opacity（0.05-1）, color（#RRGGBB）, tile（true 表示鋪滿）',a=>{if(a.text!=null)A.wm.text=String(a.text).slice(0,60);if(a.size!=null)A.wm.size=clamp(+a.size||60,10,100);if(a.angle!=null)A.wm.angle=clamp(+a.angle||0,-180,180);if(a.opacity!=null)A.wm.opacity=clamp(+a.opacity||.18,.03,1);if(/^#[0-9a-fA-F]{6}$/.test(a.color||''))A.wm.color=a.color;if(a.tile!=null)A.wm.tile=!!a.tile;});
reg('watermark.clear','拿掉浮水印（文字和 Logo）','無',()=>{A.wm.text='';A.wm.img='';if(window.pdfWmImg)pdfWmImg.sync();});
reg('pagenumber.set','設定頁碼','on（true、false）, format（"n"＝1、"nt"＝1 / 5、"p"＝- 1 -）, position（"l" 左、"c" 中、"r" 右）, size（字級 6-36）, skip（前幾頁不編號，例如封面 1）, start（第一個號碼，預設 1）, vpos（"b" 頁尾、"t" 頁首）',a=>{A.pn.on=a.on!==false;if(a.skip!=null)A.pn.skip=clamp(Math.round(+a.skip)||0,0,50);if(a.start!=null)A.pn.start=Math.max(0,Math.round(+a.start)||1);if(['b','t'].includes(a.vpos))A.pn.vpos=a.vpos;if(['n','nt','p'].includes(a.format))A.pn.fmt=a.format;if(['l','c','r'].includes(a.position))A.pn.pos=a.position;if(a.size!=null)A.pn.size=clamp(+a.size||10,6,36);});
function runCmd(id,args){const c=CMDS[id];if(!c)throw new Error('沒有這個指令：'+id);return c.run(args&&typeof args==='object'?args:{});}
async function runBatch(list){let ok=0;const fail=[];for(const it of(Array.isArray(list)?list:[]).slice(0,40)){try{await runCmd(it.cmd,it.args);ok++;}catch(e){fail.push((it&&it.cmd)+'：'+e.message);}}if(ok){commit();syncForm();}return{ok,fail};}
function act(id,args){try{const r=runCmd(id,args);const done=v=>{const nc=v==='nocommit'||(v&&v.nocommit);if(!nc)commit();syncForm();if(E.on)drawEditor();return v&&v.nocommit?v.result:v==='nocommit'?undefined:v;};if(r&&r.then)return r.then(done,e=>toast(e.message));return done(r);}catch(e){toast(e.message);}}
function summary(){const groups=[];A.items.forEach((it,i)=>{const nm=it.src.type==='pdf'?it.src.name:it.src.name+'（圖片）',g=groups[groups.length-1];if(g&&g.file===nm)g.to=i+1;else groups.push({file:nm,from:i+1,to:i+1});});
  return{totalPages:A.items.length,files:groups,rotated:A.items.map((it,i)=>it.rot?{page:i+1,deg:it.rot}:null).filter(Boolean),selected:A.items.map((it,i)=>A.sel.has(it.id)?i+1:0).filter(Boolean),watermark:A.wm.text||null,pageNumber:A.pn.on,marks:A.items.map((it,i)=>it.marks&&it.marks.length?{page:i+1,items:it.marks.map((m,k)=>({index:k+1,type:{edit:'改過的字',text:'新加的字',img:'簽名或印章',ink:'手寫簽名',box:'遮蓋'}[m.k],text:m.text}))}:null).filter(Boolean),savedSignatures:libGet().filter(x=>x.kind==='sig').length,savedStamps:libGet().filter(x=>x.kind==='stamp').length};}
async function aiCommand(text){const cat=Object.values(CMDS).map(c=>`${c.id}：${c.label}。參數：${c.params}`).join('\n');
  const out=await callLLM('你在操作一個 PDF 整理工具。依使用者的要求，輸出要執行的指令清單，只輸出 JSON 陣列，不要其他文字，格式：[{"cmd":"指令id","args":{...}}]。只能用下面列出的指令。頁碼從 1 開始，是「目前的順序」。注意：刪除或移動之後頁碼會改變，所以要刪多頁時請用一個 pages.delete 一次列出全部頁碼，不要分成多個指令。可以改內文（text.replace 會用原本的字型放在原本的位置）、加字、放簽名或印章、轉成圖片。做不到的事（例如壓縮、轉成 Word、辨識掃描圖裡的文字）就不要輸出指令。座標 x、y 以頁面左上角為 0，單位 pt。\n可用指令：\n'+cat,'目前文件：\n'+JSON.stringify(summary())+'\n\n使用者要求：'+text,2000);
  const a=out.indexOf('['),b=out.lastIndexOf(']');if(a<0||b<=a)throw new Error('AI 沒有給出可以執行的動作');let list;try{list=JSON.parse(out.slice(a,b+1));}catch(e){throw new Error('AI 回傳的格式有誤，請再試一次');}
  const r=await runBatch(list);if(!r.ok&&!r.fail.length)throw new Error('這件事目前做不到（這個工具不能壓縮、轉成 Word 或辨識掃描圖裡的字）');toast(`AI 完成 ${r.ok} 個動作`+(r.fail.length?`，${r.fail.length} 個沒成功（${r.fail[0]}）`:'')+'。不滿意按復原');}

/* ============ 頁面編輯：改字、加字、簽名、蓋章、白色遮蓋 ============ */
A.assets=new Map();
const E={on:false,i:0,zoom:1,mode:'edit',scale:1,cssBase:null,res:null,lines:[],pg:null,base:null,tok:0,sel:-1,pop:null};
const totalRot=it=>it.src.type==='pdf'?((it.src.page.doc.box(it.src.page).rot+it.rot)%360):it.rot%360;
async function itemPage(it){if(it.src.type==='pdf')return it.src.page;if(it._vp&&it._vp.key===A.img&&it._vp.src===it.src)return it._vp.pg;
  const blob=await buildPDF([{...it,rot:0,marks:[]}],Object.assign({},A,{wm:{...A.wm,text:'',img:''},pn:{...A.pn,on:false}})),d=await PDFDoc.load(await blob.arrayBuffer(),'img');it._vp={key:A.img,src:it.src,pg:d.pages[0]};return d.pages[0];}
const imgCache=new Map();function assetImg(id){const a=A.assets.get(id);if(!a)return null;let im=imgCache.get(a.url);if(!im){im=new Image();im.src=a.url;imgCache.set(a.url,im);}return im;}
/* 在畫布上畫簽名／印章／遮蓋（縮圖和轉圖片用） */
function drawMarkCanvas(ctx,base,m){if(m.k==='edit'||m.k==='text'||m.k==='ocr')return;
  if(m.k==='hl'){for(const r of m.rs||[]){const M=mmul(markM(r),base);ctx.save();ctx.setTransform(M[0],M[1],M[2],M[3],M[4],M[5]);ctx.fillStyle=ctx.strokeStyle=m.color;
      if(m.type==='hl'){ctx.globalCompositeOperation='multiply';ctx.fillRect(-r.w/2,-r.h/2,r.w,r.h);}else{ctx.lineWidth=Math.max(.6,r.h/14);const y=m.type==='ul'?-r.h/2+r.h*.12:-r.h/2+r.h*.45;ctx.beginPath();ctx.moveTo(-r.w/2,y);ctx.lineTo(r.w/2,y);ctx.stroke();}ctx.restore();}return;}
  if(m.k==='note'){const M=mmul(markM(m),base);ctx.save();ctx.setTransform(M[0]/18*m.w,M[1]/18*m.w,M[2]/18*m.h,M[3]/18*m.h,M[4],M[5]);ctx.translate(-9,-9);ctx.fillStyle=m.color||'#ffd43b';ctx.strokeStyle='#40381a';ctx.lineWidth=.8;const np=new Path2D(NOTE_PATH);ctx.fill(np);ctx.stroke(np);ctx.restore();return;}const M=mmul(markM(m),base);ctx.save();ctx.setTransform(M[0],M[1],M[2],M[3],M[4],M[5]);
  if(m.k==='box'){ctx.fillStyle=m.color||'#fff';ctx.fillRect(-m.w/2,-m.h/2,m.w,m.h);}
  else if(m.k==='fld'){ctx.strokeStyle='#999';ctx.lineWidth=.75;ctx.strokeRect(-m.w/2,-m.h/2,m.w,m.h);}
  else if(m.k==='img'){const im=assetImg(m.asset);if(im&&im.complete&&im.naturalWidth){if(m.blend==='multiply')ctx.globalCompositeOperation='multiply';if(m.op!=null)ctx.globalAlpha*=m.op;ctx.scale(1,-1);ctx.drawImage(im,-m.w/2,-m.h/2,m.w,m.h);}}
  else if(m.k==='ink'){ctx.strokeStyle=m.color||'#000';ctx.lineWidth=m.lw||1.6;ctx.lineCap='round';ctx.lineJoin='round';for(const st of m.strokes||[]){ctx.beginPath();for(let i=0;i<st.length;i+=2){const x=st[i]*m.w-m.w/2,y=m.h/2-st[i+1]*m.h;i?ctx.lineTo(x,y):ctx.moveTo(x,y);}if(st.length===2)ctx.lineTo(st[0]*m.w-m.w/2+.3,m.h/2-st[1]*m.h);ctx.stroke();}}
  ctx.restore();}
async function drawTextMarks(R,ctx,base,it,pg,kinds){for(const m of it.marks||[]){if(!kinds.includes(m.k))continue;await drawTextMark(R,ctx,m,await markFonts(m,pg&&pg.doc),base);}}
function imgxOf(it){const ms=(it.marks||[]).filter(m=>m.k==='imgx');if(!ms.length)return null;const M=new Map();for(const m of ms)M.set(m.oi,m.del?'del':m.T);return M;}
const editSkip=it=>{const s=new Set();for(const m of it.marks||[])if(m.k==='edit'&&m.top)m.ids.forEach(o=>s.add(o.id));return s;};
async function renderItem(it,scale,full){const pg=await itemPage(it);return renderPage(pg,scale,{rot:it.rot,skip:editSkip(it),imgx:imgxOf(it),after:async(R,ctx)=>{await drawTextMarks(R,ctx,R.base,it,pg,['edit']);/* 照順序畫，跟匯出一樣（以前字先畫，會被後面的圖蓋住） */if(full)for(const m of it.marks||[])if(m.k==='text')await drawTextMark(R,ctx,m,[],R.base);else drawMarkCanvas(ctx,R.base,m);}});}
/* ---------- 縮圖 ---------- */
const TH=new WeakMap();let thQ=[],thRun=false;
function thumbKey(it){return it.rot+'|'+(it.marks?it.marks.length+':'+(TH.get(it.marks)||(TH.set(it.marks,Math.random()),TH.get(it.marks))):'0');}
function queueThumb(it,paper){thQ.push([it,paper]);if(!thRun){thRun=true;setTimeout(runThumbs,30);}}
async function runThumbs(){thRun=true;while(thQ.length){const[it,paper]=thQ.shift();if(!paper.isConnected)continue;const src=it.src.type==='pdf'?it.src.page:it.src,c=src._th||(src._th=new Map()),k=thumbKey(it);let url=c.get(k);
    if(!url){try{const pg=await itemPage(it),pb=pageBase(pg,1,it.rot),s=Math.min(240/pb.W,300/pb.H);await Promise.all([...(it.marks||[])].filter(m=>m.k==='img').map(m=>{const im=assetImg(m.asset);return im&&!im.complete?new Promise(r=>{im.onload=im.onerror=r;}):0;}));
        const r=await renderItem(it,s,true);url=r.canvas.toDataURL('image/jpeg',.8);c.set(k,url);}catch(e){url='';}}
    if(url&&paper.isConnected){const keep=[...paper.querySelectorAll('.cropOv')];paper.textContent='';const im=el('img');im.src=url;im.draggable=false;paper.append(im,...keep);}}thRun=false;}
/* ---------- 編輯畫面 ---------- */
function openEditor(i){if(!A.items.length)return toast('請先加入 PDF 或圖片');E.i=clamp(i|0,0,A.items.length-1);E.on=true;E.sel=-1;closePop();$('#editor').hidden=false;$('#gridWrap').hidden=true;$('#bar2').hidden=true;setMode(E.mode);drawEditor(true);}
function closeEditor(){E.on=false;closePop();$('#editor').hidden=true;$('#gridWrap').hidden=false;$('#bar2').hidden=false;refresh();}
function setMode(m){E.mode=m;document.querySelectorAll('#edTools [data-mode]').forEach(b=>b.classList.toggle('on',b.dataset.mode===m));$('#edPage').dataset.mode=m;
  const H={move:'拖曳放上去的簽名、印章、文字；拉右下角改大小；按 Delete 刪除。',edit:'把滑鼠移到原本的字上，點一下就能直接改。新字會放在原來的位置、用原來的字型。',text:'在頁面上點一下，就在那裡加一行字。',box:'在頁面上拖一個框，蓋掉不要的地方（例如舊的字、塗改）。只是蓋住，底下的字還在檔案裡；要讓別人看不到請用「塗黑」。',redact:'拖一個框把要保密的地方塗黑。匯出時框裡的字會真的從檔案刪掉（不只是蓋住），別人複製、搜尋都找不到。',hl:'從字的開頭拖到結尾，就會畫上記號。可以跨好幾行。',note:'在頁面上點一下貼一張便利貼，寫留言給對方。',form:'直接在框框裡打字、勾選、選選項。匯出後別人用 Acrobat、Chrome 打開都看得到，也還能再改；要固定成不能改，匯出時勾「表單填完固定」。'};$('#edHint').textContent=H[m]||'';$('#edRedFind').hidden=m!=='redact';$('#edHlOpts').hidden=m!=='hl';hideHl();renderFormDom();}
async function drawEditor(full){const it=A.items[E.i];if(!it)return closeEditor();const tok=++E.tok,pg=await itemPage(it),dpr=devicePixelRatio||1,pb1=pageBase(pg,1,it.rot),wrapW=Math.max(200,$('#edScroll').clientWidth-48),wrapH=Math.max(200,$('#edScroll').clientHeight-48);
  const fit=Math.min(wrapW/pb1.W,E.zoomFitH?wrapH/pb1.H:9),s=clamp(fit*E.zoom,.15,8);$('#edPno').textContent=`第 ${E.i+1} / ${A.items.length} 頁`;$('#edZoom').textContent=Math.round(s*100/ (96/72))+'%';
  const sig=it.rot+'|'+JSON.stringify((it.marks||[]).filter(m=>m.k==='edit'||m.k==='imgx').map(m=>m.k==='imgx'?[m.oi,m.del,m.T]:[m.key,m.text,m.align,m.color]));
  if(full||!E.base||E.scale!==s||E.pg!==pg||E.sig!==sig){E.sig=sig;$('#edBusy').hidden=false;const r=await renderPage(pg,s*dpr,{rot:it.rot,skip:editSkip(it),imgx:imgxOf(it),after:async(R,ctx)=>{await drawTextMarks(R,ctx,R.base,it,pg,['edit']);}});$('#edBusy').hidden=true;if(tok!==E.tok)return;
    E.base=r.canvas;E.res=r;E.scale=s;E.pg=pg;E.cssBase=pageBase(pg,s,it.rot).base;E.rot=r.rot;E.lines=it.src.type==='pdf'?textLines(r.runs):[];E.notes=r.notes;}
  const cv=$('#edCv'),r=E.res;if(cv.width!==r.W||cv.height!==r.H){cv.width=r.W;cv.height=r.H;}cv.style.width=r.W/dpr+'px';cv.style.height=r.H/dpr+'px';$('#edPage').style.width=r.W/dpr+'px';$('#edPage').style.height=r.H/dpr+'px';
  await compose();renderMarksDom();renderFormDom(true);
  const notes=[...(E.notes||[])];if(it.src.type==='pdf'&&!E.lines.length)notes.unshift('這頁沒有可以改的文字（可能是掃描的圖片）。可以用「白色遮蓋」蓋掉，再用「加文字」寫上新的');$('#edNote').textContent=notes.join('；');$('#edNote').hidden=!notes.length;}
async function compose(){const it=A.items[E.i],cv=$('#edCv'),x=cv.getContext('2d');if(!E.base)return;x.setTransform(1,0,0,1,0,0);x.drawImage(E.base,0,0);const dpr=devicePixelRatio||1,b=E.res.base;await drawTextMarks(null,x,b,it,E.pg,['text']);}
/* 頁面座標 ↔ 畫面座標 */
const toView=(x,y)=>mapp(E.cssBase,x,y);
function toPage(ev){const r=$('#edPage').getBoundingClientRect();return mapp(minv(E.cssBase),ev.clientX-r.left,ev.clientY-r.top);}
function setMarks(list,keepSel){const it=A.items[E.i];it.marks=list;if(!keepSel)E.sel=Math.min(E.sel,list.length-1);}
function updMark(idx,patch){const it=A.items[E.i],list=(it.marks||[]).slice();list[idx]=Object.assign({},list[idx],patch);it.marks=list;}
/* 簽名、印章、遮蓋、新文字：可以拖曳的框 */
function textBox(m){const lay=layoutText(m.text||' ',[],m.size,{serif:m.font==='serif',bold:m.bold});return{w:Math.max(lay.width,m.size),h:m.size*1.25};}
function renderMarksDom(){const ov=$('#edOv'),it=A.items[E.i];ov.textContent='';if(!it||!E.cssBase)return;const s=E.scale,vr=E.rot||0;
  (it.marks||[]).forEach((m,idx)=>{if(m.k==='edit'||m.k==='ocr')return;
    if(m.k==='hl'){(m.rs||[]).forEach((r,j)=>{const d=el('div','mk mk-hl t-'+m.type+(idx===E.sel?' sel':''));d.dataset.i=idx;const v=toView(r.cx,r.cy);d.style.cssText=`left:${v[0]}px;top:${v[1]}px;width:${r.w*s}px;height:${r.h*s}px;transform:translate(-50%,-50%) rotate(${((r.a||0)+vr)%360}deg);--hc:${m.color}`;d.title=m.text||'';
        if(idx===E.sel&&j===0){const del=el('button','mkdel','✕');del.title='刪除（Delete）';del.onpointerdown=e=>{e.stopPropagation();e.preventDefault();removeMark(idx);};d.append(del);}ov.append(d);});return;}
    const d=el('div','mk mk-'+m.k+(idx===E.sel?' sel':''));d.dataset.i=idx;let w,h,cx,cy,ang;
    if(m.k==='text'){const tb=textBox(m),t=-(m.a||0)*Math.PI/180,c=Math.cos(t),sn=Math.sin(t),mx=tb.w/2,my=m.size*.32;cx=m.x+c*mx-sn*my;cy=m.y+sn*mx+c*my;w=tb.w;h=tb.h;}else{w=m.w;h=m.h;cx=m.cx;cy=m.cy;}
    ang=((m.a||0)+vr)%360;const v=toView(cx,cy);d.style.cssText=`left:${v[0]}px;top:${v[1]}px;width:${w*s}px;height:${h*s}px;transform:translate(-50%,-50%) rotate(${ang}deg)`;
    if(m.k==='img'){const im=assetImg(m.asset);if(im){const c=im.cloneNode();c.draggable=false;if(m.blend==='multiply')c.style.mixBlendMode='multiply';if(m.op!=null)c.style.opacity=m.op;d.append(c);}}
    else if(m.k==='ink'){const c=mkCanvas(Math.max(2,w*s*2),Math.max(2,h*s*2)),x=c.getContext('2d');x.scale(c.width/m.w,c.height/m.h);x.strokeStyle=m.color;x.lineWidth=m.lw||1.6;x.lineCap='round';x.lineJoin='round';for(const st of m.strokes||[]){x.beginPath();for(let i=0;i<st.length;i+=2){i?x.lineTo(st[i]*m.w,st[i+1]*m.h):x.moveTo(st[i]*m.w,st[i+1]*m.h);}x.stroke();}d.append(c);}
    else if(m.k==='note'){d.innerHTML=`<svg viewBox="0 0 18 18"><path d="${NOTE_PATH}" transform="translate(0 18) scale(1 -1)" fill="${m.color||'#ffd43b'}" stroke="#40381a" stroke-width=".8"/><path d="M4.5 4h9M4.5 7h9M4.5 10h6" stroke="#665a33"/></svg>`;d.title=m.text||'（空白便利貼，點一下寫字）';}
    else if(m.k==='fld'){d.classList.add('fld');d.style.cssText+=';border:1.5px dashed #3b82f6;background:#3b82f622;color:#1d4ed8;font:600 11px sans-serif;display:flex;align-items:center;padding-left:4px;overflow:hidden;white-space:nowrap;box-sizing:border-box';d.textContent=(m.ft==='check'?'☐ ':m.ft==='multi'?'¶ ':m.ft==='radio'?'◉ ':m.ft==='combo'?'▾ ':'')+m.name+(m.ft==='radio'?'：'+(m.val||''):'');d.title='表單欄位「'+m.name+'」：點兩下改名字，拖曳移動'+(m.ft==='check'?'':'、拉右下角改大小');}
    else if(m.k==='lnk'){d.style.cssText+=';border:1.5px dashed #0ea5e9;background:#0ea5e914;color:#0369a1;font:600 10px sans-serif;overflow:hidden;white-space:nowrap;box-sizing:border-box;padding:1px 3px';const lb='🔗 '+(m.page?'第 '+m.page+' 頁':(m.url||'（還沒設定）'));if(m.h*E.scale>=24)d.textContent=lb;d.title=lb+'（點兩下改）';d.ondblclick=e=>{e.stopPropagation();linkAsk(A.items[E.i],m);};}
    else if(m.k==='box'){d.style.background=m.color||'#fff';if(m.redact){d.classList.add('red');d.title='塗黑：匯出時底下的字會刪掉';}}
    if(idx===E.sel){const del=el('button','mkdel','✕');del.title='刪除（Delete）';del.onpointerdown=e=>{e.stopPropagation();e.preventDefault();removeMark(idx);};d.append(del);if(m.k!=='text'&&m.k!=='note'){const rz=el('i','mkrz');rz.title='拉這裡改大小';rz.dataset.rz='1';d.append(rz);}}
    ov.append(d);});}
function removeMark(idx){const it=A.items[E.i];if(!it||!it.marks||!it.marks[idx])return;const m=it.marks[idx];setMarks(it.marks.filter((_,j)=>j!==idx));E.sel=-1;closePop();commit();if(m.k==='edit')drawEditor(true);else{compose();renderMarksDom();}}
/* 滑鼠：拖曳框、點字、畫遮蓋 */
let drag=null;
function edDown(e){if(e.button!==0||!E.cssBase)return;if(E.mode==='form'&&!e.target.closest('.mk'))return;if(e.target.closest('#edPop'))return;
  /* 正在打字時點到別的地方：先把打好的字存起來（以前會整段不見）；沒改過的「在這裡打字」直接拿掉 */
  if(E.pop&&E.pop.inp){const pp=E.pop,mm=A.items[E.i].marks[pp.idx];if(pp.isNew&&mm&&mm.k==='text'&&pp.inp.value===mm.text&&mm.text==='在這裡打字'){closePop(true);compose();renderMarksDom();}else finishPop();if(E.mode==='text'&&!e.target.closest('.mk')){e.preventDefault();return;}}
  const it=A.items[E.i],mkEl=e.target.closest('.mk');const p=toPage(e);
  if(mkEl){const idx=+mkEl.dataset.i,m=it.marks[idx];if(E.sel!==idx){E.sel=idx;renderMarksDom();}e.preventDefault();if(m.k==='hl')return;const rz=!!e.target.dataset.rz;drag={idx,start:p,orig:{...m},rz,moved:false};$('#edPage').setPointerCapture(e.pointerId);
    if(m.k==='text'&&e.detail>=2){drag=null;openPop(idx);}if(m.k==='fld'&&e.detail>=2){drag=null;fldRename(idx);}return;}
  if(E.mode==='edit'){const ln=hitLine(p);if(ln){e.preventDefault();E.clickPt=p;openEditLine(ln);}else{E.sel=-1;closePop();renderMarksDom();}return;}
  if(E.mode==='text'){e.preventDefault();addTextAt(p);return;}
  if(E.mode==='note'){e.preventDefault();addNoteAt(p);return;}
  if(E.mode==='hl'){e.preventDefault();drag={hl:true,start:p,idx:-1};$('#edPage').setPointerCapture(e.pointerId);return;}
  if(E.mode==='box'||E.mode==='redact'||E.mode==='fld'||E.mode==='lnk'){e.preventDefault();drag={box:true,redact:E.mode==='redact',fld:E.mode==='fld',lnk:E.mode==='lnk',start:p,idx:-1};$('#edPage').setPointerCapture(e.pointerId);return;}
  E.sel=-1;closePop();renderMarksDom();}
function edMove(e){if(!E.cssBase)return;const p=toPage(e);
  if(!drag){if(E.mode==='hl'){$('#edPage').style.cursor=hitLine(p)?'text':'crosshair';return;}if(E.mode==='edit'){const ln=hitLine(p);showHl(ln);$('#edPage').style.cursor=ln?'text':'default';}return;}
  const it=A.items[E.i];if(drag.hl){const sel=selRects(drag.start,p),list=(it.marks||[]).slice(),m={k:'hl',type:E.hlType||'hl',color:hlColor(),rs:sel.rs,text:sel.text};if(drag.idx<0){list.push(m);drag.idx=list.length-1;}else list[drag.idx]=m;it.marks=list;E.sel=-1;renderMarksDom();return;}
  if(drag.box){const a=drag.start,list=(it.marks||[]).slice(),m={k:'box',cx:(a[0]+p[0])/2,cy:(a[1]+p[1])/2,w:Math.abs(p[0]-a[0]),h:Math.abs(p[1]-a[1]),a:0,color:drag.redact?'#000000':'#ffffff'};if(drag.redact)m.redact=true;if(drag.fld){m.k='fld';m.ft=E.fldType||'text';delete m.color;}if(drag.lnk){m.k='lnk';delete m.color;}
    if(E.rot%180){}if(drag.idx<0){list.push(m);drag.idx=list.length-1;}else list[drag.idx]=m;it.marks=list;E.sel=drag.idx;renderMarksDom();return;}
  const dx=p[0]-drag.start[0],dy=p[1]-drag.start[1];if(Math.hypot(dx,dy)*E.scale>2)drag.moved=true;if(!drag.moved)return;const o=drag.orig;
  if(drag.rz){const t=(o.a||0)*Math.PI/180,c=Math.cos(t),s=Math.sin(t),lx=dx*c-dy*s,ly=-(dx*s+dy*c);let w=Math.max(8,o.w+lx*2),h=Math.max(6,o.h+ly*2),k=1;if(o.k!=='box'){k=Math.max(w/o.w,h/o.h);w=o.w*k;h=o.h*k;}updMark(drag.idx,o.k==='ink'?{w,h,lw:(o.lw||1.8)*k}:{w,h});}
  else if(o.k==='text')updMark(drag.idx,{x:o.x+dx,y:o.y+dy});else updMark(drag.idx,{cx:o.cx+dx,cy:o.cy+dy});
  renderMarksDom();if(o.k==='text')compose();}
function edUp(e){if(!drag)return;const d=drag;drag=null;const it=A.items[E.i];
  if(d.hl){const m=it.marks&&it.marks[d.idx];if(!m||!m.rs.length){if(m)setMarks(it.marks.filter((_,j)=>j!==d.idx));renderMarksDom();if(!m)toast('從字的開頭拖到結尾，就會畫上記號');return;}commit();compose();renderMarksDom();return;}
  if(d.box){const m=it.marks&&it.marks[d.idx];if(m&&m.k==='lnk'&&!m.url&&!m.page&&m.w*E.scale>=4&&m.h*E.scale>=4)setTimeout(()=>linkAsk(it,m),30);if(m&&m.k==='fld'&&!m.name){if(m.ft==='radio'){m.name=E.radioGrp||fldName('radio');E.radioGrp=m.name;m.val=radioVal(m.name);}else m.name=fldName(m.ft);if(m.ft==='combo')setTimeout(()=>fldOpts(it,m),50);}if(!m||m.w*E.scale<4||m.h*E.scale<4){if(m)setMarks(it.marks.filter((_,j)=>j!==d.idx));E.sel=-1;renderMarksDom();return;}E.sel=d.idx;commit();renderMarksDom();return;}
  if(d.moved){commit();}else if(it.marks[d.idx]&&it.marks[d.idx].k==='text')openPop(d.idx);else if(it.marks[d.idx]&&it.marks[d.idx].k==='note')openNote(d.idx);}
/* 選字：從按下的地方到放開的地方，照原本文字的順序一行一行選 */
const HLC={yellow:'#ffe14d',green:'#7ee08a',pink:'#ff8fc7',blue:'#7cc4ff',red:'#e5484d'};
const hlColor=()=>E.hlType==='hl'||!E.hlType?HLC[E.hlCol||'yellow']:(E.hlCol==='yellow'||!E.hlCol?'#e5484d':HLC[E.hlCol]);
function lineGlyphs(l){if(l._G)return l._G;const G=[];for(const r of l.runs){const sc=Math.hypot(r.m0[0],r.m0[1])||1;for(const g of r.g)G.push({u:g.u||'',p:(g.x-l.x)*l.cos+(g.y-l.y)*l.sin,w:Math.max(0,(g.t||0)*sc)});}G.sort((a,b)=>a.p-b.p);return l._G=G;}
function caretAt(p,loose){let best=null,bd=1e9;E.lines.forEach((l,li)=>{if(l.vert)return;const dx=p[0]-l.x,dy=p[1]-l.y,u=dx*l.cos+dy*l.sin,v=-dx*l.sin+dy*l.cos;const dv=v<-.25*l.size?-.25*l.size-v:v>1.0*l.size?v-1.0*l.size:0,du=u<-.3*l.size?-.3*l.size-u:u>l.len+.3*l.size?u-l.len-.3*l.size:0,d=dv*3+du;
    if(d<bd&&(loose||d===0)){bd=d;const G=lineGlyphs(l);let gi=G.length;for(let k=0;k<G.length;k++)if(u<G[k].p+G[k].w/2){gi=k;break;}best={li,gi};}});return bd<1e8?best:null;}
function selRects(p0,p1){const a=caretAt(p0,false),b=caretAt(p1,true);if(!a||!b)return{rs:[],text:''};let s0=a,s1=b;if(b.li<a.li||(b.li===a.li&&b.gi<a.gi)){s0=b;s1=a;}const rs=[];let text='';
  for(let li=s0.li;li<=s1.li;li++){const l=E.lines[li];if(l.vert)continue;const G=lineGlyphs(l),i0=li===s0.li?s0.gi:0,i1=li===s1.li?s1.gi:G.length;if(i1<=i0)continue;
    const u0=G[i0].p,u1=G[i1-1].p+Math.max(G[i1-1].w,l.size*.25),cu=(u0+u1)/2,cv=l.size*.36;rs.push({cx:l.x+l.cos*cu-l.sin*cv,cy:l.y+l.sin*cu+l.cos*cv,w:u1-u0,h:l.size*1.18,a:-Math.atan2(l.sin,l.cos)*180/Math.PI});text+=(text?'\n':'')+G.slice(i0,i1).map(g=>g.u).join('');}
  return{rs,text};}

/* 填表單畫面：在欄位上放真的輸入框 */
function pageFields(it){if(!it||it.src.type!=='pdf')return[];const doc=it.src.page.doc,F=formOf(doc);if(!F)return[];const pi=doc.pages.indexOf(it.src.page),out=[];
  for(const f of F.fields)f.widgets.forEach(w=>{if(w.pi===pi&&!w.hidden&&f.kind!=='push')out.push([f,w]);});return out;}
function renderFormDom(force){let lay=$('#edForm');if(!lay){lay=el('div');lay.id='edForm';$('#edPage').append(lay);}const it=A.items[E.i];
  if(!force&&lay.contains(document.activeElement)&&lay.dataset.k===String(E.i))return;lay.dataset.k=String(E.i);lay.textContent='';if(!E.on||!E.cssBase)return;
  const fw=pageFields(it),on=E.mode==='form';lay.classList.toggle('on',on);if(!fw.length)return;const doc=it.src.page.doc;
  const tb=$('#edTools [data-mode="form"]');if(tb)tb.classList.add('has');
  for(const[f,w]of fw){const r=w.rect,pts=[[r[0],r[1]],[r[2],r[1]],[r[0],r[3]],[r[2],r[3]]].map(p=>toView(p[0],p[1])),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),L=Math.min(...xs),T=Math.min(...ys),Wd=Math.max(...xs)-L,Ht=Math.max(...ys)-T;
    const v=fieldVal(doc,f),box=el('div','ff ff-'+f.kind+(f.ro?' ro':''));box.style.cssText=`left:${L}px;top:${T}px;width:${Wd}px;height:${Ht}px`;box.title=f.name+(f.ro?'（唯讀，不能填）':'');
    const set=val=>{fillsOf(doc)[f.name]=val;commit();renderFormDom(true);};let inp;
    const fs=Math.max(8,Math.min(f.kind==='list'?Ht/Math.max(2,f.opt.length)*.72:f.multi?12*E.scale:Ht*.62,22));
    if(f.kind==='text'){inp=el(f.multi?'textarea':'input');if(!f.multi)inp.type=f.pw?'password':'text';inp.value=v||'';if(f.maxLen)inp.maxLength=f.maxLen;inp.onchange=()=>set(inp.value);if(f.comb)inp.style.letterSpacing=Math.max(0,Wd/f.maxLen-fs*.6)+'px';}
    else if(f.kind==='check'){inp=el('input');inp.type='checkbox';inp.checked=!!v;inp.onchange=()=>set(inp.checked);}
    else if(f.kind==='radio'){inp=el('input');inp.type='radio';inp.name='rf'+f.name;inp.checked=v===w.on;inp.onchange=()=>{if(inp.checked)set(w.on);};inp.onclick=()=>{if(v===w.on){set('');}};}
    else if(f.kind==='combo'||f.kind==='list'){inp=el('select');if(f.kind==='list')inp.size=Math.max(2,f.opt.length);if(f.kind==='combo'){const o=el('option','','（不選）');o.value='';inp.append(o);}
      f.opt.forEach(([ex,dp])=>{const o=el('option','',dp);o.value=ex;inp.append(o);});inp.value=v||'';inp.onchange=()=>set(inp.value);}
    else if(f.kind==='sig'){inp=el('button','ffsig','簽名');inp.title='這是簽名欄：按這裡放上你的簽名（是簽名圖，不是數位憑證簽章）';inp.onclick=()=>$('#edSig').click();}
    else continue;
    if(inp.tagName!=='BUTTON'){inp.disabled=f.ro||!on;inp.style.fontSize=fs+'px';}
    inp.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'&&inp.tagName==='INPUT'){inp.blur();}});inp.addEventListener('pointerdown',e=>e.stopPropagation());
    box.append(inp);lay.append(box);}}
/* 便利貼 */
function addNoteAt(p){const it=A.items[E.i],list=(it.marks||[]).slice();list.push({k:'note',cx:p[0]+9,cy:p[1]-9,w:18,h:18,a:-(E.rot||0),text:'',color:'#ffd43b'});it.marks=list;E.sel=list.length-1;renderMarksDom();openNote(list.length-1,true);}
function openNote(idx,isNew){closePop();const it=A.items[E.i],m=it.marks[idx];if(!m)return;E.sel=idx;renderMarksDom();const v=toView(m.cx+m.w/2,m.cy+m.h/2),box=el('div');box.id='edNotePop';
  box.style.cssText=`left:${v[0]+8}px;top:${v[1]}px`;const ta=el('textarea');ta.value=m.text||'';ta.placeholder='寫給對方看的留言…';ta.rows=4;
  const bar=el('div','popBar'),ok=el('button','pri','完成'),del=el('button','','刪除');bar.append(del,ok);box.append(ta,bar);$('#edPage').append(box);
  const fin=()=>{const t=ta.value;E.pop=null;box.remove();if(!t.trim()&&isNew){setMarks(it.marks.filter((_,j)=>j!==idx));renderMarksDom();return;}updMark(idx,{text:t});commit();renderMarksDom();};
  ok.onclick=fin;del.onclick=()=>{E.pop=null;box.remove();removeMark(idx);};ta.onkeydown=e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();fin();}if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();fin();}};
  box.onpointerdown=e=>e.stopPropagation();E.pop={el:box,idx,isNew:false,note:true};setTimeout(()=>ta.focus(),0);}
function hitLine(p){let best=null;for(const l of E.lines)if(lineHit(l,p[0],p[1])&&(!best||l.size<best.size))best=l;return best;}
function hideHl(){const h=$('#edHl');if(h)h.hidden=true;}
function showHl(l){const h=$('#edHl');if(!l){h.hidden=true;return;}const s=E.scale,v=toView(l.x-l.sin*l.size*.95,l.y+l.cos*l.size*.95),it=A.items[E.i],m=(it.marks||[]).find(x=>x.k==='edit'&&x.key===lineKey(l)),len=m?Math.max(l.len,editLayout(m,lineFonts(l)).width):l.len;
  const ang=Math.atan2(-(l.sin),l.cos)*180/Math.PI+(E.rot||0);h.style.cssText=`left:${v[0]}px;top:${v[1]}px;width:${(len+l.size*.2)*s}px;height:${l.size*1.25*s}px;transform:rotate(${ang}deg) translateX(${-l.size*.1*s}px)`;h.hidden=false;}
/* ---------- 改原本的字 ---------- */
function sampleBg(l){const r=E.res;if(!r)return'#ffffff';const x=E.base.getContext('2d'),pts=[];const k=r.base;for(const[u,v]of[[-.4,-.35],[l.len+.4*l.size,-.35],[-.4,1.05*l.size],[l.len/2,-.38*l.size],[l.len/2,1.08*l.size],[l.len+.4*l.size,1.05*l.size]]){const px=l.x+l.cos*u-l.sin*v,py=l.y+l.sin*u+l.cos*v,d=mapp(k,px,py);
    try{const c=pixAt(E.base,d[0],d[1]);pts.push([c[0],c[1],c[2]]);}catch(e){}}
  if(!pts.length)return'#ffffff';const md=i=>pts.map(p=>p[i]).sort((a,b)=>a-b)[pts.length>>1];return'#'+[md(0),md(1),md(2)].map(v=>v.toString(16).padStart(2,'0')).join('');}
const plainRef=r=>r&&typeof r.n==='number'?{n:r.n,g:r.g}:null;
function lineFrefs(l){const out=[],seen=new Set();for(const r of l.runs){const p=plainRef(r.fref);if(p&&!seen.has(p.n+'_'+p.g)){seen.add(p.n+'_'+p.g);out.push(p);}}return out;}
function lineFonts(l){const out=[];for(const r of l.runs)if(r.F&&!out.includes(r.F))out.push(r.F);return out;}
function openEditLine(l){const it=A.items[E.i],key=lineKey(l),idx=(it.marks||[]).findIndex(m=>m.k==='edit'&&m.key===key);
  if(idx>=0)return openPop(idx);if(l.vert)return toast('直排的字目前不能改，可以用白色遮蓋＋加文字');
  const fsz=l.fs||1,m={k:'edit',key,ids:l.runs.filter(r=>r.top&&!r.form).map(r=>({id:r.id,op:r.op,adv:r.adv,fs:r.fs,th:r.th})),orig:l.text,text:l.text,x:l.x,y:l.y,cos:l.cos,sin:l.sin,size:l.size,len:l.len,th:l.th||1,tcPage:(l.tc||0)*l.size/fsz,
    color:l.color,fref:plainRef(l.fref),frefs:lineFrefs(l),fname:l.fname,top:l.top&&!l.inv,cover:!l.top||l.inv,bg:(!l.top||l.inv)?sampleBg(l):null,align:'l'};
  if(!m.top)m.ids=[];const list=(it.marks||[]).slice();list.push(m);it.marks=list;E.pending=list.length-1;openPop(list.length-1,true);}
/* 小視窗：改字內容、對齊、顏色、字大小 */
function closePop(cancel){const p=E.pop;if(!p)return;E.pop=null;p.el.remove();if(p.isNew&&cancel){const it=A.items[E.i];setMarks(it.marks.filter((_,j)=>j!==p.idx));}}
function openPop(idx,isNew){closePop();const it=A.items[E.i],m=it.marks[idx];if(!m)return;E.sel=m.k==='text'?idx:-1;renderMarksDom();
  const s=E.scale,box=el('div');box.id='edPop';const inp=el('input');inp.value=m.text;inp.spellcheck=false;
  const F=m.k==='edit'&&m.fref?null:null;const size=m.size*s,cos=m.k==='edit'?m.cos:Math.cos(-(m.a||0)*Math.PI/180),sin=m.k==='edit'?m.sin:Math.sin(-(m.a||0)*Math.PI/180);
  const v=toView(m.x-sin*m.size*.95,m.y+cos*m.size*.95),ang=Math.atan2(-sin,cos)*180/Math.PI+(E.rot||0);
  const fam=m.k==='edit'?(m.cover?'':''):'';inp.style.cssText=`font-size:${size}px;height:${m.size*1.3*s}px;min-width:${Math.max(60,(m.len||0)*s+size)}px;color:${m.color||'#000'};font-family:${(m.k==='text'?m.font==='serif':false)?FAMS.cserif:FAMS.csans};font-weight:${m.bold?700:400}`;
  const wrap=el('div','popIn');wrap.style.cssText=`left:${v[0]}px;top:${v[1]}px;transform:rotate(${ang}deg);transform-origin:0 0`;wrap.append(inp);
  const bar=el('div','popBar'),st=el('div','popSt');const B=(t,tip,fn,on)=>{const b=el('button',on?'on':'',t);b.title=tip;b.onpointerdown=e=>e.preventDefault();b.onclick=fn;bar.append(b);return b;};
  const cur=()=>A.items[E.i].marks[E.pop?E.pop.idx:idx];
  const upd=patch=>{updMark(E.pop.idx,patch);status();if(cur().k==='text'){compose();renderMarksDom();}};
  const status=async()=>{const mm=cur();if(!mm)return;const Fs=mm.k==='edit'?await markFonts(mm,E.pg.doc):[];const lay=markLayout(Object.assign({},mm,{text:inp.value}),Fs);
    if(mm.k==='edit'){if(!Fs.length)st.textContent='原本的字型讀不到，新字會用電腦內建的相近字型。';else if(lay.miss.length)st.textContent=`原本的字型裡沒有「${lay.miss.slice(0,12).join('、')}${lay.miss.length>12?'…':''}」，這幾個字會用相近字型補上；其他字用原本的字型。`;else st.textContent='✓ 全部用原本的字型，位置跟原來那一行對齊。';}
    else st.textContent=`字大小 ${Math.round(mm.size*10)/10} pt`;};
  if(m.k==='edit'){[['l','靠左','新字從原本那一行的開頭寫起'],['c','置中','新字對齊原本那一行的中間'],['r','靠右','新字對齊原本那一行的結尾']].forEach(([k,t,tip])=>{const b=B(t,tip,()=>{upd({align:k});bar.querySelectorAll('.al').forEach(x=>x.classList.toggle('on',x===b));});b.classList.add('al');if(m.align===k)b.classList.add('on');});
    B('還原','改回原本的字',()=>{const i2=E.pop.idx;closePop();removeMark(i2);});}
  else{B('－','字小一點',()=>{upd({size:Math.max(4,cur().size/1.15)});inp.style.fontSize=cur().size*s+'px';});B('＋','字大一點',()=>{upd({size:Math.min(300,cur().size*1.15)});inp.style.fontSize=cur().size*s+'px';});
    const f=B(m.font==='serif'?'明體':'黑體','換字體（黑體／明體）',()=>{const nf=cur().font==='serif'?'sans':'serif';upd({font:nf,ff:undefined});f.textContent=nf==='serif'?'明體':'黑體';inp.style.fontFamily=nf==='serif'?FAMS.cserif:FAMS.csans;});
    const bb=B('粗','粗體',()=>{upd({bold:!cur().bold});bb.classList.toggle('on',cur().bold);inp.style.fontWeight=cur().bold?700:400;},m.bold);
    B('刪除','刪掉這行字',()=>{const i2=E.pop.idx;closePop();removeMark(i2);});}
  const col=el('input');col.type='color';col.title='顏色';col.value=(()=>{const c=cssRgb(m.color);return'#'+c.map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join('');})();col.oninput=()=>{upd({color:col.value});inp.style.color=col.value;};bar.append(col);
  B('完成','完成（Enter）',()=>finishPop());
  const pane=el('div','popPane');pane.append(bar,st);wrap.append(pane);box.append(wrap);$('#edPage').append(box);E.pop={el:box,idx,isNew,inp};
  inp.oninput=()=>status();inp.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();finishPop();}else if(e.key==='Escape'){e.preventDefault();closePop(true);drawEditor(false);}e.stopPropagation();};
  status();const cp=E.clickPt;E.clickPt=null;setTimeout(()=>{inp.focus();if(isNew&&m.k==='text')inp.select();else if(cp&&m.k==='edit'&&window.pdfCaretAt){const i=pdfCaretAt(m,inp,cp);inp.setSelectionRange(i,i);}},0);}
function finishPop(){const p=E.pop;if(!p)return;const it=A.items[E.i],m=it.marks[p.idx],t=p.inp.value;
  if(m.k==='text'&&!t.trim()){closePop(true);if(!p.isNew){setMarks(it.marks.filter((_,j)=>j!==p.idx));commit();}compose();renderMarksDom();return;}
  if(m.k==='edit'&&t===m.orig&&m.align==='l'){E.pop=null;p.el.remove();setMarks(it.marks.filter((_,j)=>j!==p.idx));commit();drawEditor(true);return;}
  updMark(p.idx,{text:t});E.pop=null;p.el.remove();commit();if(m.k==='edit')drawEditor(true);else{compose();renderMarksDom();}}
function addTextAt(p){const it=A.items[E.i],t=(-(E.rot||0))%360,list=(it.marks||[]).slice();const th=-t*Math.PI/180;
  const nb=window.pdfNearStyle?pdfNearStyle(p):null,fz=nb?nb.size:14;list.push({k:'text',x:p[0]-Math.sin(th)*0,y:nb&&nb.snapY!=null?nb.snapY:p[1]-fz*.35,size:fz,color:nb?nb.color:'#000000',text:'在這裡打字',font:nb?nb.font:'sans',bold:nb?nb.bold:false,a:t});it.marks=list;E.sel=list.length-1;compose();renderMarksDom();openPop(list.length-1,true);}
/* ---------- 簽名、印章 ---------- */
const LIBK='raby-pdf-lib';
const libGet=()=>{try{return JSON.parse(localStorage.getItem(LIBK)||'[]');}catch(e){return[];}};
function libSave(list){for(let n=list.length;n>0;n--){try{localStorage.setItem(LIBK,JSON.stringify(list.slice(-n)));return true;}catch(e){}}return false;}
function libAdd(item){const l=libGet();l.push(item);if(!libSave(l.slice(-24)))toast('瀏覽器空間不夠，這個沒有存起來，但這次還是可以用');}
function viewCenter(){const sc=$('#edScroll'),r=$('#edPage').getBoundingClientRect(),s=sc.getBoundingClientRect();return mapp(minv(E.cssBase),s.left+s.width/2-r.left,s.top+Math.min(s.height,r.height)/2-r.top);}
function placeLib(item,where,ii){const own=ii==null,i=own?E.i:ii,it=A.items[i];if(!it)return;const spot=!where&&own&&window.pdfSignSpot?pdfSignSpot(item):null;const c=where||(spot?spot.c:viewCenter()),a=(-totalRot(it)+360)%360;let m;
  const w=spot&&spot.w?spot.w:item.kind==='stamp'?(item.wpt||95):160,h=w*item.h/item.w;if(spot&&spot.c&&spot.lift)c[1]+=h*spot.lift;
  if(item.type==='ink')m={k:'ink',cx:c[0],cy:c[1],w,h,a,strokes:item.strokes,color:item.color,lw:item.lwRel?item.lwRel*w:1.8};
  else{const id=item.id;if(!A.assets.has(id))A.assets.set(id,{url:item.url,w:item.w,h:item.h,kind:item.kind});m={k:'img',asset:id,cx:c[0],cy:c[1],w,h,a,blend:item.kind==='stamp'?'multiply':'normal'};}
  const list=(it.marks||[]).slice();list.push(m);it.marks=list;if(E.on&&i===E.i){E.sel=list.length-1;setMode('move');renderMarksDom();}if(own){commit();toast(spot?`已放在「${spot.label}」那一行，可以拖曳微調、拉右下角改大小`:'已放上去：可以拖曳位置、拉右下角改大小');}}
/* 照片去背：把接近白色的紙底變透明，只留下筆跡或印泥 */
function cutout(img,o){const k=Math.min(1,1400/Math.max(img.naturalWidth||img.width,img.naturalHeight||img.height)),w=Math.round((img.naturalWidth||img.width)*k),h=Math.round((img.naturalHeight||img.height)*k),c=mkCanvas(w,h),x=c.getContext('2d');x.drawImage(img,0,0,w,h);const id=x.getImageData(0,0,w,h),d=id.data;
  const lum=[];for(let i=0;i<d.length;i+=16)lum.push(.3*d[i]+.59*d[i+1]+.11*d[i+2]);lum.sort((a,b)=>a-b);const paper=lum[Math.floor(lum.length*.7)]||255,th=paper*(1-o.strength*.5);
  let x0=w,y0=h,x1=-1,y1=-1;for(let y=0;y<h;y++)for(let i=0;i<w;i++){const p=(y*w+i)*4,r=d[p],g=d[p+1],b=d[p+2],L=.3*r+.59*g+.11*b;let a;
      if(o.red){const red=r-(g+b)/2;a=clamp((red-25)/60,0,1)*clamp((paper-L)/(paper*.15+1)+.4,0,1);}else a=clamp((th-L)/(th*.25+1),0,1);
      d[p+3]=Math.round(a*255);if(o.color){d[p]=o.color[0];d[p+1]=o.color[1];d[p+2]=o.color[2];}else if(o.red){d[p]=Math.max(r,180);d[p+1]=Math.min(g,60);d[p+2]=Math.min(b,70);}if(a>.15){if(i<x0)x0=i;if(i>x1)x1=i;if(y<y0)y0=y;if(y>y1)y1=y;}}
  x.putImageData(id,0,0);if(x1<0)return null;const pad=4;x0=Math.max(0,x0-pad);y0=Math.max(0,y0-pad);x1=Math.min(w-1,x1+pad);y1=Math.min(h-1,y1+pad);const o2=mkCanvas(x1-x0+1,y1-y0+1);o2.getContext('2d').drawImage(c,-x0,-y0);return o2;}
/* 自己做印章：方形（名字章）、圓形（公司章）、橢圓（日期章） */
function makeStamp(o){const S=800,c=mkCanvas(S,o.shape==='oval'?560:S),x=c.getContext('2d',{willReadFrequently:true}),col=o.color||'#d01c1c',W=c.width,H=c.height;x.strokeStyle=x.fillStyle=col;const fam='"DFKai-SB","BiauKai","標楷體","Kaiti TC","AR PL UKai TW",'+FAMS.cserif;
  const t=(o.text||'').trim()||'印章';
  if(o.shape==='square'){x.lineWidth=46;x.strokeRect(40,40,S-80,S-80);const ch=[...t].slice(0,9),n=ch.length,cols=n<=1?1:n<=4?2:3,rows=Math.ceil(n/cols),cw=(S-180)/cols,rh=(S-180)/rows;x.textAlign='center';x.textBaseline='middle';
    x.font=`700 ${Math.min(cw,rh)*.92}px ${fam}`;ch.forEach((cc,i)=>{const col2=Math.floor(i/rows),row=i%rows,cx=S-90-cw*(col2+.5),cy=90+rh*(row+.5);x.save();x.translate(cx,cy);x.scale(cw/Math.min(cw,rh),rh/Math.min(cw,rh));x.fillText(cc,0,0);x.restore();});}
  else if(o.shape==='round'){x.lineWidth=30;x.beginPath();x.arc(S/2,S/2,S/2-30,0,Math.PI*2);x.stroke();x.lineWidth=8;x.beginPath();x.arc(S/2,S/2,S/2-62,0,Math.PI*2);x.stroke();
    const ch=[...t].slice(0,16),n=ch.length,span=Math.min(Math.PI*1.35,n*.3),r=S/2-140,fs=Math.min(110,r*span/n*1.05);x.font=`700 ${fs}px ${fam}`;x.textAlign='center';x.textBaseline='middle';
    ch.forEach((cc,i)=>{const a=-Math.PI/2-span/2+span*(i+.5)/n;x.save();x.translate(S/2+Math.cos(a)*r,S/2+Math.sin(a)*r);x.rotate(a+Math.PI/2);x.fillText(cc,0,0);x.restore();});
    x.save();x.translate(S/2,S/2+20);x.beginPath();for(let i=0;i<10;i++){const rr=i%2?42:105,a=-Math.PI/2+i*Math.PI/5;x.lineTo(Math.cos(a)*rr,Math.sin(a)*rr);}x.closePath();x.fill();x.restore();
    if(o.sub){x.font=`700 54px ${fam}`;x.fillText(o.sub.slice(0,14),S/2,S/2+210);}}
  else{x.lineWidth=22;x.beginPath();x.ellipse(W/2,H/2,W/2-24,H/2-24,0,0,Math.PI*2);x.stroke();x.lineWidth=8;[H*.34,H*.66].forEach(yy=>{const dx=Math.sqrt(Math.max(0,1-Math.pow((yy-H/2)/(H/2-24),2)))*(W/2-24);x.beginPath();x.moveTo(W/2-dx+8,yy);x.lineTo(W/2+dx-8,yy);x.stroke();});
    x.textAlign='center';x.textBaseline='middle';
    /* 字太長就縮小，一定塞在橢圓裡面 */
    const fit=(str,px,yy,band)=>{if(!str)return;const ry=H/2-24,rx=W/2-24,edge=Math.min(Math.abs(yy-band/2-H/2),Math.abs(yy+band/2-H/2))>=ry?0:Math.max(Math.abs(yy-band/2-H/2),Math.abs(yy+band/2-H/2)),avail=2*Math.sqrt(Math.max(0,1-Math.pow(edge/ry,2)))*rx-60;x.font=`700 ${px}px ${fam}`;const w=x.measureText(str).width;if(w>avail)x.font=`700 ${Math.max(20,px*avail/w)}px ${fam}`;x.fillText(str,W/2,yy);};
    fit(t.slice(0,16),78,H*.2,70);const d=new Date();fit(o.date||`${d.getFullYear()-1911}.${String(d.getMonth()+1).padStart(2,'0')}.${String(d.getDate()).padStart(2,'0')}`,96,H/2,90);fit((o.sub||'').slice(0,16),70,H*.8,64);}
  /* 一點點不均勻，比較像真的蓋上去 */
  const id=x.getImageData(0,0,W,H),d=id.data;let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;for(let i=3;i<d.length;i+=4)if(d[i])d[i]=Math.round(d[i]*(.82+.18*rnd()));x.putImageData(id,0,0);return c;}
function trimCanvas(c){const x=c.getContext('2d'),d=x.getImageData(0,0,c.width,c.height).data;let x0=c.width,y0=c.height,x1=-1,y1=-1;for(let y=0;y<c.height;y++)for(let i=0;i<c.width;i++)if(d[(y*c.width+i)*4+3]>10){if(i<x0)x0=i;if(i>x1)x1=i;if(y<y0)y0=y;if(y>y1)y1=y;}if(x1<0)return c;const o=mkCanvas(x1-x0+9,y1-y0+9);o.getContext('2d').drawImage(c,-x0+4,-y0+4);return o;}
/* ---------- 轉成圖片 ---------- */
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
function crc32(b){let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0;}
function zipStore(files){const parts=[],cd=[];let off=0;const d=new Date(),tm=(d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1),dt=((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate();
  for(const f of files){const nm=new TextEncoder().encode(f.name),crc=crc32(f.data),h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(8,0,true);h.setUint16(10,tm,true);h.setUint16(12,dt,true);h.setUint32(14,crc,true);h.setUint32(18,f.data.length,true);h.setUint32(22,f.data.length,true);h.setUint16(26,nm.length,true);h.setUint16(28,0,true);
    parts.push(new Uint8Array(h.buffer),nm,f.data);const c=new DataView(new ArrayBuffer(46));c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(10,0,true);c.setUint16(12,tm,true);c.setUint16(14,dt,true);c.setUint32(16,crc,true);c.setUint32(20,f.data.length,true);c.setUint32(24,f.data.length,true);c.setUint16(28,nm.length,true);c.setUint32(42,off,true);cd.push(new Uint8Array(c.buffer),nm);off+=30+nm.length+f.data.length;}
  const cdSize=cd.reduce((a,b)=>a+b.length,0),e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cdSize,true);e.setUint32(16,off,true);return new Blob([...parts,...cd,new Uint8Array(e.buffer)],{type:'application/zip'});}
async function exportImages(o){const idx=pagesOf(o.pages||'all'),fmt=o.format==='jpg'?'jpg':'png',dpi=clamp(+o.dpi||150,36,600),nm=($('#outName').value.trim()||'raby-pdf');if(!idx.length)throw new Error('沒有頁面');
  const blob=await buildPDF(idx.map(i=>A.items[i]),A),doc=await PDFDoc.load(await blob.arrayBuffer(),'out'),files=[];const prog=o.onProgress||(()=>{});
  for(let k=0;k<doc.pages.length;k++){prog(k,doc.pages.length);const r=await renderPage(doc.pages[k],dpi/72,{});const b=await new Promise(res=>r.canvas.toBlob(res,fmt==='jpg'?'image/jpeg':'image/png',.92));files.push({name:`${nm}-第${String(idx[k]+1).padStart(2,'0')}頁.${fmt}`,data:new Uint8Array(await b.arrayBuffer())});r.canvas.width=1;}
  prog(doc.pages.length,doc.pages.length);if(files.length===1)download(new Blob([files[0].data],{type:fmt==='jpg'?'image/jpeg':'image/png'}),files[0].name);else download(zipStore(files),`${nm}-圖片-${stamp()}.zip`);return files.length;}
/* ---------- 轉成 Word（v44）：抓每頁的文字行，依位置併成段落（字級、粗斜體、顏色、縮排、置中），圖片照位置放進去。
   是「可以改字的版本」，不是版面一模一樣：表格線、色塊、文字方塊的精確位置會變成一般段落；掃描檔（整頁是圖）要先做文字辨識。 ---------- */
const xmlEsc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'');
async function pdfToWord(o){o=o||{};const idx=pagesOf(o.pages||'all'),nm=($('#outName').value.trim()||'raby-pdf');if(!idx.length)throw new Error('沒有頁面');const prog=o.onProgress||(()=>{});
  const blob=await buildPDF(idx.map(i=>A.items[i]),A),doc=await PDFDoc.load(await blob.arrayBuffer(),'out'),media=[],body=[],notes=new Set();let sect=null,textN=0;
  const SC=2;/* 2 倍（144dpi）畫，圖形從這裡剪 */let dpId=0;
  for(let k=0;k<doc.pages.length;k++){prog(k,doc.pages.length);const r=await renderPage(doc.pages[k],SC,{}),W=r.W/SC,H=r.H/SC,els=[],anchors=[];
    const TL=textLines(r.runs),ocrOnly=!TL.some(l=>!l.inv)&&TL.some(l=>l.inv);if(ocrOnly)notes.add('掃描頁的字是文字辨識讀出來的，圖片另外剪出來放在原位');
    for(const l of TL){if(l.vert||Math.abs(l.sin)>.05||(l.inv&&!ocrOnly)){if(l.vert)notes.add('直排的字沒有轉進去（還在圖形裡看得到，但不能改）');continue;}
      const a=mapp(r.base,l.x,l.y),b=mapp(r.base,l.x+l.len*l.cos,l.y+l.len*l.sin),sz=l.size;const F=l.F||{};
      els.push({t:'p',x:Math.min(a[0],b[0])/SC,y:a[1]/SC-sz*.85,base:a[1]/SC,w:Math.abs(b[0]-a[0])/SC,size:sz,text:l.text,bold:!!F.bold||/bold|black|heavy|semibold/i.test(l.fname||''),italic:!!F.italic||/italic|oblique/i.test(l.fname||''),serif:!!F.serif,color:l.color});textN++;}
    r.canvas.width=1;
    /* 圖形（照片、色塊、線條）：不畫字再畫一次，找出有東西的區塊，每塊剪成透明 PNG，放在原本的位置、文字後面 */
    const skip=new Set(r.runs.filter(x=>x.top&&!(x.tmode===3||x.tmode===7)).map(x=>x.id)),g=await renderPage(doc.pages[k],SC,{skip,collect:false}),gc=g.canvas,gw=gc.width,gh=gc.height;
    let bgc=[255,255,255],tol=11;if(ocrOnly){/* 掃描頁：把辨識出來的每一行塗成紙的顏色，剩下的才是圖 */const gx=gc.getContext('2d'),sd=gx.getImageData(0,0,gw,gh).data,ch=[[],[],[]];for(let i=0;i<sd.length;i+=4*97){ch[0].push(sd[i]);ch[1].push(sd[i+1]);ch[2].push(sd[i+2]);}bgc=ch.map(a=>a.sort((x,y)=>x-y)[a.length>>1]);tol=42;
      gx.fillStyle=`rgb(${bgc})`;for(const l of TL){if(!l.inv)continue;const a=mapp(r.base,l.x,l.y),b=mapp(r.base,l.x+l.len*l.cos,l.y+l.len*l.sin),sz=l.size*SC;gx.fillRect(Math.min(a[0],b[0])-sz*.2,a[1]-sz*1.05,Math.abs(b[0]-a[0])+sz*.4,sz*1.45);}}
    const px=gc.getContext('2d').getImageData(0,0,gw,gh).data;
    const CS=6,cw_=Math.ceil(gw/CS),ch_=Math.ceil(gh/CS),cell=new Uint8Array(cw_*ch_);
    const p32=new Uint32Array(px.buffer),wt=bgc[0]===255&&bgc[1]===255&&bgc[2]===255;/* 白紙：全白的點直接跳過 */
    for(let y=0;y<gh;y++)for(let x=0,q=y*gw;x<gw;x++,q++){if(wt&&p32[q]===0xffffffff)continue;const i=q*4;if(Math.abs(px[i]-bgc[0])>tol||Math.abs(px[i+1]-bgc[1])>tol||Math.abs(px[i+2]-bgc[2])>tol)cell[((y/CS)|0)*cw_+((x/CS)|0)]=1;}
    const lab=new Int32Array(cw_*ch_).fill(-1),D=2,boxes=[];
    for(let s=0;s<cell.length;s++){if(!cell[s]||lab[s]>=0)continue;const bx={id:boxes.length,x0:1e9,y0:1e9,x1:-1,y1:-1,n:0},st=[s];lab[s]=boxes.length;
      while(st.length){const c=st.pop(),cx=c%cw_,cy=(c/cw_)|0;bx.n++;if(cx<bx.x0)bx.x0=cx;if(cx>bx.x1)bx.x1=cx;if(cy<bx.y0)bx.y0=cy;if(cy>bx.y1)bx.y1=cy;
        for(let yy=Math.max(0,cy-D);yy<=Math.min(ch_-1,cy+D);yy++)for(let xx=Math.max(0,cx-D);xx<=Math.min(cw_-1,cx+D);xx++){const q=yy*cw_+xx;if(cell[q]&&lab[q]<0){lab[q]=boxes.length;st.push(q);}}}
      boxes.push(bx);}
    if(boxes.length>400)notes.add('有一頁圖形很碎，只放了最大的 400 塊');
    boxes.sort((a,b)=>b.n-a.n);
    for(const bx of boxes.slice(0,400)){const x0=bx.x0*CS,y0=bx.y0*CS,x1=Math.min(gw,(bx.x1+1)*CS),y1=Math.min(gh,(bx.y1+1)*CS);if(Math.max(x1-x0,y1-y0)<10)continue;
      if((x1-x0)*(y1-y0)>gw*gh*.85&&!els.length)notes.add('有整頁是圖片的頁面（可能是掃描檔），那頁的字要先做文字辨識才改得到');
      const c=document.createElement('canvas');c.width=x1-x0;c.height=y1-y0;const cx=c.getContext('2d');cx.drawImage(gc,x0,y0,c.width,c.height,0,0,c.width,c.height);
      const d=cx.getImageData(0,0,c.width,c.height),dd=d.data;/* 只把「這塊以外」的格子清成透明，塊裡面的白色照留 */
      for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){const q=(((y0+y)/CS)|0)*cw_+(((x0+x)/CS)|0);if(lab[q]!==bx.id){const i=(y*c.width+x)*4;dd[i+3]=0;}}
      cx.putImageData(d,0,0);const pb=await new Promise(res=>c.toBlob(res,'image/png'));media.push(new Uint8Array(await pb.arrayBuffer()));
      anchors.push({x:x0/SC,y:y0/SC,w:(x1-x0)/SC,h:(y1-y0)/SC,n:media.length});}
    gc.width=1;els.sort((a,b)=>a.y-b.y||a.x-b.x);
    /* 同一條基準線上的（表格欄、左右對齊）併成一行，用 Tab 隔開 */
    const rows=[];for(const e of els){const last=rows[rows.length-1];if(last&&Math.abs(last.base-e.base)<e.size*.35){last.parts.push(e);continue;}rows.push({...e,parts:[e]});}
    rows.forEach(rw=>{rw.parts.sort((a,b)=>a.x-b.x);rw.x=rw.parts[0].x;rw.w=rw.parts[rw.parts.length-1].x+rw.parts[rw.parts.length-1].w-rw.x;rw.size=Math.max(...rw.parts.map(p=>p.size));});
    const mL=Math.max(18,Math.min(108,rows.length?Math.min(...rows.map(e=>e.x)):72)),mR=Math.max(18,Math.min(108,rows.length?W-Math.max(...rows.map(e=>e.x+e.w)):72)),mT=Math.max(0,Math.min(108,rows.length?rows[0].y:72)),cw=W-mL-mR;
    /* 併段落：字級相近、行距跟上一行一樣、左邊對齊、上一行有寫滿、這行不是項目符號開頭 */
    const LIST=/^\s*(\d{1,3}[.)、．]|[(（]\d{1,3}[)）]|[•●○▪■◆◇・※\-–—]|[一二三四五六七八九十]{1,3}[、．.])/;
    const paras=[];for(const e of rows){const lp=paras[paras.length-1];
      if(lp&&e.parts.length===1&&lp.parts.length===1&&Math.abs(lp.size-e.size)<e.size*.12&&e.y-lp.lastBase<e.size*.9&&e.y-lp.lastBase>-e.size*.5&&Math.abs(lp.lastX-e.x)<e.size*1.6&&lp.bold===e.bold&&lp.color===e.color
        &&!LIST.test(e.text)&&lp.lastW>Math.min(cw,lp.maxW)*.8&&(lp.lines<2||Math.abs((e.base-lp.lastBase)-lp.pitch)<e.size*.25)){
        const a=lp.text.slice(-1),b=e.text[0],cjk=/[\u3000-\u9fff\uff00-\uffef]/;lp.text+=(cjk.test(a)||cjk.test(b)||/-$/.test(lp.text))?'':' ';lp.text+=e.text;lp.parts[0].text=lp.text;
        lp.pitch=e.base-lp.lastBase;lp.lastBase=e.base;lp.lastX=e.x;lp.lastW=e.w;lp.lines++;lp.w=Math.max(lp.w,e.x+e.w-lp.x);lp.maxW=Math.max(lp.maxW,e.w);continue;}
      paras.push({...e,lastBase:e.base,lastX:e.x,lastW:e.w,maxW:Math.max(e.w,...rows.filter(o=>Math.abs(o.x-e.x)<e.size&&o.parts.length===1).map(o=>o.w)),lines:1,pitch:0});}
    /* 行高固定（exact），基準線在行高 0.8 的地方，這樣每段的位置不會越排越偏 */
    let prevBottom=mT,first=true;const anc=anchors.map(a=>{dpId++;const cx=Math.round(a.w*12700),cy=Math.round(a.h*12700);
      return`<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${dpId}" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>${Math.round(a.x*12700)}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>${Math.round(a.y*12700)}</wp:posOffset></wp:positionV><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${dpId}" name="圖形 ${dpId}"/><wp:cNvGraphicFramePr/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${dpId}" name="image${a.n}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rImg${a.n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`;}).join('');
    if(!paras.length){body.push(`<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr>${anc}</w:p>`);}
    for(const e of paras){const L=e.lines>1?e.pitch:e.size*1.2,top=e.base-L*.8,before=Math.max(0,Math.round((top-prevBottom)*20));prevBottom=e.lastBase+L*.2;
      const center=Math.abs((e.x+e.w/2)-(mL+cw/2))<cw*.04&&e.w<cw*.8&&e.x-mL>cw*.08,right=!center&&Math.abs(e.x+e.w-(W-mR))<e.size&&e.x-mL>cw*.4,ind=center||right?0:Math.max(0,Math.round((e.x-mL)*20)),hang=e.lines>1&&LIST.test(e.text)?Math.max(0,Math.round((e.lastX-e.x)*20)):0;
      const run=p=>{const col=(String(p.color).match(/\d+/g)||[0,0,0]).slice(0,3).map(v=>(+v).toString(16).padStart(2,'0')).join(''),hp=Math.max(2,Math.round(p.size*2)),fn=p.serif?'PMingLiU':'Microsoft JhengHei',fa=p.serif?'Times New Roman':'Arial';
        return`<w:r><w:rPr><w:rFonts w:ascii="${fa}" w:hAnsi="${fa}" w:eastAsia="${fn}"/>${p.bold?'<w:b/>':''}${p.italic?'<w:i/>':''}<w:color w:val="${col}"/><w:sz w:val="${hp}"/><w:szCs w:val="${hp}"/></w:rPr><w:t xml:space="preserve">${xmlEsc(p.text)}</w:t></w:r>`;};
      const tabs=e.parts.length>1?'<w:tabs>'+e.parts.slice(1).map(p=>`<w:tab w:val="left" w:pos="${Math.max(0,Math.round((p.x-mL)*20))}"/>`).join('')+'</w:tabs>':'';
      body.push(`<w:p><w:pPr>${tabs}<w:spacing w:before="${before}" w:after="0" w:line="${Math.round(L*20)}" w:lineRule="exact"/>${ind||hang?`<w:ind w:left="${ind+hang}"${hang?` w:hanging="${hang}"`:''}/>`:''}${center?'<w:jc w:val="center"/>':right?'<w:jc w:val="right"/>':''}<w:rPr><w:sz w:val="2"/></w:rPr></w:pPr>${first?anc:''}${e.parts.map((p,i)=>(i?'<w:r><w:tab/></w:r>':'')+run(p)).join('')}</w:p>`);first=false;}
    /* 每頁一個分節：頁面大小、邊界照那一頁（直式橫式混在一起也對） */
    const mB=Math.max(0,Math.min(72,H-prevBottom-4));sect=`<w:sectPr><w:pgSz w:w="${Math.round(W*20)}" w:h="${Math.round(H*20)}"${W>H?' w:orient="landscape"':''}/><w:pgMar w:top="${Math.round(mT*20)}" w:right="${Math.round(mR*20)}" w:bottom="${Math.round(mB*20)}" w:left="${Math.round(mL*20)}" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>`;
    if(k<doc.pages.length-1)body.push(`<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>${sect}</w:pPr></w:p>`);}
  prog(doc.pages.length,doc.pages.length);if(!textN)notes.add('這份 PDF 讀不到文字（可能是掃描檔），轉出來只有圖片');
  const E=new TextEncoder(),docXml=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${body.join('')}${sect||''}</w:body></w:document>`;
  const files=[{name:'[Content_Types].xml',data:E.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`)},
    {name:'_rels/.rels',data:E.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`)},
    {name:'word/_rels/document.xml.rels',data:E.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${media.map((_,i)=>`<Relationship Id="rImg${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image${i+1}.png"/>`).join('')}</Relationships>`)},
    {name:'word/document.xml',data:E.encode(docXml)},...media.map((d,i)=>({name:`word/media/image${i+1}.png`,data:d}))];
  const out=zipStore(files);const wb=new Blob([out],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});if(!o.noDownload)download(wb,`${nm}-${stamp()}.docx`);wb.notes=[...notes];return wb;}
/* ---------- 文字辨識（掃描檔） ----------
   行的位置是自己找的（灰階、門檻、橫向抹開、連通區塊），每一行畫紅框加編號，整頁一張圖送給使用者自己的 AI（要看得到圖的模型）讀字，
   回來的字變成「看不見的字」疊在原本位置（mark k:'ocr'），匯出後可以搜尋、複製、轉 Word。 */
function findLines(cv){const W=cv.width,H=cv.height,d=cv.getContext('2d').getImageData(0,0,W,H).data,N=W*H,g=new Uint8Array(N),hs=new Float64Array(256);
  for(let i=0;i<N;i++){const v=(d[i*4]*.3+d[i*4+1]*.59+d[i*4+2]*.11)|0;g[i]=v;hs[v]++;}
  let sum=0;for(let v=0;v<256;v++)sum+=v*hs[v];let sB=0,wB=0,best=-1,th=128;for(let t=0;t<256;t++){wB+=hs[t];if(!wB)continue;const wF=N-wB;if(!wF)break;sB+=t*hs[t];const b=wB*wF*Math.pow(sB/wB-(sum-sB)/wF,2);if(b>best){best=b;th=t;}}
  const ink=new Uint8Array(N);let n=0;for(let i=0;i<N;i++)if(g[i]<=th){ink[i]=1;n++;}if(n>N*.5)for(let i=0;i<N;i++)ink[i]^=1;
  const G=Math.max(4,Math.round(W*.012)),sm=new Uint8Array(N);
  for(let y=0;y<H;y++){let last=-1;const o=y*W;for(let x=0;x<W;x++)if(ink[o+x]){if(last>=0&&x-last<=G)sm.fill(1,o+last+1,o+x);sm[o+x]=1;last=x;}}
  const lab=new Int32Array(N).fill(-1),boxes=[],st=[];
  for(let i=0;i<N;i++){if(!sm[i]||lab[i]>=0)continue;const b={x0:1e9,y0:1e9,x1:-1,y1:-1,ink:0};lab[i]=boxes.length;st.push(i);
    while(st.length){const c=st.pop(),x=c%W,y=(c/W)|0;if(x<b.x0)b.x0=x;if(x>b.x1)b.x1=x;if(y<b.y0)b.y0=y;if(y>b.y1)b.y1=y;if(ink[c])b.ink++;
      if(x>0&&sm[c-1]&&lab[c-1]<0){lab[c-1]=boxes.length;st.push(c-1);}if(x<W-1&&sm[c+1]&&lab[c+1]<0){lab[c+1]=boxes.length;st.push(c+1);}
      if(y>0&&sm[c-W]&&lab[c-W]<0){lab[c-W]=boxes.length;st.push(c-W);}if(y<H-1&&sm[c+W]&&lab[c+W]<0){lab[c+W]=boxes.length;st.push(c+W);}}
    boxes.push(b);}
  let bx=boxes.map(b=>({...b,w:b.x1-b.x0+1,h:b.y1-b.y0+1})).filter(b=>b.h>=5&&b.h<=H*.1&&b.w>=4&&b.w*b.h>=40&&b.ink>=b.w*b.h*.04);
  if(!bx.length)return[];const hsrt=bx.map(b=>b.h).sort((a,b)=>a-b),med=hsrt[hsrt.length>>1];bx=bx.filter(b=>b.h<=med*3.5&&b.h>=med*.35);
  /* 同一行、離得不遠的併在一起 */
  bx.sort((a,b)=>a.x0-b.x0);let changed=true;while(changed){changed=false;for(let i=0;i<bx.length;i++)for(let j=i+1;j<bx.length;j++){const a=bx[i],b=bx[j],ov=Math.min(a.y1,b.y1)-Math.max(a.y0,b.y0),mh=Math.max(a.h,b.h);
      if(ov>Math.min(a.h,b.h)*.5&&b.x0-a.x1<mh*1.6&&a.x0-b.x1<mh*1.6){a.x0=Math.min(a.x0,b.x0);a.x1=Math.max(a.x1,b.x1);a.y0=Math.min(a.y0,b.y0);a.y1=Math.max(a.y1,b.y1);a.w=a.x1-a.x0+1;a.h=a.y1-a.y0+1;a.ink+=b.ink;bx.splice(j,1);j--;changed=true;}}}
  return bx.sort((a,b)=>(a.y0+a.h/2)-(b.y0+b.h/2)||a.x0-b.x0).slice(0,400);}
async function ocrItem(it,o){const pg=await itemPage(it),k0=1800/Math.max(viewSize(it).w,viewSize(it).h),r=await renderPage(pg,Math.min(4,Math.max(1.5,k0)),{collect:false});
  const lines=findLines(r.canvas);if(!lines.length){r.canvas.width=1;return{lines:[],text:''};}
  const k=Math.min(1,1600/Math.max(r.W,r.H)),c=mkCanvas(Math.round(r.W*k),Math.round(r.H*k)),x=c.getContext('2d');x.drawImage(r.canvas,0,0,c.width,c.height);
  x.lineWidth=1;x.font='bold 14px Arial';x.textBaseline='bottom';lines.forEach((b,i)=>{x.strokeStyle='#e0001b';x.strokeRect(b.x0*k-1.5,b.y0*k-1.5,b.w*k+3,b.h*k+3);const t=String(i+1),tw=x.measureText(t).width;
    const lx=Math.max(0,b.x0*k-tw-5),ly=b.y0*k+Math.min(16,b.h*k+3);x.fillStyle='#fff';x.fillRect(lx,ly-15,tw+3,15);x.fillStyle='#e0001b';x.fillText(t,lx+1.5,ly);});
  const url=c.toDataURL('image/jpeg',.85);c.width=1;
  const out=await (o.ask||callLLMImg)('你是精準的文件文字辨識（OCR）引擎。','這是一頁掃描文件。每一行文字都用紅框標了編號（編號在框的左上角）。請逐一辨識每個編號紅框裡的文字，原文照抄：繁體／簡體、英文、數字、標點、全形半形都照原樣，不要翻譯、不要改寫、不要補字。只輸出一個 JSON 物件，例如 {"1":"第一行的字","2":"第二行的字"}，不要其他說明。看不清楚的給空字串。總共 '+lines.length+' 行。',url,8000);
  const a=out.indexOf('{'),b=out.lastIndexOf('}');let J;try{J=JSON.parse(out.slice(a,b+1));}catch(e){throw new Error('AI 回傳的格式有誤，請再試一次');}
  const iv=minv(r.base),P=(px,py)=>mapp(iv,px,py),res=[];
  lines.forEach((bx,i)=>{const t=String(J[i+1]==null?'':J[i+1]).replace(/\s+/g,' ').trim();if(!t)return;const p0=P(bx.x0,bx.y1+1),px=P(bx.x1+1,bx.y1+1),py=P(bx.x0,bx.y0),vx=[px[0]-p0[0],px[1]-p0[1]],vy=[py[0]-p0[0],py[1]-p0[1]],w=Math.hypot(...vx),h=Math.hypot(...vy);if(w<1||h<1)return;
    const ux=[vx[0]/w,vx[1]/w],uy=[vy[0]/h,vy[1]/h];res.push({m:[ux[0],ux[1],uy[0],uy[1],p0[0]+vy[0]*.2,p0[1]+vy[1]*.2],w,h,text:t});});
  r.canvas.width=1;return{lines:res,text:res.map(l=>l.text).join('\n')};}
async function ocrRun(a){a=a||{};if(!a.ask&&!aiReady())throw aiNeed(0,'文字辨識要先連接 AI');
  let idx=pagesOf(a.pages||(A.sel.size?'selected':'all'));const prog=a.onProgress||(()=>{});
  if(!a.force){const keep=[];for(const i of idx){const it=A.items[i];if((it.marks||[]).some(m=>m.k==='ocr')){continue;}if(it.src.type==='pdf'){const r=await renderPage(it.src.page,.3,{});const n=textLines(r.runs).filter(l=>!l.inv).length;r.canvas.width=1;if(n>=3)continue;}keep.push(i);}idx=keep;}
  if(!idx.length)throw new Error('沒有需要辨識的頁面（這些頁本來就有字，或已經辨識過；要重做請勾選頁面再加 force）');
  let nl=0;const texts=[];for(let j=0;j<idx.length;j++){prog(j,idx.length);const it=A.items[idx[j]],r=await ocrItem(it,a);nl+=r.lines.length;texts.push(`--- 第 ${idx[j]+1} 頁 ---\n`+r.text);
    it.marks=[...(it.marks||[]).filter(m=>m.k!=='ocr'),{k:'ocr',lines:r.lines}];}
  prog(idx.length,idx.length);return{pages:idx.map(i=>i+1),lines:nl,text:texts.join('\n\n')};}
function ocrShow(txt){const d=document.createElement('dialog');d.innerHTML='<h3>辨識出來的文字</h3><p class="hint">匯出的 PDF 已經可以搜尋、複製這些字，也可以「轉成 Word」。AI 偶爾會認錯字，重要文件請核對。</p>';const ta=el('textarea');ta.value=txt;ta.style.cssText='width:min(640px,80vw);height:50vh';
  const row=el('div');row.style.cssText='display:flex;gap:8px;justify-content:flex-end;margin-top:8px';const cp=el('button','','複製全部'),ok=el('button','pri','好');cp.onclick=()=>{navigator.clipboard&&navigator.clipboard.writeText(ta.value).then(()=>toast('已複製'),()=>{ta.select();});};ok.onclick=()=>{d.close();d.remove();};row.append(cp,ok);d.append(ta,row);document.body.append(d);d.showModal();}
async function ocrGo(){if(!A.items.length)return toast('還沒有加入任何檔案');const b=$('#bOcr'),t0=b.textContent;b.disabled=true;
  try{const r=await ocrRun({onProgress:(k,n)=>{b.textContent=`辨識中 ${Math.min(k+1,n)}/${n}`;}});commit();toast(`辨識好了：${r.pages.length} 頁、${r.lines} 行`);ocrShow(r.text);}catch(e){toast(e.message);}finally{b.disabled=false;b.textContent=t0;}}
/* ---------- 簽名、印章視窗 ---------- */
function tabs(dlg){const bs=dlg.querySelectorAll('.tabs button');bs.forEach(b=>b.onclick=()=>{bs.forEach(x=>x.classList.toggle('on',x===b));dlg.querySelectorAll('.tp').forEach(p=>p.hidden=p.dataset.t!==b.dataset.t);dlg.dataset.tab=b.dataset.t;if(b.dataset.t==='saved')fillLib(dlg);});dlg.dataset.tab=bs[0].dataset.t;}
function fillLib(dlg){const kind=dlg.id==='dSig'?'sig':'stamp',box=dlg.querySelector('.lib'),list=libGet().map((x,i)=>[x,i]).filter(([x])=>x.kind===kind).reverse();box.textContent='';
  if(!list.length){box.append(el('div','hint',kind==='sig'?'還沒有存過簽名。':'還沒有存過印章。'));return;}
  for(const[x,i]of list){const c=el('div','libIt'),th=x.type==='ink'?inkThumb(x):Object.assign(el('img'),{src:x.url});const del=el('button','','✕');del.title='從這台電腦刪掉';del.onclick=e=>{e.stopPropagation();const l=libGet();l.splice(i,1);libSave(l);fillLib(dlg);};
    c.append(th,del);c.title='點一下放到頁面上';c.onclick=()=>{dlg.close();placeLib(x);};box.append(c);}}
function inkThumb(x){const c=mkCanvas(240,Math.max(20,240*x.h/x.w)),g=c.getContext('2d');g.strokeStyle=x.color;g.lineWidth=Math.max(1.5,(x.lwRel||.012)*240);g.lineCap=g.lineJoin='round';for(const st of x.strokes){g.beginPath();for(let i=0;i<st.length;i+=2)i?g.lineTo(st[i]*c.width,st[i+1]*c.height):g.moveTo(st[i]*c.width,st[i+1]*c.height);g.stroke();}return c;}
const PAD={strokes:[],color:'#111111',lw:5};
function padDraw(){const c=$('#sigPad'),g=c.getContext('2d');g.clearRect(0,0,c.width,c.height);g.strokeStyle='#dfe3ea';g.lineWidth=2;g.setLineDash([10,8]);g.beginPath();g.moveTo(40,c.height*.72);g.lineTo(c.width-40,c.height*.72);g.stroke();g.setLineDash([]);
  g.strokeStyle=PAD.color;g.lineWidth=PAD.lw;g.lineCap=g.lineJoin='round';for(const st of PAD.strokes){g.beginPath();for(let i=0;i<st.length;i+=2)i?g.lineTo(st[i],st[i+1]):g.moveTo(st[i],st[i+1]);if(st.length===2)g.lineTo(st[0]+.5,st[1]);g.stroke();}}
function padInit(){const c=$('#sigPad');let cur=null;const pt=e=>{const r=c.getBoundingClientRect();return[(e.clientX-r.left)*c.width/r.width,(e.clientY-r.top)*c.height/r.height];};
  c.onpointerdown=e=>{e.preventDefault();c.setPointerCapture(e.pointerId);cur=pt(e);PAD.strokes.push(cur);padDraw();};
  c.onpointermove=e=>{if(!cur)return;const evs=e.getCoalescedEvents?e.getCoalescedEvents():[e];for(const ev of evs){const p=pt(ev),l=cur.length;if(Math.hypot(p[0]-cur[l-2],p[1]-cur[l-1])>1.2)cur.push(p[0],p[1]);}padDraw();};
  c.onpointerup=c.onpointercancel=()=>{cur=null;};
  $('#sigClr').onclick=()=>{PAD.strokes=[];padDraw();};$('#sigUndo').onclick=()=>{PAD.strokes.pop();padDraw();};
  document.querySelectorAll('#sigColors button').forEach(b=>b.onclick=()=>{PAD.color=b.dataset.c;document.querySelectorAll('#sigColors button').forEach(x=>x.classList.toggle('on',x===b));padDraw();});
  $('#sigLw').oninput=()=>{PAD.lw=+$('#sigLw').value;padDraw();};}
function padItem(){const pts=PAD.strokes.flat();if(!pts.length)return null;let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(let i=0;i<pts.length;i+=2){x0=Math.min(x0,pts[i]);x1=Math.max(x1,pts[i]);y0=Math.min(y0,pts[i+1]);y1=Math.max(y1,pts[i+1]);}
  const pad=PAD.lw,w=Math.max(10,x1-x0+pad*2),h=Math.max(10,y1-y0+pad*2);return{id:'s'+Date.now().toString(36),kind:'sig',type:'ink',w,h,color:PAD.color,lwRel:PAD.lw/w,strokes:PAD.strokes.map(st=>st.map((v,i)=>i%2?(v-y0+pad)/h:(v-x0+pad)/w).map(v=>Math.round(v*10000)/10000)),t:Date.now()};}
let sigPhoto=null,stPhoto=null;
async function pickImage(){return new Promise(res=>{const f=el('input');f.type='file';f.accept='image/*';f.onchange=()=>{const file=f.files[0];if(!file)return res(null);const im=new Image();im.onload=()=>res(im);im.onerror=()=>{toast('這張圖片打不開');res(null);};im.src=URL.createObjectURL(file);};f.click();});}
function showPrev(cv,src){const g=cv.getContext('2d');if(!src){cv.width=600;cv.height=200;g.fillStyle='#f3f4f6';g.fillRect(0,0,600,200);g.fillStyle='#999';g.font='20px sans-serif';g.textAlign='center';g.fillText('還沒有選照片',300,105);return;}const k=Math.min(600/src.width,260/src.height,3);cv.width=Math.max(1,src.width*k);cv.height=Math.max(1,src.height*k);g.clearRect(0,0,cv.width,cv.height);
  for(let y=0;y<cv.height;y+=12)for(let x=0;x<cv.width;x+=12){g.fillStyle=((x+y)/12)%2?'#eee':'#fff';g.fillRect(x,y,12,12);}g.drawImage(src,0,0,cv.width,cv.height);}
function sigPhotoCut(){if(!sigPhoto)return null;const v=$('#sigCol').value,col=v?[parseInt(v.slice(1,3),16),parseInt(v.slice(3,5),16),parseInt(v.slice(5,7),16)]:null;return cutout(sigPhoto,{strength:+$('#sigStr').value,color:col});}
function stPhotoCut(){if(!stPhoto)return null;return cutout(stPhoto,{strength:+$('#stStr').value,red:$('#stRed').checked});}
function stampDraw(){const c=makeStamp({text:$('#stText').value,sub:$('#stSub').value,shape:$('#stShape').value,color:$('#stColor').value});const t=trimCanvas(c);showPrev($('#stMk'),t);return t;}
function openSig(){if(!A.items.length)return toast('請先加入 PDF 或圖片');if(!E.on)openEditor(A.sel.size?A.items.findIndex(x=>A.sel.has(x.id)):0);const d=$('#dSig');padDraw();showPrev($('#sigPrev'),sigPhoto?sigPhotoCut():null);d.showModal();if(d.dataset.tab==='saved')fillLib(d);}
function openStamp(){if(!A.items.length)return toast('請先加入 PDF 或圖片');if(!E.on)openEditor(A.sel.size?A.items.findIndex(x=>A.sel.has(x.id)):0);const d=$('#dStamp');stampDraw();showPrev($('#stPrev'),stPhoto?stPhotoCut():null);d.showModal();if(d.dataset.tab==='saved')fillLib(d);}
function canvasItem(c,kind){const url=c.toDataURL('image/png');return{id:kind[0]+Date.now().toString(36),kind,type:'img',url,w:c.width,h:c.height,t:Date.now()};}
function sigOk(){const d=$('#dSig'),tab=d.dataset.tab;let item=null;
  if(tab==='draw'){item=padItem();if(!item)return toast('先在框裡簽名');}else if(tab==='photo'){const c=sigPhotoCut();if(!c)return toast(sigPhoto?'照片裡找不到筆跡，試著把去背強度調低':'先選一張簽名的照片');item=canvasItem(c,'sig');}else return;
  if($('#sigKeep').checked)libAdd(item);d.close();placeLib(item);if(tab==='draw'){PAD.strokes=[];}}
function stOk(){const d=$('#dStamp'),tab=d.dataset.tab;let item=null;
  if(tab==='make'){const c=stampDraw();item=canvasItem(c,'stamp');item.wpt=$('#stShape').value==='oval'?110:$('#stShape').value==='round'?100:70;}else if(tab==='photo'){const c=stPhotoCut();if(!c)return toast(stPhoto?'照片裡找不到印泥的顏色，試著取消「只留紅色」':'先選一張印章的照片');item=canvasItem(c,'stamp');}else return;
  if($('#stKeep').checked)libAdd(item);d.close();placeLib(item);}
/* ---------- 轉成圖片視窗 ---------- */
async function wordGo(){if(!A.items.length)return toast('還沒有加入任何檔案');const pages=A.sel.size?'selected':'all';
  const b=$('#bWord'),t0=b.textContent;b.disabled=true;try{const w=await pdfToWord({pages,onProgress:(k,n)=>{b.textContent=`轉換中 ${k+1}/${n}`;}});
    toast('已轉成 Word。'+(w.notes.length?'注意：'+w.notes.join('；'):'版面是照原本位置排的，複雜的版面可能要稍微調整。'));}catch(e){console.warn(e);toast('轉換失敗：'+e.message);}finally{b.disabled=false;b.textContent=t0;}}
function openImgDlg(){if(!A.items.length)return toast('還沒有加入任何檔案');$('#imgRange').value=A.sel.size?'selected':'all';$('#imgProg').textContent='';$('#dImg').showModal();}
async function imgGo(){const b=$('#imgOk');b.disabled=true;try{const n=await exportImages({format:$('#imgFmt').value,dpi:+$('#imgDpi').value,pages:$('#imgRange').value==='range'?($('#imgPages').value.trim()||'all'):$('#imgRange').value,onProgress:(k,t)=>{$('#imgProg').textContent=k<t?`正在轉第 ${k+1} / ${t} 頁…`:'完成';}});
    $('#dImg').close();toast(n>1?`已轉成 ${n} 張圖片（打包成一個壓縮檔）`:'已轉成圖片');}catch(e){toast('轉換失敗：'+e.message);}b.disabled=false;}
/* ---------- 指令（畫面按鈕、AI、外部程式共用） ---------- */
function itemAt(page){const i=pagesOf([page||1])[0];return[i,A.items[i]];}
async function viewToPage(it,x,y){const pg=await itemPage(it),pb=pageBase(pg,1,it.rot);return mapp(minv(pb.base),+x||0,+y||0);}
/* 取一個點的顏色：先複製到 1×1 小畫布再讀，不拖慢大畫布 */
let PIX=null;function pixAt(c,x,y){if(!PIX)PIX=mkCanvas(1,1).getContext('2d',{willReadFrequently:true});x=clamp(Math.round(x),0,c.width-1);y=clamp(Math.round(y),0,c.height-1);PIX.clearRect(0,0,1,1);PIX.drawImage(c,x,y,1,1,0,0,1,1);return PIX.getImageData(0,0,1,1).data;}
function makeEditMark(l,canvas,base){const fsz=l.fs||1,cover=!l.top||l.inv;let bg=null;if(cover&&canvas){const x=canvas.getContext('2d'),pts=[];for(const[u,v]of[[-.4,-.35],[l.len+.4*l.size,-.35],[-.4,1.05*l.size],[l.len/2,-.38*l.size],[l.len/2,1.08*l.size],[l.len+.4*l.size,1.05*l.size]]){const d=mapp(base,l.x+l.cos*u-l.sin*v,l.y+l.sin*u+l.cos*v);try{pts.push(pixAt(canvas,d[0],d[1]));}catch(e){}}
    const md=i=>pts.map(p=>p[i]).sort((a,b)=>a-b)[pts.length>>1];bg=pts.length?'#'+[md(0),md(1),md(2)].map(v=>v.toString(16).padStart(2,'0')).join(''):'#ffffff';}
  return{k:'edit',key:lineKey(l),ids:cover?[]:l.runs.map(r=>({id:r.id,op:r.op,adv:r.adv,fs:r.fs,th:r.th})),orig:l.text,text:l.text,x:l.x,y:l.y,cos:l.cos,sin:l.sin,size:l.size,len:l.len,th:l.th||1,tcPage:(l.tc||0)*l.size/fsz,
    color:l.color,fref:plainRef(l.fref),frefs:lineFrefs(l),fname:l.fname,top:!cover,cover,bg,align:'l'};}
async function pageLines(it){const r=await renderPage(it.src.page,1,{rot:it.rot,annots:false});return{r,lines:textLines(r.runs)};}
reg('page.edit','打開某一頁來改字、簽名、蓋章','page（頁碼）',a=>{openEditor((+a.page||1)-1);return'nocommit';});
reg('text.replace','把文件裡的字換掉（新字用原本的字型、放在原本的位置）','find（原本的字）, replace（新的字）, pages（可省略＝全部）, align（"l" 靠左、"c" 置中、"r" 靠右，可省略）',async a=>{const find=String(a.find||'');if(!find)throw new Error('要告訴我原本的字');const rep=String(a.replace??'');let n=0;
  for(const i of pagesOf(a.pages||'all')){const it=A.items[i];if(it.src.type!=='pdf')continue;const{r,lines}=await pageLines(it);
    for(const l of lines){const key=lineKey(l),ex=(it.marks||[]).find(m=>m.k==='edit'&&m.key===key),cur=ex?ex.text:l.text;if(!cur.includes(find))continue;const nt=cur.split(find).join(rep);
      if(ex)it.marks=it.marks.map(m=>m===ex?Object.assign({},m,{text:nt}):m);else{const m=makeEditMark(l,r.canvas,r.base);m.text=nt;if(['l','c','r'].includes(a.align))m.align=a.align;else if(l.vert)continue;it.marks=[...(it.marks||[]),m];}n++;}}
  if(!n)throw new Error('找不到「'+find+'」（只能找同一行裡的字）');toast(`已換掉 ${n} 處`);});
reg('text.lines','列出某一頁可以改的每一行字（結果在 raby.lastResult）','page（頁碼）',async a=>{const[,it]=itemAt(a.page);if(it.src.type!=='pdf')throw new Error('這頁是圖片，沒有文字');const{lines}=await pageLines(it);window.raby.lastResult=lines.map((l,k)=>({line:k+1,text:l.text,size:Math.round(l.size*10)/10}));return'nocommit';});
reg('text.edit','改某一頁的第幾行字','page（頁碼）, line（第幾行，見 text.lines）, text（新的字）, align（"l"／"c"／"r"）',async a=>{const[,it]=itemAt(a.page);if(it.src.type!=='pdf')throw new Error('這頁是圖片，沒有文字');const{r,lines}=await pageLines(it),l=lines[(+a.line||1)-1];if(!l)throw new Error('沒有這一行');
  const key=lineKey(l),ex=(it.marks||[]).find(m=>m.k==='edit'&&m.key===key);if(ex)it.marks=it.marks.map(m=>m===ex?Object.assign({},m,{text:String(a.text??''),align:a.align||m.align}):m);else{const m=makeEditMark(l,r.canvas,r.base);m.text=String(a.text??'');if(['l','c','r'].includes(a.align))m.align=a.align;it.marks=[...(it.marks||[]),m];}});
reg('text.add','在頁面上加一行字','page（頁碼）, x, y（從頁面左上角算起的位置，單位 pt，1 pt≈0.35 mm；A4 寬 595、高 842）, text, size（字大小 pt，預設 12）, color（#RRGGBB）, font（"sans" 黑體、"serif" 明體）, bold（true／false）',async a=>{const[,it]=itemAt(a.page),size=clamp(+a.size||12,3,300),p=await viewToPage(it,a.x,(+a.y||0)+size*.85),t=(-totalRot(it)+360)%360;
  it.marks=[...(it.marks||[]),{k:'text',x:p[0],y:p[1],size,color:/^#[0-9a-f]{6}$/i.test(a.color||'')?a.color:'#000000',text:String(a.text??''),font:a.font==='serif'?'serif':'sans',bold:!!a.bold,a:t}];});
async function placeCmd(a,kind){const[i,it]=itemAt(a.page),lib=libGet().filter(x=>x.kind===kind);if(!lib.length)throw new Error(kind==='sig'?'還沒有存過簽名，請先按「簽名」寫一個並勾選存起來':'還沒有存過印章，請先按「蓋章」做一個');
  const pick=a.which?lib[clamp((+a.which|0)-1,0,lib.length-1)]:lib[lib.length-1],pg=await itemPage(it),pb=pageBase(pg,1,it.rot),c=a.x!=null?await viewToPage(it,a.x,a.y):mapp(minv(pb.base),pb.W/2,pb.H*.8);
  placeLib(pick,c,i);const w=+a.width||0;if(w){const L=it.marks.length-1,m=it.marks[L],k=w/m.w;it.marks=it.marks.map((x,j)=>j===L?Object.assign({},x,{w:x.w*k,h:x.h*k,lw:x.lw?x.lw*k:x.lw}):x);}}
reg('sign.place','把之前存的簽名放到頁面上','page（頁碼）, x, y（簽名中心，從左上角算起 pt）, width（寬度 pt，可省略）, which（第幾個存的簽名，可省略＝最新）',a=>placeCmd(a,'sig'));
reg('stamp.place','把之前存的印章蓋到頁面上','page, x, y, width, which（同上）',a=>placeCmd(a,'stamp'));
reg('stamp.make','自己做一個印章並存起來','text（印章上的字，例如公司名稱或姓名）, sub（小字，可省略）, shape（"square" 方形名字章、"round" 圓形公司章、"oval" 橢圓日期章）, color（#RRGGBB，預設紅色）',a=>{const c=trimCanvas(makeStamp({text:a.text,sub:a.sub,shape:['square','round','oval'].includes(a.shape)?a.shape:'round',color:/^#[0-9a-f]{6}$/i.test(a.color||'')?a.color:'#d01c1c'}));const it=canvasItem(c,'stamp');it.wpt=a.shape==='square'?70:a.shape==='oval'?110:100;libAdd(it);toast('印章做好了，已存起來');return'nocommit';});
reg('whiteout.add','用白色（或指定顏色）蓋掉一塊地方','page, x, y（左上角，pt）, w, h（寬高 pt）, color（#RRGGBB，預設白色）',async a=>{const[,it]=itemAt(a.page),p0=await viewToPage(it,a.x,a.y),p1=await viewToPage(it,(+a.x||0)+(+a.w||0),(+a.y||0)+(+a.h||0));
  it.marks=[...(it.marks||[]),{k:'box',cx:(p0[0]+p1[0])/2,cy:(p0[1]+p1[1])/2,w:Math.abs(p1[0]-p0[0]),h:Math.abs(p1[1]-p0[1]),a:0,color:/^#[0-9a-f]{6}$/i.test(a.color||'')?a.color:'#ffffff'}];});
/* 找字塗黑：同樣的字在每一頁都框起來 */
async function findBoxes(it,q,isRe){if(it.src.type!=='pdf')return[];const{lines}=await pageLines(it),out=[];let re=null;
  if(isRe){try{re=new RegExp(q,'g');}catch(e){throw new Error('找字的規則寫錯了');}}const qq=String(q).replace(/\s+/g,'');if(!re&&!qq)return[];
  for(const l of lines){if(l.vert)continue;const G=[];for(const r of l.runs){const sc=Math.hypot(r.m0[0],r.m0[1])||1;for(const g of r.g){if(!g.u||/^\s+$/.test(g.u))continue;G.push({u:g.u,p:(g.x-l.x)*l.cos+(g.y-l.y)*l.sin,w:(g.t||0)*sc});}}
    const S=G.map(g=>g.u).join(''),idx=[];let k=0;const at=[];G.forEach((g,i)=>{for(let j=0;j<g.u.length;j++)at.push(i);});
    if(re){re.lastIndex=0;let m;while((m=re.exec(S))){if(!m[0].length){re.lastIndex++;continue;}idx.push([m.index,m.index+m[0].length]);}}
    else{let f=S.indexOf(qq);while(f>=0){idx.push([f,f+qq.length]);f=S.indexOf(qq,f+qq.length);}}
    for(const[a,b]of idx){const g0=G[at[a]],g1=G[at[b-1]],u0=g0.p-l.size*.06,u1=g1.p+Math.max(g1.w,l.size*.3)+l.size*.06,cu=(u0+u1)/2,cv=l.size*.33;
      out.push({k:'box',redact:true,color:'#000000',cx:l.x+l.cos*cu-l.sin*cv,cy:l.y+l.sin*cu+l.cos*cv,w:u1-u0,h:l.size*1.25,a:-Math.atan2(l.sin,l.cos)*180/Math.PI});}}
  return out;}
async function redactFind(q,pages,isRe){let n=0;for(const i of pagesOf(pages||'all')){const it=A.items[i],bx=await findBoxes(it,q,isRe);if(bx.length){it.marks=[...(it.marks||[]),...bx];n+=bx.length;}}return n;}
reg('redact.add','把一塊地方塗黑（匯出時底下的字會真的刪掉）','page, x, y（左上角，pt）, w, h',async a=>{const[,it]=itemAt(a.page),p0=await viewToPage(it,a.x,a.y),p1=await viewToPage(it,(+a.x||0)+(+a.w||0),(+a.y||0)+(+a.h||0));
  it.marks=[...(it.marks||[]),{k:'box',redact:true,color:'#000000',cx:(p0[0]+p1[0])/2,cy:(p0[1]+p1[1])/2,w:Math.abs(p1[0]-p0[0]),h:Math.abs(p1[1]-p0[1]),a:0}];});
reg('redact.find','找出某些字，每一頁都塗黑（例如身分證字號、電話）','text（要找的字）, regex（true＝用規則找，例如 "[A-Z][12]\\d{8}"）, pages（可省略＝全部）',async a=>{const n=await redactFind(a.text,a.pages,!!a.regex);window.raby.lastResult={count:n};toast(n?`找到 ${n} 處，已經塗黑。匯出時這些字會從檔案刪掉`:'沒有找到這些字');if(!n)return'nocommit';});
reg('highlight.find','找出某些字畫上螢光筆／底線／刪除線（匯出成真的註解）','text（要找的字）, type（"hl" 螢光、"ul" 底線、"so" 刪除線）, color（"yellow"／"green"／"pink"／"blue"／"red" 或 #RRGGBB）, regex（true＝用規則找）, pages（可省略＝全部）',async a=>{const ty=['hl','ul','so'].includes(a.type)?a.type:'hl',col=/^#[0-9a-f]{6}$/i.test(a.color||'')?a.color:HLC[a.color]||(ty==='hl'?HLC.yellow:'#e5484d');let n=0;
  for(const i of pagesOf(a.pages||'all')){const it=A.items[i],bx=await findBoxes(it,a.text,!!a.regex);if(bx.length){it.marks=[...(it.marks||[]),...bx.map(b=>({k:'hl',type:ty,color:col,rs:[{cx:b.cx,cy:b.cy,w:b.w,h:b.h*.95,a:b.a}],text:String(a.text)}))];n+=bx.length;}}
  window.raby.lastResult={count:n};toast(n?`畫了 ${n} 處`:'沒有找到這些字');if(!n)return'nocommit';});
reg('note.add','在頁面上貼一張便利貼留言','page, x, y（從左上角算起 pt）, text（留言內容）',async a=>{const[,it]=itemAt(a.page),q=await viewToPage(it,a.x,a.y);it.marks=[...(it.marks||[]),{k:'note',cx:q[0]+9,cy:q[1]-9,w:18,h:18,a:0,text:String(a.text||''),color:'#ffd43b'}];});
reg('mark.delete','刪掉頁面上放的第幾個東西（簽名、印章、文字、遮蓋、改過的字）','page, index（第幾個，從 1 開始）',a=>{const[,it]=itemAt(a.page),k=(+a.index||1)-1;if(!it.marks||!it.marks[k])throw new Error('沒有這個');it.marks=it.marks.filter((_,j)=>j!==k);});
reg('mark.clear','把某幾頁上放的東西全部拿掉（改過的字會變回原本的）','pages',a=>{for(const i of pagesOf(a.pages||'all'))A.items[i].marks=[];});
reg('form.fields','列出可以填的表單欄位（結果在 raby.lastResult）','（不用參數）',async a=>{const out=[];const docs=[...new Set(A.items.filter(i=>i.src.type==='pdf').map(i=>i.src.page.doc))];
  for(const d of docs){const F=formOf(d);if(!F)continue;for(const f of F.fields)if(f.kind!=='push')out.push({file:d.name,name:f.name,type:{text:'文字',check:'勾選',radio:'單選',combo:'下拉',list:'清單',sig:'簽名欄'}[f.kind]||f.kind,value:fieldVal(d,f),options:f.kind==='radio'?f.widgets.map(w=>w.on):f.opt?f.opt.map(o=>o[0]):undefined,page:A.items.findIndex(i=>i.src.type==='pdf'&&i.src.page===d.pages[f.widgets[0].pi])+1,readonly:f.ro});}
  window.raby.lastResult=out;return'nocommit';});
reg('form.fill','填表單欄位','values（{欄位名稱: 值}；勾選框用 true／false，單選填選項名稱）, file（檔名，可省略＝第一個有表單的檔）',async a=>{const docs=[...new Set(A.items.filter(i=>i.src.type==='pdf').map(i=>i.src.page.doc))].filter(d=>formOf(d)&&(!a.file||d.name===a.file));if(!docs.length)throw new Error('沒有可以填的表單');
  const d=docs[0],F=formOf(d),o=fillsOf(d),bad=[];for(const[k,v]of Object.entries(a.values||{})){const f=F.fields.find(x=>x.name===k);if(!f){bad.push(k);continue;}if(f.ro)throw new Error('「'+k+'」是唯讀欄位');
    if(f.kind==='check')o[k]=!!v;else if(f.kind==='radio'){if(v&&!f.widgets.some(w=>w.on===v))throw new Error('「'+k+'」沒有選項 '+v+'，可選：'+f.widgets.map(w=>w.on).join('、'));o[k]=v||'';}
    else if(f.kind==='combo'||f.kind==='list'){const p=f.opt.find(p=>p[0]===String(v)||p[1]===String(v));if(!p&&v)throw new Error('「'+k+'」沒有選項 '+v);o[k]=p?p[0]:'';}else o[k]=String(v??'');}
  if(bad.length)throw new Error('找不到欄位：'+bad.join('、'));if(E.on)renderFormDom(true);});
reg('form.clear','清掉這次填的表單內容（回到檔案原本的值）','（不用參數）',a=>{A.fills=new Map();if(E.on)renderFormDom(true);});
reg('compare.run','比對兩個 PDF（結果在 raby.lastResult）','a（舊版檔名）, b（新版檔名）；兩個都要先加入',async a=>{const docs=loadedDocs(),f=n=>docs.find(d=>d.name===n)||docs[+n];C.a=f(a.a)||docs[0];C.b=f(a.b)||docs[1];if(!C.a||!C.b||C.a===C.b)throw new Error('要先加入兩個不同的 PDF');
  C.res=await cmpDocs(C.a,C.b);if(!$('#cmpView').hidden)cmpShow();window.raby.lastResult={count:C.res.changes.length,changes:C.res.changes.map(c=>({page:c.pb+1,oldPage:c.pa+1,kind:{mod:'改字',del:'刪掉',ins:'新增',pic:'圖片圖形'}[c.kind],old:c.del,new:c.ins}))};return'nocommit';});
reg('compare.export','把比對結果匯出成「新版＋標記」的 PDF','（先執行 compare.run）',async a=>{await cmpExport();return'nocommit';});
reg('export.pdf','匯出 PDF（可壓縮、加密碼）','name（檔名，可省略）, compress（"none" 不壓縮、"normal" 一般、"small" 最小）, password（打開要輸入的密碼，可省略）, lock（true＝只能看和列印）, formFlat（true＝表單填完固定成文字）',async a=>{if(!A.items.length)throw new Error('還沒有加入任何檔案');const{blob,msg}=await makeOutPDF(a);download(blob,(a.name||$('#outName').value.trim()||'raby-pdf')+'-'+stamp()+'.pdf');toast(msg);window.raby.lastResult={size:blob.size};return'nocommit';});
reg('ocr.run','文字辨識：把掃描檔（整頁是圖片）的字讀出來，變成可以搜尋、複製、轉 Word 的字（用你自己的 AI 金鑰，要看得到圖的模型）','pages（可省略＝勾選的頁或全部沒有字的頁）, force（true＝有字或辨識過的也重做）',async a=>{const r=await ocrRun(a);return r;});
reg('export.word','轉成 Word（.docx，可以改字）','pages（可省略＝全部）',async a=>{const b=await pdfToWord(a);return{notes:b.notes,size:b.size};});
reg('export.images','把頁面轉成圖片下載','format（"png"／"jpg"）, dpi（清晰度：96 螢幕、150 一般、300 印刷）, pages（可省略＝全部）',async a=>{await exportImages(a);return'nocommit';});

/* ============ 畫面 ============ */
/* 頁面縮圖格：沒變的那一格直接沿用，不要整頁重做（500 頁每按一下重做 500 格會越用越肥，v465）。
   格子裡的按鈕一律用 A.items[i] 拿現在的那一頁，不可以留住舊的 it（復原後物件會換）。 */
const tileKey=(it,i)=>[i,it.id,thumbKey(it),JSON.stringify(it,(k,v)=>k==='src'||k==='marks'||k[0]==='_'?undefined:v)].join('|');
function refresh(){const g=$('#grid'),oldT=new Map();for(const x of g.children)if(x._k)oldT.set(x._k,x);const newT=[];$('#count').textContent=A.items.length?`共 ${A.items.length} 頁`:'';$('#welcome').style.display=(!A.items.length&&!A.noWelcome)?'grid':'none';
  A.items.forEach((it,i)=>{const K=tileKey(it,i),was=oldT.get(K);if(was&&was._s===it.src){was.classList.toggle('on',A.sel.has(it.id));was.classList.remove('over');was.querySelectorAll('.cropOv').forEach(x=>x.remove());newT.push(was);return;}
    const v=viewSize(it),t=el('div','tile'+(A.sel.has(it.id)?' on':''));t._k=K;t._s=it.src;t.draggable=true;t.dataset.i=i;
    const paper=el('div','paper');const k=Math.min(120/v.w,150/v.h);paper.style.width=Math.max(30,v.w*k)+'px';paper.style.height=Math.max(30,v.h*k)+'px';
    if(it.src.type==='img'&&!(it.marks&&it.marks.length)){const im=el('img');im.src=it.src.thumb;im.style.transform=`rotate(${it.rot}deg)`;im.draggable=false;paper.append(im);}else{paper.append(el('span','pno',String(i+1)));queueThumb(it,paper);}
    const cap=el('div','cap',(it.src.type==='pdf'?`${it.src.name}・原第 ${it.src.idx+1} 頁`:it.src.name));cap.title=cap.textContent;
    const bar=el('div','tbar');const b1=el('button','','↻');b1.title='順時針轉 90°';b1.onclick=e=>{e.stopPropagation();act('pages.rotate',{pages:[i+1],deg:90});};const b2=el('button','','✕');b2.title='刪除這一頁';b2.onclick=e=>{e.stopPropagation();act('pages.delete',{pages:[i+1]});};const b0=el('button','','✎');b0.title='打開這一頁：改字、簽名、蓋章（也可以在頁面上點兩下）';b0.onclick=e=>{e.stopPropagation();openEditor(i);};bar.append(el('span','idx','第 '+(i+1)+' 頁'+(it.marks&&it.marks.length?' ✎':'')),b0,b1,b2);
    t.append(paper,cap,bar);
    t.onclick=e=>{if(e.ctrlKey||e.metaKey||e.shiftKey){A.sel.has(it.id)?A.sel.delete(it.id):A.sel.add(it.id);}else{A.sel.clear();A.sel.add(it.id);}document.querySelectorAll('.tile').forEach((x,j)=>x.classList.toggle('on',A.sel.has(A.items[j].id)));showPage(i+1);};
    t.ondblclick=e=>{e.preventDefault();openEditor(i);};t.ondragstart=e=>e.dataTransfer.setData('text/raby-page',String(i));t.ondragover=e=>{if([...e.dataTransfer.types].includes('text/raby-page')){e.preventDefault();t.classList.add('over');}};t.ondragleave=()=>t.classList.remove('over');
    t.ondrop=e=>{t.classList.remove('over');const f=e.dataTransfer.getData('text/raby-page');if(f==='')return;e.preventDefault();e.stopPropagation();if(+f!==i)act('pages.move',{from:+f+1,to:i+1});};
    newT.push(t);});
  const keep=new Set(newT);for(const x of [...g.children])if(!keep.has(x))x.remove();newT.forEach((t,i)=>{if(g.children[i]!==t)g.insertBefore(t,g.children[i]||null);});thQ=thQ.filter(q=>q[1].isConnected);
  schedulePreview();if(E.on){if(!A.items.length)closeEditor();else{E.i=Math.min(E.i,A.items.length-1);drawEditor();}}}
let lastBlob=null,lastPage=1;
function showPage(n){lastPage=n;if(prevURL)$('#preview').src=prevURL+'#page='+n+'&toolbar=0&navpanes=0';}
function schedulePreview(){clearTimeout(prevT);const box=$('#prevWrap');if(!A.items.length){$('#preview').removeAttribute('src');box.classList.add('empty');return;}box.classList.remove('empty');
  prevT=setTimeout(async()=>{try{const blob=await buildPDF(A.items,A);lastBlob=blob;if(prevURL)URL.revokeObjectURL(prevURL);prevURL=URL.createObjectURL(blob);$('#preview').src=prevURL+'#page='+Math.min(lastPage,A.items.length)+'&toolbar=0&navpanes=0';$('#size').textContent='檔案大小約 '+mb(blob.size)+($('#cmp').value!=='none'?'（壓縮前）':'');}catch(e){toast('預覽失敗：'+e.message);}},500);}
function download(blob,name){const a=el('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),8000);}
const stamp=()=>{const d=new Date(),z=n=>String(n).padStart(2,'0');return`${d.getFullYear()}${z(d.getMonth()+1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}`;};
async function makeOutPDF(o){const cmp=o.compress||'none';let blob=await buildPDF(A.items,{...A,cmp,formFlat:!!o.formFlat}),msg='已匯出';const fp=blob.flatPages||[];
  if(cmp!=='none'){const raw=lastBlob&&lastBlob.size||0;msg=`已匯出，壓縮後 ${mb(blob.size)}`+(raw>blob.size?`（原本約 ${mb(raw)}）`:'');}
  if(o.lock&&!o.password)throw new Error('要先設一個密碼，才能限制複製和修改');
  if(o.password){blob=await encryptPDF(blob,o.password,!!o.lock);msg+='，打開要輸入密碼'+(o.lock?'，而且只能看和列印':'');}
  if(fp.length)msg+=`。第 ${fp.join('、')} 頁的塗黑碰到圖片，整頁轉成圖片才能刪乾淨（這幾頁的字不能再選取）`;
  return{blob,msg};}
const mb=n=>(n/1048576).toFixed(n<1048576?2:1)+' MB';
async function exportPDF(){if(!A.items.length)return toast('還沒有加入任何檔案');const busy=toast('正在匯出…');
  try{const{blob,msg}=await makeOutPDF({compress:$('#cmp').value,password:$('#pwOpen').value,lock:$('#pwLock').checked,formFlat:$('#formFlat').checked});download(blob,($('#outName').value.trim()||'raby-pdf')+'-'+stamp()+'.pdf');toast(msg);}catch(e){toast('匯出失敗：'+e.message);}}
async function exportSplit(){const n=A.items.length;if(!n)return toast('還沒有加入任何檔案');if(n>40)return toast('超過 40 頁，請先用「只保留」選出要拆的頁面');const nm=$('#outName').value.trim()||'raby-pdf';
  try{for(let i=0;i<n;i++){download(await buildPDF([A.items[i]],{...A,pn:{...A.pn,on:false}}),`${nm}-第${String(i+1).padStart(2,'0')}頁.pdf`);await new Promise(r=>setTimeout(r,350));}toast(`已拆成 ${n} 個檔案（瀏覽器若詢問，請允許下載多個檔案）`);}catch(e){toast('拆分失敗：'+e.message);}}
function syncForm(){$('#wmText').value=A.wm.text;$('#wmSize').value=A.wm.size;$('#wmAngle').value=A.wm.angle;$('#wmOp').value=Math.round(A.wm.opacity*100);$('#wmColor').value=A.wm.color;$('#wmTile').checked=A.wm.tile;$('#pnOn').checked=A.pn.on;$('#pnFmt').value=A.pn.fmt;$('#pnSkip').value=String(A.pn.skip||0);$('#pnV').value=A.pn.vpos||'b';$('#bmOn').checked=A.bm!==false;$('#pnPos').value=A.pn.pos;$('#imgSize').value=A.img;}
(function init(){
  document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
/* 從畫面加檔案：打不開時一定要告訴使用者（沒輸入密碼、檔案壞掉） */function addFilesUI(...a){return addFiles(...a).catch(e=>toast((e&&e.message)||String(e)));}
  const pick=()=>$('#fIn').click();$('#bAdd').onclick=pick;$('#wOpen').onclick=pick;$('#fIn').onchange=e=>{addFilesUI([...e.target.files]);e.target.value='';};
  $('#bExport').onclick=exportPDF;$('#bSplit').onclick=exportSplit;$('#bUndo').onclick=undo;$('#bRedo').onclick=redo;$('#bAI').onclick=()=>openAI();
  $('#bEdit').onclick=()=>openEditor(A.sel.size?Math.max(0,A.items.findIndex(x=>A.sel.has(x.id))):0);$('#bImg').onclick=openImgDlg;$('#bWord').onclick=wordGo;$('#bOcr').onclick=ocrGo;$('#imgOk').onclick=imgGo;$('#imgRange').onchange=()=>{$('#imgPages').hidden=$('#imgRange').value!=='range';};
  $('#edBack').onclick=closeEditor;$('#edPrev').onclick=()=>{if(E.i>0){E.i--;E.sel=-1;closePop();drawEditor(true);}};$('#edNext').onclick=()=>{if(E.i<A.items.length-1){E.i++;E.sel=-1;closePop();drawEditor(true);}};
  $('#bCmp').onclick=openCompare;$('#cmpClose').onclick=closeCompare;$('#cmpGo').onclick=runCompare;$('#cmpPrev').onclick=()=>cmpGo(C.cur-1);$('#cmpNext').onclick=()=>cmpGo(C.cur+1);$('#cmpExp').onclick=()=>cmpExport().catch(e=>toast('匯出失敗：'+e.message));
  for(const[id,w]of[['#cmpA','a'],['#cmpB','b']])$(id).onchange=async()=>{const s=$(id);if(s.value==='pick'){const inp=el('input');inp.type='file';inp.accept='.pdf,application/pdf';inp.onchange=async()=>{const f=inp.files[0];if(!f){cmpFill();return;}try{C[w]=await loadCmpFile(f);C.res=null;}catch(e){toast(f.name+'：'+e.message);}cmpFill();};inp.click();return;}C[w]=s.selectedOptions[0]._d;C.res=null;};
  document.querySelectorAll('#edTools [data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));document.querySelectorAll('#edHlOpts [data-ht]').forEach(b=>b.onclick=()=>{E.hlType=b.dataset.ht;document.querySelectorAll('#edHlOpts [data-ht]').forEach(x=>x.classList.toggle('on',x===b));});document.querySelectorAll('#edHlOpts [data-hc]').forEach(b=>b.onclick=()=>{E.hlCol=b.dataset.hc;document.querySelectorAll('#edHlOpts [data-hc]').forEach(x=>x.classList.toggle('on',x===b));});
  const redGo=()=>{const q=$('#edRedQ').value.trim();if(!q)return toast('先打要塗黑的字');act('redact.find',{text:q,regex:$('#edRedRe').checked});};$('#edRedGo').onclick=redGo;$('#edRedQ').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();redGo();}e.stopPropagation();};$('#edSig').onclick=openSig;$('#edStamp').onclick=openStamp;
  $('#edZi').onclick=()=>{E.zoom=Math.min(6,E.zoom*1.25);drawEditor();};$('#edZo').onclick=()=>{E.zoom=Math.max(.25,E.zoom/1.25);drawEditor();};$('#edFit').onclick=()=>{E.zoom=1;drawEditor();};
  const ep=$('#edPage');ep.addEventListener('pointerdown',edDown);ep.addEventListener('pointermove',edMove);ep.addEventListener('pointerup',edUp);ep.addEventListener('pointercancel',edUp);ep.addEventListener('pointerleave',()=>{if(!drag)hideHl();});
  $('#edScroll').addEventListener('wheel',e=>{if(e.ctrlKey||e.altKey){e.preventDefault();E.zoom=clamp(E.zoom*(e.deltaY<0?1.1:1/1.1),.25,6);clearTimeout(E.wt);E.wt=setTimeout(()=>drawEditor(),120);}},{passive:false});
  addEventListener('resize',()=>{if(E.on){clearTimeout(E.rt);E.rt=setTimeout(()=>drawEditor(),200);}});
  tabs($('#dSig'));tabs($('#dStamp'));padInit();$('#sigOk').onclick=sigOk;$('#stOk').onclick=stOk;
  $('#sigPick').onclick=async()=>{const im=await pickImage();if(im){sigPhoto=im;showPrev($('#sigPrev'),sigPhotoCut());}};$('#sigStr').oninput=$('#sigCol').onchange=()=>showPrev($('#sigPrev'),sigPhotoCut());
  $('#stPick').onclick=async()=>{const im=await pickImage();if(im){stPhoto=im;showPrev($('#stPrev'),stPhotoCut());}};$('#stStr').oninput=$('#stRed').onchange=()=>showPrev($('#stPrev'),stPhotoCut());
  ['stText','stSub','stShape','stColor'].forEach(id=>$('#'+id).addEventListener('input',stampDraw));
  $('#bClear').onclick=()=>{if(!A.items.length)return;A.items=[];A.sel.clear();A.noWelcome=false;commit();};
  const rng=()=>$('#range').value.trim();$('#bKeep').onclick=()=>rng()?act('pages.keep',{pages:rng()}):toast('先填頁碼，例如 1-3,5');$('#bDel').onclick=()=>rng()?act('pages.delete',{pages:rng()}):toast('先填頁碼，例如 1-3,5');
  $('#bRotAll').onclick=()=>act('pages.rotate',{pages:A.sel.size?'selected':'all',deg:90});$('#bRev').onclick=()=>act('pages.reverse',{});
  let t=0;const later=fn=>()=>{fn();refresh();clearTimeout(t);t=setTimeout(()=>{hist=hist.slice(0,hi+1);hist.push(snap());hi=hist.length-1;},600);};
  $('#wmText').oninput=later(()=>A.wm.text=$('#wmText').value);$('#wmSize').oninput=later(()=>A.wm.size=+$('#wmSize').value);$('#wmAngle').oninput=later(()=>A.wm.angle=+$('#wmAngle').value);$('#wmOp').oninput=later(()=>A.wm.opacity=$('#wmOp').value/100);$('#wmColor').oninput=later(()=>A.wm.color=$('#wmColor').value);$('#wmTile').onchange=later(()=>A.wm.tile=$('#wmTile').checked);
  [['機密','#cc2222'],['樣本','#888888'],['僅供內部使用','#888888'],['草稿','#888888']].forEach(([w,c])=>{const b=el('button','',w);b.onclick=()=>act('watermark.set',{text:w,color:c});$('#wmQuick').append(b);});$('#wmQuick').append(Object.assign(el('button','','拿掉'),{onclick:()=>act('watermark.clear',{})}));
  $('#cmp').onchange=()=>{const t=$('#size').textContent.replace('（壓縮前）','');if(t)$('#size').textContent=t+($('#cmp').value!=='none'?'（壓縮前）':'');};
  $('#pwOpen').oninput=()=>{$('#pwHint').hidden=!$('#pwOpen').value;};$('#pwLock').onchange=()=>{if($('#pwLock').checked&&!$('#pwOpen').value){$('#pwHint').hidden=false;toast('請先在上面填一個密碼');}};
  $('#pnOn').onchange=later(()=>A.pn.on=$('#pnOn').checked);$('#pnFmt').onchange=later(()=>A.pn.fmt=$('#pnFmt').value);$('#pnPos').onchange=later(()=>A.pn.pos=$('#pnPos').value);$('#pnSkip').onchange=later(()=>{A.pn.skip=+$('#pnSkip').value;if(!A.pn.on){A.pn.on=true;$('#pnOn').checked=true;}});$('#pnV').onchange=later(()=>{A.pn.vpos=$('#pnV').value;if(!A.pn.on){A.pn.on=true;$('#pnOn').checked=true;}});$('#bmOn').onchange=()=>{A.bm=$('#bmOn').checked;};$('#imgSize').onchange=later(()=>A.img=$('#imgSize').value);
  const go=()=>{const v=$('#aiCmd').value.trim();if(!v)return toast('先打你想怎麼整理');if(!A.items.length)return toast('請先加入 PDF');aiRun($('#aiCmdGo'),async()=>{await aiCommand(v);$('#aiCmd').value='';});};$('#aiCmdGo').onclick=go;$('#aiCmd').addEventListener('keydown',e=>{if(e.key==='Enter')go();});
  addEventListener('dragover',e=>{if([...e.dataTransfer.types].includes('Files'))e.preventDefault();});addEventListener('drop',e=>{if(e.dataTransfer.files.length){e.preventDefault();addFilesUI([...e.dataTransfer.files]);}});
  addEventListener('keydown',e=>{const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='checkbox'&&ae.type!=='range')return;if(document.querySelector('dialog[open]'))return;const k=rabyKey(e),mod=e.ctrlKey||e.metaKey;
    if(E.on&&!mod){const it=A.items[E.i],m=it&&it.marks&&it.marks[E.sel];
      if((e.key==='Delete'||e.key==='Backspace')){e.preventDefault();if(m)removeMark(E.sel);return;}
      if(e.key==='Escape'){if(E.pop)closePop(true);else if(E.sel>=0){E.sel=-1;renderMarksDom();}else closeEditor();return;}
      if(e.key==='PageDown'){e.preventDefault();$('#edNext').click();return;}if(e.key==='PageUp'){e.preventDefault();$('#edPrev').click();return;}
      if(m&&/^Arrow/.test(e.key)){e.preventDefault();const st=e.shiftKey?10:1,d={ArrowLeft:[-st,0],ArrowRight:[st,0],ArrowUp:[0,-st],ArrowDown:[0,st]}[e.key],iv=minv(E.cssBase),p0=mapp(iv,0,0),p1=mapp(iv,d[0],d[1]),dx=(p1[0]-p0[0])/E.scale*1,dy=(p1[1]-p0[1])/E.scale*1;
        const k2=E.scale;if(m.k==='text')updMark(E.sel,{x:m.x+dx*k2,y:m.y+dy*k2});else if(m.k!=='edit')updMark(E.sel,{cx:m.cx+dx*k2,cy:m.cy+dy*k2});renderMarksDom();if(m.k==='text')compose();clearTimeout(E.kt);E.kt=setTimeout(commit,500);return;}
      const mm={v:'move',e:'edit',t:'text',w:'box',r:'redact',h:'hl',n:'note',f:'form'}[k];if(mm&&!e.shiftKey){setMode(mm);return;}}
    if(mod&&k==='z'){e.preventDefault();e.shiftKey?redo():undo();}else if(mod&&k==='y'){e.preventDefault();redo();}else if(mod&&k==='a'){e.preventDefault();A.items.forEach(i=>A.sel.add(i.id));refresh();}
    else if((e.key==='Delete'||e.key==='Backspace')&&A.sel.size){e.preventDefault();act('pages.delete',{pages:'selected'});}});
  window.RABY_BTNKEYS=[['#bAdd','Ctrl+Shift+I','ctrl+shift+i'],['#bAdd','Ctrl+O','ctrl+o'],['#bExport','Ctrl+S','ctrl+s'],['#bExport','Ctrl+Shift+S','ctrl+shift+s'],['#bSplit','Shift+S','shift+s'],['#bUndo','Ctrl+Z'],['#bRedo','Ctrl+Shift+Z'],['#bKeep','K','k'],['#bDel','Ctrl+Shift+D','ctrl+shift+d'],['#bRotAll','Ctrl+Shift+＋','ctrl+shift+='],['#bRotAll','Ctrl+Shift+＋','ctrl+shift++'],['#aiCmdGo','/']];
  window.RABY_KEYS=[['Ctrl+O／Ctrl+Shift+I','開啟／插入 PDF 或圖片'],['Ctrl+S／Ctrl+Shift+S','存成 PDF（匯出）'],['Ctrl+Shift+＋','頁面順時針轉 90 度（有選取就轉選取的，沒選就全部）'],['Ctrl+Shift+D／Delete','刪掉選取的頁面'],['Ctrl+A','全選頁面'],['Ctrl+Z／Ctrl+Shift+Z','復原／重做'],['Shift+S','拆分（我們自己定的）'],['K','只保留選取的頁（我們自己定的）'],['/','跳到「叫 AI 整理」輸入框（我們獨有）'],['兩下點頁面','打開那一頁：改字、簽名、蓋章'],['E／T／W／V','編輯頁面時：改字／加文字／白色遮蓋／選取'],['Delete','編輯頁面時：刪掉選取的簽名、印章、文字'],['PageUp／PageDown','編輯頁面時：上一頁／下一頁'],['不能一樣的','Ctrl+Shift+－ 逆時針轉、Ctrl+Shift+R 被瀏覽器佔用']];
  syncForm();commit();
})();
window.RABY_IMPORT=f=>addFiles([f]);
window.raby={run:act,batch:runBatch,commands:CMDS,summary};
window.__pdf={pdfToWord,ocrRun,findLines,A,E,PDFDoc,buildPDF,formOf,addFiles,renderPage,textLines,openEditor,exportImages,libGet,encryptPDF};

/* ---------- 自動存檔（存在這台電腦的瀏覽器裡） ---------- */
const auto=rabyAuto(window.RABY_OFF==='w'?'word':window.RABY_OFF==='x'?'excel':'pdf',{save:async()=>{const of=window.__off&&__off.list.length?await __off.save():null;return !A.items.length&&!of?null:{data:{nf:(A.files||[]).length,off:of?{list:of.list,cur:of.cur}:undefined,items:A.items.map(i=>({of:i.of,fi:i.fi,pi:i.pi,rot:i.rot,marks:i.marks||[],crop:i.crop||undefined,fit:i.fit||undefined,bm:i.bm||undefined,lab:i.lab||undefined,toc:i.toc||undefined,orep:i.orep&&i.orep.length?i.orep:undefined,bl:i.fi===-1?{w:i.src.w,h:i.src.h}:undefined,sk:i.scanKey||undefined})),assets:[...A.assets],olt:window.pdfOlSave?pdfOlSave():undefined,meta:A.meta||undefined,a11y:A.a11y||undefined,clean:A.clean||undefined,atts:A.atts&&A.atts.length?A.atts.map(x=>({name:x.name,desc:x.desc,mime:x.mime,data:x.data,mt:x.mt})):undefined,keepAtt:A.keepAtt,bg:A.bg&&A.bg.data?{...A.bg}:undefined,wm:{...A.wm},pn:{...A.pn},img:A.img},files:[...(A.files||[]),...(of?of.files:[])]};},
  load:async s=>{A.items=[];A.files=[];A.sel.clear();const nf=s.data.nf??s.files.length,xf=s.files.slice(nf);if(window.__off)__off.restoring=true;try{await addFiles(s.files.slice(0,nf));}finally{if(window.__off)__off.restoring=false;}const map=new Map(A.items.map(i=>[i.fi+'_'+i.pi,i]));(s.data.assets||[]).forEach(([k,v])=>A.assets.set(k,v));A.items=s.data.items.map(x=>{const b=x.bl?blankItem(x.bl.w,x.bl.h):map.get(x.fi+'_'+x.pi);return b?{...b,id:uid++,...(x.of?{of:x.of}:{}),rot:x.rot,marks:x.marks||[],...(x.crop?{crop:x.crop}:{}),...(x.fit?{fit:x.fit}:{}),...(x.bm?{bm:x.bm}:{}),...(x.lab?{lab:x.lab}:{}),...(x.toc?{toc:x.toc}:{}),...(x.orep?{orep:x.orep}:{}),...(x.sk?{_sk:x.sk}:{})}:null;}).filter(Boolean);
    for(const it of A.items){if(!it._sk)continue;const sk=it._sk;delete it._sk;const u=A.assets.get(sk);if(!u||!window.__scanSrc)continue;try{it.src=await __scanSrc(u,it.src.name);it.scanKey=sk;it.rot=0;}catch(e){}}
    if(s.data.meta)A.meta={...s.data.meta};if(s.data.a11y)A.a11y={...s.data.a11y};if(s.data.clean)A.clean={...s.data.clean};if(s.data.atts)A.atts=s.data.atts.map((x,i)=>({...x,id:'r'+i}));if(s.data.keepAtt!=null)A.keepAtt=s.data.keepAtt;if(s.data.bg&&s.data.bg.data){A.bg={...s.data.bg};setTimeout(()=>window.pdfBg&&pdfBg.sync(),0);}setTimeout(()=>window.pdfAttach&&pdfAttach.sync(),0);setTimeout(()=>window.pdfMeta&&pdfMeta.sync(),0);if(s.data.olt&&window.pdfOlLoad)pdfOlLoad(s.data.olt);Object.assign(A.wm,s.data.wm);Object.assign(A.pn,s.data.pn);A.img=s.data.img;A.noWelcome=true;if(s.data.off&&window.__off)__off.load(s.data.off,xf);hist=[];hi=-1;syncForm();commit();}});
{const _c=commit;commit=function(){_c();auto.touch();};}
window.__pdf.auto=auto;
/* 裝成電腦上的程式後，在 PDF 檔上點兩下會從這裡進來 */
if('launchQueue' in window)launchQueue.setConsumer(async p=>{if(!p.files||!p.files.length)return;const fs=[];for(const h of p.files){try{fs.push(await h.getFile());}catch(e){}}if(fs.length){A.noWelcome=true;addFilesUI(fs);}});
/* v33：編輯頁面時按住空白鍵拖曳＝移動畫面（跟 Acrobat 一樣） */
(function(){let sp=false;const sc=()=>document.getElementById('edScroll');
  addEventListener('keydown',e=>{if(e.code!=='Space'||/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)||document.activeElement.isContentEditable)return;const s=sc();if(!s||!s.offsetParent)return;e.preventDefault();if(!sp){sp=true;s.style.cursor='grab';}},true);
  addEventListener('keyup',e=>{if(e.code==='Space'&&sp){sp=false;const s=sc();if(s)s.style.cursor='';}});
  addEventListener('pointerdown',e=>{const s=sc();if(!sp||!s||!s.contains(e.target))return;e.preventDefault();e.stopImmediatePropagation();const x0=e.clientX,y0=e.clientY,l=s.scrollLeft,t=s.scrollTop;s.style.cursor='grabbing';
    const mv=ev=>{s.scrollLeft=l-(ev.clientX-x0);s.scrollTop=t-(ev.clientY-y0);},up=()=>{removeEventListener('pointermove',mv,true);removeEventListener('pointerup',up,true);s.style.cursor=sp?'grab':'';};addEventListener('pointermove',mv,true);addEventListener('pointerup',up,true);},true);})();

/* ---------- v47：Word 檔（.docx）轉 PDF ----------
   自己解壓（DecompressionStream deflate-raw）、自己讀 XML、自己排版。每一頁是空白頁＋記號：
   字＝text 記號（之後還能在編輯畫面改）、表格框線／底色／底線＝box 記號、圖片＝img 記號。
   字型用電腦裡相近的字（Word 的字型拿不到），所以換行位置、頁數可能跟 Word 有一點不同。 */
async function unzipFiles(buf){const u=new Uint8Array(buf),dv=new DataView(u.buffer,u.byteOffset,u.byteLength);let e=-1;
  for(let i=u.length-22;i>=Math.max(0,u.length-65557);i--)if(dv.getUint32(i,true)===0x06054b50){e=i;break;}
  if(e<0)throw new Error('檔案壞掉了（不是正確的 Word 檔）');const n=dv.getUint16(e+10,true);let p=dv.getUint32(e+16,true);const out=new Map(),td=new TextDecoder();
  for(let k=0;k<n&&p+46<=u.length;k++){if(dv.getUint32(p,true)!==0x02014b50)break;const meth=dv.getUint16(p+10,true),csz=dv.getUint32(p+20,true),nl=dv.getUint16(p+28,true),xl=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),lo=dv.getUint32(p+42,true);
    const name=td.decode(u.subarray(p+46,p+46+nl));p+=46+nl+xl+cl;const ds=lo+30+dv.getUint16(lo+26,true)+dv.getUint16(lo+28,true);out.set(name.replace(/^\//,''),{meth,data:u.subarray(ds,ds+csz)});}
  const bytes=async nm=>{const f=out.get(String(nm||'').replace(/^\//,''));if(!f)return null;return f.meth===0?f.data:f.meth===8?await pipe(f.data,new DecompressionStream('deflate-raw')):null;};
  return{names:[...out.keys()],bytes,text:async nm=>{const b=await bytes(nm);return b?td.decode(b):null;}};}
const DX_W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const dxKids=(e,n)=>e?[...e.children].filter(c=>!n||c.localName===n):[];
const dxKid=(e,n)=>e?[...e.children].find(c=>c.localName===n)||null:null;
const dxA=(e,a)=>{if(!e)return null;let v=e.getAttributeNS(DX_W,a);if(v==null)v=e.getAttribute('w:'+a);if(v==null)v=e.getAttribute(a);return v;};
const dxOn=e=>{const v=dxA(e,'val');return!(v==='0'||v==='false'||v==='off');};
const dxXml=s=>s?new DOMParser().parseFromString(s,'application/xml'):null;
const dxDesc=(e,n)=>e?[...e.getElementsByTagName('*')].filter(c=>c.localName===n):[];
const DX_HL={yellow:'#ffff00',green:'#00ff00',cyan:'#00ffff',magenta:'#ff00ff',blue:'#0000ff',red:'#ff0000',darkBlue:'#000080',darkCyan:'#008080',darkGreen:'#008000',darkMagenta:'#800080',darkRed:'#800000',darkYellow:'#808000',darkGray:'#808080',lightGray:'#c0c0c0',black:'#000000',white:'#ffffff'};
const DX_CJK=/[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\ufe30-\ufe4f\uff00-\uffef]/;
const DX_NOHEAD=new Set('，。、；：？！）」』〉》】〕…—,.;:?!)]}%');
function dxSerif(n){n=n||'';return/times|georgia|cambria|garamond|minion|serif|book antiqua|palatino|century|明|宋|song|ming|mincho|楷|kai|仿宋|batang|myungjo/i.test(n)&&!/sans|gothic|黑|hei/i.test(n);}
function dxNum(n,f){const cn='〇一二三四五六七八九',cnN=k=>{if(k<10)return cn[k];if(k<20)return'十'+(k%10?cn[k%10]:'');if(k<100)return cn[Math.floor(k/10)]+'十'+(k%10?cn[k%10]:'');return String(k);};
  const rom=k=>{const v=[[1000,'m'],[900,'cm'],[500,'d'],[400,'cd'],[100,'c'],[90,'xc'],[50,'l'],[40,'xl'],[10,'x'],[9,'ix'],[5,'v'],[4,'iv'],[1,'i']];let s='';for(const[a,b]of v)while(k>=a){s+=b;k-=a;}return s;},let_=k=>{let s='';k--;const r=Math.floor(k/26);return String.fromCharCode(97+k%26).repeat(r+1);};
  switch(f){case'lowerLetter':return let_(n);case'upperLetter':return let_(n).toUpperCase();case'lowerRoman':return rom(n);case'upperRoman':return rom(n).toUpperCase();
    case'decimalZero':return String(n).padStart(2,'0');case'decimalFullWidth':case'decimalFullWidth2':return String(n).replace(/\d/g,d=>String.fromCharCode(0xff10+ +d));case'decimalEnclosedCircle':case'decimalEnclosedCircleChinese':return n<=20?String.fromCharCode(0x245f+n):String(n);
    case'ideographTraditional':return'甲乙丙丁戊己庚辛壬癸'[(n-1)%10];case'ideographZodiac':return'子丑寅卯辰巳午未申酉戌亥'[(n-1)%12];
    case'taiwaneseCountingThousand':case'taiwaneseCounting':case'chineseCounting':case'chineseCountingThousand':case'ideographDigital':case'japaneseCounting':case'koreanCounting':return cnN(n);
    case'none':return'';default:return String(n);}}
function dxBullet(t,font){/* 符號字型的字碼 → 看起來一樣的字（v474：照 Wingdings／Symbol 真正的符號，大圓點不再變小點） */const f=String(font||''),sym=/^symbol/i.test(f),wd=/wingdings/i.test(f),
  W={0x6c:'●',0x6d:'❍',0x6e:'■',0x6f:'□',0x70:'□',0x71:'❑',0x72:'❒',0x73:'◆',0x74:'◆',0x75:'◆',0x76:'❖',0x77:'◆',0x9f:'•',0x9e:'·',0xa1:'○',0xa4:'◉',0xa7:'▪',0xa8:'□',0xaa:'✦',0xab:'★',0xb2:'◇',0xd8:'➢',0xdc:'➲',0xe0:'→',0xe8:'➔',0xf0:'⇨',0xfb:'✘',0xfc:'✓',0xfd:'☒',0xfe:'☑',0x46:'☞',0x4a:'☺',0x21:'✏',0x22:'✂',0x28:'☎',0x2a:'✉'},Y={0xb7:'•',0xa8:'♦',0xa7:'♣',0xa9:'♥',0xaa:'♠',0xae:'→',0xde:'⇒',0xb0:'°',0xb1:'±',0x2d:'−',0xd7:'⋅'};
  return[...String(t||'')].map(c=>{const k=c.codePointAt(0),pua=k>=0xf000&&k<=0xf0ff,q=pua?k-0xf000:k;if(pua||(sym||wd)&&k<256)return(sym?Y[q]:wd?W[q]:q===0xb7?'•':W[q])||(sym&&q>32&&q<127?c:q===32?' ':'•');if(c==='o'&&/courier/i.test(f))return'○';return c;}).join('');}

/* v458 單行間距是字級的幾倍：用真的 Word 量的（中文字型 Word 會再多三成）。畫面、轉 PDF、目錄頁碼共用，改了要重新用 Word 量 */
window.rabyLineK=(font,cjk)=>{const f=String(font||'');return/noto sans|source han|思源黑/i.test(f)?1.882:/正黑|jhenghei|malgun/i.test(f)?1.725:/雅黑|yahei/i.test(f)?1.718:/yu gothic|游ゴシック/i.test(f)?1.672:cjk?1.3:/calibri/i.test(f)?1.22:/segoe/i.test(f)?1.33:1.17;};
const DX_NOTAIL=new Set('（「『【《〈〔｛［“‘'),DX_PZ=new Set('，。、；：！？（）「」『』【】《》〈〉〔〕');
async function docxPages(file,assetsOut,pre){const z=await unzipFiles(await file.arrayBuffer()),notes=new Set();
  const doc=dxXml(await z.text('word/document.xml'));if(!doc)throw new Error('找不到 Word 內容（可能不是 .docx）');
  const rels=async part=>{const i=part.lastIndexOf('/'),dir=part.slice(0,i+1),x=dxXml(await z.text(dir+'_rels/'+part.slice(i+1)+'.rels')),m=new Map();if(!x)return m;
    for(const r of dxDesc(x,'Relationship')){let t=r.getAttribute('Target')||'';if(r.getAttribute('TargetMode')==='External'){m.set(r.getAttribute('Id'),{ext:t});continue;}
      const parts=(t.startsWith('/')?t.slice(1):dir+t).split('/'),o=[];for(const s of parts){if(s==='..')o.pop();else if(s&&s!=='.')o.push(s);}m.set(r.getAttribute('Id'),{path:o.join('/')});}return m;};
  /* 佈景主題字型 */
  const th=dxXml(await z.text('word/theme/theme1.xml')),thF={};if(th){for(const k of['majorFont','minorFont']){const e=dxDesc(th,k)[0];if(!e)continue;const L=dxKid(e,'latin'),E=dxKid(e,'ea');thF[k==='majorFont'?'major':'minor']={l:L&&L.getAttribute('typeface'),e:E&&E.getAttribute('typeface')||(dxKids(e,'font').find(f=>f.getAttribute('script')==='Hant')||{getAttribute:()=>null}).getAttribute('typeface')};}}
  /* 樣式 */
  const sx=dxXml(await z.text('word/styles.xml')),ST=new Map();let defP=null,defT=null;
  const rpr=(e,o)=>{if(!e)return o;o={...o};for(const c of e.children){const v=dxA(c,'val');switch(c.localName){
      case'b':o.b=dxOn(c);break;case'i':o.i=dxOn(c);break;case'sz':o.sz=+v/2;break;case'color':o.color=v&&v!=='auto'?'#'+v.toLowerCase():null;break;
      case'u':o.u=!!v&&v!=='none';o.us=v;break;case'spacing':o.csp=(+v||0)/20;break;case'strike':case'dstrike':o.st=dxOn(c);break;case'highlight':o.hl=DX_HL[v]||null;break;
      case'shd':{const f=dxA(c,'fill');if(f&&f!=='auto')o.hl='#'+f.toLowerCase();break;}
      case'rFonts':{let a=dxA(c,'ascii')||dxA(c,'hAnsi'),ea=dxA(c,'eastAsia');const at=dxA(c,'asciiTheme')||dxA(c,'hAnsiTheme'),et=dxA(c,'eastAsiaTheme');
        if(!a&&at)a=(thF[/major/.test(at)?'major':'minor']||{}).l;if(!ea&&et)ea=(thF[/major/.test(et)?'major':'minor']||{}).e;if(a)o.fa=a;if(ea)o.fe=ea;break;}
      case'vertAlign':o.va=v==='baseline'?null:v;break;case'caps':o.caps=dxOn(c);break;case'vanish':o.hide=dxOn(c);break;}}return o;};
  const ppr=(e,o)=>{if(!e)return o;o={...o};for(const c of e.children){const v=dxA(c,'val');switch(c.localName){
      case'jc':o.jc=v;break;case'snapToGrid':o.snap=dxOn(c);break;case'widowControl':o.wc=dxOn(c);break;case'keepNext':o.kn=dxOn(c);break;case'keepLines':o.kl=dxOn(c);break;case'autoSpaceDE':o.asE=dxOn(c);break;case'autoSpaceDN':o.asN=dxOn(c);break;case'pageBreakBefore':o.pbb=dxOn(c);break;case'contextualSpacing':o.cs=dxOn(c);break;
      case'spacing':{const b=dxA(c,'before'),a=dxA(c,'after'),l=dxA(c,'line'),lr=dxA(c,'lineRule');if(b!=null)o.before=+b/20;if(a!=null)o.after=+a/20;if(dxA(c,'beforeAutospacing')==='1')o.before=14;if(dxA(c,'afterAutospacing')==='1')o.after=14;if(l!=null){o.line=+l;o.lr=lr||'auto';}break;}
      case'ind':{const g=k=>{const x=dxA(c,k);return x==null?null:+x/20;};const l=g('left')??g('start'),r=g('right')??g('end'),f=g('firstLine'),h=g('hanging'),fc=dxA(c,'firstLineChars');if(l!=null)o.left=l;if(r!=null)o.right=r;if(f!=null){o.first=f;}if(h!=null)o.first=-h;if(fc!=null)o.firstCh=+fc/100;break;}
      case'numPr':{const il=dxKid(c,'ilvl'),ni=dxKid(c,'numId');if(ni)o.numId=dxA(ni,'val');if(il)o.ilvl=+dxA(il,'val');break;}
      case'shd':{const f=dxA(c,'fill');if(f&&f!=='auto')o.shd='#'+f.toLowerCase();break;}
      case'tabs':{o.tabs=dxKids(c,'tab').filter(t=>dxA(t,'val')!=='clear').map(t=>({pos:+dxA(t,'pos')/20,al:dxA(t,'val'),ld:dxA(t,'leader')})).sort((p,q)=>p.pos-q.pos);break;}
      case'pBdr':{const b=dxKid(c,'bottom'),t=dxKid(c,'top');const bd=e=>e&&dxA(e,'val')&&!/none|nil/.test(dxA(e,'val'))?{w:Math.max(.25,(+dxA(e,'sz')||4)/8),c:dxA(e,'color')&&dxA(e,'color')!=='auto'?'#'+dxA(e,'color').toLowerCase():'#000000',sp:(+dxA(e,'space')||1)}:null;o.bb=bd(b);o.bt=bd(t);o.bL=bd(dxKid(c,'left'));o.bR=bd(dxKid(c,'right'));break;}
      case'pStyle':break;}}return o;};
  let dP={},dR={sz:10};
  if(sx){const dd=dxDesc(sx,'docDefaults')[0];if(dd){dR=rpr(dxKid(dxDesc(dd,'rPrDefault')[0],'rPr'),dR);dP=ppr(dxKid(dxDesc(dd,'pPrDefault')[0],'pPr'),dP);}
    for(const s of dxKids(sx.documentElement,'style')){const id=dxA(s,'styleId'),ty=dxA(s,'type');const b=dxKid(s,'basedOn');const cond={};for(const c of dxKids(s,'tblStylePr'))cond[dxA(c,'type')]={p:dxKid(c,'pPr'),r:dxKid(c,'rPr'),tc:dxKid(c,'tcPr')};ST.set(id,{ty,base:b&&dxA(b,'val'),p:dxKid(s,'pPr'),r:dxKid(s,'rPr'),tbl:dxKid(s,'tblPr'),tc:dxKid(s,'tcPr'),cond,name:(dxA(dxKid(s,'name'),'val')||'')});if(dxA(s,'default')==='1'){if(ty==='paragraph')defP=id;if(ty==='table')defT=id;}}}
  const SC=new Map();const sty=id=>{if(!id||!ST.has(id))return{p:{},r:{}};if(SC.has(id))return SC.get(id);SC.set(id,{p:{},r:{}});const s=ST.get(id),b=s.base?sty(s.base):{p:{},r:{}},o={p:ppr(s.p,b.p),r:rpr(s.r,b.r),tbl:s.tbl||b.tbl,tc:s.tc||b.tc,cond:{...(b.cond||{}),...(s.cond||{})},name:s.name};SC.set(id,o);return o;};
  /* 編號 */
  const nx=dxXml(await z.text('word/numbering.xml')),ABS=new Map(),NUM=new Map(),CNT=new Map();
  if(nx){for(const a of dxKids(nx.documentElement,'abstractNum')){const L=[];for(const l of dxKids(a,'lvl')){const g=n=>dxA(dxKid(l,n),'val');const rp=rpr(dxKid(l,'rPr'),{});L[+dxA(l,'ilvl')]={fmt:g('numFmt')||'decimal',txt:g('lvlText')??'',start:+(g('start')||1),p:ppr(dxKid(l,'pPr'),{}),r:rp,suff:g('suff')||'tab'};}ABS.set(dxA(a,'abstractNumId'),L);}
    for(const n of dxKids(nx.documentElement,'num')){const ov=new Map();for(const o of dxKids(n,'lvlOverride')){const so=dxKid(o,'startOverride');if(so)ov.set(+dxA(o,'ilvl'),+dxA(so,'val'));}NUM.set(dxA(n,'numId'),{abs:dxA(dxKid(n,'abstractNumId'),'val'),ov});}}
  const numText=(numId,il)=>{const N=NUM.get(numId);if(!N)return null;const L=ABS.get(N.abs);if(!L||!L[il])return null;const key=N.abs;let c=CNT.get(key);if(!c){c=[];CNT.set(key,c);}
    for(let k=0;k<=il;k++)if(c[k]==null)c[k]=(N.ov.get(k)??(L[k]?L[k].start:1))-(k===il?1:0);c[il]++;c.length=il+1;
    const lv=L[il];let t=lv.fmt==='bullet'?dxBullet(lv.txt,lv.r.fa):lv.txt.replace(/%(\d)/g,(_,d)=>{const k=+d-1;return dxNum(c[k]??1,(L[k]||lv).fmt);});return{t,lv};};
  /* 圖片 */
  const imgCache=new Map();
  const loadImg=async(part,rid,rmap)=>{const r=rmap.get(rid);if(!r||!r.path){if(r&&r.ext)notes.add('連到網路上的圖片沒有轉進來');return null;}const key=file.name+':'+r.path;if(imgCache.has(key))return imgCache.get(key);
    const ext=(r.path.split('.').pop()||'').toLowerCase(),mime={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',bmp:'image/bmp',webp:'image/webp',svg:'image/svg+xml'}[ext];
    let res=null;if(!mime){notes.add(`有 ${ext.toUpperCase()} 格式的圖（Office 向量圖）沒辦法轉，那裡會是灰色方框`);}else{const b=await z.bytes(r.path);if(b){try{const bm=await createImageBitmap(new Blob([b],{type:mime})),k=Math.min(1,2400/Math.max(bm.width,bm.height)),c=mkCanvas(Math.max(1,Math.round(bm.width*k)),Math.max(1,Math.round(bm.height*k)));c.getContext('2d').drawImage(bm,0,0,c.width,c.height);
          const url=c.toDataURL(mime==='image/jpeg'?'image/jpeg':'image/png',.9);res='docx:'+key;assetsOut.set(res,{url,w:c.width,h:c.height,kind:'img'});}catch(e){notes.add('有圖片讀不出來');}}}
    imgCache.set(key,res);return res;};
  /* 版面設定 */
  const body=dxKid(doc.documentElement,'body');if(!body)throw new Error('Word 檔裡沒有內容');
  const secOf=sp=>{const g=(n,a,d)=>{const e=dxKid(sp,n),v=dxA(e,a);return v==null?d:+v/20;};const W=g('pgSz','w',595.3),H=g('pgSz','h',841.9),ty=dxA(dxKid(sp,'type'),'val')||'nextPage';
    const pb=dxKid(sp,'pgBorders'),pbd=pb&&['top','left','bottom','right'].map(k=>{const e=dxKid(pb,k);return e&&!/none|nil/.test(dxA(e,'val')||'none')?{w:Math.max(.25,(+dxA(e,'sz')||4)/8),sp:+dxA(e,'space')||0,c:/^[0-9a-f]{6}$/i.test(dxA(e,'color')||'')?'#'+dxA(e,'color').toLowerCase():'#000000'}:null;}),pbo=pb&&dxA(pb,'offsetFrom')==='page';
    const hd={},ft={};for(const r of dxKids(sp,'headerReference'))hd[dxA(r,'type')]=r.getAttribute('r:id');for(const r of dxKids(sp,'footerReference'))ft[dxA(r,'type')]=r.getAttribute('r:id');
    const ce=dxKid(sp,'cols'),cn=Math.min(12,+(ce&&dxA(ce,'num')||1)||1),pn=dxKid(sp,'pgNumType');let cols=null;if(cn>1){const all=W-g('pgMar','left',90)-g('pgMar','right',90),gap=+(dxA(ce,'space')||720)/20,cl=dxKids(ce,'col');let x=0;cols=[];for(let i=0;i<cn;i++){const own=cl.length===cn&&!/^(1|true|on)$/.test(dxA(ce,'equalWidth')||''),w=own?+dxA(cl[i],'w')/20:(all-gap*(cn-1))/cn,sp1=own?+(dxA(cl[i],'space')||0)/20:gap;cols.push({x,w:Math.max(20,w),gap:sp1});x+=w+sp1;}cols.sep=/^(1|true|on)$/.test(dxA(ce,'sep')||'');}
    return{W,H,mt:g('pgMar','top',72),mb:g('pgMar','bottom',72),ml:g('pgMar','left',90),mr:g('pgMar','right',90),mh:g('pgMar','header',36),mf:g('pgMar','footer',36),grid:(()=>{const e=dxKid(sp,'docGrid');return e&&/^(lines|linesAndChars|snapToChars)$/.test(dxA(e,'type')||'')?(+dxA(e,'linePitch')||0)/20:0;})(),ty,hd,ft,cols,pn0:pn&&dxA(pn,'start')!=null?+dxA(pn,'start'):null,pnf:pn&&dxA(pn,'fmt')||'decimal',pbd,pbo,titlePg:!!dxKid(sp,'titlePg')};};
  const docRels=await rels('word/document.xml'),dts=dxXml(await z.text('word/settings.xml')),defTab=(()=>{const e=dts&&dxDesc(dts,'defaultTabStop')[0];return e?+dxA(e,'val')/20:36;})();
  const pages=[];let S=null,page=null,y=0;
  const gridT=!!(dts&&dxDesc(dts,'adjustLineHeightInTable')[0]);/* 表格裡要不要對齊格線 */const exN=[0],late=[],PZ=/^compressPunctuation/.test(dxA(dts&&dxDesc(dts,'characterSpacingControl')[0]||null,'val')||''),addEx=e=>{e.id=exN[0]++;page.ex=(page.ex||[]).filter(q=>q.id!==e.id);if((page.ln||[]).some(q=>q[1]>e.y0+.3&&q[0]<e.y1-.3&&q[3]>e.x0&&q[2]<e.x1))late.push({...e,pg:pages.indexOf(page)});else if(pre&&pre.ex.some(q=>q.id===e.id))late.push({...e,pg:pages.indexOf(page)});page.ex.push(e);},newPage=()=>{page={w:S.W,h:S.H,marks:[],sec:S};pages.push(page);if(pre){const q=pre.ex.filter(e=>e.pg===pages.length-1);if(q.length)page.ex=q.map(e=>({...e,fly:0}));}y=ctop=S.mt;col=0;page.nf=[];fnFlow();};
  /* 分欄（v466）：這一欄滿了先到下一欄，最後一欄滿了才換頁 */let ctop=0,col=0,colLim=0,bal=null;const even=()=>{const H=bal.H.slice(bal.i),sum=H.reduce((a,b)=>a+b,0),n=S.cols.length,room=S.H-S.mb-ctop;if(!H.length||sum>room*n)return;/* 一欄一欄試放：段後空白可以超出、段前空白在欄頂照算、寡行孤行一起走（量真的 Word） */const X=bal.X.slice(bal.i);for(let h=Math.max(sum/n*.9,...H.map((x,i)=>x-X[i].a));h<=room;h+=1){let c=1,t=0;for(let i=0;i<H.length;i++){const x=X[i];let need=H[i]-x.a;for(let k=i;X[k].k&&X[k+1];k++)need+=X[k].a+H[k+1]-X[k+1].a;if(t&&t+need>h+.05){c++;t=0;}t+=H[i];}if(c<=n){colLim=ctop+h+.5;return;}}};const cmp=+((dts&&dxDesc(dts,'compatSetting').find(e=>dxA(e,'name')==='compatibilityMode')||{getAttributeNS(){return'12';},getAttribute(){return'12';}}).getAttribute('w:val')||12),nextCol=()=>{if(S.cols&&col>=S.cols.length-1)colEnd();if(S.cols&&col<S.cols.length-1){page.cb=Math.max(page.cb||0,y);col++;y=ctop;fnFlow();}else{newPage();colLim=0;if(bal)even();}},cx=()=>S.ml+(S.cols?S.cols[col].x:0),cwOf=()=>S.cols?S.cols[col].w:S.W-S.ml-S.mr;
  /* ---- 一段字：先切成一行一行（還不知道放哪一頁），之後再放 ---- */
  function runStyle(pst,rp){const r={...pst.r,...rp};const sz=r.sz||10;return{sz,b:!!r.b,i:!!r.i,color:r.color||'#000000',u:!!r.u,st:!!r.st,csp:r.csp||0,us:r.us||'',hl:r.hl||null,va:r.va||null,caps:!!r.caps,hide:!!r.hide,fa:r.fa||'',fe:r.fe||r.fa||''};}
  /* 註腳：同一頁（這一欄）最下面。那一行和註腳的第一行放得下就留在這頁，剩下的接到下一頁（v473，跟真的 Word 一樣）；文件結尾的註接在最後（v466） */
  const FN={f:{n:0,f:'decimal',m:new Map()},e:{n:0,f:'lowerRoman',m:new Map()}},fnNo=(n,f)=>dxNum(n,f);{const q=(e,k)=>{const x=e&&dxKid(dxKid(e,k),'numFmt');return x&&dxA(x,'val');},sp=dxKid(body,'sectPr'),se=dts&&dts.documentElement;for(const[t,k]of[['f','footnotePr'],['e','endnotePr']])FN[t].f=q(sp,k)||q(se,k)||FN[t].f;}
  async function fnOf(t,id){const F=FN[t],nm=t==='f'?'footnote':'endnote';if(!F.part){F.part=([...docRels.values()].find(v=>v.path&&new RegExp('/'+nm+'s\\d*\\.xml$').test(v.path))||{}).path||'-';const x=F.part!=='-'&&dxXml(await z.text(F.part));F.rels=x?await rels(F.part):new Map();for(const e of x?dxKids(x.documentElement,nm):[])F.m.set(dxA(e,'id'),{t,e,no:null});}return F.m.get(id)||null;}
  const fnRefs=ls=>{const L=[];for(const o of ls)for(const u of o.ln.u)if(u.fk&&!u.fk.done&&!L.includes(u.fk))L.push(u.fk);return L;};
  async function fnLay(o,cw){if(o.pl)return o;const F=FN[o.t];o.pl=[];o.h=0;for(const p of dxDesc(o.e,'p')){const pl=await paraLines(p,cw,F.part,F.rels,{fno:o.no||''});o.pl.push(pl);o.h+=(o.pl.length>1?pl.before:0)+pl.lines.reduce((a,l)=>a+l.h,0)+pl.after;}return o;}
  /* carry＝還沒放完、要接到下一頁的註腳；page.nz＝每一欄的註腳區。items 一行一個：b 前面的空白、a 後面的空白、q 第幾行、n 共幾行 */let carry=[],sepH=9;{const id=[...(await fnOf('f','')?[]:FN.f.m.values())].find(o=>dxA(o.e,'type')==='separator'),p=id&&dxDesc(id.e,'p')[0];if(p){const pl=await paraLines(p,400,FN.f.part,FN.f.rels,{});sepH=pl.before+pl.lines.reduce((a,l)=>a+l.h,0)+pl.after||9;}}
  function nz(){const n=S.cols?S.cols.length:1;if(!page.nz)page.nz={n,z:[]};const c=page.nz.n===n?col:0;return page.nz.z[c]||(page.nz.z[c]={it:[],h:0,x:cx()});}const nzH=()=>page.nz?(page.nz.z[page.nz.n===(S.cols?S.cols.length:1)?col:0]||{h:0}).h:0;
  const itH=(i,first)=>(first?0:i.b)+i.l.h,fnItems=o=>o.pl.flatMap((pl,k)=>pl.lines.map((l,q)=>({l,q,n:pl.lines.length,wc:pl.wc,b:q||!k?0:pl.before,a:q===pl.lines.length-1?pl.after:0})));
  /* 把 L（一行一個）盡量放進這一欄剩下的 room；回傳放不下的 */function fnFill(L,room){const z=nz();let h=z.h||sepH,k=0,t=h;for(;k<L.length;k++){const e=t+itH(L[k],!z.it.length&&!k);if(e>room+.5)break;t=e+L[k].a;}/* 段落遺留字串控制：不留單獨一行 */if(k<L.length&&L[k].wc&&L[k].q){let c=L[k].q;if(L[k].n-c===1){k--;c--;}if(c===1&&k>1)k--;}if(!k&&!z.it.length)return L;t=h;for(let i=0;i<k;i++){t+=itH(L[i],!z.it.length)+L[i].a;z.it.push(L[i]);}z.h=Math.min(t,Math.max(room,h));return L.slice(k);}
  function fnFlow(){if(!carry.length)return;page.nf[col]=true;page.fns=true;const n=carry.length;carry=fnFill(carry,S.H-S.mb-ctop);if(carry.length===n){/* 比一整頁還高的（註腳裡的大圖）：硬放，不然會一直換頁 */const z=nz(),i=carry.shift();z.it.push(i);z.h=S.H-S.mb-ctop;}}
  const fnAt=async(ls,cw)=>{const L=[];for(const o of fnRefs(ls))if(o.t==='f')L.push(await fnLay(o,cw));if(!L.length)return{L,h:0,full:0};if(carry.length)return{L,h:1e9,full:1e9};let h=nzH()?0:sepH;L.forEach((o,k)=>{const I=fnItems(o);if(k<L.length-1)h+=o.h;else if(I.length)h+=itH(I[0],!k)+(I[0].wc&&I[0].n>1?I[1].l.h+(I[0].n===3?I[2].l.h:0):0);});return{L,h,full:(nzH()?0:sepH)+L.reduce((a,o)=>a+o.h,0)};},fnPut=(q,used)=>{if(!q.L.length)return;page.fns=true;for(const o of q.L)o.done=true;carry=fnFill([...carry,...q.L.flatMap(fnItems)],S.H-S.mb-y-(used||0));},bot=()=>Math.min(S.H-S.mb-nzH(),colLim||1e9),fullN=()=>!!(page.nf&&page.nf[col]);
  async function pieces(pEl,pst,part,rmap,out,ctx){/* 把一段裡的字、Tab、換行、圖片按順序列出來 */
    for(const c of pEl.children){const ln=c.localName;
      if(ln==='r'){const rp=dxKid(c,'rPr'),rs=rp&&dxKid(rp,'rStyle'),base=rs?sty(dxA(rs,'val')).r:{},st=runStyle(pst,rpr(rp,base));
        for(const k of c.children){const kl=k.localName;
          if(kl==='fldChar'){const t=dxA(k,'fldCharType');if(t==='begin'){ctx.fld={code:'',stage:'code'};}else if(t==='separate'&&ctx.fld){const m=/^\s*(PAGE|NUMPAGES|SECTIONPAGES)\b/i.exec(ctx.fld.code);if(m){out.push({f:m[1].toUpperCase(),r:st});ctx.fld.stage='skip';}else ctx.fld.stage='res';}else if(t==='end'){ctx.fld=null;}continue;}
          if(kl==='instrText'){if(ctx.fld)ctx.fld.code+=k.textContent;continue;}
          if(ctx.fld&&ctx.fld.stage!=='res')continue;if(st.hide)continue;
          if(kl==='t'){let s=k.textContent;if(st.caps)s=s.toUpperCase();if(s)out.push({s,r:st});}
          else if(kl==='tab'||kl==='ptab')out.push({tab:1,r:st});
          else if(kl==='br'||kl==='cr'){const t=dxA(k,'type');out.push(t==='page'?{pb:1,r:st}:t==='column'?{pb:2,r:st}:{br:1,r:st});}
          else if(kl==='sym'){const ch=dxA(k,'char');if(ch)out.push({s:dxBullet(String.fromCharCode(parseInt(ch,16)),dxA(k,'font')),r:st});}
          else if(kl==='noBreakHyphen')out.push({s:'-',r:st});
          else if(kl==='AlternateContent'){const ch=dxKid(k,'Choice')||dxKid(k,'Fallback'),dw=ch&&dxKid(ch,'drawing');if(dw)await drawing(dw,st,part,rmap,out,ctx);}
          else if(kl==='drawing')await drawing(k,st,part,rmap,out,ctx);
          else if(kl==='pict'||kl==='object'){const im=dxDesc(k,'imagedata')[0],sh=dxDesc(k,'shape')[0],tb=dxDesc(k,'txbxContent')[0];
            if(await vml(k,st,part,rmap,out)){}else if(tb){notes.add('舊式文字方塊裡的字會放在段落裡');for(const p of dxKids(tb,'p'))await pieces(p,pst,part,rmap,out,ctx);}
            else if(im&&sh){const css=sh.getAttribute('style')||'',num=n=>{const m=new RegExp(n+':\\s*([\\d.]+)(pt|in|px)?').exec(css);return m?(+m[1])*(m[2]==='in'?72:m[2]==='px'?.75:1):0;};const id=await loadImg(part,im.getAttribute('r:id'),rmap),w=num('width'),h=num('height');if(w&&h)out.push({img:id,w,h,r:st});}}
          else if(kl==='footnoteReference'||kl==='endnoteReference'){const t=kl[0],o=await fnOf(t,dxA(k,'id')),cm=/^(1|true|on)$/.test(dxA(k,'customMarkFollows')||'');if(o&&!cm&&o.no==null)o.no=fnNo(++FN[t].n,FN[t].f);out.push({s:o&&o.no||'',r:{...st,va:'superscript'},fk:o});}
          else if((kl==='footnoteRef'||kl==='endnoteRef')&&ctx.fno)out.push({s:ctx.fno,r:{...st,va:'superscript'}});}}
      else if(ln==='hyperlink'||ln==='ins'||ln==='smartTag'||ln==='customXml'||ln==='fldSimple'||ln==='moveTo'){if(ln==='fldSimple'){const m=/^\s*(PAGE|NUMPAGES)\b/i.exec(dxA(c,'instr')||'');if(m){out.push({f:m[1].toUpperCase(),r:runStyle(pst,{})});continue;}}await pieces(c,pst,part,rmap,out,ctx);}
      else if(ln==='sdt'){const sc=dxKid(c,'sdtContent');if(sc)await pieces(sc,pst,part,rmap,out,ctx);}
      else if(ln==='AlternateContent'){const ch=dxKid(c,'Choice')||dxKid(c,'Fallback');if(ch)await pieces(ch,pst,part,rmap,out,ctx);}
      else if((ln==='oMath'||ln==='oMathPara')&&window.rabyMath&&(()=>{try{const r=runStyle(pst,{}),k=96/72,g=rabyMath.draw(rabyMath.fromOmml(c),r.sz*k,r.color,4),id='docx:eq:'+file.name+':'+(assetsOut.size+1);assetsOut.set(id,{url:g.canvas.toDataURL('image/png'),w:g.canvas.width,h:g.canvas.height,kind:'img'});out.push({img:id,w:g.w/k,h:g.h/k,dp:g.d/k,r});notes.add('數學公式轉成圖片（字不能搜尋）');return true;}catch(e){return false;}})()){}
      else if(ln==='oMath'||ln==='oMathPara'){const s=dxDesc(c,'t').map(t=>t.textContent).join('');if(s)out.push({s,r:runStyle(pst,{})});notes.add('數學公式只轉成一般文字');}}}
  /* 文繞圖（v472）：字要離圖多遠、繞哪一邊；緊密＝照外形的多邊形（單位是寬高的 1/21600） */
  const wrapOf=(box,w,h)=>{const e=[...box.children].find(c=>/^wrap(Square|Tight|Through|TopAndBottom)$/.test(c.localName));if(!e)return null;const d=k=>(+(e.getAttribute(k)||box.getAttribute(k))||0)/12700,o={t:e.localName==='wrapTopAndBottom'?'tb':'sq',side:e.getAttribute('wrapText')||'bothSides',l:d('distL'),r:d('distR'),a:d('distT'),b:d('distB')},pg=dxKid(e,'wrapPolygon');if(pg)o.poly=[...pg.children].map(c=>[(+c.getAttribute('x')||0)/21600*w,(+c.getAttribute('y')||0)/21600*h]);return o;};
  const exOf=(q,x,y,w,h)=>({rx0:x,rx1:x+w,ry0:y,ry1:y+h,t:q.t,side:q.side,l:q.l,r:q.r,x0:x-q.l,x1:x+w+q.r,y0:y-q.a,y1:y+h+q.b,poly:q.poly&&q.poly.length>2?q.poly.map(p=>[p[0]+x,p[1]+y]):null});
  /* 這一條橫帶裡，圖佔了左右哪一段；沒碰到＝null */
  const exAt=(e,a,b)=>{if(b<=e.y0+.01||a>=e.y1-.01)return null;if(!e.poly)return[e.x0,e.x1];let l=1e9,r=-1e9;const P=e.poly;for(let i=0;i<P.length;i++){const[x1,y1]=P[i],[x2,y2]=P[(i+1)%P.length],t0=Math.min(y1,y2),t1=Math.max(y1,y2);if(t1<a||t0>b)continue;for(const y of[Math.max(a,t0),Math.min(b,t1)]){const x=t1-t0<1e-6?x1:x1+(x2-x1)*(y-y1)/(y2-y1);l=Math.min(l,x);r=Math.max(r,x);}if(t1-t0<1e-6){l=Math.min(l,x2);r=Math.max(r,x2);}}return l>r?null:[l-e.l,r+e.r];};
  /* 從 y 開始放一行（高 h），欄位是 cx～cx+w：回傳要往下讓多少、可以寫字的幾段。左右不到 18 點就不放字（跟真的 Word 量出來一樣） */
  const roomAt=(ex,y,h,cx,w)=>{const y0=y;for(let g=0;g<400;g++){let S=[[cx,cx+w]],nx=1e9,hit=false;for(const e of ex){const q=exAt(e,y,y+h);if(!q||q[1]<=cx||q[0]>=cx+w)continue;hit=true;nx=Math.min(nx,e.poly?y+2:e.y1);if(e.t==='tb'){S=[];continue;}const sd=e.side==='largest'?(q[0]-cx>=cx+w-q[1]?'left':'right'):e.side,N=[];for(const[a,b]of S){if(sd!=='right'&&Math.min(b,q[0])>a)N.push([a,Math.min(b,q[0])]);if(sd!=='left'&&Math.max(a,q[1])<b)N.push([Math.max(a,q[1]),b]);}S=N;}if(!hit)return{dy:y-y0,segs:null};S=S.filter(s=>s[1]-s[0]>=17.9);if(S.length)return{dy:y-y0,segs:S.map(s=>[s[0]-cx,s[1]-cx])};y=Math.max(y+.5,nx);}return{dy:0,segs:null};};
  /* 文字方塊、色塊的底色、框線、內距、字靠上中下（v474） */
  const shpLook=box=>{const T=ooThemeColors(th),sp=dxDesc(box,'spPr')[0],kid=e=>e&&[...e.children].find(c=>/Clr$/.test(c.localName)),col=e=>{const c=kid(e);return c?c.localName==='prstClr'?({black:'#000000',white:'#ffffff',red:'#ff0000',blue:'#0000ff',green:'#008000',yellow:'#ffff00',gray:'#808080',orange:'#ffa500'})[c.getAttribute('val')]||'#000000':ooColor(c,T):null;},sty=dxDesc(box,'style')[0];
    const none=e=>!!(e&&dxKid(e,'noFill')),ln=sp&&dxKid(sp,'ln'),fr=sty&&dxKid(sty,'fillRef'),lr=sty&&dxKid(sty,'lnRef');const fill=none(sp)?null:sp&&dxKid(sp,'solidFill')?col(dxKid(sp,'solidFill')):fr&&+fr.getAttribute('idx')&&!(sp&&(dxKid(sp,'gradFill')||dxKid(sp,'blipFill')))?col(fr):null;
    let bl=null;if(!none(ln)){const c=ln&&dxKid(ln,'solidFill')?col(dxKid(ln,'solidFill')):lr&&+lr.getAttribute('idx')?col(lr):null;if(c)bl={c,w:Math.max(.25,(+(ln&&ln.getAttribute('w'))||(lr?[0,6350,12700,19050][+lr.getAttribute('idx')]||9525:9525))/12700)};}
    const bp=dxDesc(box,'bodyPr')[0],n=(k,d)=>{const v=bp&&bp.getAttribute(k);return v==null?d:+v/12700;};return{fill,bl,ins:[n('lIns',7.2),n('tIns',3.6),n('rIns',7.2),n('bIns',3.6)],va:bp&&bp.getAttribute('anchor'),grow:!!(bp&&(dxKid(bp,'spAutoFit')||dxKid(bp,'normAutofit')))};};
  /* 舊格式（VML，2003 以前的檔、.doc 轉的檔）的圖和文字方塊：位置、大小、框線、繞排（v474） */
  async function vml(k,st,part,rmap,out){const css=e=>{const o={};for(const s of(e&&e.getAttribute('style')||'').split(';')){const i=s.indexOf(':');if(i>0)o[s.slice(0,i).trim()]=s.slice(i+1).trim();}return o;},pt=v=>{const m=/^(-?[\d.]+)(pt|in|px|cm|mm)?/.exec(v||'');return m?+m[1]*({in:72,px:.75,cm:28.3465,mm:2.83465})[m[2]]||(m?+m[1]:0):0;},vc=(v,d)=>{v=(v||'').split(' ')[0].toLowerCase();if(!v)return d;if(/^#[0-9a-f]{6}$/.test(v))return v;if(/^#[0-9a-f]{3}$/.test(v))return'#'+[...v.slice(1)].map(c=>c+c).join('');return({black:'#000000',white:'#ffffff',window:'#ffffff',windowtext:'#000000',red:'#ff0000',yellow:'#ffff00',blue:'#0000ff',green:'#008000',lime:'#00ff00',gray:'#808080',silver:'#c0c0c0',navy:'#000080',maroon:'#800000',purple:'#800080',teal:'#008080',aqua:'#00ffff',fuchsia:'#ff00ff',olive:'#808000'})[v]||d;},off=v=>/^(f|false|0|off)$/i.test(v||'');
    const L=[];(function f(e){for(const c of e.children){if(/^(shape|rect|roundrect)$/.test(c.localName))L.push(c);else if(c.localName==='group')L.push(c);}})(k);let any=false;
    for(const sh of L){const s=css(sh),w=pt(s.width),h=pt(s.height),im=dxDesc(sh,'imagedata')[0],tb=dxDesc(sh,'txbxContent')[0];const gp=sh.localName==='group',tp=!gp&&dxDesc(sh,'textpath')[0],wmk=/PowerPlusWaterMark|WordPictureWatermark/.test(sh.getAttribute('id')||'');if(!w||!h||!im&&!tb&&!tp&&!gp)continue;let it;
      if(gp){const d=await oxd(sh,rmap);if(!d)continue;it={dw:d.marks,w,h};}else if(tp){const rot=(parseFloat(s.rotation)||0)*Math.PI/180,W=Math.abs(w*Math.cos(rot))+Math.abs(h*Math.sin(rot)),HH=Math.abs(w*Math.sin(rot))+Math.abs(h*Math.cos(rot)),k=2,c=mkCanvas(Math.ceil(W*k),Math.ceil(HH*k)),X=c.getContext('2d'),t=tp.getAttribute('string')||'',fl=dxDesc(sh,'fill')[0],o=fl&&fl.getAttribute('opacity')||'1';X.scale(k,k);X.translate(W/2,HH/2);X.rotate(rot);X.globalAlpha=/f$/.test(o)?parseFloat(o)/65536:Math.min(1,+o||1);X.fillStyle=vc(sh.getAttribute('fillcolor'),'#c0c0c0');X.font='700 100px '+(((/font-family:\s*([^;]+)/.exec(tp.getAttribute('style')||'')||[])[1]||'').replace(/&quot;/g,'"')||'"微軟正黑體"')+',"PingFang TC","Microsoft JhengHei",sans-serif';const m=X.measureText(t),gh=m.actualBoundingBoxAscent+m.actualBoundingBoxDescent||100;X.scale(w/(m.width||1),h/(wmk?100:gh));X.textAlign='center';X.fillText(t,0,(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2);const id='docx:wm:'+file.name+':'+(assetsOut.size+1);assetsOut.set(id,{url:c.toDataURL('image/png'),w:c.width,h:c.height,kind:'img'});it={img:id,w:W,h:HH};}
      else if(im){it={img:await loadImg(part,im.getAttribute('r:id'),rmap),w,h};if(it.img&&(wmk||im.getAttribute('gain'))){/* 淡化 */const a=assetsOut.get(it.img),ig=await new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.onerror=()=>r(null);i.src=a.url;});if(ig){const c=mkCanvas(a.w,a.h),X=c.getContext('2d');X.globalAlpha=.3;X.drawImage(ig,0,0,a.w,a.h);const id=it.img+':wm';assetsOut.set(id,{...a,url:c.toDataURL('image/png')});it.img=id;}}}else{const box=dxDesc(sh,'textbox')[0],ins=(box&&box.getAttribute('inset')||'').split(','),sk=dxKid(sh,'stroke');it={tbx:tb,w,h,fill:off(sh.getAttribute('filled'))?null:vc(sh.getAttribute('fillcolor'),'#ffffff'),bl:off(sh.getAttribute('stroked'))||sk&&off(sk.getAttribute('on'))?null:{c:vc(sh.getAttribute('strokecolor'),'#000000'),w:pt(sh.getAttribute('strokeweight'))||.75},ins:[7.2,3.6,7.2,3.6].map((d,i)=>ins[i]?pt(ins[i]):d),va:({middle:'ctr',bottom:'b'})[s['v-text-anchor']],grow:/fit-shape-to-text:\s*t/.test(box&&box.getAttribute('style')||'')};}
      it.r=st;any=true;if(s.position==='absolute'){const H=s['mso-position-horizontal'],V=s['mso-position-vertical'],hr=s['mso-position-horizontal-relative'],vr=s['mso-position-vertical-relative'],ab=v=>!v||v==='absolute',we=dxDesc(sh,'wrap')[0],wt=we&&we.getAttribute('type');
        it.anchor={hf:({page:'page',margin:'margin'})[hr]||'column',vf:({page:'page',margin:'margin'})[vr]||'paragraph',x:ab(H)?pt(s['margin-left'])+pt(s.left):null,y:ab(V)?pt(s['margin-top'])+pt(s.top):null,ha:H,va:V,behind:+s['z-index']<0,no:off(sh.getAttribute('o:allowoverlap')),z:+s['z-index']||0,wr:wt&&wt!=='none'?{t:wt==='topAndBottom'?'tb':'sq',side:({left:'left',right:'right',largest:'largest'})[we.getAttribute('side')]||'bothSides',l:pt(s['mso-wrap-distance-left']||'9pt'),r:pt(s['mso-wrap-distance-right']||'9pt'),a:pt(s['mso-wrap-distance-top']),b:pt(s['mso-wrap-distance-bottom'])}:null};}
      out.push(it);}return any;}
  /* 群組圖形、繪圖畫布、SmartArt（v508）：shared/oxdraw.js 換成一張投影片來畫，回傳畫好的記號 */
  let dwn=0;const oxd=async(e,rmap)=>{if(!window.rabyDrawing)return null;const rs=(p,r)=>{const pp=dxKid(p,'pPr'),ps=pp&&dxKid(pp,'pStyle');return rpr(r?dxKid(r,'rPr'):pp&&dxKid(pp,'rPr'),{...dR,...sty(ps?dxA(ps,'val'):defP).r});};
    try{const d=await rabyDrawing(e,{theme:th,rel:i=>rmap.get(i),bytes:p=>z.bytes(p),text:p=>z.text(p),run:rs,para:p=>{const pp=dxKid(p,'pPr'),ps=pp&&dxKid(pp,'pStyle');return ppr(pp,{...dP,...sty(ps?dxA(ps,'val'):defP).p});},name:'docx圖形:'+file.name+':'+(++dwn),assets:assetsOut});if(d)d.notes.forEach(n=>notes.add(n));return d;}catch(x){console.warn('圖形',x);return null;}};
  async function drawing(k,st,part,rmap,out,ctx){const box=dxKid(k,'inline')||dxKid(k,'anchor');if(!box)return;const ex=dxKid(box,'extent'),w=(+ex.getAttribute('cx')||0)/12700,h=(+ex.getAttribute('cy')||0)/12700;
    if(window.rabyDrawing&&rabyDrawing.is(box)){const d=await oxd(box,rmap);if(d){out.push(anc(box,{dw:d.marks,w,h,r:st}));return;}}
    const gd=dxDesc(box,'graphicData')[0],uri=gd?gd.getAttribute('uri')||'':'';const blip=dxDesc(box,'blip')[0],tb=dxDesc(box,'txbxContent')[0];
    /* 不是長方形的圖形、線條：畫成圖；裡面的字也畫進去 */if(!blip&&window.rabyDocX&&!dxDesc(box,'wgp').length){const D0={twb:D0T||(D0T=(()=>{const q={};rabyDocX.thm(q,th);return q.twb;})())},u=rabyDocX.shape(D0,box);if(u&&u.k!=='rect'&&u.tx){const d=await oxd(box,rmap);if(d){out.push(anc(box,{dw:d.marks,w,h,r:st}));return;}}if(u&&u.k!=='rect'){if(u.tx)notes.add('圖形裡的字轉成圖片（不能搜尋）');const p=rabyDocX.paint(u,3),id='docx:shape:'+file.name+':'+(assetsOut.size+1);assetsOut.set(id,{url:p.c.toDataURL('image/png'),w:p.c.width,h:p.c.height,kind:'img'});out.push(anc(box,{img:id,w:p.w*.75,h:p.h*.75,r:st}));return;}}
    let item=null;if(blip){item={img:await loadImg(part,blip.getAttribute('r:embed'),rmap),w,h};}
    else if(tb)item={tbx:tb,w,h,...shpLook(box)};
    else if(/chart/.test(uri)&&await(async()=>{const ce=dxDesc(gd,'chart')[0],r=ce&&rmap.get(ce.getAttribute('r:id'));if(!r||!r.path)return false;const cx=dxXml(await z.text(r.path));if(!cx)return false;const T=ooThemeColors(th);
        const cv=rabyChart(cx,w,h,['accent1','accent2','accent3','accent4','accent5','accent6'].map(k=>T[k]).filter(Boolean),el=>ooColor(el,T));if(!cv)return false;const id='docx:chart:'+file.name+':'+r.path;assetsOut.set(id,{url:cv.toDataURL('image/png'),w:cv.width,h:cv.height,kind:'img'});notes.add('圖表轉成圖片（看起來接近原本，字不能搜尋）');item={img:id,w,h};return true;})());
    else if(/chart|diagram/.test(uri)){notes.add('圖表、SmartArt 沒辦法轉，那裡會是灰色方框');item={img:null,w,h};}
    else{const q=shpLook(box);if(q.fill&&w&&h)item={rect:q.fill,w,h,bl:q.bl};else return;}
    item.r=st;out.push(anc(box,item));}
  let D0T=null;const anc=(box,item)=>{const w=item.w,h=item.h;if(box.localName==='anchor'){const ph=dxKid(box,'positionH'),pv=dxKid(box,'positionV'),off=e=>{const o=dxKid(e,'posOffset');return o?+o.textContent/12700:null;};
      item.anchor={hf:ph&&ph.getAttribute('relativeFrom'),vf:pv&&pv.getAttribute('relativeFrom'),x:off(ph),y:off(pv),ha:(dxKid(ph,'align')||{}).textContent,va:(dxKid(pv,'align')||{}).textContent,behind:box.getAttribute('behindDoc')==='1',no:box.getAttribute('allowOverlap')==='0',z:+box.getAttribute('relativeHeight')||0,wr:wrapOf(box,w,h)};}
    return item;};
  const fontOf=(r,latin)=>({serif:dxSerif(latin?r.fa:r.fe),ff:(latin?r.fa:r.fe)||undefined});
  const segW=(s,r,latin,size)=>layoutText(s,[],size,{...fontOf(r,latin),bold:r.b,italic:r.i,latin}).width;
  /* 一段 → 行 */
  async function paraLines(pEl,width,part,rmap,ctx,tst){const pp=dxKid(pEl,'pPr'),ps=pp&&dxKid(pp,'pStyle'),sid=ps?dxA(ps,'val'):defP,base=sty(sid);let p=ppr(pp,tst&&(!ps||sid===defP)?{...dP,...base.p,...tst.p}:{...dP,...base.p});
    const rb=tst&&(!ps||sid===defP)?{...dR,...base.r,...tst.r}:{...dR,...base.r};const markR=rpr(pp&&dxKid(pp,'rPr'),rb);const pst={p,r:rb};
    let prefix=null;if(p.numId&&p.numId!=='0'){const n=numText(p.numId,p.ilvl||0);if(n){/* 縮排的先後：樣式 → 清單 → 這一段自己寫的（只寫其中一項時，其他照清單） */const own=pp&&dxKid(pp,'ind')?ppr(pp,{}):{},pick=o=>Object.fromEntries(Object.entries(o).filter(([k])=>['left','first','right'].includes(k)));p={...p,...pick(n.lv.p),...(n.lv.p.tabs?{tabs:n.lv.p.tabs}:{}),...pick(own)};if(n.t)prefix={s:n.t,r:runStyle(pst,n.lv.r),suff:n.lv.suff};}}
    const items=[];if(prefix){items.push({s:prefix.s,r:prefix.r});if(prefix.suff==='tab')items.push({tab:1,r:prefix.r,num:1});else if(prefix.suff==='space')items.push({s:' ',r:prefix.r});}
    await pieces(pEl,pst,part,rmap,items,ctx);
    const L=p.left||0,R=p.right||0,mkR=runStyle(pst,markR),defSz=mkR.sz;let first=p.first||0;if(p.firstCh)first=p.firstCh*defSz;
    /* 切成單位：中日韓一字一個，英文一個字＋後面空白一個 */
    const units=[],anchors=[];for(const it of items){if(it.anchor){anchors.push(it);continue;}if(it.s==null){units.push(it);continue;}
      const sz=it.r.va?it.r.sz*.65:it.r.sz,re=/[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\ufe30-\ufe4f\uff00-\uffef]|[^\s\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\ufe30-\ufe4f\uff00-\uffef]+\s*|\s+/g;let m;
      while((m=re.exec(it.s))){const s=m[0],latin=!DX_CJK.test(s);units.push({s,r:it.r,latin,sz,w:segW(s,it.r,latin,sz)+(it.r.csp?it.r.csp*[...s].length:0),wn:segW(s.replace(/\s+$/,''),it.r,latin,sz)+(it.r.csp?it.r.csp*[...s.trimEnd()].length:0),fk:it.fk});}}
    /* 碰到中文字的空格一律半個字寬（真的 Word 量出來的，跟英文字型無關） */{const cj=u=>u&&u.s&&!u.latin&&u.s.trim();for(let i=0;i<units.length;i++){const u=units[i];if(u.s==null||u.f)continue;const n=u.s.length-u.s.trimEnd().length;if(!n)continue;let b=i+1;while(units[b]&&units[b].s!=null&&!units[b].s.trim())b++;let a=i-1;if(!u.s.trim())while(units[a]&&units[a].s!=null&&!units[a].s.trim())a--;if(cj(units[b])||!u.s.trim()&&cj(units[a]))u.w=(u.s.trim()?u.wn:0)+n*u.sz*.5;}}
    /* 中文和英文、數字之間自動空四分之一個字（Word 預設） */for(let i=0;i+1<units.length;i++){const a=units[i],b=units[i+1];if(a.s==null||b.s==null||a.latin===b.latin||a.r.va||b.r.va||/\s$/.test(a.s)||/^\s/.test(b.s))continue;const c=a.latin?b:a,l=a.latin?a.s.trimEnd().slice(-1):b.s[0],han=/[\u2e80-\u2fdf\u3005-\u3007\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\uf900-\ufaff]/.test(c.s[0]);if(han&&(/\d/.test(l)?p.asN!==false:/[A-Za-z\u00c0-\u024f]/.test(l)&&p.asE!==false))a.w+=c.sz*.25;}
    for(const u of units){if(u.f){u.s=u.f==='PAGE'?'99':'99';u.latin=true;u.sz=u.r.sz;u.w=u.wn=segW('99',u.r,true,u.sz);}if(u.img!==undefined||u.rect||u.tbx||u.dw){u.w=u.wn=u.w;}}
    /* 切成一行一行。room(第幾行,離這段開頭多高,行高)＝旁邊有圖時可以寫字的範圍；沒有給就是整欄寬 */const brk=room=>{
    const lines=[];let cur=null,yo=0,row=0,wait=[];const h0=room?hOf(units.length?{u:units}:{u:[]}).nh+(p.lr==='exact'?-.05:.2):0;const startLine=nr=>{const fl=!lines.length;if(!room)row=lines.length;if(room&&nr)wait=[];if(room&&!wait.length){if(lines.length){yo+=Math.max(...lines.filter(l=>l.row===row).map(l=>hOf(l).h));row++;}const q=room(lines.length,yo,h0);yo+=q.dy;wait=(q.segs||[[0,width]]).map((s,i)=>[...s,i?0:q.dy]);}const sg=wait.shift()||[0,width,0];cur={u:[],x0:!fl?Math.max(sg[0],L):first>0?Math.max(sg[0],L)+first:Math.max(sg[0],L+first),x:0,fl,row,dy:sg[2]};cur.avail=Math.min(sg[1],width-R)-cur.x0;lines.push(cur);};startLine();
    const tabStop=absX=>{for(const t of p.tabs||[])if(t.pos>absX+.5)return t;const hang=L;if(first<0&&absX<hang-.5)return{pos:hang,al:'left'};return{pos:Math.floor(absX/defTab+1)*defTab,al:'left'};};
    for(let i=0;i<units.length;i++){const u=units[i];
      if(u.br){cur.end=true;startLine(1);continue;}if(u.pb){cur.pbAfter=u.pb;startLine(1);continue;}
      if(u.tab){const abs=cur.x0+cur.x,t=tabStop(abs);const nx=Math.min(t.pos,width)-cur.x0;cur.u.push({tab:1,x:cur.x,w:Math.max(0,nx-cur.x),t,r:u.r});cur.x=Math.max(cur.x,nx);/* 靠右、置中的 Tab：後面的字是往左長的，用剩下的位置判斷要不要換行（頁首右邊的字才不會掉到下一行） */cur.gr=/right|end|center/.test(t.al||'')?{room:nx-cur.u[cur.u.length-1].x,k:t.al==='center'?.5:1,w:0}:null;continue;}
      const w=u.w;const gr=cur.gr&&(cur.gr.w+u.wn)*cur.gr.k<=cur.gr.room+.5?cur.gr:null;if(gr)gr.w+=w;else cur.gr=null;
      /* 標點擠壓（文件設定「只壓縮標點」時）：收尾標點後面接開頭括號，中間少半個字 */const cj=u.s&&!u.latin&&u.s.length===1,pu=cur.u[cur.u.length-1];if(PZ&&cj&&DX_NOTAIL.has(u.s)&&pu&&pu.s&&!pu.latin&&DX_PZ.has(pu.s)&&!DX_NOTAIL.has(pu.s))cur.x-=u.sz*.5;
      const d=cur.x+u.wn-cur.avail;if(!gr&&d>.01&&cur.u.length&&!(!PZ&&cmp<15&&u.s&&DX_NOHEAD.has(u.s[0])&&d<=u.sz*.6)){
        /* 標點不放行首、開頭括號不放行尾：從可以斷的地方斷，後面的字一起帶到下一行 */
        const L0=cur.u,one=q=>q&&q.s&&!q.latin&&q.s.length===1;let k=L0.length,hd=u.s&&DX_NOHEAD.has(u.s[0]);while(k>1&&L0[k-1].s&&(one(L0[k-1])||!/\s$/.test(L0[k-1].s))&&(hd||DX_NOTAIL.has(L0[k-1].s))){k--;hd=DX_NOHEAD.has(L0[k].s);}if(k<=1)k=L0.length;
        /* 行裡有標點就先試著擠進來：每個標點要擠掉的比「不擠時多出來的空白」少才擠（跟真的 Word 量出來的一樣） */const nz=PZ&&(cmp<15||/^(both|distribute)$/.test(p.jc||''))&&!L0.some(q=>q.tab)?L0.filter(q=>one(q)&&DX_PZ.has(q.s)).length+(cj&&DX_PZ.has(u.s)?1:0):0,slack=cur.avail-(k<L0.length?L0[k].x:cur.x);
        if(nz&&(cmp<15&&cj&&/[，。、；：！？]/.test(u.s)&&d<=u.sz)/* 舊版相容模式：行尾標點可以凸出去 */||nz&&d<=nz*u.sz*.5+.01&&(cmp<15&&k===L0.length&&!(cj&&DX_NOHEAD.has(u.s))?d<=slack+.01:d/nz<slack)){L0.push({...u,x:cur.x});cur.x+=w;cur.sq=1;continue;}
        const mv=L0.splice(k);if(mv.length)cur.x=mv[0].x;startLine();const x0=mv.length?mv[0].x:0;for(const q of mv){cur.u.push({...q,x:q.x-x0});cur.x=q.x-x0+q.w;}
        if(PZ&&cj&&DX_NOTAIL.has(u.s)&&mv.length&&one(mv[mv.length-1])&&DX_PZ.has(mv[mv.length-1].s)&&!DX_NOTAIL.has(mv[mv.length-1].s))cur.x-=u.sz*.5;}
      if(room&&!gr&&!cur.u.length)for(let g=0;g<300&&u.s&&u.wn>cur.avail+.01&&u.wn<=width-R-L;g++)startLine();
      if(!gr&&u.s&&u.wn>cur.avail&&u.s.length>1&&!cur.u.length){let part='';for(const ch of u.s){const nw=segW(part+ch,u.r,u.latin,u.sz);if(nw>cur.avail&&part){cur.u.push({...u,s:part,x:cur.x,w:segW(part,u.r,u.latin,u.sz)});startLine();part=ch;}else part+=ch;}
        if(part){const pw=segW(part,u.r,u.latin,u.sz);cur.u.push({...u,s:part,x:cur.x,w:pw});cur.x+=pw;}continue;}
      cur.u.push({...u,x:cur.x});cur.x+=w;}
    /* 擠進來的行：多出來的寬度平均從每個標點扣掉 */for(const ln of lines)if(ln.sq){const e=ln.u[ln.u.length-1],z=ln.u.filter(q=>q.s&&!q.latin&&q.s.length===1&&DX_PZ.has(q.s)),o=e.x+(e.wn??e.w)-ln.avail;if(z.length&&o>0){let a=0;for(const q of ln.u){if(z.includes(q)&&DX_NOTAIL.has(q.s))a+=o/z.length;q.x-=a;if(z.includes(q)&&!DX_NOTAIL.has(q.s)){a+=o/z.length;if(q===e){q.wn=(q.wn??q.w)-o/z.length;}}}}}
    return lines;};
    /* 行高 */
    const hOf=ln=>{let mx=0,imgH=0,dpH=0,nat=0;for(const u of ln.u){if(u.s!=null){mx=Math.max(mx,u.r.sz);nat=Math.max(nat,u.r.sz*rabyLineK(u.latin?u.r.fa||u.r.fe:u.r.fe||u.r.fa,!u.latin));}else if(u.img!==undefined||u.rect||u.tbx||u.dw){imgH=Math.max(imgH,u.h-(u.dp||0));dpH=Math.max(dpH,u.dp||0);}}if(!mx&&!imgH){mx=defSz;nat=mx*rabyLineK(mkR.fe||mkR.fa,true);}
      const cjk=ln.u.some(u=>u.s&&!u.latin),mult=p.lr==='auto'||!p.lr?(p.line||240)/240:1,nb=nat-mx*(nat>mx*1.5?.44:cjk?.35:.25);
      /* 一行的自然高度＝基準線上面（圖或字，取高的）＋下面（字的下緣）。v474 都是量真的 Word：倍數行距只照字的高度加、加在下面；對齊格線時湊整格、上下置中 */const asc=Math.max(imgH?imgH+(nat?.45:0):0,nat?nb:0),nl=asc+Math.max(nat?nat-nb:0,dpH),gd=S&&S.grid>0&&p.snap!==false&&p.lr!=='exact'&&nl&&(!tst||gridT)?S.grid:0,g0=gd?Math.ceil((nl-.05)/gd)*gd:0;
      let h,base;if(p.lr==='exact'){h=p.line/20;base=h*.8;}else if(gd){h=Math.max(g0,p.lr==='atLeast'?p.line/20:mult*gd);base=(h-nl)/2+asc;}else if(p.lr==='atLeast'){h=Math.max(nl,p.line/20);base=h-nl+asc;}else{const x=(nat||defSz*1.3)*(mult-1);h=nl+(imgH?Math.max(0,x):x);base=mult<1&&!imgH?asc+x:asc;}
      return{h,base,mx,nh:p.lr==='exact'||p.lr==='atLeast'?h:gd?Math.min(h,(h+nl)/2):Math.min(h,nl)};};
    const mk=lines=>{const out=[];for(const ln of lines){const{h,base,mx,nh}=hOf(ln);
      /* 右／置中 Tab：後面那一組往右推 */
      for(let k=0;k<ln.u.length;k++){const tb=ln.u[k];if(!tb.tab||!tb.t||!/right|end|center|decimal/.test(tb.t.al))continue;let e=k+1;while(e<ln.u.length&&!ln.u[e].tab)e++;const grp=ln.u.slice(k+1,e);if(!grp.length)continue;
        const gw=grp[grp.length-1].x+(grp[grp.length-1].wn??grp[grp.length-1].w)-grp[0].x,target=(tb.t.pos-ln.x0)-(tb.t.al==='center'?gw/2:gw),d=target-grp[0].x;if(d>0||target>=tb.x){grp.forEach(g=>g.x+=d);tb.w=Math.max(0,target-tb.x);}}
      for(const tb of ln.u)if(tb.tab&&tb.t&&tb.t.ld&&tb.t.ld!=='none'&&tb.w>4){const ch=tb.t.ld==='hyphen'?'-':tb.t.ld==='underscore'?'_':'.',cw=segW(ch,tb.r,true,tb.r.sz),n=Math.max(0,Math.floor((tb.w-cw*.5)/cw)-1);if(n)tb.lead={s:ch.repeat(n),x:tb.x+tb.w-n*cw-cw*.5};}
      let last=ln.u.length-1;while(last>=0&&ln.u[last].s!=null&&!ln.u[last].s.trim())last--;const lw=last>=0?ln.u[last].x+(ln.u[last].wn??ln.u[last].w):0;
      const jc=p.jc||'left',extra=ln.avail-lw;let shift=0,tc=0;if(jc==='center')shift=extra/2;else if(jc==='right'||jc==='end')shift=extra;
      else if((jc==='both'||jc==='distribute')&&(ln!==lines[lines.length-1]||jc==='distribute')&&!ln.end&&extra>0&&!ln.u.some(u=>u.tab)){const n=ln.u.slice(0,last+1).reduce((a,u)=>a+(u.s?[...u.s.replace(/\s+$/,'')].length:0),0)-1;if(n>0)tc=Math.min(extra/n,mx*.5);}
      out.push({h,base,ln,shift,tc,last,sl:Math.max(0,h-nh)});}
      /* 同一行被圖切成左右兩段：高度算在最後一段，基準線對齊；往下讓開圖的距離算進行高 */for(let i=0;i<out.length;){let e=i;while(out[e+1]&&out[e+1].ln.row===out[i].ln.row&&out[i].ln.dy!=null&&!out[e+1].ln.dy)e++;const dy=out[i].ln.dy||0;if(e>i||dy){const h=Math.max(...out.slice(i,e+1).map(o=>o.h))+dy,b=Math.max(...out.slice(i,e+1).map(o=>o.base))+dy;for(let k=i;k<=e;k++){out[k].base=b;out[k].h=k===e?h:0;out[k].rh=h;}}i=e+1;}return out;};
    return{lines:mk(brk()),flow:room=>mk(brk(room)),wc:p.wc!==false,kn:!!p.kn,kl:!!p.kl,before:p.before||0,after:p.after||0,pbb:!!p.pbb,shd:p.shd,bb:p.bb,bt:p.bt,bL:p.bL,bR:p.bR,anchors,cs:p.cs,sid,L,R,width};}
  /* 把一行畫到頁面上（x0、top 是這行左上角） */
  function emitLine(pg,o,x0,top,pageNo,nPages){if(o.nt){const{T,ri}=o.nt;emitRow(pg,T,o.nt.row||T.rows[ri],ri,x0,top,ri===0,ri===T.rows.length-1,pageNo,nPages);return;}const ln=o.ln,H=pg.h,marks=pg.marks,base=top+o.base;let off=o.shift,ci=0;
    const pend=[];for(let k=0;k<=o.last;k++){const u=ln.u[k];const X=x0+ln.x0+u.x+off+ci*o.tc;
      if(u.tab){if(u.lead)pend.push({s:u.lead.s,r:u.r,latin:true,sz:u.r.sz,x:x0+ln.x0+u.lead.x+off+ci*o.tc,tc:0});continue;}
      if(u.img!==undefined){if(u.img)marks.push({k:'img',asset:u.img,cx:X+u.w/2,cy:H-(base-u.h/2+(u.dp||0)),w:u.w,h:u.h,a:0,blend:'normal'});else marks.push({k:'box',cx:X+u.w/2,cy:H-(base-u.h/2),w:u.w,h:u.h,a:0,color:'#e6e6e6'});continue;}
      if(u.rect){marks.push({k:'box',cx:X+u.w/2,cy:H-(base-u.h/2),w:u.w,h:u.h,a:0,color:u.rect});continue;}
      if(u.dw){marks.push(...fitMarks(u.dw,[1,0,0,1,X,H-base]));continue;}
      if(u.tbx){continue;}
      let s=u.s;if(u.f)s=String(u.f==='PAGE'?pageNo:nPages);if(k===o.last)s=s.replace(/\s+$/,'');if(!s)continue;
      const n=[...s].length;pend.push({s,r:u.r,latin:u.latin,sz:u.sz,x:X,tc:o.tc+(u.r.csp||0),va:u.r.va});ci+=[...u.s].length;}
    /* 同樣式連在一起的併成一個記號 */
    const segs=[];for(const q of pend){const l=segs[segs.length-1];if(l&&l.r===q.r&&l.latin===q.latin&&l.va===q.va&&Math.abs(l.x+l.w+l.tc-q.x)<.6){l.s+=q.s;l.w=layoutText(l.s,[],l.sz,{...fontOf(l.r,l.latin),bold:l.r.b,italic:l.r.i,latin:l.latin,tcF:l.tc}).width;continue;}
      segs.push({...q,w:layoutText(q.s,[],q.sz,{...fontOf(q.r,q.latin),bold:q.r.b,italic:q.r.i,latin:q.latin,tcF:q.tc}).width});}
    for(const g of segs){const r=g.r,bl=base+(g.va==='superscript'?-r.sz*.33:g.va==='subscript'?r.sz*.14:0),wt=Math.max(.1,g.w-(g.tc||0));
      if(r.hl)marks.push({k:'box',cx:g.x+wt/2,cy:H-(bl-g.sz*.33),w:wt,h:g.sz*1.2,a:0,color:r.hl});
      marks.push({k:'text',x:g.x,y:H-bl,size:g.sz,color:r.color,text:g.s,font:fontOf(r,g.latin).serif?'serif':'sans',bold:r.b,italic:r.i,latin:g.latin,tc:g.tc||0,a:0,ff:fontOf(r,g.latin).ff});
      if(r.u){const lw=Math.max(.5,g.sz*.06),L=(x,w,y,h)=>marks.push({k:'box',cx:x+w/2,cy:H-y,w,h,a:0,color:r.color}),uy=bl+g.sz*.12;if(/dbl|double/i.test(r.us)){L(g.x,wt,uy-lw*.3,lw*.6);L(g.x,wt,uy+lw*1.5,lw*.6);}else if(/dot|dash/i.test(r.us)){const d=/^dot(ted)?/i.test(r.us)?lw*1.6:lw*5;for(let q=0;q<wt;q+=d*1.7)L(g.x+q,Math.min(d,wt-q),uy,lw);}else L(g.x,wt,uy,lw);}
      if(r.st)marks.push({k:'box',cx:g.x+wt/2,cy:H-(bl-g.sz*.3),w:wt,h:Math.max(.5,g.sz*.06),a:0,color:r.color});}}
  /* 浮動的圖／文字方塊 */
  function anchorPos(s,a,paraTop,cb,cell){const an=a.anchor;let f=an.hf,v=an.vf;if(cell){f='column';if(v!=='line')v='paragraph';}
    const hb=f==='page'?[0,s.W]:f==='leftMargin'||f==='insideMargin'?[0,s.ml]:f==='rightMargin'||f==='outsideMargin'?[s.W-s.mr,s.W]:f==='margin'||!cb?[s.ml,s.W-s.mr]:[cb[0],cb[0]+cb[1]],vb=v==='page'?[0,s.H]:v==='margin'?[s.mt,s.H-s.mb]:v==='topMargin'?[0,s.mt]:v==='bottomMargin'?[s.H-s.mb,s.H]:[paraTop,paraTop];
    const x=an.x!=null?hb[0]+an.x:an.ha==='center'?(hb[0]+hb[1]-a.w)/2:/right|outside/.test(an.ha||'')?hb[1]-a.w:hb[0];let y=an.y!=null?vb[0]+an.y:an.va==='center'?(vb[0]+vb[1]-a.h)/2:/bottom|outside/.test(an.va||'')?vb[1]-a.h:vb[0];return[x+(an.mx||0),y+(an.my||0)];}
  const frameOf=(M,H,x,y,a)=>{const b=a.bl;if(!b)return;const p=(cx,cy,w,h)=>M.push({k:'box',cx,cy:H-cy,w,h,a:0,color:b.c});p(x+a.w/2,y,a.w+b.w,b.w);p(x+a.w/2,y+a.h,a.w+b.w,b.w);p(x,y+a.h/2,b.w,a.h);p(x+a.w,y+a.h/2,b.w,a.h);};
  async function placeAnchor(pg,a,paraTop,part,rmap,ctx,cb,cell){const s=pg.sec,an=a.anchor,[x,yy]=anchorPos(s,a,paraTop,cb,cell);
    const H=pg.h,list=[];if(a.img!==undefined){if(a.img)list.push({k:'img',asset:a.img,cx:x+a.w/2,cy:H-(yy+a.h/2),w:a.w,h:a.h,a:0,blend:'normal'});else list.push({k:'box',cx:x+a.w/2,cy:H-(yy+a.h/2),w:a.w,h:a.h,a:0,color:'#e6e6e6'});}
    else if(a.dw)list.push(...fitMarks(a.dw,[1,0,0,1,x,H-(yy+a.h)]));
    else if(a.rect){list.push({k:'box',cx:x+a.w/2,cy:H-(yy+a.h/2),w:a.w,h:a.h,a:0,color:a.rect});frameOf(list,H,x,yy,a);}
    else if(a.tbx){if(a.fill)list.push({k:'box',cx:x+a.w/2,cy:H-(yy+a.h/2),w:a.w,h:a.h,a:0,color:a.fill});frameOf(list,H,x,yy,a);const tmp={...pg,marks:[]},lw=a.bl?a.bl.w/2:0,[il,it,ir,ib]=(a.ins||[7.2,3.6,7.2,3.6]).map(v=>v+lw),noVa=!!(dts&&dxDesc(dts,'doNotVertAlignInTxbx').length),bw=Math.max(10,a.w-il-ir),R=[];let th=0,pa=0;for(const p of a.tbx.children){if(p.localName==='p'){const pl=await paraLines(p,bw,part,rmap,ctx);const g=R.length?Math.max(0,pl.before-pa):pl.before;pa=pl.after;R.push({g,L:pl.lines,a:pl.after});th+=g+pl.lines.reduce((s,o)=>s+o.h,0)+pl.after;}else if(p.localName==='tbl'){const N=await tableRows(p,bw,part,rmap,ctx);pa=0;const L=N.rows.map((r,ri)=>({h:r.h+(ri===N.rows.length-1?N.bb:0),nt:{T:N,ri}}));R.push({g:0,L,a:0});th+=L.reduce((s,o)=>s+o.h,0);}}
      const free=noVa?0:Math.max(0,a.h-it-ib-th);let ty=yy+it+(a.va==='ctr'?free/2:a.va==='b'?free:0);/* 方塊放不下的行，Word 不會印出來 */const lim=a.grow?1e9:yy+a.h-ib+1;for(const q of R){ty+=q.g;for(const o of q.L){if(ty>lim){notes.add('文字方塊太小，放不下的字跟 Word 一樣不會印出來');break;}emitLine(tmp,o,x+il,ty,pages.indexOf(pg)+1,0);ty+=o.h;}ty+=q.a;}list.push(...tmp.marks);}
    if(an.behind)pg.marks.unshift(...list);else if(cb&&!cell&&an.z!=null)(pg.fr=pg.fr||[]).push([an.z,list]);else pg.marks.push(...list);}
  /* 表格 */
  async function tableRows(tbl,width,part,rmap,ctx,nest){const tp=dxKid(tbl,'tblPr'),ts=tp&&dxKid(tp,'tblStyle'),tsty=sty(ts?dxA(ts,'val'):defT);
    const bord=e=>{if(!e)return null;const o={};for(const s of['top','left','bottom','right','insideH','insideV','start','end']){const b=dxKid(e,s);if(b){const v=dxA(b,'val');o[s==='start'?'left':s==='end'?'right':s]=v&&v!=='none'&&v!=='nil'?{w:Math.max(.25,(+dxA(b,'sz')||4)/8),c:(dxA(b,'color')&&dxA(b,'color')!=='auto')?'#'+dxA(b,'color'):'#000000'}:null;}}return o;};
    const B={...(bord(tsty.tbl&&dxKid(tsty.tbl,'tblBorders'))||{}),...(bord(tp&&dxKid(tp,'tblBorders'))||{})};
    const grid=dxKids(dxKid(tbl,'tblGrid'),'gridCol').map(g=>+dxA(g,'w')/20||0);const tot=grid.reduce((a,b)=>a+b,0)||width;/* 比版面寬一點、或固定欄寬的表格，Word 照原本的寬度（超出版面但沒超出紙） */const lay=tp&&dxKid(tp,'tblLayout'),k=tot>width&&!(tot<=width*1.08||lay&&dxA(lay,'type')==='fixed'&&S&&S.ml+tot<S.W-6)?width/tot:1;const G=grid.map(g=>g*k);
    const cmOf=(e,o)=>{if(!e)return o;o={...o};for(const[k,a]of[['l','left'],['l','start'],['r','right'],['r','end'],['t','top'],['b','bottom']]){const x=dxKid(e,a);if(x)o[k]=(+dxA(x,'w')||0)/20;}return o;},CM=cmOf(tp&&dxKid(tp,'tblCellMar'),cmOf(tsty.tbl&&dxKid(tsty.tbl,'tblCellMar'),{l:5.4,r:5.4,t:0,b:0}));const jc=dxA(tp&&dxKid(tp,'jc'),'val'),ind=+(dxA(tp&&dxKid(tp,'tblInd'),'w')||0)/20-(cmp<15&&!nest?CM.l:0);const tw=G.reduce((a,b)=>a+b,0);const tx=jc==='center'?(width-tw)/2:jc==='right'||jc==='end'?width-tw:ind;
    /* 表格樣式的條件格式（第一列、最後一列、第一欄、橫條紋…），照 tblLook 開關 */const lk=tp&&dxKid(tp,'tblLook'),lv=lk&&dxA(lk,'val')?parseInt(dxA(lk,'val'),16):0x04a0,LF=k=>{const a=lk&&dxA(lk,k);return a!=null?a==='1'||a==='true':!!(lv&{firstRow:0x20,lastRow:0x40,firstColumn:0x80,lastColumn:0x100,noHBand:0x200,noVBand:0x400}[k]);};
    const rbs=+(dxA(tsty.tbl&&dxKid(tsty.tbl,'tblStyleRowBandSize'),'val')||1),cbs=+(dxA(tsty.tbl&&dxKid(tsty.tbl,'tblStyleColBandSize'),'val')||1),CND=tsty.cond||{};const nRows=dxKids(tbl,'tr').length,nCols=dxKids(dxKid(tbl,'tblGrid'),'gridCol').length;
    const condOf=(ri,ci,span)=>{const L=[],fr=LF('firstRow')&&ri===0,lr=LF('lastRow')&&ri===nRows-1,fc=LF('firstColumn')&&ci===0,lc=LF('lastColumn')&&ci+span>=nCols;
      if(!LF('noVBand')){const i=ci-(LF('firstColumn')?1:0);if(i>=0&&!fc&&!lc)L.push(Math.floor(i/cbs)%2?'band2Vert':'band1Vert');}if(!LF('noHBand')&&!fr&&!lr){const i=ri-(LF('firstRow')?1:0);if(i>=0)L.push(Math.floor(i/rbs)%2?'band2Horz':'band1Horz');}
      if(fc)L.push('firstCol');if(lc)L.push('lastCol');if(fr)L.push('firstRow');if(lr)L.push('lastRow');if(fr&&fc)L.push('nwCell');if(fr&&lc)L.push('neCell');if(lr&&fc)L.push('swCell');if(lr&&lc)L.push('seCell');return L.map(k=>CND[k]).filter(Boolean);};
    const tcShd=e=>{const sh=e&&dxKid(e,'shd'),f=sh&&dxA(sh,'fill');return f&&f!=='auto'?'#'+f.toLowerCase():null;};
    const rows=[],vm=[];const trs=dxKids(tbl,'tr');
    for(let ri=0;ri<trs.length;ri++){const tr=trs[ri],trp=dxKid(tr,'trPr'),hh=trp&&dxKid(trp,'trHeight'),hdr=!!(trp&&dxKid(trp,'tblHeader'));let col=+(dxA(trp&&dxKid(trp,'gridBefore'),'val')||0);const cells=[];
      for(const tc of dxKids(tr,'tc')){const cp=dxKid(tc,'tcPr'),span=+(dxA(cp&&dxKid(cp,'gridSpan'),'val')||1),v=cp&&dxKid(cp,'vMerge'),vmv=v?(dxA(v,'val')||'continue'):null;
        const x=G.slice(0,col).reduce((a,b)=>a+b,0),w=G.slice(col,col+span).reduce((a,b)=>a+b,0)||40;const sh=cp&&dxKid(cp,'shd');const cds=condOf(ri,col,span);let fill=sh&&dxA(sh,'fill')&&dxA(sh,'fill')!=='auto'?'#'+dxA(sh,'fill').toLowerCase():null;
        if(!sh){fill=tcShd(tsty.tc);for(const c of cds){const f=tcShd(c.tc);if(f)fill=f;}}let cst=tsty;for(const c of cds)cst={...cst,p:c.p?ppr(c.p,cst.p):cst.p,r:c.r?rpr(c.r,cst.r):cst.r};
        let cb0={};for(const c of cds)cb0={...cb0,...(bord(c.tc&&dxKid(c.tc,'tcBorders'))||{})};const cb={...cb0,...(bord(cp&&dxKid(cp,'tcBorders'))||{})};const cm=cmOf(cp&&dxKid(cp,'tcMar'),CM),iw=Math.max(4,w-cm.l-cm.r),va=dxA(cp&&dxKid(cp,'vAlign'),'val');const blocks=[],exc=[];let h=0,an=null,low=0;
        if(vmv!=='continue'){const kids=[];(function fl(e){for(const q of e.children)if(q.localName==='sdt')fl(dxKid(q,'sdtContent')||q);else if(q.localName==='p'||q.localName==='tbl')kids.push(q);})(tc);/* 表格裡的表格後面那個一定要有的空段落不佔高度（量真的 Word） */const kl=kids.length;if(kl>1&&kids[kl-1].localName==='p'&&kids[kl-2].localName==='tbl'&&!dxKid(kids[kl-1],'r'))kids.pop();for(const b of kids){if(b.localName==='p'){const pl=await paraLines(b,iw,part,rmap,ctx,cst);if(pl.anchors.length){const tp=h+(blocks.length?pl.before:0);for(const a of pl.anchors){const[ax,ay]=anchorPos(S,a,tp,[0,iw],1);(an=an||[]).push({a,x:ax,y:ay});if(a.anchor.wr){exc.push(exOf(a.anchor.wr,ax,ay,a.w,a.h));low=Math.max(low,ay+a.h+a.anchor.wr.b);}}}if(exc.length)pl.lines=pl.flow((i,yo,lh)=>roomAt(exc,h+(blocks.length?pl.before:0)+yo,lh,0,iw));if(blocks.length)pl.before=Math.max(0,pl.before-blocks[blocks.length-1].after);blocks.push(pl);h+=(blocks.length>1?pl.before:0)+pl.lines.reduce((a,o)=>a+o.h,0)+pl.after;}
          else if(b.localName==='tbl'){/* 裡面的表格：每一列當成這一格的「一行」，換頁、切開、合併格都照一般的行處理（v474） */const N=await tableRows(b,iw,part,rmap,ctx,1);if(!N.rows.length)continue;let ny=h;const ls=N.rows.map((r,ri)=>{for(const c of r.cells)for(const q of c.an||[])(an=an||[]).push({a:q.a,x:q.x+N.tx+c.x+c.cm.l,y:ny+c.bt+c.cm.t+q.y});const lh=r.h+(ri===N.rows.length-1?N.bb:0);ny+=lh;return{h:lh,base:lh,shift:0,tc:0,last:-1,sl:0,nt:{T:N,ri},ln:{x0:0,avail:iw,u:rowLines(r).flatMap(l=>l.ln.u)}};});
            blocks.push({before:0,after:0,lines:ls,anchors:[]});h=ny;}}}
        if(blocks.length&&vmv!=='continue')h+=blocks[0].before;h=Math.max(h,low);cells.push({an,x,w,col,span,vm:vmv,fill,cb,blocks,cm,va,ch:h,h:h+cm.t+cm.b});col+=span;}
      /* 每一列＝上面那條框線＋內容（v474，量真的 Word）；固定高度的列已經含框線，只有第一列另外加 */const pr=rows[ri-1],bt=Math.max(0,...cells.map(c=>{const u=c.cb.top!==undefined?c.cb.top:ri?B.insideH:B.top;return c.vm==='continue'||!u?0:u.w;}),...(pr?pr.cells.map(c=>c.cb.bottom?c.cb.bottom.w:0):[]));for(const c of cells){c.bt=bt;c.h+=bt;}
      let rh=Math.max(6,...cells.map(c=>c.vm?0:c.h));if(hh){const v=+dxA(hh,'val')/20,r=dxA(hh,'hRule');if(r==='exact')rh=v+(ri?0:bt);else rh=Math.max(rh,v+bt);}
      const cs=trp&&dxKid(trp,'cantSplit'),cv=cs&&dxA(cs,'val');rows.push({cells,h:rh,hdr,h0:rh,exact:!!(hh&&dxA(hh,'hRule')==='exact'),nos:!!(cs&&!/^(0|false|off)$/.test(cv||'')),min:hh?+dxA(hh,'val')/20:0,bt});}
    /* 直向合併的格子：高度由它跨過的每一列一起分，不夠才把最後一列撐高 */for(let ri=0;ri<rows.length;ri++)for(const c of rows[ri].cells)if(c.vm==='restart'){let e=ri,sum=rows[ri].h;while(rows[e+1]&&rows[e+1].cells.some(k=>k.col===c.col&&k.vm==='continue'))sum+=rows[++e].h;if(sum<c.h){rows[e].h+=c.h-sum;sum=c.h;}c.sh=sum;}
    const lz=rows[rows.length-1],bb=lz&&!lz.exact?Math.max(0,...lz.cells.map(c=>{const u=c.cb.bottom!==undefined?c.cb.bottom:B.bottom;return u?u.w:0;})):0;return{rows,tx,B,tw,cl:CM.l,bb};}
  async function cellPics(pg,T,row,x0,top){for(const c of row.cells)if(c.an){const free=Math.max(0,(c.sh||row.h)-c.h),ty=top+c.bt+c.cm.t+(c.va==='center'?free/2:c.va==='bottom'?free:0)+(c.blocks[0]?c.blocks[0].before:0);for(const q of c.an)await placeAnchor(pg,{...q.a,anchor:{hf:'column',vf:'paragraph',x:q.x,y:q.y,behind:q.a.anchor.behind,z:q.a.anchor.z}},ty,'word/document.xml',docRels,{},[x0+T.tx+c.x+c.cm.l,c.w]);}}
  /* 一列太高、這頁放不下：每一格各自切在行和行中間，剩下的到下一頁（v473，跟真的 Word 一樣）。lim＝這頁能給這一列的高度 */
  const rowTall=(c,bl)=>bl.length?bl.reduce((a,q,k)=>a+(k||q.before?q.before:0)+q.lines.reduce((s,o)=>s+o.h,0)+q.after,0)+c.cm.t+c.cm.b+(c.bt||0):0;
  function splitRow(row,lim){const A=[],B=[];let more=false;for(let c of row.cells){if(c.vm==='continue'&&!c.slc||!c.blocks.length){A.push(c);B.push(c);continue;}let t=c.cm.t+c.cm.b+c.bt,bi=0,li=0,stop=false;for(;bi<c.blocks.length;bi++){let p=c.blocks[bi];t+=p.before;for(li=0;li<p.lines.length;li++){if(t+p.lines[li].h>lim+.5){stop=true;const nt=p.lines[li].nt;/* 裡面的表格：那一列也切開 */if(nt){const r0=nt.row||nt.T.rows[nt.ri],s=canSplit(r0,!bi&&!li)?splitRow(r0,lim-t):null;if(s){const L=p.lines[li],mkL=(r,x)=>({...L,h:r.h+x,base:r.h+x,nt:{...nt,row:r},ln:{...L.ln,u:rowLines(r).flatMap(l=>l.ln.u)}});p={...p,lines:[...p.lines.slice(0,li),mkL(s[0],0),mkL(s[1],nt.ri===nt.T.rows.length-1?nt.T.bb:0),...p.lines.slice(li+1)]};c={...c,blocks:c.blocks.map((q,k)=>k===bi?p:q)};li++;}}break;}t+=p.lines[li].h;}if(stop)break;t+=p.after;}
      if(!stop){A.push({...c,h:rowTall(c,c.blocks)});B.push({...c,blocks:[],an:null,ch:0,h:0});continue;}const p=c.blocks[bi],n=p.lines.length;if(p.wc&&li){if(n-li===1)li--;if(li===1)li=0;}if(!bi&&!li)return null;more=true;const a=c.blocks.slice(0,bi),b=c.blocks.slice(bi);if(li){a.push({...p,lines:p.lines.slice(0,li),after:0});b[0]={...p,lines:p.lines.slice(li),before:0};}else b[0]={...p,before:0};
      const mk=(bl,an)=>{const h=rowTall(c,bl);return{...c,blocks:bl,an,ch:h-c.cm.t-c.cm.b-c.bt,h};};A.push(mk(a,c.an));B.push(mk(b,null));}
    if(!more)return null;const H=L=>Math.max(6,...L.map(c=>c.vm&&!c.slc?0:c.h)),ha=H(A);return[{...row,cells:A.map(c=>({...c,sh:c.vm==='restart'?0:c.sh})),h:ha},{...row,cells:B.map(c=>({...c,sh:c.vm==='restart'?0:c.sh})),h:Math.max(H(B),row.min-ha)}];}
  const rowLines=r=>r.cells.flatMap(c=>c.vm==='continue'&&!c.slc?[]:c.blocks.flatMap(q=>q.lines)),canSplit=(r,top)=>(!r.nos||top)&&!r.exact&&!r.hdr&&!r.cells.some(c=>c.vm==='restart'&&c.sh>r.h+.5);
  /* 直向合併的格子比這頁剩下的高：內容照每一列的高度切開，一列放一段，才能跟著換頁。pend：第幾欄→還沒放的內容 */
  function sliceMerged(T,ri,pend){const row=T.rows[ri],nx=T.rows[ri+1];let hit=false,need=0;const cells=row.cells.map(c=>{let p=pend.get(c.col);if(c.vm==='restart'){pend.delete(c.col);p=null;if(!(c.sh>row.h+.5&&y+c.sh>bot()+.5&&c.blocks.length))return c;p={bl:c.blocks,off:0,cm:c.cm,first:true};pend.set(c.col,p);}if(!p||c.vm!=='restart'&&c.vm!=='continue')return c;hit=true;
      const last=!(nx&&nx.cells.some(k=>k.col===c.col&&k.vm==='continue')),cm={...p.cm,t:p.first?p.cm.t:0,b:last?p.cm.b:0},tight=!last&&y+row.h+Math.min(nx.h,24)>bot();let t=c.bt+cm.t+p.off,bl=[],rest=[];if(last){bl=p.bl;}else{let stop=false;for(const b of p.bl){if(stop){rest.push(b);continue;}t+=b.before;let k=0;for(;k<b.lines.length;k++){if(tight?t+b.lines[k].h>row.h+.5:t>=row.h-.5){stop=true;break;}t+=b.lines[k].h;}if(!stop){t+=b.after;bl.push(b);continue;}if(k)bl.push({...b,lines:b.lines.slice(0,k),after:0});rest.push(k?{...b,lines:b.lines.slice(k),before:0}:{...b,before:Math.max(0,t-row.h)});}}
      if(p.off&&bl.length)bl=[{...bl[0],before:bl[0].before+p.off},...bl.slice(1)];const over=last||!rest.length?0:Math.max(0,t-row.h);pend.set(c.col,{bl:rest,off:rest[0]&&rest[0].before?0:over,cm:p.cm,first:false});if(last)pend.delete(c.col);const h=rowTall({cm,bt:c.bt},bl);if(last)need=Math.max(need,h);return{...c,slc:true,blocks:bl,cm,va:null,sh:0,an:p.first?c.an:null,ch:h-cm.t-cm.b-c.bt,h};});
    if(!hit)return row;let h=row.h;if(need){h=Math.max(row.h0,need);if(cells.some(c=>c.vm&&!c.slc))h=Math.max(h,row.h);}return{...row,cells,h};}
  /* 這頁最多能放這一列的多少：一行一行加，加到放不下、或註腳要接到下一頁為止 */async function cutRow(row,cw){const lv=new Set();(function lev(row,t0){for(const c of row.cells)if(c.vm!=='continue'||c.slc){let t=t0+c.cm.t+c.cm.b+c.bt;for(const p of c.blocks){t+=p.before;for(const l of p.lines){if(l.nt)lev(l.nt.row||l.nt.T.rows[l.nt.ri],t);lv.add(Math.round((t+=l.h)*100)/100);}t+=p.after;}}})(row,0);let best=null;for(const L of[...lv].sort((a,b)=>a-b)){if(y+L>bot()+.5)break;const s=splitRow(row,L);if(!s){if(L===Math.max(...lv))return null;continue;}const fq=await fnAt(rowLines(s[0]),cw);if(y+s[0].h+fq.h>bot()+.5)break;best=s;if(fq.L.length&&y+s[0].h+fq.full>bot()+.5)break;}return best;}
  function emitRow(pg,T,row,ri,x0,top,first,lastR,pageNo,nPages){const H=pg.h,M=pg.marks,B=T.B;
    for(const c of row.cells){const X=x0+T.tx+c.x;if(c.fill)M.push({k:'box',cx:X+c.w/2,cy:H-(top+row.h/2),w:c.w,h:row.h,a:0,color:c.fill});}
    for(const c of row.cells){if(c.vm==='continue'&&!c.slc)continue;const X=x0+T.tx+c.x,free=Math.max(0,(c.sh||row.h)-c.h);let ty=top+c.bt+c.cm.t+(c.va==='center'?free/2:c.va==='bottom'?free:0);for(let bi=0;bi<c.blocks.length;bi++){const pl=c.blocks[bi];ty+=pl.before;if(pl.shd)M.push({k:'box',cx:X+c.w/2,cy:H-(ty+pl.lines.reduce((a,o)=>a+o.h,0)/2),w:c.w,h:pl.lines.reduce((a,o)=>a+o.h,0),a:0,color:pl.shd});for(const o of pl.lines){emitLine(pg,o,X+c.cm.l,ty,pageNo,nPages);ty+=o.h;}ty+=pl.after;}}
    const line=(x1,y1,x2,y2,b)=>{if(!b)return;if(y1===y2)M.push({k:'box',cx:(x1+x2)/2,cy:H-y1-b.w/2,w:x2-x1+b.w,h:b.w,a:0,color:b.c});else M.push({k:'box',cx:x1,cy:H-(y1+y2)/2,w:b.w,h:y2-y1,a:0,color:b.c});};
    for(let ci=0;ci<row.cells.length;ci++){const c=row.cells[ci],X=x0+T.tx+c.x,cb=c.cb;const lastC=ci===row.cells.length-1;
      const tB=cb.top!==undefined?cb.top:(first?B.top:B.insideH),bB=cb.bottom!==undefined?cb.bottom:(lastR?B.bottom:B.insideH),lB=cb.left!==undefined?cb.left:(ci===0?B.left:B.insideV),rB=cb.right!==undefined?cb.right:(lastC?B.right:B.insideV);
      if(c.vm!=='continue'||first)line(X,top,X+c.w,top,tB);if(lastR||!(T.rows[ri+1]&&T.rows[ri+1].cells.find(k=>k.col===c.col&&k.vm==='continue')))line(X,top+row.h,X+c.w,top+row.h,bB);line(X,top,X,top+row.h,lB);line(X+c.w,top,X+c.w,top+row.h,rB);}}
  /* ---- 主排版：一段一段往下放，放不下就換頁 ---- */
  const blocksAll=[];/* 內容控制項（Word 的目錄、封面就包在裡面）拆開來排 */const flatB=e=>{for(const c of e.children){if(c.localName==='sdt'||c.localName==='customXml')flatB(c.localName==='sdt'?dxKid(c,'sdtContent')||c:c);else blocksAll.push(c);}};flatB(body);const heads=[];let si=0;const secs=[];{let cur=[];for(const b of blocksAll){if(b.localName==='sectPr')continue;cur.push(b);const sp=b.localName==='p'&&dxKid(dxKid(b,'pPr'),'sectPr');if(sp){secs.push({blocks:cur,sp});cur=[];}}secs.push({blocks:cur,sp:dxKid(body,'sectPr')});}
  const ctx={};const posts=[];let prevAfter=0,prevSid=null;/* 「與下段同頁」要先排下一段；排過的留著，編號才不會算兩次 */const plC=new Map(),plOf=async(b,cw)=>{let v=plC.get(b);if(!v||v.width!==cw){v=await paraLines(b,cw,'word/document.xml',docRels,ctx);plC.set(b,v);}return v;};
  const pnOf=pg=>dxNum(pg.no||pages.indexOf(pg)+1,pg.sec.pnf);const tbC=new Map(),colEnd=()=>{if(!S.cols)return;const b=Math.max(page.cb||0,y);if(S.cols.sep)for(let i=1;i<S.cols.length;i++){if(i>col&&!page.cb)break;page.marks.push({k:'box',cx:S.ml+S.cols[i].x-S.cols[i-1].gap/2,cy:page.h-(ctop+b)/2,w:.5,h:b-ctop,a:0,color:'#000000'});}y=b;page.cb=0;};
  /* 後面接著連續的下一節：各欄要排得一樣高 */async function balance(bl){const H=[],X=[],w=cwOf();let pa=0;for(const b of bl){if(b.localName==='p'){if(b===bl[bl.length-1]&&bl.length>1&&dxKid(dxKid(b,'pPr'),'sectPr')&&!dxKid(b,'r')&&!dxDesc(b,'t').length)continue;const p=await plOf(b,w),p0=pa;pa=p.after;const nl=p.lines.length;p.lines.forEach((l,i)=>{H.push(l.h+(i?0:Math.max(0,p.before-p0))+(i===nl-1?p.after:0));X.push({a:i===nl-1?p.after:0,k:!!(p.wc&&nl>1&&(i===0||i===nl-2||nl===3&&i===1))});});}else if(b.localName==='tbl'){const T=await tableRows(b,w,'word/document.xml',docRels,ctx);tbC.set(b,T);T.rows.forEach(r=>{H.push(r.h);X.push({a:0,k:false});});}}
    bal={H,X,i:0};even();}
  for(const sec of secs){const nS=secOf(sec.sp);/* 這一節沒寫頁首頁尾＝沿用上一節的 */if(S)for(const k of['hd','ft'])for(const t of['default','first','even'])if(!nS[k][t]&&S[k][t])nS[k][t]=S[k][t];const nc=nS.cols?nS.cols.length:1,oc=S&&S.cols?S.cols.length:1;if(S&&S.cols)colEnd();colLim=0;bal=null;if(!S||nS.ty!=='continuous'||!page||(cmp<15&&page.fns&&nc!==oc)){S=nS;newPage();S.first=pages.length-1;}else{S=nS;S.first=-1;ctop=y;col=0;}
    if(S.cols&&secs[secs.indexOf(sec)+1]&&secOf(secs[secs.indexOf(sec)+1].sp).ty==='continuous')await balance(sec.blocks);
    for(let bi=0;bi<sec.blocks.length;bi++){const b=sec.blocks[bi],cw=cwOf();if(bi&&bi===sec.blocks.length-1&&b.localName==='p'&&dxKid(dxKid(b,'pPr'),'sectPr')&&!dxKid(b,'r')&&!dxDesc(b,'t').length)continue;/* 只放分節符號的空段不佔位置 */
      /* 首字放大（v500）：那個字自己一段，畫在左上角，後面的字繞開 */
      if(b.localName==='p'){const fr=dxKid(dxKid(b,'pPr'),'framePr'),dc=fr&&dxA(fr,'dropCap');if(dc&&dc!=='none'&&dxDesc(b,'t').length){const q=await paraLines(b,cw,'word/document.xml',docRels,ctx),H=q.lines.reduce((a,l)=>a+l.h,0),w=q.lines.reduce((a,l)=>{const u=l.ln.u[l.last];return Math.max(a,u?l.ln.x0+u.x+(u.wn??u.w):0);},0),nb=sec.blocks[bi+1],np=nb&&nb.localName==='p'?await plOf(nb,cw):null,g=np&&y>ctop+.01?Math.max(0,np.before-prevAfter):0,sp=(+dxA(fr,'hSpace')||0)/20;if(q.lines.length&&H<S.H-S.mt-S.mb){if(y+g+H>bot()+.5&&y>ctop+.5)nextCol();const Y=y>ctop+.01?y+g:y,x=cx()-(dc==='margin'?w+sp:0);let t=Y;for(const l of q.lines){const pg=page,yy=t;posts.push(()=>emitLine(pg,{...l,shift:0,tc:0},x,yy,pnOf(pg),pages.length));t+=l.h;}if(dc!=='margin')addEx({...exOf({t:'sq',side:'bothSides',l:0,r:sp,a:0,b:0},x,Y,w,H-2),fly:1});continue;}}}
      if(b.localName==='p'){const pl=await plOf(b,cw);plC.delete(b);let kn=0;if(pl.kn){const n=sec.blocks[bi+1];if(n&&n.localName==='p'){const q=await plOf(n,cw);if(!q.pbb&&q.lines.length)kn=Math.max(pl.after,q.before)+q.lines[0].h+(q.wc&&q.lines.length>1?q.lines[1].h:0);}else if(n&&n.localName==='tbl')kn=pl.after+20;}if(pl.pbb&&(y>S.mt+1||col))newPage();
        let gap=y>ctop+.01?Math.max(0,pl.before-prevAfter):pl.before;/* 上下兩段的空白取大的，不是相加（量真的 Word） */if(pl.cs&&pl.sid===prevSid){gap=0;y-=Math.min(prevAfter,y-ctop);}if(y<=ctop+.01)gap=page===pages[0]||pages.length?Math.min(gap,pl.before):gap;y+=Math.max(0,gap-(pl.cs&&pl.sid===prevSid?0:0));
        
        const hdN=/^(H[1-3]|[1-3]|Heading ?[1-3])$/i.test(pl.sid||'')||/^(heading|標題) [1-3]$/i.test((ST.get(pl.sid)||{}).name||'');let LN=pl.lines,nL=LN.length,rp=null,rc=0;const BR=[];for(let li=0;li<nL;li++){let o=LN[li];let need=o.rh||o.h;const all=LN.reduce((a,q)=>a+q.h,0);if(li===0&&(pl.kl||kn&&nL<4)&&all+kn<(S.H-S.mt-S.mb)*.6)need=all+kn;else if(pl.wc){if(nL>1&&li===0)need+=LN[1].h+(nL===3?LN[2].h:0);else if(nL>2&&li===nL-2)need+=LN[nL-1].h;}if(kn&&li===nL-1&&li)need+=kn;let fq=await fnAt([o],cw);/* 有註腳的頁：段落最後一行要連段後的空白一起放得下（量真的 Word） */const na=()=>li===nL-1&&(nzH()||fq.h)?Math.min(pl.after,40):0;/* 頁尾：行距多出來的空白可以超出版面（跟真的 Word 一樣） */if(y+need-(nzH()||fq.h?.4:need===(o.rh||o.h)?o.sl||0:0)+fq.h+na()>bot()+.1&&(y>ctop+.5||fullN())){do{nextCol();if(fq.L.length)fq=await fnAt([o],cw);}while(fullN()&&y+(o.rh||o.h)+fq.h>bot()+.5);}if(li===0&&pl.anchors.length){const low=a=>a.anchor.wr&&a.h<S.H-S.mt-S.mb&&(a.anchor.vf==='paragraph'||a.anchor.vf==='line'||!a.anchor.vf)?anchorPos(S,a,y,[cx(),cw])[1]+a.h-(S.H-S.mb):0;if(cmp>=15&&y>ctop+.5&&pl.anchors.some(a=>low(a)>.5)){nextCol();if(fq.L.length)fq=await fnAt([o],cw);}for(const a of pl.anchors){const cb=[cx(),cw],e=low(a);let py=e>0?y-e:y;/* 不准重疊的圖碰到別的圖：往右挪，右邊放不下就往下 */if(a.anchor.no&&a.anchor.wr)for(let g=0;g<20;g++){const[ax,ay]=anchorPos(S,a,py,cb),q=(page.ex||[]).find(q=>q.fly&&ax<q.rx1-.1&&ax+a.w>q.rx0+.1&&ay<q.ry1-.1&&ay+a.h>q.ry0+.1);if(!q)break;const nx=q.rx1;if(nx+a.w<=cb[0]+cb[1]+.5)a.anchor.mx=(a.anchor.mx||0)+nx-ax;else{a.anchor.mx=0;a.anchor.my=(a.anchor.my||0)+q.ry1-ay;}}await placeAnchor(page,a,py,'word/document.xml',docRels,ctx,cb);if(a.anchor.wr){const[ax,ay]=anchorPos(S,a,py,cb);addEx({...exOf(a.anchor.wr,ax,ay,a.w,a.h),fly:1});}}}
          /* 這一頁有圖要繞：從這一行開始照圖的位置重新換行（換頁以後再排一次） */if(page!==rp||col!==rc){rp=page;rc=col;const X=(page.ex||[]).filter(e=>e.y1>y&&e.x1>cx()&&e.x0<cx()+cw);if(X.length||BR.length){BR.push({li,X,y,x:cx()});LN=pl.flow((i,yo,h)=>{let k=BR.length-1;while(k&&BR[k].li>i)k--;const q=BR[k];if(q.li>i)return{dy:0,segs:null};if(q.li===i)q.yo=yo;return roomAt(q.X,q.y+yo-q.yo,h,q.x,cw);});nL=LN.length;o=LN[li];if(!o)break;if(fq.L.length&&!fq.L[0].done)fq=await fnAt([o],cw);}}
          fnPut(fq,need);if(bal)bal.i++;
          if(li===0&&hdN)heads.push(pages.length);const eL=pl.bL?pl.bL.sp:0,eR=pl.bR?pl.bR.sp:0;if(li===0&&pl.bt){const pg=page;pg.marks.push({k:'box',cx:cx()+pl.L-eL+(cw-pl.L-pl.R+eL+eR)/2,cy:pg.h-(y-pl.bt.sp),w:cw-pl.L-pl.R+eL+eR,h:pl.bt.w,a:0,color:pl.bt.c});}const pg=page,yy=y,x0=cx();for(const[q,sx]of[[pl.bL,-1],[pl.bR,1]])if(q)pg.marks.push({k:'box',cx:sx<0?cx()+pl.L-q.sp:cx()+cw-pl.R+q.sp,cy:pg.h-(yy+o.h/2),w:q.w,h:o.h+.2,a:0,color:q.c});if(pl.shd)pg.marks.push({k:'box',cx:cx()+pl.L-eL+(cw-pl.L-pl.R+eL+eR)/2,cy:pg.h-(yy+o.h/2),w:cw-pl.L-pl.R+eL+eR,h:o.h,a:0,color:pl.shd});posts.push(()=>emitLine(pg,o,x0,yy,pnOf(pg),pages.length));
          for(const u of o.ln.u)if(u.tbx)await placeAnchor(pg,{...u,anchor:{hf:'column',vf:'paragraph',x:u.x+o.ln.x0,y:o.base-u.h,behind:false}},yy,'word/document.xml',docRels,ctx,[cx(),cw]);
          (page.ln=page.ln||[]).push([y,y+o.h,cx(),cx()+cw]);y+=o.h;if(li===nL-1&&pl.bb){const pg=page;pg.marks.push({k:'box',cx:cx()+pl.L-eL+(cw-pl.L-pl.R+eL+eR)/2,cy:pg.h-(y+pl.bb.sp+pl.bb.w/2),w:cw-pl.L-pl.R+eL+eR,h:pl.bb.w,a:0,color:pl.bb.c});y+=pl.bb.sp+pl.bb.w;}if(o.ln.pbAfter===2)nextCol();else if(o.ln.pbAfter===2)nextCol();else if(o.ln.pbAfter)newPage();}
        y+=pl.after;prevAfter=pl.after;prevSid=pl.sid;}
      else if(b.localName==='tbl'){const T=tbC.get(b)||await tableRows(b,cw,'word/document.xml',docRels,ctx);const fp=dxKid(dxKid(b,'tblPr'),'tblpPr'),tH=T.rows.reduce((a,r)=>a+r.h,0);if(fp&&tH<S.H-S.mt-S.mb){const n=k=>(+dxA(fp,k)||0)/20,va=dxA(fp,'vertAnchor')||'page',ha=dxA(fp,'horzAnchor')||'column',it={w:T.tw,h:tH,anchor:{hf:ha==='text'?'column':ha,vf:va==='text'?'paragraph':va,x:dxA(fp,'tblpXSpec')?null:n('tblpX')-(cmp<15&&ha!=='page'?T.cl:0),y:dxA(fp,'tblpYSpec')&&va!=='text'?null:n('tblpY'),ha:dxA(fp,'tblpXSpec'),va:dxA(fp,'tblpYSpec')}};if(it.anchor.vf==='paragraph'&&y+it.anchor.y+tH>S.H-S.mb+.5&&y>ctop+.5)nextCol();const[ax,ay]=anchorPos(S,it,y,[cx(),cw]),wr={t:'sq',side:'bothSides',l:n('leftFromText'),r:n('rightFromText'),a:n('topFromText'),b:n('bottomFromText')};let ty=ay;for(let ri=0;ri<T.rows.length;ri++){const pg=page,yy=ty,r=T.rows[ri],T0={...T,tx:0};await cellPics(pg,T0,r,ax,yy);posts.push(()=>emitRow(pg,T0,r,ri,ax,yy,ri===0,ri===T.rows.length-1,pnOf(pg),pages.length));ty+=r.h;const fq=await fnAt(r.cells.flatMap(c=>c.blocks.flatMap(q=>q.lines)),cw);fnPut(fq);if(bal)bal.i++;}addEx({...exOf(wr,ax,ay,T.tw,tH),fly:1});prevSid=null;continue;}
        /* 一般表格旁邊有圖：放得下就並排，放不下就往下 */{const tx=cx()+T.tx,h0=T.rows[0]?T.rows[0].h:0;for(let g=0;g<30;g++){const q=(page.ex||[]).find(e=>e.y1>y+.1&&e.y0<y+Math.min(tH,h0)&&e.x1>tx+.1&&e.x0<tx+T.tw-.1);if(!q||q.y1>S.H-S.mb)break;y=q.y1;}}
        const hdrs=T.rows.filter((r,i)=>r.hdr&&T.rows.slice(0,i).every(q=>q.hdr));
        let rest=null,first=true,tp=ctop;const brk=ri=>{const hh=ri>=hdrs.length?hdrs.reduce((a,h)=>a+h.h,0):0;do nextCol();while(fullN()&&bot()-y<hh+20);first=true;if(hh){for(let hi=0;hi<hdrs.length;hi++){const pg=page,yy=y,x0=cx(),hr=hdrs[hi];posts.push(()=>emitRow(pg,T,hr,hi,x0,yy,hi===0,false,pnOf(pg),pages.length));y+=hr.h;}first=false;}tp=y;};
        const pend=new Map();for(let ri=0;ri<T.rows.length;){let row=rest||sliceMerged(T,ri,pend),nx=null,fq=await fnAt(rowLines(row),cw);const sp=canSplit(row,y<=tp+.5);
          if(y+row.h+(sp?fq.full:fq.h)>bot()+.5){const s=sp&&!(row.min&&y>tp+.5&&bot()-y<row.min)&&await cutRow(row,cw);if(s){[row,nx]=s;fq=await fnAt(rowLines(row),cw);}else if(y+row.h+fq.h>bot()+.5&&(y>tp+.5||fullN())){rest=row;brk(ri);continue;}}
          fnPut(fq,row.h);const pg=page,yy=y,x0=cx(),f=first,lr=ri===T.rows.length-1,R0=row,ri0=ri;(page.ln=page.ln||[]).push([y,y+row.h,cx(),cx()+cw]);await cellPics(pg,T,row,x0,yy);posts.push(()=>emitRow(pg,T,R0,ri0,x0,yy,f,lr,pnOf(pg),pages.length));y+=row.h;first=false;rest=nx;if(nx)brk(ri);else{ri++;if(bal)bal.i++;}}
        y+=T.bb;        prevSid=null;prevAfter=0;}}}
  while(carry.length)nextCol();if(S&&S.cols)colEnd();colLim=0;
  {/* 文件結尾的註 */const L=[...FN.e.m.values()].filter(o=>o.no!=null),cw=S.W-S.ml-S.mr;if(L.length){y+=6;if(y+30>bot())newPage();const pg=page,yy=y;pg.marks.push({k:'box',cx:S.ml+72,cy:pg.h-(yy+2),w:144,h:.6,a:0,color:'#000000'});y+=8.7;for(const o of L){await fnLay(o,cw);o.pl.forEach((pl,i)=>{if(i)y+=pl.before;for(const l of pl.lines){if(y+l.h>bot()+.5&&y>S.mt+.5)newPage();const pg=page,yy=y;posts.push(()=>emitLine(pg,l,S.ml,yy,pnOf(pg),pages.length));y+=l.h;}y+=pl.after;});}}}
  for(const pg of pages)if(pg.nz)for(const z of pg.nz.z)if(z&&z.it.length){const s=pg.sec;let yy=s.H-s.mb-z.h+sepH;pg.marks.push({k:'box',cx:z.x+72,cy:pg.h-(yy-sepH*.44),w:144,h:.6,a:0,color:'#000000'});z.it.forEach((i,k)=>{if(k)yy+=i.b;const t=yy,l=i.l;posts.push(()=>emitLine(pg,l,z.x,t,pnOf(pg),pages.length));yy+=l.h+i.a;});}
  /* 頁首頁尾（每頁重排，因為有頁碼） */
  {let n=0;pages.forEach((p,i)=>{const c=p.sec;n=i===c.first&&c.pn0!=null?c.pn0:n+1;p.no=n;});}const eo=dts&&dxDesc(dts,'evenAndOddHeaders')[0],evenOn=!!eo&&dxOn(eo);
  const hfCache=new Map();const hfDoc=async rid=>{if(!rid)return null;if(hfCache.has(rid))return hfCache.get(rid);const r=docRels.get(rid),x=r&&r.path?dxXml(await z.text(r.path)):null;const v=x?{x,part:r.path,rels:await rels(r.path)}:null;hfCache.set(rid,v);return v;};
  for(let i=0;i<pages.length;i++){const pg=pages[i],s=pg.sec,firstOfSec=i===s.first,cw=s.W-s.ml-s.mr;S=s;
    for(const kind of['hd','ft']){const ref=s[kind],rid=s.titlePg&&firstOfSec?ref.first:evenOn&&pg.no%2===0?ref.even:ref.default;if(s.titlePg&&firstOfSec&&!ref.first)continue;const H=await hfDoc(rid);if(!H)continue;
      const all=[];for(const b of dxKids(H.x.documentElement)){if(b.localName==='p'){const pl=await paraLines(b,cw,H.part,H.rels,{}),fr=dxKid(dxKid(b,'pPr'),'framePr'),lp=all[all.length-1];if(!fr&&lp&&lp.pl&&!lp.fr)pl.before=Math.max(0,pl.before-lp.pl.after);all.push(fr?{fr:dxA(fr,'xAlign')||'left',pl}:{pl});}else if(b.localName==='tbl'){all.push({T:await tableRows(b,cw,H.part,H.rels,{})});}}
      const tH=all.reduce((a,q)=>a+(q.fr?0:q.pl?q.pl.before+q.pl.lines.reduce((x,o)=>x+o.h,0)+q.pl.after:q.T.rows.reduce((x,r)=>x+r.h,0)),0);let yy=kind==='hd'?s.mh:s.H-s.mf-tH;
      for(const q of all){if(q.fr){let t=yy;for(const o of q.pl.lines){const l=o.ln.u[o.last],w=l?l.x+(l.wn??l.w):0;emitLine(pg,{...o,shift:0,tc:0},s.ml+(/center/.test(q.fr)?(cw-w)/2:/right|outside/.test(q.fr)?cw-w:0),t,pnOf(pg),pages.length);t+=o.h;}}else if(q.pl){yy+=q.pl.before;for(const a of q.pl.anchors)await placeAnchor(pg,a,yy,H.part,H.rels,{});for(const o of q.pl.lines){emitLine(pg,o,s.ml,yy,pnOf(pg),pages.length);yy+=o.h;}yy+=q.pl.after;}
        else{q.T.rows.forEach((r,ri)=>{emitRow(pg,q.T,r,ri,s.ml,yy,ri===0,ri===q.T.rows.length-1,pnOf(pg),pages.length);yy+=r.h;});}}}}
  /* 有圖伸到比自己早的段落旁邊：知道位置以後重排（最多 3 次，位置沒變就停） */if(late.length&&(!pre||pre.n<3)&&!(pre&&late.length===pre.ex.length&&late.every(e=>pre.ex.some(q=>q.id===e.id&&q.pg===e.pg&&Math.abs(q.y0-e.y0)<1&&Math.abs(q.x0-e.x0)<1))))return docxPages(file,assetsOut,{n:pre?pre.n+1:1,ex:late});
  posts.forEach(f=>f());/* 在文字前面的圖最後畫，照 Word 記的前後順序疊 */for(const pg of pages)if(pg.fr){pg.fr.sort((a,b)=>a[0]-b[0]).forEach(f=>pg.marks.push(...f[1]));delete pg.fr;}
  for(const pg of pages){const q=pg.sec&&pg.sec.pbd;if(!q)continue;const[t,l,b,r]=q,s=pg.sec,o=s.pbo,yt=t?(o?t.sp:s.mt-t.sp):0,yb=b?(o?pg.h-b.sp:pg.h-s.mb+b.sp):pg.h,xl=l?(o?l.sp:s.ml-l.sp):0,xr=r?(o?pg.w-r.sp:pg.w-s.mr+r.sp):pg.w,L=(e,cx,cy,w,h)=>e&&pg.marks.push({k:'box',cx,cy:pg.h-cy,w,h,a:0,color:e.c});L(t,(xl+xr)/2,yt,xr-xl+t?.w,t?.w);L(b,(xl+xr)/2,yb,xr-xl+b?.w,b?.w);L(l,xl,(yt+yb)/2,l?.w,yb-yt);L(r,xr,(yt+yb)/2,r?.w,yb-yt);}
  return{pages:pages.map(p=>({w:p.w,h:p.h,marks:p.marks})),notes:[...notes],heads};}
reg('office.open','開 Word（.docx）、Excel（.xlsx）、PowerPoint（.pptx）轉成 PDF 頁面（字之後還能在編輯畫面改）','url（docx 網址）或 file（File 物件）',async a=>{let f=a.file;if(!f){if(!a.url)throw new Error('要給 url 或 file');const r=await fetch(a.url);if(!r.ok)throw new Error('下載不到這個檔');f=new File([await r.blob()],decodeURIComponent(String(a.url).split('/').pop().split('?')[0])||'word.docx');}await addFiles([f]);});

/* ---------- v49：Excel 檔（.xlsx）轉 PDF ----------
   每個工作表照「列印」的樣子排：有資料的範圍、欄寬列高、合併儲存格、粗體顏色、底色、框線、對齊、自動換行、數字格式（千分位、小數、百分比、日期、貨幣符號）。
   不印格線（Excel 預設也不印）。太寬時整張縮小到一頁寬（最小 40%），超過才分成多頁往下排。 */
function dxTextMarks(marks,str,x,base,H,size,st){/* 中英文分段放字（英文用英文字型、中文用中文字型），回傳總寬 */
  const segs=[];let cur=null;for(const ch of str){const lat=!DX_CJK.test(ch);if(!cur||cur.latin!==lat){cur={s:'',latin:lat};segs.push(cur);}cur.s+=ch;}
  let X=x;for(const g of segs){const w=layoutText(g.s,[],size,{serif:st.serif,bold:st.b,italic:st.i,latin:g.latin}).width;if(marks)marks.push({k:'text',x:X,y:H-base,size,color:st.color||'#000000',text:g.s,font:st.serif?'serif':'sans',bold:!!st.b,italic:!!st.i,latin:g.latin,tc:0,a:0});X+=w;}
  return X-x;}
const dxStrW=(str,size,st)=>dxTextMarks(null,str,0,0,0,size,st);
async function xlDrawings(z,sheetPath,x,notes,assetsOut,T){/* 回傳 [{r0,c0,ro0,co0,r1,c1,ro1,co1,ext?,chart?|asset?}]，偏移量換成點（pt） */const out=[];const dr=dxDesc(x,'drawing')[0];if(!dr)return out;
  const relsOf=async part=>{const i=part.lastIndexOf('/'),dir=part.slice(0,i+1),rx=dxXml(await z.text(dir+'_rels/'+part.slice(i+1)+'.rels')),m=new Map();if(!rx)return m;for(const r of dxDesc(rx,'Relationship')){if(r.getAttribute('TargetMode')==='External')continue;let t=r.getAttribute('Target')||'';const parts=(t.startsWith('/')?t.slice(1):dir+t).split('/'),o=[];for(const q of parts){if(q==='..')o.pop();else if(q&&q!=='.')o.push(q);}m.set(r.getAttribute('Id'),o.join('/'));}return m;};
  const rid=e=>e&&[...e.attributes].find(a=>a.localName==='id'||a.localName==='embed')?.value;const sr=await relsOf(sheetPath),dp=sr.get(rid(dr));const dx=dp&&dxXml(await z.text(dp));if(!dx)return out;const drs=await relsOf(dp);
  const E=v=>(+v||0)/12700,pos=e=>e?{c:+((dxKid(e,'col')||{}).textContent||0),co:E((dxKid(e,'colOff')||{}).textContent),r:+((dxKid(e,'row')||{}).textContent||0),ro:E((dxKid(e,'rowOff')||{}).textContent)}:null;
  const pal=['accent1','accent2','accent3','accent4','accent5','accent6'].map(k=>T[k]).filter(Boolean),col=el=>ooColor(el,T);
  for(const an of [...dx.documentElement.children]){if(!/Anchor$/.test(an.localName))continue;const f=pos(dxKid(an,'from'));if(!f)continue;const t=pos(dxKid(an,'to')),ex=dxKid(an,'ext');const a={r0:f.r,c0:f.c,ro0:f.ro,co0:f.co,r1:t?t.r:f.r,c1:t?t.c:f.c,ro1:t?t.ro:0,co1:t?t.co:0,ext:!t&&ex?{w:E(ex.getAttribute('cx')),h:E(ex.getAttribute('cy'))}:null};
    const ch=dxDesc(an,'chart')[0],bl=dxDesc(an,'blip')[0];
    if(ch){const cp=drs.get(rid(ch)),cx=cp&&dxXml(await z.text(cp));if(cx){a.chart=cx;a.pal=pal;a.col=col;notes.add('圖表轉成圖片（看起來接近原本，字不能搜尋）');out.push(a);}}
    else if(bl){const ip=drs.get(rid(bl));if(!ip)continue;const ext=(ip.split('.').pop()||'').toLowerCase(),mime={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',bmp:'image/bmp',webp:'image/webp'}[ext];if(!mime){notes.add(`有 ${ext.toUpperCase()} 格式的圖沒辦法轉`);continue;}
      const b=await z.bytes(ip);if(!b)continue;try{const bm=await createImageBitmap(new Blob([b],{type:mime}));{const sr=dxDesc(an,'srcRect')[0],xf=dxDesc(an,'xfrm')[0],v=k=>sr?+(sr.getAttribute(k)||0)/1e5:0,u={crop:[v('l'),v('t'),v('r'),v('b')],rot:xf?+(xf.getAttribute('rot')||0)/60000:0,fh:xf&&xf.getAttribute('flipH')==='1',fv:xf&&xf.getAttribute('flipV')==='1'};if(window.rabySheetX&&(u.crop.some(Boolean)||u.rot||u.fh||u.fv)){a.paint=(X,x0,y0,w,h)=>rabySheetX.paintPic(X,bm,u,x0,y0,w,h);out.push(a);continue;}}const k=Math.min(1,2000/Math.max(bm.width,bm.height)),c=mkCanvas(Math.max(1,Math.round(bm.width*k)),Math.max(1,Math.round(bm.height*k)));c.getContext('2d').drawImage(bm,0,0,c.width,c.height);a.asset='xlsx:'+ip+':'+(assetsOut.size+1);assetsOut.set(a.asset,{url:c.toDataURL(mime==='image/jpeg'?'image/jpeg':'image/png',.9),w:c.width,h:c.height,kind:'img'});out.push(a);}catch(e){notes.add('有圖片讀不出來');}}
    else if(dxDesc(an,'slicer').length)notes.add('篩選器的按鈕不會印進 PDF（篩選的結果會）');
    else{const se=dxKid(an,'sp')||dxKid(an,'cxnSp'),u=se&&window.rabySheetX&&rabySheetX.shape({theme:['lt1','dk1','lt2','dk2','accent1','accent2','accent3','accent4','accent5','accent6'].map(k=>(T[k]||'#000000').slice(1))},se);if(u){a.paint=(X,x0,y0,w,h,z)=>rabySheetX.paintSp(X,u,x0,y0,w,h,z);out.push(a);}else if(dxDesc(an,'sp').length)notes.add('工作表上有些形狀沒有轉進來');}}
  return out;}
async function xlsxPages(file,assetsOut){assetsOut=assetsOut||new Map();const z=await unzipFiles(await file.arrayBuffer()),notes=new Set();
  const wb=dxXml(await z.text('xl/workbook.xml'));if(!wb)throw new Error('找不到 Excel 內容（可能不是 .xlsx）');
  const wrel=dxXml(await z.text('xl/_rels/workbook.xml.rels')),RM=new Map();if(wrel)for(const r of dxDesc(wrel,'Relationship')){let t=r.getAttribute('Target')||'';t=t.startsWith('/')?t.slice(1):'xl/'+t;RM.set(r.getAttribute('Id'),t.replace(/\/\.\//g,'/'));}
  const date1904=!!dxDesc(wb,'workbookPr').find(e=>/1|true/.test(e.getAttribute('date1904')||''));
  /* 共用字串 */
  const ssx=dxXml(await z.text('xl/sharedStrings.xml')),SS=ssx?dxKids(ssx.documentElement,'si').map(si=>dxDesc(si,'t').filter(t=>t.parentNode.localName!=='rPh').map(t=>t.textContent).join('')):[];
  /* 樣式 */
  const sx=dxXml(await z.text('xl/styles.xml'));const thm=['#ffffff','#000000','#e7e6e6','#44546a','#4472c4','#ed7d31','#a5a5a5','#ffc000','#5b9bd5','#70ad47'];
  const colOf=e=>{if(!e)return null;const rgb=e.getAttribute('rgb');if(rgb)return'#'+rgb.slice(-6).toLowerCase();const th=e.getAttribute('theme');if(th!=null){let c=thm[+th]||null;const t=+(e.getAttribute('tint')||0);if(c&&t){const v=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)).map(x=>t<0?x*(1+t):x+(255-x)*t);c='#'+v.map(x=>Math.round(x).toString(16).padStart(2,'0')).join('');}return c;}const ix=e.getAttribute('indexed');if(ix!=null){const IX={8:'#000000',9:'#ffffff',10:'#ff0000',11:'#00ff00',12:'#0000ff',13:'#ffff00',14:'#ff00ff',15:'#00ffff',22:'#c0c0c0',23:'#808080'};return IX[+ix]||null;}return null;};
  const NF=new Map();for(const n of dxDesc(sx,'numFmt'))NF.set(+n.getAttribute('numFmtId'),n.getAttribute('formatCode'));
  const FONTS=dxKids(dxKid(sx&&sx.documentElement,'fonts'),'font').map(f=>{const g=n=>dxKid(f,n);const nm=(g('name')||{getAttribute:()=>''}).getAttribute('val')||'';return{b:!!g('b')&&g('b').getAttribute('val')!=='0',i:!!g('i')&&g('i').getAttribute('val')!=='0',u:!!g('u'),sz:+((g('sz')||{getAttribute:()=>11}).getAttribute('val')||11),color:colOf(g('color'))||'#000000',serif:dxSerif(nm)};});
  const FILLS=dxKids(dxKid(sx&&sx.documentElement,'fills'),'fill').map(f=>{const p=dxKid(f,'patternFill');if(!p||!p.getAttribute('patternType')||p.getAttribute('patternType')==='none')return null;return colOf(dxKid(p,'fgColor'))||colOf(dxKid(p,'bgColor'));});
  const BW={thin:.5,hair:.25,medium:1,thick:1.6,double:1.2,dotted:.5,dashed:.5,mediumDashed:1,dashDot:.5};
  const BORD=dxKids(dxKid(sx&&sx.documentElement,'borders'),'border').map(b=>{const o={};for(const s of['left','right','top','bottom']){const e=dxKid(b,s),st=e&&e.getAttribute('style');if(st&&st!=='none')o[s]={w:BW[st]||.5,c:colOf(dxKid(e,'color'))||'#000000'};}return o;});
  const XF=dxKids(dxKid(sx&&sx.documentElement,'cellXfs'),'xf').map(x=>{const al=dxKid(x,'alignment');return{nf:+(x.getAttribute('numFmtId')||0),font:FONTS[+(x.getAttribute('fontId')||0)]||FONTS[0]||{sz:11,color:'#000000'},fill:FILLS[+(x.getAttribute('fillId')||0)]||null,bd:BORD[+(x.getAttribute('borderId')||0)]||{},ha:al&&al.getAttribute('horizontal'),va:al&&al.getAttribute('vertical'),wrap:!!al&&al.getAttribute('wrapText')==='1',ind:+(al&&al.getAttribute('indent')||0)};});
  const BUILTIN={1:'0',2:'0.00',3:'#,##0',4:'#,##0.00',9:'0%',10:'0.00%',11:'0.00E+00',14:'yyyy/m/d',15:'d-mmm-yy',16:'d-mmm',17:'mmm-yy',18:'h:mm AM/PM',19:'h:mm:ss AM/PM',20:'h:mm',21:'h:mm:ss',22:'yyyy/m/d h:mm',37:'#,##0 ;(#,##0)',38:'#,##0 ;[Red](#,##0)',39:'#,##0.00;(#,##0.00)',40:'#,##0.00;[Red](#,##0.00)',49:'@'};
  function fmt(v,id){let code=NF.get(id)||BUILTIN[id];if(window.rabyXlsx&&typeof v==='number'){const F=rabyXlsx.fmt(v,NF.get(id)||rabyXlsx.BUILTIN[id]||'General',date1904);return{s:F.s,color:F.c||null};}if(typeof v!=='number')return{s:String(v)};if(!code||/^general$/i.test(code)){if(Number.isInteger(v))return{s:String(v)};let s=String(+v.toPrecision(11));if(s.length>11)s=v.toExponential(5);return{s};}
    const secs=code.split(';');let sec=secs[0];if(v<0&&secs[1]!=null){sec=secs[1];v=-v;}else if(v===0&&secs[2]!=null)sec=secs[2];
    const red=/\[red\]/i.test(sec),loc=(/\[\$[^\]-]*-([0-9a-f]+)\]/i.exec(sec)||[])[1],zh=!loc||/^(404|804|c04|1004|1404)$/i.test(loc.replace(/^0+/,''));sec=sec.replace(/\[(?:\$([^\]-]*)(?:-[^\]]*)?|[^\]]*)\]/g,(m,cur)=>cur!=null?cur:'').replace(/_./g,' ').replace(/\*./g,'').replace(/\\(.)/g,'$1');
    const lits=[];sec=sec.replace(/"([^"]*)"/g,(m,t)=>{lits.push(t);return'\u0001'+String.fromCharCode(65+lits.length-1)+'\u0002';});
    if(/[ymdhs]/i.test(sec.replace(/\u0001[A-Z]\u0002/g,''))&&!/[#0]/.test(sec.replace(/\u0001[A-Z]\u0002/g,''))){/* 日期 */const ms=Math.round(((date1904?v+1462:v)-25569)*86400000),d=new Date(ms),z=(n,k)=>String(n).padStart(k,'0'),Y=d.getUTCFullYear(),M=d.getUTCMonth()+1,D=d.getUTCDate(),h=d.getUTCHours(),mi=d.getUTCMinutes(),ss=d.getUTCSeconds(),ap=/am\/pm|a\/p|上午\/下午/i.test(sec),MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],MONF=['January','February','March','April','May','June','July','August','September','October','November','December'],DAYF=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
      let out=sec.replace(/am\/pm|上午\/下午/ig,'\u0003').replace(/a\/p/ig,'\u0004').replace(/yyyy|yy|mmmm|mmm|mm|m|dddd|ddd|dd|d|hh|h|ss|s/gi,(t,off,all)=>{const l=t.toLowerCase();if(l==='yyyy')return Y;if(l==='yy')return z(Y%100,2);
        const nearH=/h[^ymd]*$/i.test(all.slice(0,off))||/^[^ymd]*s/i.test(all.slice(off+t.length));if(l==='mmmm')return zh&&!loc?MONF[M-1]:MONF[M-1];if(l==='mmm')return MON[M-1];if(l==='mm')return nearH?z(mi,2):z(M,2);if(l==='m')return nearH?String(mi):String(M);
        if(l==='dddd')return zh?'星期'+'日一二三四五六'[d.getUTCDay()]:DAYF[d.getUTCDay()];if(l==='ddd')return zh?'週'+'日一二三四五六'[d.getUTCDay()]:DAYF[d.getUTCDay()].slice(0,3);if(l==='dd')return z(D,2);if(l==='d')return String(D);const hh=ap?(h%12||12):h;if(l==='hh')return z(hh,2);if(l==='h')return String(hh);if(l==='ss')return z(ss,2);return String(ss);});
      out=out.replace(/\u0003/g,h<12?'AM':'PM').replace(/\u0004/g,h<12?'a':'p');return{s:out.replace(/\u0001([A-Z])\u0002/g,(m,i)=>lits[i.charCodeAt(0)-65]),color:red?'#ff0000':null};}
    const pct=(sec.match(/%/g)||[]).length;if(pct)v*=Math.pow(100,pct);const m=/([#0,]*)(?:\.([0#]+))?(E\+0+)?/.exec(sec.slice(sec.search(/[#0]/)>=0?sec.search(/[#0]/):0));
    let num='';if(sec.search(/[#0]/)<0){num='';}else{const dec=m&&m[2]?m[2].length:0,comma=m&&/,/.test(m[1]||''),minInt=(((m&&m[1])||'').match(/0/g)||[]).length;
      if(m&&m[3]){num=v.toExponential(dec).toUpperCase().replace(/E([+-])(\d)$/,'E$10$2');}else{let s=Math.abs(v).toFixed(dec);let[ip,fp]=s.split('.');if(ip==='0'&&minInt===0)ip='';ip=ip.padStart(minInt,'0');if(comma)ip=ip.replace(/\B(?=(\d{3})+(?!\d))/g,',');num=(v<0&&secs[1]==null?'-':'')+ip+(fp!=null?'.'+fp:'');}}
    const i0=sec.search(/[#0]/),i1=i0<0?-1:i0+(m?m[0].length:0);let out=i0<0?sec:sec.slice(0,i0)+num+sec.slice(i1);out=out.replace(/@/g,'').replace(/\u0001([A-Z])\u0002/g,(mm,i)=>lits[i.charCodeAt(0)-65]);return{s:out.trim()?out:num,color:red?'#ff0000':null};}
  const colN=s=>{let n=0;for(const ch of s)n=n*26+ch.charCodeAt(0)-64;return n-1;},ref=r=>{const m=/^([A-Z]+)(\d+)$/.exec(r||'');return m?[+m[2]-1,colN(m[1])]:null;};
  const sheetTheme=ooThemeColors(dxXml(await z.text('xl/theme/theme1.xml')));
  const VAL=new Map();/* 工作表名稱 → 格子值（給沒有存數值的圖表用） */for(const sh of dxDesc(wb,'sheet')){const pth=RM.get(sh.getAttribute('r:id')||sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id'));const sx2=pth&&dxXml(await z.text(pth));if(!sx2)continue;const m=new Map();
    for(const c of dxDesc(sx2,'c')){const rc=ref(c.getAttribute('r'));if(!rc)continue;const t=c.getAttribute('t'),vE=dxKid(c,'v');let v=null;if(t==='s'&&vE)v=SS[+vE.textContent]??'';else if(t==='inlineStr')v=dxDesc(c,'t').map(e=>e.textContent).join('');else if(vE)v=t==='str'?vE.textContent:+vE.textContent;if(v!=null)m.set(rc[0]*16384+rc[1],v);}VAL.set(sh.getAttribute('name'),m);}
  const refFn=f=>{const m=/^(?:'?(.+?)'?!)?\$?([A-Z]+)\$?(\d+)(?::\$?([A-Z]+)\$?(\d+))?$/.exec(String(f).trim());if(!m)return null;const sv=VAL.get(m[1]||'')||[...VAL.values()][0];if(!sv)return null;const a=ref(m[2]+m[3]),b=m[4]?ref(m[4]+m[5]):a;if(!a||!b)return null;const out=[];for(let r=a[0];r<=b[0];r++)for(let c=a[1];c<=b[1];c++){const v=sv.get(r*16384+c);out.push(v==null?null:String(v));}return out;};
  const pages=[];const sheets=dxDesc(wb,'sheet').filter(s=>!/hidden/.test(s.getAttribute('state')||''));
  for(const sh of sheets){const path=RM.get(sh.getAttribute('r:id')||sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id'));const x=path&&dxXml(await z.text(path));if(!x)continue;
    const fmtPr=dxDesc(x,'sheetFormatPr')[0],defH=+(fmtPr&&fmtPr.getAttribute('defaultRowHeight')||15),defWch=+(fmtPr&&(fmtPr.getAttribute('defaultColWidth')||((+fmtPr.getAttribute('baseColWidth')||8)+.71))||8.43);
    const cw=[];for(const c of dxDesc(x,'col')){const a=+c.getAttribute('min')-1,b=+c.getAttribute('max')-1,w=c.getAttribute('hidden')==='1'?0:+(c.getAttribute('width')||defWch);for(let i=a;i<=Math.min(b,300);i++)cw[i]=w;}
    const rows=new Map(),cells=new Map();let maxR=-1,maxC=-1;
    let lastR=-1;for(const r of dxDesc(x,'row')){const ri=r.getAttribute('r')?+r.getAttribute('r')-1:lastR+1;lastR=ri;let lastC=-1;rows.set(ri,{h:r.getAttribute('hidden')==='1'?0:+(r.getAttribute('ht')||defH),custom:r.getAttribute('customHeight')==='1'||r.getAttribute('hidden')==='1'});
      for(const c of dxKids(r,'c')){const rc=ref(c.getAttribute('r'))||[ri,lastC+1];lastC=rc[1];const t=c.getAttribute('t'),vE=dxKid(c,'v'),xf=XF[+(c.getAttribute('s')||0)]||XF[0]||{font:{sz:11,color:'#000000'},bd:{}};let v=null;
        if(t==='s'&&vE)v=SS[+vE.textContent]??'';else if(t==='inlineStr')v=dxDesc(c,'t').map(e=>e.textContent).join('');else if(t==='b'&&vE)v=vE.textContent==='1'?'TRUE':'FALSE';else if(t==='str'||t==='e')v=vE?vE.textContent:'';else if(vE&&vE.textContent!=='')v=+vE.textContent;
        if(v===''||v==null){if(!xf.fill&&!Object.keys(xf.bd).length)continue;v=null;}
        cells.set(rc[0]*16384+rc[1],{v,xf,r:rc[0],c:rc[1]});if(v!=null||xf.fill||Object.keys(xf.bd).length){maxR=Math.max(maxR,rc[0]);maxC=Math.max(maxC,rc[1]);}}}
    if(maxR<0&&!dxDesc(x,'drawing').length)continue;
    const merges=dxDesc(x,'mergeCell').map(m=>{const[a,b]=(m.getAttribute('ref')||'').split(':').map(ref);return a&&b?{r0:a[0],c0:a[1],r1:b[0],c1:b[1]}:null;}).filter(Boolean);const covered=new Set(),mergeAt=new Map();
    for(const m of merges){mergeAt.set(m.r0*16384+m.c0,m);for(let r=m.r0;r<=m.r1;r++)for(let c=m.c0;c<=m.c1;c++)if(r!==m.r0||c!==m.c0)covered.add(r*16384+c);maxR=Math.max(maxR,m.r1);maxC=Math.max(maxC,m.c1);}
    /* v50：工作表上的圖表、圖片（drawing 檔的格子錨點） */const anchors=await xlDrawings(z,path,x,notes,assetsOut,sheetTheme);for(const a of anchors){maxR=Math.max(maxR,a.r1);maxC=Math.max(maxC,a.c1);}
    const colW=i=>{const w=cw[i]!=null?cw[i]:defWch;return w?Math.round(w*7+5)*.75:0;},rowH=i=>{const r=rows.get(i);return r?r.h:defH;};
    for(const a of anchors)if(a.ext){let c=a.c0,w=a.co0+a.ext.w-colW(c);while(w>0&&c<400){c++;w-=colW(c);}let r=a.r0,h=a.ro0+a.ext.h-rowH(r);while(h>0&&r<5000){r++;h-=rowH(r);}a.c1=c;a.r1=r;maxR=Math.max(maxR,r);maxC=Math.max(maxC,c);}
    const wrapLines=(str,sz,st,cwid)=>{const out=[];for(const ln of String(str).split('\n')){let cur='';for(const tok of ln.match(/[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\ufe30-\ufe4f\uff00-\uffef]|[^\s\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\ufe30-\ufe4f\uff00-\uffef]+\s*|\s+/g)||[]){if(cur&&dxStrW((cur+tok).trimEnd(),sz,st)>cwid){out.push(cur.trimEnd());cur=tok.trimStart();}else cur+=tok;}out.push(cur.trimEnd());}return out;};
    /* 沒有手動設列高的列：自動換行的格子要幾行就撐多高（跟 Excel 一樣） */
    for(const cl of cells.values()){if(!cl.xf.wrap||cl.v==null||mergeAt.has(cl.r*16384+cl.c))continue;const ro=rows.get(cl.r);if(ro&&ro.custom)continue;const f=cl.xf.font,sz=f.sz||11,st={b:f.b,i:f.i,serif:f.serif},w=Math.round((cw[cl.c]!=null?cw[cl.c]:defWch)*7+5)*.75-4;
      const n=wrapLines(fmt(cl.v,cl.xf.nf).s,sz,st,w).length,need=n*sz*1.25+3;if(need>(ro?ro.h:defH)){if(ro)ro.h=need;else rows.set(cl.r,{h:need});}}
    /* 有設列印範圍就只印那一塊 */let pr0=0,pc0=0;{const i=dxDesc(wb,'sheet').indexOf(sh),d=dxDesc(wb,'definedName').find(e=>e.getAttribute('name')==='_xlnm.Print_Area'&&e.getAttribute('localSheetId')===String(i)),m=d&&/\$?([A-Z]+)\$?(\d+):\$?([A-Z]+)\$?(\d+)$/.exec(d.textContent.split(/,(?=')|,(?=[^']*!)/)[0]);if(m){const a=ref(m[1]+m[2]),b=ref(m[3]+m[4]);pr0=a[0];pc0=a[1];maxR=Math.min(b[0],maxR+200);maxC=Math.min(b[1],maxC+50);if(pr0>maxR||pc0>maxC)continue;}}
    const X=[0];for(let c=0;c<=maxC;c++)X.push(X[c]+colW(c));const tw=X[maxC+1]-X[pc0];
    const ps=dxDesc(x,'pageSetup')[0],land=ps&&ps.getAttribute('orientation')==='landscape',pm=dxDesc(x,'pageMargins')[0],mg=k=>pm?+(pm.getAttribute(k)||.7)*72:(k==='top'||k==='bottom'?.75*72:.7*72);
    const a3=ps&&ps.getAttribute('paperSize')==='8',S0=a3?841.9:595.3,S1=a3?1190.6:841.9,fitP=dxDesc(x,'pageSetUpPr').some(e=>/1|true/.test(e.getAttribute('fitToPage')||'')),lock=fitP&&ps&&ps.getAttribute('orientation')==='portrait';let PW=land?S1:S0,PH=land?S0:S1;if(!land&&!lock&&tw>PW-mg('left')-mg('right')){PW=S1;PH=S0;}
    /* 每頁重複的標題列 */let t0=-1,t1=-1;{const i=dxDesc(wb,'sheet').indexOf(sh),d=dxDesc(wb,'definedName').find(e=>e.getAttribute('name')==='_xlnm.Print_Titles'&&e.getAttribute('localSheetId')===String(i)),m=d&&/\$(\d+):\$(\d+)/.exec(d.textContent);if(m){t0=+m[1]-1;t1=+m[2]-1;}}const pg0=pages.length;
    const ML=mg('left'),MT=mg('top'),avW=PW-ML-mg('right'),avH=PH-MT-mg('bottom');let k=Math.min(1,avW/tw);const chunks=[];if(k<.5&&!fitP){k=.5;let c0=pc0;while(c0<=maxC){let c1=c0;while(c1+1<=maxC&&(X[c1+2]-X[c0])*k<=avW)c1++;chunks.push([c0,c1]);c0=c1+1;}notes.add(`「${sh.getAttribute('name')}」很寬，縮到 50% 後分成 ${chunks.length} 段左右排`);}else chunks.push([pc0,maxC]);
    /* 依列分頁 */
    const name=sh.getAttribute('name');
    for(const[cA,cB]of chunks){const XO=X[cA];let r=pr0;
    while(r<=maxR){const page={w:PW,h:PH,marks:[],sheet:name};pages.push(page);const H=PH;let y=MT;const rStart=r;const rowsOn=[];if(t1>=0&&r>t1&&t1<=maxR){let hh=0;for(let q=t0;q<=t1;q++)hh+=rowH(q)*k;if(hh<avH*.6)for(let q=t0;q<=t1;q++){const h=rowH(q)*k;rowsOn.push([q,y,h]);y+=h;}}
      while(r<=maxR){const h=rowH(r)*k;if(y+h>MT+avH&&r>rStart)break;rowsOn.push([r,y,h]);y+=h;r++;}
      const Y=new Map(rowsOn.map(([ri,yy,h])=>[ri,[yy,h]]));const yOf=ri=>Y.has(ri)?Y.get(ri)[0]:null;
      const box=(x0,y0,w,h,color)=>{if(w>0&&h>0)page.marks.push({k:'box',cx:x0+w/2,cy:H-(y0+h/2),w,h,a:0,color});};
      const cellRect=(cl)=>{const m=mergeAt.get(cl.r*16384+cl.c);let x0=ML+(X[cl.c]-XO)*k,x1=ML+(X[cl.c+1]-XO)*k,y0=yOf(cl.r),y1=y0+Y.get(cl.r)[1];if(m){x1=ML+(X[Math.min(m.c1,cB)+1]-XO)*k;let yy=y0;for(let q=m.r0;q<=m.r1;q++)yy+=(Y.has(q)?Y.get(q)[1]:rowH(q)*k)*(q===m.r0?1:1)-(q===m.r0?0:0);y1=y0;for(let q=m.r0;q<=m.r1;q++)y1+=rowH(q)*k;}return[x0,y0,x1,y1];};
      const inC=cl=>cl.c>=cA&&cl.c<=cB,onPage=[...cells.values()].filter(cl=>Y.has(cl.r)&&inC(cl)&&!covered.has(cl.r*16384+cl.c));
      for(const cl of onPage)if(cl.xf.fill){const[x0,y0,x1,y1]=cellRect(cl);box(x0,y0,x1-x0,y1-y0,cl.xf.fill);}
      const cellPic=(page,id,f,x0,y0,w,h)=>{if(w<2||h<2)return;const c=mkCanvas(Math.max(2,Math.round(w*4)),Math.max(2,Math.round(h*4)));f(c.getContext('2d'),c.width,c.height);const a='xlsx:'+id+':'+file.name+':'+(assetsOut.size+1);assetsOut.set(a,{url:c.toDataURL('image/png'),w:c.width,h:c.height,kind:'img'});page.marks.push({k:'img',asset:a,cx:x0+w/2,cy:H-(y0+h/2),w,h,a:0,blend:'normal'});};
      /* 走勢圖 */{const B=file.cpic&&file.cpic.get(name);if(B)for(const[q,f]of B){const c=q%16384,r1=(q-c)/16384;if(!Y.has(r1)||c<cA||c>cB)continue;const[x0,y0,x1,y1]=cellRect({r:r1,c});cellPic(page,'sp',(X,w,h)=>f(X,[0,0,w,h],h/((y1-y0)/k/.75)),x0,y0,x1-x0,y1-y0);}}
      /* 資料橫條 */{const B=file.bars&&file.bars.get(name);if(B)for(const cl of onPage){const b=B.get(cl.r*16384+cl.c);if(!b)continue;if(b.icon&&window.rabySheetX){const[x0,y0,x1,y1]=cellRect(cl),q=Math.min(y1-y0-3*k,10.5*k);cellPic(page,'ic:'+b.icon.s+b.icon.i,(X,w,h)=>rabySheetX.icon(X,b.icon.s,b.icon.i,0,0,h),x0+2.2*k,y1-q-2.2*k,q,q);}if(!(b.w>0))continue;const[x0,y0,x1,y1]=cellRect(cl),c=b.c.match(/[0-9a-f]{2}/gi).map(h=>Math.round(parseInt(h,16)*.6+255*.4).toString(16).padStart(2,'0')).join('');box(x0+1.5*k,y0+1.5*k,(x1-x0-3*k)*b.w,y1-y0-3*k,'#'+c);}}
      for(const cl of onPage){if(cl.v==null)continue;const[x0,y0,x1,y1]=cellRect(cl),f=cl.xf.font,sz=(f.sz||11)*k,num=typeof cl.v==='number',F=fmt(cl.v,cl.xf.nf),st={b:f.b,i:f.i,serif:f.serif,color:F.color||f.color};
        let ha=cl.xf.ha;if(!ha||ha==='general')ha=num?'right':typeof cl.v==='string'&&/^(TRUE|FALSE)$/.test(cl.v)?'center':'left';const pad=2*k+cl.xf.ind*9*k,cwid=x1-x0-pad*2;
        let lines=String(F.s).split('\n'),fs=sz;if(cl.xf.wrap)lines=wrapLines(F.s,sz,st,cwid);
        else if(num&&dxStrW(F.s,sz,st)>cwid+1){const w0=dxStrW(F.s,sz,st);/* 我們的字比 Excel 預設字寬一點：差不多就縮小一點放進去，差太多才顯示 ### */if(w0<=cwid*1.3)fs=sz*cwid/w0;else lines=['#'.repeat(Math.max(1,Math.floor(cwid/(sz*.55))))];}
        else if(lines.length===1){/* 文字可以延伸到右邊空的格子，不然就截斷 */let lim=x1;if(ha==='left'){let c=cl.c+1;while(c<=cB&&!cells.has(cl.r*16384+c)&&!covered.has(cl.r*16384+c)&&dxStrW(lines[0],sz,st)>lim-x0-pad*2){lim=ML+(X[c+1]-XO)*k;c++;}}
          let s=lines[0];if(dxStrW(s,sz,st)>lim-x0-pad*2+1&&ha==='left'){while(s.length>1&&dxStrW(s,sz,st)>lim-x0-pad*2)s=s.slice(0,-1);}lines=[s];}
        const lh=sz*1.25,th=lines.length*lh,va=cl.xf.va||'bottom';let ty=va==='top'?y0+1:va==='center'?(y0+y1-th)/2:y1-th-1;
        for(const ln of lines){const w=dxStrW(ln,fs,st),tx=ha==='right'?x1-pad-w:ha==='center'||ha==='centerContinuous'?(x0+x1-w)/2:x0+pad;dxTextMarks(page.marks,ln,tx,ty+sz*1.02,H,fs,st);if(f.u)box(tx,ty+sz*1.14,w,Math.max(.4,sz*.06),st.color);ty+=lh;}}
      for(const cl of [...cells.values()].filter(cl=>Y.has(cl.r)&&inC(cl))){const b=cl.xf.bd;if(!b)continue;const[x0,y0,x1,y1]=covered.has(cl.r*16384+cl.c)?[ML+(X[cl.c]-XO)*k,yOf(cl.r),ML+(X[cl.c+1]-XO)*k,yOf(cl.r)+Y.get(cl.r)[1]]:cellRect(cl);
        if(b.top)box(x0-b.top.w/2,y0-b.top.w/2,x1-x0+b.top.w,b.top.w,b.top.c);if(b.bottom)box(x0-b.bottom.w/2,y1-b.bottom.w/2,x1-x0+b.bottom.w,b.bottom.w,b.bottom.c);if(b.left)box(x0-b.left.w/2,y0,b.left.w,y1-y0,b.left.c);if(b.right)box(x1-b.right.w/2,y0,b.right.w,y1-y0,b.right.c);}
      for(const a of anchors){if(!Y.has(a.r0)||a.r0<rStart||a.c0<cA||a.c0>cB)continue;const ax0=ML+(X[a.c0]-XO+a.co0)*k,ay0=yOf(a.r0)+a.ro0*k;let ax1,ay1;if(a.ext){ax1=ax0+a.ext.w*k;ay1=ay0+a.ext.h*k;}else{ax1=ML+(X[Math.min(a.c1,X.length-2)]-XO+a.co1)*k;let yy=yOf(a.r0);for(let q=a.r0;q<a.r1;q++)yy+=rowH(q)*k;ay1=yy+a.ro1*k;}
        const w=ax1-ax0,h=ay1-ay0;if(w<2&&h<2)continue;if(a.paint){const p=5+Math.max(w,h)*.13,z=k*.75;cellPic(page,'sp',(X,W1)=>{const q=W1/(w+p*2);X.scale(q,q);a.paint(X,p,p,w,h,z);},ax0-p,ay0-p,w+p*2,h+p*2);continue;}let id=a.asset;if(a.chart){const cv=rabyChart(a.chart,w/k,h/k,a.pal,a.col,refFn);if(!cv)continue;id='xlsx:chart:'+file.name+':'+(assetsOut.size+1);assetsOut.set(id,{url:cv.toDataURL('image/png'),w:cv.width,h:cv.height,kind:'img'});}
        if(id)page.marks.push({k:'img',asset:id,cx:ax0+w/2,cy:H-(ay0+h/2),w,h,a:0,blend:'normal'});}}}
    /* 頁首頁尾（&P 頁碼、&N 總頁數、&D 日期、&A 工作表、&F 檔名） */{const h=dxDesc(x,'headerFooter')[0],o=h&&dxKid(h,'oddHeader'),f=h&&dxKid(h,'oddFooter');if(o||f)for(const p of pages.slice(pg0))p.hf=[o&&o.textContent,f&&f.textContent,ML];}
    }
  if(!pages.length)throw new Error('這個 Excel 檔沒有資料');
  const keep=pages.filter(p=>p.marks.length);/* 圖表撐出來的空白頁不要 */
  {const L=keep.length?keep:pages,dt=new Date();L.forEach((p,i)=>{if(!p.hf)return;[p.hf[0],p.hf[1]].forEach((s,q)=>{if(!s)return;const S={L:'',C:'',R:''};let z='C';for(let j=0;j<s.length;j++){if(s[j]!=='&'){S[z]+=s[j];continue;}const c=s[++j];if(/[LCR]/.test(c||''))z=c;else if(c==='P')S[z]+=i+1;else if(c==='N')S[z]+=L.length;else if(c==='D')S[z]+=dt.getFullYear()+'/'+(dt.getMonth()+1)+'/'+dt.getDate();else if(c==='A')S[z]+=p.sheet;else if(c==='F')S[z]+=file.name;else if(c==='&')S[z]+='&';else if(c==='"')j=s.indexOf('"',j+1);else if(/\d/.test(c||'')){while(/\d/.test(s[j+1]||''))j++;}else if(c==='K')j+=6;}
    for(const k of['L','C','R']){const t=S[k].trim();if(!t)continue;const w=dxStrW(t,9,{}),X=k==='L'?p.hf[2]:k==='R'?p.w-p.hf[2]-w:(p.w-w)/2;dxTextMarks(p.marks,t,X,q?p.h-24:30,p.h,9,{color:'#333333'});}});});}
  return{pages:(keep.length?keep:pages).map(p=>({w:p.w,h:p.h,marks:p.marks})),notes:[...notes]};}

/* ---------- v49：PowerPoint 檔（.pptx）轉 PDF ----------
   每張投影片一頁：背景、母片／版面配置上的圖形、文字方塊（換行、對齊、項目符號、自動縮小）、圖片（含裁切）、形狀（矩形直接畫，其他形狀畫成圖）、表格。
   佈景主題色（accent1…、亮度調整）、版面配置占位框的位置和字級會照母片繼承。動畫、轉場、影片、SmartArt、圖表不會轉。 */
/* v50：Office 圖表（c:chartSpace）自己畫成圖片：長條／橫條（並排、堆疊、百分比堆疊）、折線、區域、圓餅／環圈、散佈、雷達（當折線）。
   用檔案裡存的數值快取（numCache／strCache），不重算公式。pal＝主題 accent1-6；col(el)＝把 a:solidFill 之類換成色碼的函式（可沒有）。 */
function ooColor(e,T){/* Word／Excel 用：a:srgbClr／schemeClr／sysClr＋lumMod lumOff tint shade（T＝主題色表） */if(!e)return null;const v=e.getAttribute('val');let c=e.localName==='srgbClr'?'#'+(v||'000000').toLowerCase():e.localName==='sysClr'?'#'+(e.getAttribute('lastClr')||'000000').toLowerCase():e.localName==='schemeClr'?(T[{tx1:'dk1',bg1:'lt1',tx2:'dk2',bg2:'lt2'}[v]||v]||null):null;if(!c)return null;
  let[r,g,b]=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255);const mx=Math.max(r,g,b),mn=Math.min(r,g,b);let h=0,sa=0,l=(mx+mn)/2;if(mx!==mn){const d=mx-mn;sa=l>.5?d/(2-mx-mn):d/(mx+mn);h=(mx===r?(g-b)/d+(g<b?6:0):mx===g?(b-r)/d+2:(r-g)/d+4)/6;}
  for(const m of e.children){const n=+(m.getAttribute('val')||0)/100000;if(m.localName==='lumMod')l*=n;else if(m.localName==='lumOff')l+=n;else if(m.localName==='tint'||m.localName==='shade'){const q=(v,t)=>{const k=(t+h*12)%12,a=sa*Math.min(v,1-v);return Math.round((v-a*Math.max(-1,Math.min(k-3,9-k,1)))*255).toString(16).padStart(2,'0');},L=Math.max(0,Math.min(1,l));const x=ooTS('#'+q(L,0)+q(L,8)+q(L,4),m.localName,n),[u,v,w]=[1,3,5].map(i=>parseInt(x.slice(i,i+2),16)/255),M=Math.max(u,v,w),N=Math.min(u,v,w);l=(M+N)/2;if(M!==N){const d=M-N;sa=l>.5?d/(2-M-N):d/(M+N);h=(M===u?(v-w)/d+(v<w?6:0):M===v?(w-u)/d+2:(u-v)/d+4)/6;}}}l=Math.max(0,Math.min(1,l));
  const f=k=>{const t=(k+h*12)%12,a=sa*Math.min(l,1-l);return Math.round((l-a*Math.max(-1,Math.min(t-3,9-t,1)))*255);};return'#'+[f(0),f(8),f(4)].map(q=>q.toString(16).padStart(2,'0')).join('');}
function ooThemeColors(tx){const T={};if(tx)for(const k of['dk1','lt1','dk2','lt2','accent1','accent2','accent3','accent4','accent5','accent6','hlink','folHlink']){const e=dxDesc(tx,k)[0];if(e&&e.firstElementChild)T[k]=ooColor(e.firstElementChild,{});}return T;}
function rabyChart(cx,W,H,pal,col,refFn){cx=cx&&cx.documentElement||cx;pal=pal&&pal.length?pal:['#4472c4','#ed7d31','#a5a5a5','#ffc000','#5b9bd5','#70ad47'];const K=3,c=mkCanvas(Math.round(W*K),Math.round(H*K)),x=c.getContext('2d');x.scale(K,K);
  const pa=dxDesc(cx,'plotArea')[0];if(!pa)return null;const FONT='"Microsoft JhengHei","PingFang TC","Noto Sans TC","Noto Sans CJK TC",Arial,sans-serif',font=(sz,b)=>`${b?'bold ':''}${sz}px ${FONT}`;
  const fillOfE=e=>{if(!e||!col)return null;const sp=dxKid(e,'spPr');if(!sp)return null;const sf=dxKid(sp,'solidFill');if(sf&&sf.firstElementChild)return col(sf.firstElementChild);const gf=dxKid(sp,'gradFill');if(gf){const g=dxDesc(gf,'gs')[0];if(g&&g.firstElementChild)return col(g.firstElementChild);}return null;};
  const lineOfE=e=>{if(!e||!col)return null;const sp=dxKid(e,'spPr'),ln=sp&&dxKid(sp,'ln');if(!ln)return null;if(dxKid(ln,'noFill'))return'none';const sf=dxKid(ln,'solidFill');return sf&&sf.firstElementChild?col(sf.firstElementChild):null;};
  const shade=(h,k)=>{const n=parseInt(h.slice(1),16),f=v=>Math.round(k<0?v*(1+k):v+(255-v)*k);return'#'+[n>>16&255,n>>8&255,n&255].map(v=>Math.max(0,Math.min(255,f(v))).toString(16).padStart(2,'0')).join('');};
  const autoC=i=>{const b=pal[i%6],r=Math.floor(i/6);return r===0?b:shade(b,r%2?-.25*Math.ceil(r/2):.25*Math.ceil(r/2));};
  /* 好幾層的類別（樞紐分析圖）：ml＝外面幾層，每格都填滿 */const mlv=e=>{const m=dxDesc(e,'multiLvlStrCache')[0];if(!m)return null;const n=+((dxKid(m,'ptCount')||{getAttribute:()=>0}).getAttribute('val'))||0,L=dxKids(m,'lvl').map(l=>{const a=new Array(n).fill(null);for(const p of dxKids(l,'pt'))a[+p.getAttribute('idx')]=(dxKid(p,'v')||{}).textContent;return a;});if(!L.length)return null;const ml=L.slice(1).map(a=>{let q='';return a.map(v=>({t:v!=null?(q=v):q,s:v!=null}));});return{a:L[0].map(v=>v??''),ml,fmt:'General'};};
  const cache=e=>{const m0=e&&mlv(e);if(m0)return m0;const c2=e&&(dxDesc(e,'numCache')[0]||dxDesc(e,'strCache')[0]||dxDesc(e,'numLit')[0]||dxDesc(e,'strLit')[0]);if(!c2){/* 沒有存數值（有些程式產生的檔）：照公式到工作表拿 */const f=e&&dxDesc(e,'f')[0];const a=f&&refFn?refFn(f.textContent):null;return a?{a,fmt:'General'}:[];}const n=+((dxKid(c2,'ptCount')||{getAttribute:()=>0}).getAttribute('val'))||0,a=new Array(n).fill(null);for(const p of dxKids(c2,'pt')){const i=+p.getAttribute('idx'),v=(dxKid(p,'v')||{}).textContent;a[i]=v;}return{a,fmt:(dxKid(c2,'formatCode')||{}).textContent||'General'};};
  const tval=e=>{if(!e)return null;const r=dxDesc(e,'rich')[0];if(r)return dxKids(r,'p').map(p=>dxDesc(p,'t').map(t=>t.textContent).join('')).join('\n');const s=cache(dxDesc(e,'strRef')[0]||e);return s.a?s.a.join(' '):null;};
  const charts=[...pa.children].filter(e=>/Chart$/.test(e.localName)&&e.localName!=='chart');if(!charts.length)return null;
  const allS=[];const ids=ch=>dxKids(ch,'axId').map(e=>e.getAttribute('val')),id0=ids(charts[0]);for(const ch of charts){const sec=ids(ch).length>0&&!ids(ch).some(i=>id0.includes(i));const kind=ch.localName.replace(/3D/,'').replace(/Chart$/,''),barDir=(dxKid(ch,'barDir')||{getAttribute:()=>'col'}).getAttribute('val'),grp=(dxKid(ch,'grouping')||{getAttribute:()=>'clustered'}).getAttribute('val'),vary=(dxKid(ch,'varyColors')||{getAttribute:()=>'0'}).getAttribute('val')==='1';
    for(const sr of dxKids(ch,'ser')){const idx=+((dxKid(sr,'idx')||{getAttribute:()=>allS.length}).getAttribute('val'));const v=cache(dxKid(sr,'val')||dxKid(sr,'yVal'));const ct=cache(dxKid(sr,'cat')||dxKid(sr,'xVal'));
      const dpt=new Map();for(const d of dxKids(sr,'dPt')){const i=+((dxKid(d,'idx')||{getAttribute:()=>0}).getAttribute('val'));const f=fillOfE(d);if(f)dpt.set(i,f);}
      const dl=dxKid(sr,'dLbls')||dxKid(ch,'dLbls'),showV=dl&&(dxKid(dl,'showVal')||{getAttribute:()=>'0'}).getAttribute('val')==='1',showP=dl&&(dxKid(dl,'showPercent')||{getAttribute:()=>'0'}).getAttribute('val')==='1';
      allS.push({sec,ax:ids(ch),trend:dxKids(sr,'trendline').length>0,tcol:(()=>{const t=dxKid(sr,'trendline');return t&&lineOfE(t);})(),kind,barDir,grp,vary,name:tval(dxKid(sr,'tx'))||('數列 '+(idx+1)),vals:(v.a||[]).map(q=>q==null||q===''?null:+q),cats:ct.ml&&(kind!=='line'&&kind!=='area'&&kind!=='bar'||barDir==='bar')?ct.a.map((v,i)=>[...ct.ml].reverse().map(l=>l[i].t).concat(v).join(' ')):ct.a||[],ml:ct.ml,cfmt:ct.fmt,fmt:v.fmt,color:fillOfE(sr)||lineOfE(sr)||autoC(idx),line:lineOfE(sr),dpt,showV,showP,mark:kind==='line'&&!(dxKid(sr,'marker')&&dxDesc(dxKid(sr,'marker'),'symbol')[0]?.getAttribute('val')==='none'),smooth:(dxKid(sr,'smooth')||{getAttribute:()=>'0'}).getAttribute('val')==='1',idx});}}
  if(!allS.length)return null;
  x.fillStyle='#ffffff';const csp=dxKid(cx,'spPr');const bgF=csp&&col&&dxKid(csp,'solidFill')&&col(dxKid(csp,'solidFill').firstElementChild);if(!(csp&&dxKid(csp,'noFill')))x.fillRect(0,0,W,H);if(bgF){x.fillStyle=bgF;x.fillRect(0,0,W,H);}
  const fs=Math.max(7,Math.min(12,Math.min(W,H)/22));let top=6,bot=H-6,lft=6,rgt=W-6;
  const chEl=dxKid(cx,'chart'),tEl=chEl&&dxKid(chEl,'title'),autoDel=chEl&&(dxKid(chEl,'autoTitleDeleted')||{getAttribute:()=>'0'}).getAttribute('val')==='1';let title=tEl?tval(dxKid(tEl,'tx')):null;if(tEl&&!title&&allS.length===1)title=allS[0].name;if(!tEl&&!autoDel&&allS.length===1&&/pie|doughnut/.test(allS[0].kind))title=allS[0].name;
  x.textBaseline='middle';x.textAlign='center';if(title){x.fillStyle='#404040';x.font=font(fs*1.4);x.fillText(title,W/2,top+fs);top+=fs*2.4;}
  const pie=/pie|doughnut/.test(allS[0].kind);const leg=chEl&&dxKid(chEl,'legend');const lpos=leg?(dxKid(leg,'legendPos')||{getAttribute:()=>'r'}).getAttribute('val'):null;
  const hz0=allS[0].kind==='bar'&&allS[0].barDir==='bar';const items0=pie?allS[0].cats.map((c2,i)=>({t:String(c2??(i+1)),c:allS[0].dpt.get(i)||autoC(i)})):allS.map(s=>({t:s.name,c:s.color})),items=hz0&&(lpos==='r'||lpos==='l')?items0.slice().reverse():items0;
  if(lpos){x.font=font(fs);const sw=fs*.8;if(lpos==='r'||lpos==='l'){const lw=Math.min(W*.35,Math.max(...items.map(i=>x.measureText(i.t).width))+sw+14);const lx=lpos==='r'?W-lw-4:4;let ly=(top+bot)/2-items.length*fs*1.4/2;x.textAlign='left';
      for(const it of items){x.fillStyle=it.c;x.fillRect(lx,ly-sw/2,sw,sw);x.fillStyle='#595959';x.fillText(it.t,lx+sw+5,ly,lw-sw-8);ly+=fs*1.4;}if(lpos==='r')rgt-=lw+6;else lft+=lw+6;}
    else{const ws=items.map(i=>x.measureText(i.t).width+sw+16),tot=ws.reduce((a,b)=>a+b,0);let lx=Math.max(4,(W-tot)/2);const ly=lpos==='t'?top+fs*.6:bot-fs*.6;x.textAlign='left';items.forEach((it,i)=>{x.fillStyle=it.c;x.fillRect(lx,ly-sw/2,sw,sw);x.fillStyle='#595959';x.fillText(it.t,lx+sw+4,ly);lx+=ws[i];});if(lpos==='t')top+=fs*1.8;else bot-=fs*1.8;}}
  const nf=(v,f)=>{if(v==null)return'';if(/%/.test(f||''))return(v*100).toFixed(/0\.0/.test(f)?1:0)+'%';const d=/0\.(0+)/.exec(f||'');let s2=d?v.toFixed(d[1].length):(Math.abs(v)>=1000||Number.isInteger(v)?String(Math.round(v*100)/100):String(+v.toPrecision(4)));if(/#,##/.test(f||''))s2=s2.replace(/\B(?=(\d{3})+(?!\d))/g,',');return s2;};
  if(pie){const S0=allS[0],vals=S0.vals.map(v=>Math.max(0,v||0)),sum=vals.reduce((a,b)=>a+b,0)||1,cxp=(lft+rgt)/2,cyp=(top+bot)/2,R=Math.max(4,Math.min(rgt-lft,bot-top)/2-4),hole=S0.kind==='doughnut'?R*.5:0;
    const fa=(dxKid(charts[0],'firstSliceAng')||{getAttribute:()=>0}).getAttribute('val');let a=-Math.PI/2+(+fa||0)*Math.PI/180;
    vals.forEach((v,i)=>{const da=v/sum*Math.PI*2;x.beginPath();x.moveTo(cxp+Math.cos(a)*hole,cyp+Math.sin(a)*hole);x.arc(cxp,cyp,R,a,a+da);if(hole)x.arc(cxp,cyp,hole,a+da,a,true);x.closePath();x.fillStyle=S0.dpt.get(i)||autoC(i);x.fill();x.strokeStyle='#ffffff';x.lineWidth=1;x.stroke();
      if((S0.showV||S0.showP)&&v>0){const m=a+da/2,rr=hole?(R+hole)/2:R*.65;x.fillStyle='#ffffff';x.font=font(fs,true);x.textAlign='center';x.fillText(S0.showP?Math.round(v/sum*100)+'%':nf(v,S0.fmt),cxp+Math.cos(m)*rr,cyp+Math.sin(m)*rr);}a+=da;});return c;}
  const scatter=/scatter|bubble/.test(allS[0].kind);const catFmt=(allS.find(s=>s.cfmt)||{}).cfmt||'',isDate=!!dxKid(pa,'dateAx')||/[ymd]/i.test(catFmt.replace(/"[^"]*"/g,''));const catLab=i=>{const s=allS.find(s=>s.cats[i]!=null);if(!s)return String(i+1);const v=s.cats[i];if(isDate&&isFinite(+v)&&+v>0){const d=new Date(Date.UTC(1899,11,30)+(+v)*864e5);return d.getUTCFullYear()+'/'+(d.getUTCMonth()+1)+'/'+d.getUTCDate();}return String(scatter?nf(+v,'General'):v);};
  if(allS[0].kind==='radar'){const n=Math.max(...allS.map(s=>Math.max(s.vals.length,s.cats.length))),cxr=(lft+rgt)/2,cyr=(top+bot)/2+fs*.3,R=Math.max(4,Math.min(rgt-lft,bot-top)/2-fs*2);let m2=0;for(const s of allS)for(const v of s.vals)if(v!=null)m2=Math.max(m2,v);const st2=Math.pow(10,Math.floor(Math.log10(m2/4||1))),k2=[1,2,2.5,5,10].map(k=>k*st2).find(k=>k*5>=m2)||st2*10,top2=Math.ceil(m2/k2)*k2||1;
    const P=(i,v)=>{const a=-Math.PI/2+i/n*Math.PI*2;return[cxr+Math.cos(a)*R*v/top2,cyr+Math.sin(a)*R*v/top2];};x.strokeStyle='#d9d9d9';x.lineWidth=.6;for(let t=k2;t<=top2+1e-9;t+=k2){x.beginPath();for(let i=0;i<n;i++){const p=P(i,t);i?x.lineTo(...p):x.moveTo(...p);}x.closePath();x.stroke();}
    x.fillStyle='#595959';x.font=font(fs);x.textAlign='center';const catT=catLab;for(let i=0;i<n;i++){x.beginPath();x.moveTo(cxr,cyr);x.lineTo(...P(i,top2));x.stroke();const p=P(i,top2*1.13);x.fillText(catT(i),p[0],p[1]);}
    const filled=dxDesc(charts[0],'radarStyle')[0]?.getAttribute('val')==='filled';for(const s of allS){x.beginPath();s.vals.forEach((v,i)=>{const p=P(i,v||0);i?x.lineTo(...p):x.moveTo(...p);});x.closePath();if(filled){x.globalAlpha=.85;x.fillStyle=s.color;x.fill();x.globalAlpha=1;}else{x.strokeStyle=s.color;x.lineWidth=2;x.stroke();}}return c;}
  /* 座標軸 */
  const bars=allS.filter(s=>s.kind==='bar'),horiz=bars.length&&bars[0].barDir==='bar',grp=bars.length?bars[0].grp:(allS[0].grp||'standard'),stacked=/stacked/i.test(grp),pct=/percent/i.test(grp);
  const ncat=Math.max(...allS.map(s=>Math.max(s.vals.length,s.cats.length)));
  let mn=0,mx=0;if(stacked){for(let i=0;i<ncat;i++){let p=0,n=0;for(const s of allS){if(s.sec||bars.length&&s.kind!=='bar')continue;const v=s.vals[i]||0;if(v>0)p+=v;else n+=v;}mx=Math.max(mx,p);mn=Math.min(mn,n);}if(pct){mx=1;mn=Math.min(0,mn);}for(const s of allS)if(!s.sec&&bars.length&&s.kind!=='bar'&&!pct)for(const v of s.vals)if(v!=null){mx=Math.max(mx,v);mn=Math.min(mn,v);}}else for(const s of allS)if(!s.sec)for(const v of s.vals)if(v!=null){mx=Math.max(mx,v);mn=Math.min(mn,v);}
  const VA=dxKids(pa,'valAx'),axOf=S=>VA.filter(a=>S&&S.ax.includes((dxKid(a,'axId')||{getAttribute:()=>''}).getAttribute('val'))),pr0=axOf(allS.find(s=>!s.sec)||allS[0]),valAx=(scatter?pr0.find(a=>/^[lr]$/.test((dxKid(a,'axPos')||{getAttribute:()=>'l'}).getAttribute('val')))||pr0[1]:null)||pr0[0]||VA[0],xAx=scatter?pr0.find(a=>a!==valAx):null,axT=a=>{const t=a&&dxKid(a,'title');return t?tval(dxKid(t,'tx')):null;},catAx=[...pa.children].find(e=>/^(cat|date)Ax$/.test(e.localName)),T1=axT(scatter?xAx:catAx),T2=axT(valAx),scl=valAx&&dxKid(valAx,'scaling'),gv=(e,n)=>{const q=e&&dxKid(e,n);return q?+q.getAttribute('val'):null;};if(gv(scl,'max')!=null)mx=gv(scl,'max');if(gv(scl,'min')!=null)mn=gv(scl,'min');
  const span=(mx-mn)||1,raw=span/5,mag=Math.pow(10,Math.floor(Math.log10(raw))),step=[1,2,2.5,5,10].map(k=>k*mag).find(k=>k>=raw)||mag*10;const lo=gv(scl,'min')!=null?mn:Math.floor(mn/step)*step,hi=gv(scl,'max')!=null?mx:Math.ceil(mx/step)*step;
  const vfmt=pct?'0%':(valAx&&dxKid(valAx,'numFmt')?dxKid(valAx,'numFmt').getAttribute('formatCode'):allS[0].fmt);x.font=font(fs);const ticks=[];for(let v=lo;v<=hi+step*1e-6;v+=step)ticks.push(+v.toFixed(10));
  const tw=Math.max(...ticks.map(v=>x.measureText(nf(v,vfmt)).width));/* 右邊的刻度 */const s2=allS.filter(s=>s.sec);let lo2=0,hi2=1,tk2=[],f2='General';if(s2.length){let a=0,b=0;for(const s of s2)for(const v of s.vals)if(v!=null){a=Math.min(a,v);b=Math.max(b,v);}const A2=axOf(s2[0])[0],q=(b-a||1)/5,m=Math.pow(10,Math.floor(Math.log10(q))),st=[1,2,2.5,5,10].map(k=>k*m).find(k=>k>=q)||m*10;lo2=Math.floor(a/st)*st;hi2=Math.ceil(b/st)*st;f2=A2&&dxKid(A2,'numFmt')?dxKid(A2,'numFmt').getAttribute('formatCode'):s2[0].fmt;if(/^general$/i.test(f2)&&/%/.test(s2[0].fmt||''))f2=s2[0].fmt;for(let v=lo2;v<=hi2+st*1e-6;v+=st)tk2.push(+v.toFixed(10));if(!(A2&&(dxKid(A2,'delete')||{getAttribute:()=>'0'}).getAttribute('val')==='1'))rgt-=Math.max(...tk2.map(v=>x.measureText(nf(v,f2)).width))+8;}const TB=horiz?T2:T1,TL=horiz?T1:T2;if(TB){bot-=fs*1.5;}if(TL)lft+=fs*1.6;
  if(horiz){const cw=Math.min((rgt-lft)*.35,Math.max(...Array.from({length:ncat},(_,i)=>x.measureText(catLab(i)).width))+6);lft+=cw;bot-=fs*1.6;}else{lft+=tw+6;bot-=fs*1.8;}const ML=!horiz&&(allS.find(s=>s.ml&&s.kind!=='scatter')||{}).ml||null;if(ML)bot-=fs*1.5*ML.length;
  const PW=rgt-lft,PH=bot-top;if(PW<10||PH<10)return c;const V2=v=>bot-(v-lo2)/(hi2-lo2||1)*PH,V=v=>horiz?lft+(v-lo)/(hi-lo||1)*PW:bot-(v-lo)/(hi-lo||1)*PH;
  x.strokeStyle='#d9d9d9';x.lineWidth=.6;x.fillStyle='#595959';x.font=font(fs);for(const t of ticks){const p=V(t);x.beginPath();if(horiz){x.moveTo(p,top);x.lineTo(p,bot);}else{x.moveTo(lft,p);x.lineTo(rgt,p);}x.stroke();if(horiz){x.textAlign='center';x.fillText(nf(t,vfmt),p,bot+fs*.9);}else{x.textAlign='right';x.fillText(nf(t,vfmt),lft-4,p);}}if(s2.length&&!horiz){x.textAlign='left';for(const t of tk2)x.fillText(nf(t,f2),rgt+4,V2(t));}
  if(TB){x.textAlign='center';x.fillText(TB,(lft+rgt)/2,bot+fs*2.4+(ML?fs*1.5*ML.length:0),PW);}if(TL){x.save();x.translate(fs*.9,(top+bot)/2);x.rotate(-Math.PI/2);x.textAlign='center';x.fillText(TL,0,0,PH);x.restore();}
  const band=(horiz?PH:PW)/Math.max(1,ncat),C=i=>horiz?top+band*(ncat-1-i+.5):lft+band*(i+.5);
  /* 散佈圖：X 也是數值 */let XS=null;if(scatter){let a1=1e300,b1=-1e300;for(const s of allS)for(const q of s.cats){const v=+q;if(isFinite(v)){a1=Math.min(a1,v);b1=Math.max(b1,v);}}if(a1<b1){const q=(b1-a1)/5,m=Math.pow(10,Math.floor(Math.log10(q))),st=[1,2,2.5,5,10].map(k=>k*m).find(k=>k>=q)||m*10;a1=a1>=0&&a1<(b1-a1)*.8?0:Math.floor(a1/st)*st;b1=Math.ceil(b1/st)*st;XS=v=>lft+(v-a1)/(b1-a1)*PW;x.fillStyle='#595959';x.textAlign='center';for(let v=a1;v<=b1+st*1e-6;v+=st)x.fillText(nf(+v.toFixed(10),'General'),XS(v),bot+fs*.9);}}
  x.fillStyle='#595959';x.textAlign='center';const every=Math.max(1,Math.ceil(ncat*fs*3.2/(horiz?PH*3:PW)));for(let i=0;i<ncat;i+=every){const t=catLab(i);if(horiz){x.textAlign='right';x.fillText(t,lft-4,C(i),lft-8);}else if(!XS)x.fillText(t,C(i),bot+fs*.9,band*every-2);}
  if(ML)ML.forEach((l,d)=>{const y=bot+fs*(2.4+1.5*d);x.strokeStyle='#bfbfbf';x.lineWidth=.7;for(let i=0;i<l.length;){let j=i+1;while(j<l.length&&!l[j].s)j++;const a0=lft+band*i,b0=lft+band*j;x.beginPath();for(const p of[a0,b0]){x.moveTo(p,bot);x.lineTo(p,y+fs*.6);}x.stroke();x.fillText(l[i].t,(a0+b0)/2,y,Math.max(4,b0-a0-4));i=j;}});
  x.strokeStyle='#bfbfbf';x.lineWidth=.8;x.beginPath();if(horiz){x.moveTo(V(Math.max(lo,Math.min(0,hi))),top);x.lineTo(V(Math.max(lo,Math.min(0,hi))),bot);}else{x.moveTo(lft,V(Math.max(lo,Math.min(0,hi))));x.lineTo(rgt,V(Math.max(lo,Math.min(0,hi))));}x.stroke();
  /* 長條 */if(bars.length){const gap=(gv(charts.find(e=>e.localName.startsWith('bar')),'gapWidth')??150)/100,nb=stacked?1:bars.length,bw=band/(nb+gap);const pos=new Array(ncat).fill(0),neg=new Array(ncat).fill(0);
    for(let i=0;i<ncat;i++){let tot=0;if(pct)for(const s of bars)tot+=Math.abs(s.vals[i]||0);bars.forEach((s,k)=>{let v=s.vals[i];if(v==null)return;if(pct)v=tot?v/tot:0;let a0,a1;if(stacked){if(v>=0){a0=pos[i];pos[i]+=v;a1=pos[i];}else{a0=neg[i];neg[i]+=v;a1=neg[i];}}else{a0=0;a1=v;}
      const off=C(i)-band/2+gap*bw/2+(stacked?0:(horiz?nb-1-k:k)*bw);x.fillStyle=s.dpt.get(i)||(s.vary?autoC(i):s.color);const p0=V(Math.max(lo,Math.min(hi,a0))),p1=V(Math.max(lo,Math.min(hi,a1)));if(horiz)x.fillRect(Math.min(p0,p1),off,Math.abs(p1-p0),bw*.98);else x.fillRect(off,Math.min(p0,p1),bw*.98,Math.abs(p1-p0));
      if(s.showV){x.fillStyle=stacked?'#ffffff':'#404040';x.font=font(fs*.9);x.textAlign='center';const t=nf(s.vals[i],s.fmt);if(horiz){x.textAlign=stacked?'center':'left';x.fillText(t,stacked?(p0+p1)/2:p1+3,off+bw/2);}else x.fillText(t,off+bw/2,stacked?(p0+p1)/2:p1-fs*.7);}});}}
  /* 折線／區域／散佈 */const acc=new Array(ncat).fill(0),tot=new Array(ncat).fill(0);if(pct)for(const s of allS)s.vals.forEach((v,i)=>tot[i]+=Math.abs(v||0));
  const nb2=allS.filter(s=>s.kind!=='bar');if(!stacked&&nb2.every(s=>s.kind==='area'))nb2.reverse();for(const s of nb2){const pts=[],base=[];s.vals.forEach((v,i)=>{if(v==null)return;let vv=pct?(tot[i]?v/tot[i]:0):v;const sk=stacked&&!bars.length,b0=sk?acc[i]:0;if(sk&&!/scatter|bubble/.test(s.kind)){acc[i]+=vv;vv=acc[i];}const px=XS?XS(+s.cats[i]):C(i);pts.push([px,s.sec?V2(vv):V(vv)]);base.push([px,V(Math.max(lo,stacked?b0:0))]);});if(!pts.length)continue;
    if(s.kind==='area'){x.beginPath();pts.forEach((p,i)=>i?x.lineTo(...p):x.moveTo(...p));for(let i=base.length-1;i>=0;i--)x.lineTo(...base[i]);x.closePath();x.globalAlpha=.9;x.fillStyle=s.color;x.fill();x.globalAlpha=1;continue;}
    if(s.kind==='bubble'){x.globalAlpha=.8;x.fillStyle=s.color;for(const p of pts){x.beginPath();x.arc(p[0],p[1],Math.max(4,Math.min(PW,PH)*.05),0,Math.PI*2);x.fill();}x.globalAlpha=1;continue;}
    const lc=s.line&&s.line!=='none'?s.line:s.color;if(s.line!=='none'||s.kind!=='scatter'){x.strokeStyle=lc;x.lineWidth=2;x.lineJoin='round';x.beginPath();pts.forEach((p,i)=>{if(!i)x.moveTo(...p);else if(s.smooth){const q=pts[i-1],mxp=(q[0]+p[0])/2;x.bezierCurveTo(mxp,q[1],mxp,p[1],p[0],p[1]);}else x.lineTo(...p);});x.stroke();}
    if(s.mark||s.kind==='scatter'){x.fillStyle=lc;for(const p of pts){x.beginPath();x.arc(p[0],p[1],2.4,0,Math.PI*2);x.fill();}}
    if(s.showV){x.fillStyle='#404040';x.font=font(fs*.9);x.textAlign='center';pts.forEach((p,i)=>x.fillText(nf(s.vals[i],s.fmt),p[0],p[1]-fs*.8));}}
  /* 趨勢線（直線） */for(const s of allS){if(!s.trend||stacked)continue;const P=[];s.vals.forEach((v,i)=>{const q=XS?+s.cats[i]:i;if(v!=null&&isFinite(q))P.push([q,v]);});if(P.length<2)continue;const n=P.length,ax=P.reduce((a,p)=>a+p[0],0)/n,ay=P.reduce((a,p)=>a+p[1],0)/n;let u=0,w=0;for(const p of P){u+=(p[0]-ax)*(p[1]-ay);w+=(p[0]-ax)**2;}if(!w)continue;const k=u/w,L=[Math.min(...P.map(p=>p[0])),Math.max(...P.map(p=>p[0]))].map(q=>{const y=ay+k*(q-ax),a=XS?XS(q):C(q);return horiz?[V(y),a]:[a,s.sec?V2(y):V(y)];});x.save();x.beginPath();x.rect(lft,top,PW,PH);x.clip();x.strokeStyle=s.tcol&&s.tcol!=='none'?s.tcol:s.color;x.lineWidth=1.6;x.setLineDash([2,3]);x.beginPath();x.moveTo(...L[0]);x.lineTo(...L[1]);x.stroke();x.restore();}
  return c;}
/* 佈景主題顏色的「變淡、變暗」要在線性光下算（v508，照 Office；以前直接乘會太暗）。c＝#rrggbb */
function ooTS(c,k,n){return'#'+[1,3,5].map(i=>{let v=parseInt(c.slice(i,i+2),16)/255;v=v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);v=k==='shade'?v*n:v*n+1-n;v=v<=.0031308?v*12.92:1.055*Math.pow(v,1/2.4)-.055;return Math.round(Math.max(0,Math.min(1,v))*255).toString(16).padStart(2,'0');}).join('');}
async function pptxPages(file,assetsOut){const z=await unzipFiles(await file.arrayBuffer()),notes=new Set();
  const pres=dxXml(await z.text('ppt/presentation.xml'));if(!pres)throw new Error('找不到簡報內容（可能不是 .pptx）');
  const relsOf=async part=>{const i=part.lastIndexOf('/'),dir=part.slice(0,i+1),x=dxXml(await z.text(dir+'_rels/'+part.slice(i+1)+'.rels')),m=new Map();if(!x)return m;
    for(const r of dxDesc(x,'Relationship')){let t=r.getAttribute('Target')||'';if(r.getAttribute('TargetMode')==='External')continue;const parts=(t.startsWith('/')?t.slice(1):dir+t).split('/'),o=[];for(const s of parts){if(s==='..')o.pop();else if(s&&s!=='.')o.push(s);}m.set(r.getAttribute('Id'),{path:o.join('/'),type:(r.getAttribute('Type')||'').split('/').pop()});}return m;};
  const rid=e=>e&&(e.getAttribute('r:id')||e.getAttribute('r:embed')||[...e.attributes].find(a=>a.localName==='id'||a.localName==='embed')?.value);
  const sz=dxDesc(pres,'sldSz')[0],SW=(+sz.getAttribute('cx'))/12700,SH=(+sz.getAttribute('cy'))/12700;const prels=await relsOf('ppt/presentation.xml');
  const E=v=>(+v||0)/12700;
  /* 色彩 */
  const hsl=(hex)=>{const r=parseInt(hex.slice(1,3),16)/255,g=parseInt(hex.slice(3,5),16)/255,b=parseInt(hex.slice(5,7),16)/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2;let h=0,s=0;if(mx!==mn){const d=mx-mn;s=l>.5?d/(2-mx-mn):d/(mx+mn);h=mx===r?(g-b)/d+(g<b?6:0):mx===g?(b-r)/d+2:(r-g)/d+4;h/=6;}return[h,s,l];};
  const rgbHex=(h,s,l)=>{const f=n=>{const k=(n+h*12)%12,a=s*Math.min(l,1-l);return Math.round((l-a*Math.max(-1,Math.min(k-3,9-k,1)))*255);};return'#'+[f(0),f(8),f(4)].map(v=>Math.max(0,Math.min(255,v)).toString(16).padStart(2,'0')).join('');};
  function colorEl(e,th){/* a:srgbClr / a:schemeClr / a:sysClr / a:prstClr，加上 lumMod lumOff tint shade */if(!e)return null;let c=null;const v=e.getAttribute('val');
    if(e.localName==='srgbClr')c='#'+(v||'000000').toLowerCase();else if(e.localName==='sysClr')c='#'+(e.getAttribute('lastClr')||'000000').toLowerCase();else if(e.localName==='schemeClr')c=th.color(v);else if(e.localName==='prstClr')c=({black:'#000000',white:'#ffffff',red:'#ff0000',blue:'#0000ff',green:'#008000',yellow:'#ffff00',gray:'#808080'})[v]||'#000000';
    if(!c)return null;let[h,s,l]=hsl(c);for(const m of e.children){const n=+(m.getAttribute('val')||0)/100000;if(m.localName==='lumMod')l*=n;else if(m.localName==='lumOff')l+=n;else if(m.localName==='tint'||m.localName==='shade')[h,s,l]=hsl(ooTS(rgbHex(h,Math.max(0,Math.min(1,s)),Math.max(0,Math.min(1,l))),m.localName,n));else if(m.localName==='satMod')s*=n;}
    return rgbHex(h,Math.max(0,Math.min(1,s)),Math.max(0,Math.min(1,l)));}
  const fillOf=(e,th)=>{if(!e)return undefined;const sf=dxKid(e,'solidFill');if(sf)return colorEl(sf.firstElementChild,th);const gf=dxKid(e,'gradFill');if(gf){const gs=dxDesc(gf,'gs');if(gs.length)return colorEl(gs[Math.floor(gs.length/2)].firstElementChild,th);}const pf=dxKid(e,'pattFill');if(pf){const fg=colorEl((dxKid(pf,'fgClr')||{}).firstElementChild,th)||'#000000',bg=colorEl((dxKid(pf,'bgClr')||{}).firstElementChild,th)||'#ffffff',m=(a,b,t)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*t+parseInt(b.slice(i,i+2),16)*(1-t)).toString(16).padStart(2,'0')).join('');notes.add('花紋填色用相近的單色代替');return m(fg,bg,.35);}if(dxKid(e,'noFill'))return null;return undefined;};
  const gradOf=(e,th)=>{const gf=e&&dxKid(e,'gradFill');if(!gf)return null;const st=dxDesc(gf,'gs').map(g=>[+(g.getAttribute('pos')||0)/100000,colorEl(g.firstElementChild,th)||'#000000']).sort((a,b)=>a[0]-b[0]);if(st.length<2)return null;const lin=dxKid(gf,'lin'),path=dxKid(gf,'path');return{st,ang:lin?+(lin.getAttribute('ang')||0)/60000:90,rad:!!path};};
  /* 母片、版面配置快取 */
  const parts=new Map();const load=async path=>{if(parts.has(path))return parts.get(path);const x=dxXml(await z.text(path)),r=await relsOf(path);const o={x,r,path};parts.set(path,o);return o;};
  const themeOf=async master=>{const t=[...master.r.values()].find(v=>v.type==='theme');const tx=t&&dxXml(await z.text(t.path));const C={};if(tx)for(const k of['dk1','lt1','dk2','lt2','accent1','accent2','accent3','accent4','accent5','accent6','hlink','folHlink']){const e=dxDesc(tx,k)[0];if(e&&e.firstElementChild)C[k]=colorEl(e.firstElementChild,{color:()=>null});}
    const map={};const cm=dxDesc(master.x,'clrMap')[0];if(cm)for(const a of cm.attributes)map[a.name]=a.value;const fonts={};if(tx)for(const k of['majorFont','minorFont']){const f=dxDesc(tx,k)[0];if(f){fonts[k]={l:(dxKid(f,'latin')||{getAttribute:()=>''}).getAttribute('typeface'),e:(dxKid(f,'ea')||{getAttribute:()=>''}).getAttribute('typeface')};}}
    const fs=tx&&dxDesc(tx,'fillStyleLst')[0],ls=tx&&dxDesc(tx,'lnStyleLst')[0];return{color:v=>C[map[v]||v]||C[v]||null,fonts,fs,ls};};
  /* 占位框：照 type／idx 找版面配置、母片上的同一個 */
  const phOf=sp=>{const ph=dxDesc(sp,'ph')[0];if(!ph)return null;return{type:ph.getAttribute('type')||'body',idx:ph.getAttribute('idx')};};
  const findPh=(tree,ph)=>{if(!tree||!ph)return null;const all=dxDesc(tree,'sp');return all.find(s=>{const p=phOf(s);return p&&ph.idx!=null&&p.idx===ph.idx})||all.find(s=>{const p=phOf(s);return p&&p.type===ph.type;})||(/ctrTitle/.test(ph.type)&&all.find(s=>{const p=phOf(s);return p&&p.type==='title';}))||(/subTitle|obj/.test(ph.type)&&all.find(s=>{const p=phOf(s);return p&&p.type==='body';}))||null;};
  const xfrmOf=e=>{const x=e&&dxDesc(e,'xfrm')[0];if(!x)return null;const o=dxKid(x,'off'),ex=dxKid(x,'ext');if(!o||!ex)return null;return{x:E(o.getAttribute('x')),y:E(o.getAttribute('y')),w:E(ex.getAttribute('cx')),h:E(ex.getAttribute('cy')),rot:+(x.getAttribute('rot')||0)/60000,fh:x.getAttribute('flipH')==='1',fv:x.getAttribute('flipV')==='1'};};
  const pages=[];
  const sldIds=dxDesc(pres,'sldId');
  for(const sid of sldIds){const rel=prels.get(rid(sid));if(!rel)continue;const slide=await load(rel.path);if(!slide.x)continue;if(dxDesc(slide.x,'sld')[0]?.getAttribute('show')==='0')continue;
    const lrel=[...slide.r.values()].find(v=>v.type==='slideLayout'),layout=lrel?await load(lrel.path):null,mrel=layout&&[...layout.r.values()].find(v=>v.type==='slideMaster'),master=mrel?await load(mrel.path):null;const th=master?await themeOf(master):{color:()=>null,fonts:{}};
    const page={w:SW,h:SH,marks:[]};pages.push(page);const H=SH,M=page.marks;
    const box=(x,y,w,h,color,rot)=>{if(w>0&&h>0&&color)M.push({k:'box',cx:x+w/2,cy:H-(y+h/2),w,h,a:rot||0,color});};
    const pushImg=(url,w,h,x,y,W,Hh,rot)=>{const id='pptx:'+file.name+':'+(assetsOut.size+1);assetsOut.set(id,{url,w,h,kind:'img'});M.push({k:'img',asset:id,cx:x+W/2,cy:H-(y+Hh/2),w:W,h:Hh,a:rot||0,blend:'normal'});};
    /* 背景 */
    let bg=null;for(const p of[slide,layout,master]){if(!p||!p.x)continue;const b=dxDesc(p.x,'bg')[0];if(!b)continue;const bp=dxKid(b,'bgPr');if(bp){const blip=dxDesc(bp,'blip')[0];if(blip){bg={img:await imgFrom(p,rid(blip))};}else bg={c:fillOf(bp,th)};}else{const br=dxKid(b,'bgRef');if(br&&br.firstElementChild)bg={c:colorEl(br.firstElementChild,th)};}if(bg)break;}
    if(bg&&bg.c)box(0,0,SW,SH,bg.c);else if(bg&&bg.img)pushImg(bg.img.url,bg.img.w,bg.img.h,0,0,SW,SH);
    async function imgFrom(part,id,src){const r=part.r.get(id);if(!r)return null;const ext=(r.path.split('.').pop()||'').toLowerCase(),mime={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',bmp:'image/bmp',webp:'image/webp'}[ext];if(!mime){notes.add(`有 ${ext.toUpperCase()} 格式的圖沒辦法轉`);return null;}
      const b=await z.bytes(r.path);if(!b)return null;try{const bm=await createImageBitmap(new Blob([b],{type:mime}));let sx=0,sy=0,sw=bm.width,sh=bm.height;if(src){const g=k=>+(src.getAttribute(k)||0)/100000;sx=bm.width*g('l');sy=bm.height*g('t');sw=bm.width*(1-g('l')-g('r'));sh=bm.height*(1-g('t')-g('b'));}
        const k=Math.min(1,2000/Math.max(sw,sh)),c=mkCanvas(Math.max(1,Math.round(sw*k)),Math.max(1,Math.round(sh*k)));c.getContext('2d').drawImage(bm,sx,sy,sw,sh,0,0,c.width,c.height);return{url:c.toDataURL(mime==='image/jpeg'?'image/jpeg':'image/png',.9),w:c.width,h:c.height};}catch(e){notes.add('有圖片讀不出來');return null;}}
    /* 文字樣式：母片 txStyles → 版面配置／母片占位框 lstStyle → 自己的 */
    const lvlProps=(lst,lvl)=>{if(!lst)return null;return dxKid(lst,'lvl'+(lvl+1)+'pPr');};
    function textStyleChain(sp,ph,owner){const chain=[];const kind=!ph?'other':/title|ctrTitle/.test(ph.type)?'title':/body|obj|subTitle/.test(ph.type)||ph.idx!=null?'body':'other';
      const ts=master&&dxDesc(master.x,'txStyles')[0];if(!ph){/* 一般形狀：簡報預設文字樣式 → 形狀樣式的字色 → 自己的 */const dts=dxDesc(pres,'defaultTextStyle')[0];if(dts)chain.push(dts);const fr=dxKid(sp,'style')&&dxDesc(dxKid(sp,'style'),'fontRef')[0];if(fr&&fr.firstElementChild){const c=colorEl(fr.firstElementChild,th);if(c)chain.push(st=>({...st,r:{...st.r,color:c}}));}}else if(ts)chain.push(dxKid(ts,kind==='title'?'titleStyle':kind==='body'?'bodyStyle':'otherStyle'));
      if(ph){const mp=findPh(master&&master.x,ph),lp=findPh(layout&&layout.x,ph);for(const q of[mp,lp])if(q)chain.push(dxDesc(q,'lstStyle')[0]);}
      chain.push(dxDesc(sp,'lstStyle')[0]);return{chain:chain.filter(Boolean),kind};}
    function runSt(rPr,base){const o={...base};if(!rPr)return o;if(rPr.getAttribute('sz'))o.sz=+rPr.getAttribute('sz')/100;if(rPr.getAttribute('b')!=null)o.b=rPr.getAttribute('b')==='1';if(rPr.getAttribute('i')!=null)o.i=rPr.getAttribute('i')==='1';if(rPr.getAttribute('u')&&rPr.getAttribute('u')!=='none')o.u=true;
      const f=fillOf(rPr,th);if(dxKid(rPr,'hlinkClick')){o.color=th.color('hlink')||'#0563c1';o.u=true;}if(f)o.color=f;const lt=dxKid(rPr,'latin'),ea=dxKid(rPr,'ea');const tf=t=>t&&t.getAttribute('typeface');let fa=tf(lt),fe=tf(ea);if(fa&&/^\+mj/.test(fa))fa=(th.fonts.majorFont||{}).l;if(fa&&/^\+mn/.test(fa))fa=(th.fonts.minorFont||{}).l;if(fe&&/^\+mj/.test(fe))fe=(th.fonts.majorFont||{}).e;if(fe&&/^\+mn/.test(fe))fe=(th.fonts.minorFont||{}).e;if(fa)o.fa=fa;if(fe)o.fe=fe;
      if(rPr.getAttribute('baseline'))o.va=+rPr.getAttribute('baseline')>0?'sup':'sub';return o;}
    function paraSt(pPr,base){const o={...base};if(!pPr)return o;const g=k=>pPr.getAttribute(k);if(g('algn'))o.algn=g('algn');if(g('marL')!=null)o.marL=E(g('marL'));if(g('indent')!=null)o.ind=E(g('indent'));
      const sp=(n)=>{const e=dxKid(pPr,n);if(!e)return null;const pc=dxKid(e,'spcPct'),pt=dxKid(e,'spcPts');return pc?{pct:+pc.getAttribute('val')/100000}:pt?{pt:+pt.getAttribute('val')/100}:null;};const ls=sp('lnSpc'),sb=sp('spcBef'),sa=sp('spcAft');if(ls)o.ln=ls;if(sb)o.sb=sb;if(sa)o.sa=sa;
      if(dxKid(pPr,'buNone'))o.bu=null;const bc=dxKid(pPr,'buChar');if(bc)o.bu={ch:dxBullet(bc.getAttribute('char')||'•',(dxKid(pPr,'buFont')||{getAttribute:()=>''}).getAttribute('typeface'))};const an=dxKid(pPr,'buAutoNum');if(an)o.bu={num:an.getAttribute('type')||'arabicPeriod',start:+(an.getAttribute('startAt')||1)};
      const bclr=dxKid(pPr,'buClr');if(bclr&&o.bu)o.bu={...o.bu,color:colorEl(bclr.firstElementChild,th)};const def=dxKid(pPr,'defRPr');if(def)o.r=runSt(def,o.r||{});return o;}
    function textBox(sp,xf,ph,inherit,tsc){const tb=dxKid(sp,'txBody');if(!tb)return;const ps=dxKids(tb,'p');if(!ps.some(p=>dxDesc(p,'t').some(t=>t.textContent)))return;
      const bp=dxKid(tb,'bodyPr')||{getAttribute:()=>null};const ins=(k,d)=>bp.getAttribute(k)!=null?E(bp.getAttribute(k)):d;const L=ins('lIns',7.2),Rr=ins('rIns',7.2),T=ins('tIns',3.6),B=ins('bIns',3.6);
      let anchor=bp.getAttribute('anchor');for(const q of inherit)if(!anchor){const b2=q&&dxDesc(q,'bodyPr')[0];if(b2&&b2.getAttribute('anchor'))anchor=b2.getAttribute('anchor');}anchor=anchor||'t';
      const na=dxDesc(tb,'normAutofit')[0],fsc=na&&na.getAttribute('fontScale')?+na.getAttribute('fontScale')/100000:1,lnr=na&&na.getAttribute('lnSpcReduction')?1-(+na.getAttribute('lnSpcReduction')/100000):1;
      const wrap=bp.getAttribute('wrap')!=='none';const{chain,kind}=textStyleChain(sp,ph);if(!ph&&tsc&&(tsc.color||tsc.b))chain.splice(1,0,st=>({...st,r:{...st.r,...(tsc.color?{color:tsc.color}:{}),...(tsc.b?{b:true}:{})}}));
      const auto=!ph&&!!dxKid(sp,'style'),defSz=kind==='title'?44:kind==='body'?28:18,base={r:{sz:defSz,b:!!(tsc&&tsc.b),color:(tsc&&tsc.color)||(auto&&!tsc?(()=>{const fr=dxDesc(dxKid(sp,'style'),'fontRef')[0];return fr&&fr.firstElementChild?colorEl(fr.firstElementChild,th):null;})():null)||th.color('tx1')||'#000000',fa:(th.fonts[kind==='title'?'majorFont':'minorFont']||{}).l,fe:(th.fonts[kind==='title'?'majorFont':'minorFont']||{}).e},algn:'l',marL:0,ind:0,bu:null};
      const W=xf.w-L-Rr;const lines=[];const counters={};
      for(const p of ps){const pPr=dxKid(p,'pPr'),lvl=+(pPr&&pPr.getAttribute('lvl')||0);let st={...base};for(const c of chain)st=typeof c==='function'?c(st):paraSt(lvlProps(c,lvl),st);st=paraSt(pPr,st);const rb=st.r||base.r;
        const runs=[];for(const c of p.children){if(c.localName==='r'||c.localName==='fld'){const t=dxKid(c,'t');if(t&&t.textContent)runs.push({s:t.textContent,st:runSt(dxKid(c,'rPr'),rb)});}else if(c.localName==='br')runs.push({br:1,st:runSt(dxKid(c,'rPr'),rb)});}
        const endSt=runSt(dxKid(p,'endParaRPr'),rb);const fsz=(runs.find(r=>r.s)||{st:endSt}).st.sz*fsc;
        if(!runs.length){lines.push({h:fsz*1.2*(st.ln&&st.ln.pct||1)*lnr,segs:[],x0:0,w:0,algn:st.algn,sb:0,sa:0});continue;}
        let bul=null;if(st.bu&&runs.some(r=>r.s&&r.s.trim())){if(st.bu.ch)bul=st.bu.ch;else{const k2=lvl;counters[k2]=(counters[k2]==null?st.bu.start:counters[k2]+1);const n=counters[k2],t=st.bu.num;bul=(/alphaLc/.test(t)?String.fromCharCode(96+n):/alphaUc/.test(t)?String.fromCharCode(64+n):/romanLc/.test(t)?dxNum(n,'lowerRoman'):/romanUc/.test(t)?dxNum(n,'upperRoman'):/ea1Cht|cht|chs|ea1Chs/.test(t)?dxNum(n,'chineseCounting'):String(n))+(/ParenR/.test(t)?')':/ParenBoth/.test(t)?')':/Period/.test(t)?'.':'');if(/ParenBoth/.test(t))bul='('+bul;}}else for(const k2 in counters)if(+k2>=lvl)delete counters[k2];
        /* 切單位、換行 */
        const units=[];for(const r of runs){if(r.br){units.push({br:1,st:r.st});continue;}const s2={...r.st,sz:r.st.sz*fsc};const re=/[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\ufe30-\ufe4f\uff00-\uffef]|[^\s\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\ufe30-\ufe4f\uff00-\uffef]+\s*|\s+/g;let m;
          while((m=re.exec(r.s))){const s=m[0],lat=!DX_CJK.test(s),ft={b:s2.b,i:s2.i,serif:dxSerif(lat?s2.fa:s2.fe)};units.push({s,st:s2,ft,lat,w:dxStrW(s,s2.sz*(s2.va?.65:1),ft),wn:dxStrW(s.replace(/\s+$/,''),s2.sz*(s2.va?.65:1),ft)});}}
        let first=true,cur=null;const sb=st.sb?(st.sb.pt!=null?st.sb.pt:st.sb.pct*fsz):0,sa=st.sa?(st.sa.pt!=null?st.sa.pt:st.sa.pct*fsz):0;
        const start=()=>{const x0=st.marL+(first?st.ind:0);cur={segs:[],x0,x:0,avail:(wrap?W:1e6)-st.marL-(first?Math.min(0,st.ind):0)-(first?st.ind:0)+(first&&st.ind<0?0:0),algn:st.algn,sb:first?sb:0,sa:0,mx:0};if(first&&bul){cur.bul={s:bul,st:{...rb,sz:fsz,color:(st.bu&&st.bu.color)||(runs.find(r=>r.s)||{st:rb}).st.color},x:st.marL+st.ind};cur.x0=st.marL;cur.avail=(wrap?W:1e6)-st.marL;}lines.push(cur);first=false;};start();
        for(const u of units){if(u.br){start();continue;}if(cur.x+u.wn>cur.avail+.01&&cur.segs.length&&!(u.s&&DX_NOHEAD.has(u.s[0])&&cur.x+u.wn<=cur.avail+u.st.sz*.6)){/* 標點不放行首：前一個字一起帶下去 */let carry=null;if(u.s&&DX_NOHEAD.has(u.s[0])&&cur.segs.length>1){const lu=cur.segs[cur.segs.length-1];if(lu.s&&lu.s.length===1&&!DX_NOHEAD.has(lu.s)&&/[^\x00-\xff]/.test(lu.s)){carry=cur.segs.pop();cur.x=carry.x;}}start();if(carry){cur.segs.push({...carry,x:0});cur.x=carry.w;}}cur.segs.push({...u,x:cur.x});cur.x+=u.w;cur.mx=Math.max(cur.mx,u.st.sz);}
        lines[lines.length-1].sa=sa;for(const l of lines)if(l.h==null){const mx=l.mx||fsz;l.h=(st.ln?(st.ln.pt!=null?st.ln.pt:mx*1.2*st.ln.pct):mx*1.2)*lnr;}}
      let total=lines.reduce((a,l)=>a+l.h+(l.sb||0)+(l.sa||0),0);let y=anchor==='ctr'?xf.y+T+(xf.h-T-B-total)/2:anchor==='b'?xf.y+xf.h-B-total:xf.y+T;const x0=xf.x+L;
      if(total>xf.h+2&&!na)notes.add('有些文字超出文字方塊（原檔就是這樣，或字型比較寬）');
      for(const l of lines){y+=l.sb||0;const base=y+l.h*.8;let last=l.segs.length-1;while(last>=0&&!l.segs[last].s.trim())last--;const lw=last>=0?l.segs[last].x+l.segs[last].wn:0;const sh=l.algn==='ctr'?(W-l.x0-lw)/2:l.algn==='r'?W-l.x0-lw:0;
        if(l.bul)dxTextMarks(M,l.bul.s,x0+l.bul.x,base,H,l.bul.st.sz,{b:false,i:false,serif:false,color:l.bul.st.color});
        let i=0;while(i<=last){const g=l.segs[i];let s=g.s,j=i+1;while(j<=last&&l.segs[j].st===g.st&&l.segs[j].lat===g.lat){s+=l.segs[j].s;j++;}if(j-1===last)s=s.replace(/\s+$/,'');const fs=g.st.sz*(g.st.va?.65:1),bl=base+(g.st.va==='sup'?-g.st.sz*.33:g.st.va==='sub'?g.st.sz*.12:0),X=x0+l.x0+sh+g.x;
          const w=dxTextMarks(M,s,X,bl,H,fs,{...g.ft,color:g.st.color||'#000000'});if(g.st.u)box(X,bl+fs*.1,w,Math.max(.5,fs*.06),g.st.color);i=j;}
        y+=l.h+(l.sa||0);}}
    function geomFill(sp,xf,phInh){const spPr=dxKid(sp,'spPr');let fill=fillOf(spPr,th),ln=spPr&&dxKid(spPr,'ln'),lc=ln?fillOf(ln,th):undefined,lw=ln&&ln.getAttribute('w')?E(ln.getAttribute('w')):.75;
      const style=dxKid(sp,'style');if(fill===undefined&&style){const fr=dxKid(style,'fillRef');if(fr&&fr.getAttribute('idx')!=='0'&&fr.firstElementChild)fill=colorEl(fr.firstElementChild,th);}if(lc===undefined&&style){const lr=dxKid(style,'lnRef');if(lr&&lr.getAttribute('idx')!=='0'&&lr.firstElementChild)lc=colorEl(lr.firstElementChild,th);}
      if(fill===undefined)for(const q of phInh){const f=q&&fillOf(dxKid(q,'spPr'),th);if(f!==undefined){fill=f;break;}}
      const pg=spPr&&dxDesc(spPr,'prstGeom')[0],geo=pg?pg.getAttribute('prst'):(spPr&&dxDesc(spPr,'custGeom')[0]?'cust':'rect');
      const blip=spPr&&dxDesc(spPr,'blip')[0];let grad=dxKid(spPr,'gradFill')?gradOf(spPr,th):null;
      /* 形狀樣式指到佈景主題的漸層、線粗（2007～2010 的簡報預設就是漸層） */{const fr=dxKid(style,'fillRef'),i=fr?+fr.getAttribute('idx'):0,e=i>0&&th.fs&&th.fs.children[i-1],own=spPr&&[...spPr.children].some(c=>/Fill$/.test(c.localName));if(!own&&e&&e.localName==='gradFill'&&fill){const T2={...th,color:v=>v==='phClr'?fill:th.color(v)};grad=gradOf({children:[e]},T2);}
        const lr=dxKid(style,'lnRef'),j=lr?+lr.getAttribute('idx'):0,q=j>0&&th.ls&&th.ls.children[j-1];if(q&&!(ln&&ln.getAttribute('w')))lw=E(q.getAttribute('w'))||lw;}
      const av={};if(pg)for(const q of dxDesc(pg,'gd')){const m=/^val\s+(-?[\d.]+)/.exec(q.getAttribute('fmla')||'');if(m)av[q.getAttribute('name')]=+m[1];}
      const le=n=>{const e=ln&&dxKid(ln,n),t=e&&e.getAttribute('type');return t&&t!=='none'?{type:t,w:e.getAttribute('w'),len:e.getAttribute('len')}:null;},dh=ln&&dxKid(ln,'prstDash');
      return{fill,lc,lw,geo,blip,grad,av,dash:dh&&dh.getAttribute('val')!=='solid'?dh.getAttribute('val'):'',head:le('headEnd'),tail:le('tailEnd'),cust:spPr&&dxDesc(spPr,'custGeom')[0]};}
    async function drawShape(sp,owner,off){const ph=phOf(sp);let xf=xfrmOf(dxKid(sp,'spPr'));const inh=[];if(ph){const lp=findPh(layout&&layout.x,ph),mp=findPh(master&&master.x,ph);inh.push(lp,mp);if(!xf)xf=xfrmOf(lp&&dxKid(lp,'spPr'))||xfrmOf(mp&&dxKid(mp,'spPr'));}
      if(!xf)return;xf=off(xf);const g=geomFill(sp,xf,inh);
      if(g.grad)rasterShape(xf,g);else if(g.fill||g.lc){if(g.geo==='rect'&&!xf.rot&&!g.dash){if(g.fill)box(xf.x,xf.y,xf.w,xf.h,g.fill);if(g.lc){const w=g.lw;box(xf.x,xf.y-w/2,xf.w,w,g.lc);box(xf.x,xf.y+xf.h-w/2,xf.w,w,g.lc);box(xf.x-w/2,xf.y,w,xf.h,g.lc);box(xf.x+xf.w-w/2,xf.y,w,xf.h,g.lc);}}
        else if(g.geo==='rect'&&g.fill&&!g.lc)box(xf.x,xf.y,xf.w,xf.h,g.fill,xf.rot);
        else if(/^(line|straightConnector1)$/.test(g.geo)&&g.lc){if(!xf.rot&&(xf.h<1||xf.w<1)&&!g.dash&&!g.head&&!g.tail)box(xf.x,xf.y-(xf.h<1?g.lw/2:0),Math.max(xf.w,g.lw),Math.max(xf.h,g.lw),g.lc);else rasterShape(xf,g);}
        else rasterShape(xf,g);}
      if(g.blip){const im=await imgFrom(owner,rid(g.blip));if(im)pushImg(im.url,im.w,im.h,xf.x,xf.y,xf.w,xf.h,xf.rot);}
      const n0=M.length;let tf=xf;if(window.rabyShape&&g.geo!=='rect'){const t=rabyShape.text(g.geo,xf.w,xf.h,g.av);tf={...xf,x:xf.x+(xf.fh?xf.w-t[2]:t[0]),y:xf.y+t[1],w:t[2]-t[0],h:t[3]-t[1]};}textBox(sp,tf,ph,inh);
      /* 形狀有轉的時候，裡面的字跟著轉（v508；以前字是正的） */if(xf.rot)for(let i=n0;i<M.length;i++){const m=M[i],t=-xf.rot*Math.PI/180,X=xf.x+xf.w/2,Y=H-(xf.y+xf.h/2),kx=m.cx!=null?'cx':'x',ky=m.cy!=null?'cy':'y',a=m[kx]-X,b=m[ky]-Y;m[kx]=X+a*Math.cos(t)-b*Math.sin(t);m[ky]=Y+a*Math.sin(t)+b*Math.cos(t);m.a=(m.a||0)+xf.rot;}}
    function rasterShape(xf,g){/* 不是矩形的形狀：畫成圖片。現成圖形的外形在 shared/shapes.js（v508） */
      if(window.rabyShape&&g.geo!=='cust'&&rabyShape.has(g.geo)){const w=Math.max(.01,xf.w),h=Math.max(.01,xf.h),M=Math.max(w,h),co=/allout/.test(g.geo)?M*Math.max(0,...Object.values(g.av).map(v=>Math.abs(v)/1e5-.4),/allout[123]$/.test(g.geo)?.5:.2):0,pad=co+g.lw*(g.head||g.tail?5:1)+1,k=Math.max(.5,Math.min(4,3000/(M+pad*2))),c=mkCanvas(Math.ceil((w+pad*2)*k),Math.ceil((h+pad*2)*k)),x=c.getContext('2d');x.scale(k,k);x.translate(pad,pad);if(xf.fh){x.translate(w,0);x.scale(-1,1);}if(xf.fv){x.translate(0,h);x.scale(1,-1);}
        let f=/^line|onnector\d$/.test(g.geo)?null:g.fill;if(g.grad&&f!==null){if(g.grad.rad)f=x.createRadialGradient(w/2,h/2,0,w/2,h/2,Math.hypot(w,h)/2);else{const a=g.grad.ang*Math.PI/180,dx=Math.cos(a),dy=Math.sin(a),L=(Math.abs(w*dx)+Math.abs(h*dy))/2;f=x.createLinearGradient(w/2-dx*L,h/2-dy*L,w/2+dx*L,h/2+dy*L);}for(const[o,q]of g.grad.st)f.addColorStop(Math.max(0,Math.min(1,o)),q);}
        rabyShape.paint(x,g.geo,w,h,g.av,{fill:f,lc:g.lc,lw:g.lw,dash:g.dash,head:g.head,tail:g.tail});pushImg(c.toDataURL('image/png'),c.width,c.height,xf.x-pad,xf.y-pad,c.width/k,c.height/k,xf.rot);return;}
      const k=2,c=mkCanvas(Math.max(2,xf.w*k+g.lw*k*2),Math.max(2,xf.h*k+g.lw*k*2)),x=c.getContext('2d');x.translate(g.lw*k,g.lw*k);x.scale(k,k);const w=xf.w,h=xf.h;x.beginPath();
      const G=g.geo;if(/ellipse|oval|circle/.test(G))x.ellipse(w/2,h/2,w/2,h/2,0,0,Math.PI*2);else if(/roundRect|snipRoundRect|round/.test(G)){const r=Math.min(w,h)*.1667;x.roundRect?x.roundRect(0,0,w,h,r):x.rect(0,0,w,h);}else if(/triangle|isosceles/.test(G)){x.moveTo(w/2,0);x.lineTo(w,h);x.lineTo(0,h);x.closePath();}else if(G==='rtTriangle'){x.moveTo(0,0);x.lineTo(w,h);x.lineTo(0,h);x.closePath();}
      else if(G==='diamond'){x.moveTo(w/2,0);x.lineTo(w,h/2);x.lineTo(w/2,h);x.lineTo(0,h/2);x.closePath();}else if(/rightArrow/.test(G)){x.moveTo(0,h*.25);x.lineTo(w-h/2,h*.25);x.lineTo(w-h/2,0);x.lineTo(w,h/2);x.lineTo(w-h/2,h);x.lineTo(w-h/2,h*.75);x.lineTo(0,h*.75);x.closePath();}else if(/leftArrow/.test(G)){x.moveTo(w,h*.25);x.lineTo(h/2,h*.25);x.lineTo(h/2,0);x.lineTo(0,h/2);x.lineTo(h/2,h);x.lineTo(h/2,h*.75);x.lineTo(w,h*.75);x.closePath();}
      else if(/line|Connector/.test(G)){x.moveTo(xf.fh?w:0,xf.fv?h:0);x.lineTo(xf.fh?0:w,xf.fv?0:h);}else if(/hexagon/.test(G)){const q=w*.25;x.moveTo(q,0);x.lineTo(w-q,0);x.lineTo(w,h/2);x.lineTo(w-q,h);x.lineTo(q,h);x.lineTo(0,h/2);x.closePath();}else if(/star/.test(G)){const n=/star(\d+)/.exec(G)?+/star(\d+)/.exec(G)[1]:5;for(let i=0;i<n*2;i++){const a=-Math.PI/2+i*Math.PI/n,r=i%2?.38:.5;x.lineTo(w/2+Math.cos(a)*w*r,h/2+Math.sin(a)*h*r);}x.closePath();}
      else if(G==='cust'&&g.cust){for(const pa of dxDesc(g.cust,'path')){const pw=+(pa.getAttribute('w')||0)||w*12700,ph=+(pa.getAttribute('h')||0)||h*12700,sx=w/pw,sy=h/ph,pt=q=>[+(q.getAttribute('x')||0)*sx,+(q.getAttribute('y')||0)*sy];
          for(const c of pa.children){const ps=dxKids(c,'pt').map(pt);if(c.localName==='moveTo'&&ps[0])x.moveTo(...ps[0]);else if(c.localName==='lnTo'&&ps[0])x.lineTo(...ps[0]);else if(c.localName==='cubicBezTo'&&ps.length===3)x.bezierCurveTo(...ps[0],...ps[1],...ps[2]);else if(c.localName==='quadBezTo'&&ps.length===2)x.quadraticCurveTo(...ps[0],...ps[1]);else if(c.localName==='close')x.closePath();}}}
      else{if(G!=='rect')notes.add('有些特殊形狀用方框代替');x.rect(0,0,w,h);}
      if(g.grad&&!/line|Connector/.test(G)){let gr;if(g.grad.rad)gr=x.createRadialGradient(w/2,h/2,0,w/2,h/2,Math.hypot(w,h)/2);else{const a=g.grad.ang*Math.PI/180,dx=Math.cos(a),dy=Math.sin(a),L=(Math.abs(w*dx)+Math.abs(h*dy))/2;gr=x.createLinearGradient(w/2-dx*L,h/2-dy*L,w/2+dx*L,h/2+dy*L);}for(const[o,c]of g.grad.st)gr.addColorStop(Math.max(0,Math.min(1,o)),c);x.fillStyle=gr;x.fill();}else if(g.fill&&!/line|Connector/.test(G)){x.fillStyle=g.fill;x.fill();}if(g.lc){x.strokeStyle=g.lc;x.lineWidth=g.lw;x.stroke();}
      pushImg(c.toDataURL('image/png'),c.width,c.height,xf.x-g.lw,xf.y-g.lw,xf.w+g.lw*2,xf.h+g.lw*2,xf.rot);}
    async function drawPic(pic,owner,off){let xf=xfrmOf(dxKid(pic,'spPr'));const ph=phOf(pic);if(!xf&&ph){const lp=findPh(layout&&layout.x,ph);xf=xfrmOf(lp&&dxKid(lp,'spPr'));}if(!xf)return;xf=off(xf);const bf=dxKid(pic,'blipFill'),blip=bf&&dxDesc(bf,'blip')[0];if(!blip)return;
      if(dxDesc(pic,'videoFile').length||dxDesc(pic,'audioFile').length)notes.add('影片、聲音只留下封面圖');const im=await imgFrom(owner,rid(blip),dxKid(bf,'srcRect'));if(im)pushImg(im.url,im.w,im.h,xf.x,xf.y,xf.w,xf.h,xf.rot);}
    async function drawTable(gf,xf){const tbl=dxDesc(gf,'tbl')[0];if(!tbl)return;const cols=dxDesc(tbl,'gridCol').map(g=>E(g.getAttribute('w')));let y=xf.y;
      /* 表格樣式：tableStyles.xml 有寫就照寫的，沒有（PowerPoint 內建樣式）就用「中等樣式 2」：標題列主色、白字粗體，其他列淡色交錯、白色格線 */
      const tp=dxKid(tbl,'tblPr'),sid=(dxKid(tp,'tableStyleId')||{textContent:''}).textContent.trim(),flag=k=>tp&&tp.getAttribute(k)==='1';let TS=null;
      {const tsx=dxXml(await z.text('ppt/tableStyles.xml'));const def=tsx&&dxDesc(tsx,'tblStyle').find(t=>t.getAttribute('styleId')===sid);
        const part=(e,n)=>{const q=e&&dxKid(e,n);if(!q)return null;const tcS=dxKid(q,'tcStyle'),tx=dxKid(q,'tcTxStyle');return{fill:tcS?fillOf(dxKid(tcS,'fill'),th):undefined,color:tx&&tx.firstElementChild&&/Clr$/.test(tx.lastElementChild&&tx.lastElementChild.localName||'')?colorEl(tx.lastElementChild,th):undefined,b:tx&&tx.getAttribute('b')==='on'};};
        if(def)TS={whole:part(def,'wholeTbl'),band:part(def,'band1H'),first:part(def,'firstRow'),line:'#ffffff'};
        else if(sid||flag('firstRow')){const ac=th.color('accent1')||'#4472c4',mix=(c,t)=>'#'+[1,3,5].map(i=>Math.round(parseInt(c.slice(i,i+2),16)+(255-parseInt(c.slice(i,i+2),16))*t).toString(16).padStart(2,'0')).join('');TS={whole:{fill:mix(ac,.8)},band:{fill:mix(ac,.6)},first:{fill:ac,color:'#ffffff',b:true},line:'#ffffff'};}}
      let ri=0;for(const tr of dxKids(tbl,'tr')){const h=E(tr.getAttribute('h'));let x=xf.x,ci=0;let rh=h;const cells=[];
        for(const tc of dxKids(tr,'tc')){const span=+(tc.getAttribute('gridSpan')||1),w=cols.slice(ci,ci+span).reduce((a,b)=>a+b,0);if(tc.getAttribute('hMerge')==='1'||tc.getAttribute('vMerge')==='1'){x+=w;ci+=span;continue;}const tcPr=dxKid(tc,'tcPr');let fl=fillOf(tcPr,th),tsc=null;if(fl===undefined&&TS){const isF=ri===0&&flag('firstRow'),band=flag('bandRow')&&((ri-(flag('firstRow')?1:0))%2===0);tsc=isF?TS.first:band&&TS.band?TS.band:TS.whole;fl=tsc&&tsc.fill!==undefined?tsc.fill:(TS.whole&&TS.whole.fill);}cells.push({tc,x,w,fill:fl,tcPr,tsc});x+=w;ci+=span;}
        for(const c of cells){if(c.fill)box(c.x,y,c.w,rh,c.fill);const fake=c.tc;const sp={localName:'sp'};textBox(c.tc,{x:c.x,y,w:c.w,h:rh},null,[],c.tsc);if(TS&&TS.line){box(c.x,y-.5,c.w,1,TS.line);box(c.x+c.w-.5,y,1,rh,TS.line);}
          for(const[s,ln]of[['T','lnT'],['B','lnB'],['L','lnL'],['R','lnR']]){const e=c.tcPr&&dxKid(c.tcPr,ln);if(!e)continue;const col=fillOf(e,th),w=e.getAttribute('w')?E(e.getAttribute('w')):.75;if(!col)continue;if(s==='T')box(c.x,y-w/2,c.w,w,col);if(s==='B')box(c.x,y+rh-w/2,c.w,w,col);if(s==='L')box(c.x-w/2,y,w,rh,col);if(s==='R')box(c.x+c.w-w/2,y,w,rh,col);}}
        y+=rh;ri++;}}
    async function drawChart(gf,owner,xf){const ce=dxDesc(gf,'chart')[0],r=ce&&owner.r.get(rid(ce));if(!r)return false;const cx=dxXml(await z.text(r.path));if(!cx)return false;
      const cv=rabyChart(cx,xf.w,xf.h,['accent1','accent2','accent3','accent4','accent5','accent6'].map(k=>th.color(k)).filter(Boolean),el=>colorEl(el,th));if(!cv)return false;notes.add('圖表轉成圖片（看起來接近原本，字不能搜尋）');pushImg(cv.toDataURL('image/png'),cv.width,cv.height,xf.x,xf.y,xf.w,xf.h,0);return true;}
    async function drawDiagram(gf,owner,xf){/* SmartArt：用 PowerPoint 存檔時一起存的「畫好的樣子」（drawing 檔） */const ri=dxDesc(gf,'relIds')[0];if(!ri)return false;const dm=[...ri.attributes].find(a=>a.localName==='dm');const dr=dm&&owner.r.get(dm.value);if(!dr)return false;
      const dx=dxXml(await z.text(dr.path));const ext=dx&&dxDesc(dx,'dataModelExt')[0];const rel=ext&&owner.r.get(ext.getAttribute('relId'));if(!rel)return false;const d=await load(rel.path);const tree=d.x&&dxDesc(d.x,'spTree')[0];if(!tree)return false;
      await walk(tree,d,q=>({...q,x:q.x+xf.x,y:q.y+xf.y}),false);return true;}
    async function walk(tree,owner,off,skipPh){if(!tree)return;for(const e of tree.children){const ln=e.localName;
        if(ln==='sp'){if(skipPh&&phOf(e))continue;await drawShape(e,owner,off);}
        else if(ln==='pic'){if(skipPh&&phOf(e))continue;await drawPic(e,owner,off);}
        else if(ln==='cxnSp')await drawShape(e,owner,off);
        else if(ln==='grpSp'){const gx=dxDesc(dxKid(e,'grpSpPr'),'xfrm')[0];let o2=off;if(gx){const o=dxKid(gx,'off'),ex=dxKid(gx,'ext'),co=dxKid(gx,'chOff'),ce=dxKid(gx,'chExt');if(o&&ex&&co&&ce){const ox=E(o.getAttribute('x')),oy=E(o.getAttribute('y')),sx=E(ex.getAttribute('cx'))/(E(ce.getAttribute('cx'))||1),sy=E(ex.getAttribute('cy'))/(E(ce.getAttribute('cy'))||1),cx=E(co.getAttribute('x')),cy=E(co.getAttribute('y'));
              const gr=+(gx.getAttribute('rot')||0)/60000,gw=E(ex.getAttribute('cx')),gh=E(ex.getAttribute('cy')),fh=gx.getAttribute('flipH')==='1',fv=gx.getAttribute('flipV')==='1';
              o2=xf=>{let q={...xf,x:ox+(xf.x-cx)*sx,y:oy+(xf.y-cy)*sy,w:xf.w*sx,h:xf.h*sy};/* 轉 90 度左右的東西，寬高跟著群組的另一個方向縮放 */if(Math.abs(sx-sy)>1e-6&&Math.abs(Math.abs(((xf.rot||0)%180+180)%180-90))<45){const mx=ox+(xf.x+xf.w/2-cx)*sx,my=oy+(xf.y+xf.h/2-cy)*sy;q.w=xf.w*sy;q.h=xf.h*sx;q.x=mx-q.w/2;q.y=my-q.h/2;}
                if(fh){q.x=2*ox+gw-q.x-q.w;q.fh=!q.fh;q.rot=-(q.rot||0);}if(fv){q.y=2*oy+gh-q.y-q.h;q.fv=!q.fv;q.rot=-(q.rot||0);}if(gr){const t=gr*Math.PI/180,X=ox+gw/2,Y=oy+gh/2,a=q.x+q.w/2-X,b=q.y+q.h/2-Y;q.x=X+a*Math.cos(t)-b*Math.sin(t)-q.w/2;q.y=Y+a*Math.sin(t)+b*Math.cos(t)-q.h/2;q.rot=(q.rot||0)+gr;}return off(q);};}}await walk(e,owner,o2,skipPh);}
        else if(ln==='graphicFrame'){const xf=(()=>{const x=dxKid(e,'xfrm');if(!x)return null;const o=dxKid(x,'off'),ex=dxKid(x,'ext');return off({x:E(o.getAttribute('x')),y:E(o.getAttribute('y')),w:E(ex.getAttribute('cx')),h:E(ex.getAttribute('cy')),rot:0});})();const uri=(dxDesc(e,'graphicData')[0]||{getAttribute:()=>''}).getAttribute('uri')||'';
          if(/table/.test(uri)&&xf)await drawTable(e,xf);else if(/diagram/.test(uri)&&xf&&await drawDiagram(e,owner,xf));else if(/chart/.test(uri)&&xf&&await drawChart(e,owner,xf));else if(xf){notes.add('圖表、SmartArt 沒辦法轉，那裡會是灰色方框');box(xf.x,xf.y,xf.w,xf.h,'#eeeeee');}}
        else if(ln==='AlternateContent'){const ch=dxKid(e,'Choice')||dxKid(e,'Fallback');if(ch)await walk(ch,owner,off,skipPh);}}}
    const id=v=>v;const showM=dxDesc(slide.x,'sld')[0]?.getAttribute('showMasterSp')!=='0'&&dxDesc(layout&&layout.x,'sldLayout')[0]?.getAttribute('showMasterSp')!=='0';
    if(master&&showM)await walk(dxDesc(master.x,'spTree')[0],master,id,true);if(layout&&dxDesc(slide.x,'sld')[0]?.getAttribute('showMasterSp')!=='0')await walk(dxDesc(layout.x,'spTree')[0],layout,id,true);
    await walk(dxDesc(slide.x,'spTree')[0],slide,id,false);
    if(dxDesc(slide.x,'timing').length)notes.add('動畫、轉場效果不會轉（PDF 是靜態的）');}
  if(!pages.length)throw new Error('這個簡報沒有投影片');
  return{pages,notes:[...notes]};}

/* ---------- v61 實測：點哪裡游標就在哪裡、加文字跟著旁邊的字大小字型、簽名自動放到簽名線上 ---------- */
function pdfCaretAt(m,inp,p){const t=m.text||'';if(!t)return 0;const u=(p[0]-m.x)*m.cos+(p[1]-m.y)*m.sin;if(u<=0)return 0;if(u>=m.len)return t.length;
  const c=pdfCaretAt.cx||(pdfCaretAt.cx=document.createElement('canvas').getContext('2d'));const cs=getComputedStyle(inp);c.font=`${cs.fontWeight} 100px ${cs.fontFamily}`;
  const full=c.measureText(t).width||1,k=m.len/full;let best=0,bd=1e9;for(let i=0;i<=t.length;i++){const x=c.measureText(t.slice(0,i)).width*k,d=Math.abs(x-u);if(d<bd){bd=d;best=i;}}return best;}
function pdfNearStyle(p){const L=(E.lines||[]).filter(l=>!l.vert&&Math.abs(l.sin)<.05&&l.size>3);if(!L.length)return null;let best=null,bd=1e9;
  for(const l of L){const dy=Math.abs(p[1]-(l.y+l.size*.35)),dx=p[0]<l.x?l.x-p[0]:p[0]>l.x+l.len?p[0]-l.x-l.len:0,d=dy*2+dx*.3;if(d<bd){bd=d;best=l;}}if(!best||bd>best.size*8)return null;
  const F=lineFonts(best)[0]||{};
  const same=Math.abs(p[1]-(best.y+best.size*.35))<best.size*.9;/* 點在同一行上：基準線對齊那一行 */
  return{size:Math.round(best.size*10)/10,color:best.color||'#000000',font:F.serif?'serif':'sans',bold:!!F.bold,snapY:same?best.y:null};}
function pdfSignSpot(item){const isSig=item.kind!=='stamp',re=isSig?/(簽名|簽章|簽署|簽收|立約人|signature|signed by|sign here)/i:/(蓋章|用印|印鑑|stamp|seal)/i;
  const L=(E.lines||[]).filter(l=>!l.vert&&Math.abs(l.sin)<.05&&re.test(l.text));if(!L.length)return null;
  /* 有多個就挑畫面上看得到、最下面那個沒被簽過的；先用第一個 */
  const used=(A.items[E.i].marks||[]).filter(m=>m.k==='img'||m.k==='ink');const l=L.find(l=>!used.some(m=>Math.abs(m.cy-l.y)<l.size*2&&m.cx>l.x&&m.cx<l.x+l.len))||L[0];
  const t=l.text,mt=t.match(re),after=mt.index+mt[0].length,us=/[_＿]{3,}|[.．…]{4,}/g;us.lastIndex=after;let u=us.exec(t);
  const fx=i=>l.x+l.len*i/t.length;let x0,x1;if(u){x0=fx(u.index);x1=fx(u.index+u[0].length);}else{x0=fx(after)+l.size*.6;x1=x0+l.size*9;}
  const w=Math.max(70,Math.min(200,(x1-x0)*1.05));return{c:[(x0+x1)/2,l.y],w,lift:isSig?.38:.1,label:mt[0]};}

/* v63 書籤：合併多個檔案時，每個檔案（連續的頁）做一個書籤，名稱＝檔名，點了跳到那個檔案的第一頁。只有一個來源檔案就不做。 */
function pdfHexStr(t){let h='FEFF';for(const ch of String(t)){const c=ch.codePointAt(0);if(c>0xffff){const v=c-0x10000;h+=(0xd800+(v>>10)).toString(16).padStart(4,'0')+(0xdc00+(v&0x3ff)).toString(16).padStart(4,'0');}else h+=c.toString(16).padStart(4,'0');}return '<'+h.toUpperCase()+'>';}
function bookmarkRuns(items,files){const runs=[];items.forEach((it,i)=>{if(it.fi===-1)return;const f=it.fi;const nm=(it.src&&it.src.name)||((files||[])[f]||{}).name||('檔案 '+(f+1));if(!runs.length||runs[runs.length-1].fi!==f)runs.push({fi:f,page:i,title:String(nm).replace(/\.(pdf|docx|xlsx|pptx|jpe?g|png|webp)$/i,'')});});return new Set(runs.map(r=>r.fi)).size>1?runs:[];}
function outlineObjs(W,items,nums,opt){const runs=bookmarkRuns(items,opt.files);if(!runs.length)return '';const root=W.alloc(),ids=runs.map(()=>W.alloc());
  runs.forEach((r,i)=>W.set(ids[i],[`<< /Title ${pdfHexStr(r.title)} /Parent ${root} 0 R${i?` /Prev ${ids[i-1]} 0 R`:''}${i<runs.length-1?` /Next ${ids[i+1]} 0 R`:''} /Dest [${nums[r.page]} 0 R /Fit] >>`]));
  W.set(root,[`<< /Type /Outlines /First ${ids[0]} 0 R /Last ${ids[ids.length-1]} 0 R /Count ${runs.length} >>`]);return ` /Outlines ${root} 0 R /PageMode /UseOutlines`;}
reg('bookmarks.set','合併時每個檔案做一個書籤（開／關）','on（true、false）',a=>{A.bm=a.on!==false;const c=document.getElementById('bmOn');if(c)c.checked=A.bm;return{runs:bookmarkRuns(A.items,A.files).map(r=>({title:r.title,page:r.page+1}))};});
/* v63 插入空白頁：放在勾選的最後一頁後面（沒勾就放最後），大小跟前一頁一樣 */
function itemSize(it){if(!it)return[595.28,841.89];try{if(it.src.type==='pdf'){const b=it.src.page.doc.box(it.src.page),m=b.cb||b.mb,w=m[2]-m[0],h=m[3]-m[1],r=((b.rot||0)+(it.rot||0))%180;return r?[h,w]:[w,h];}if(it.src.blank)return it.rot%180?[it.src.h,it.src.w]:[it.src.w,it.src.h];}catch(e){}return[595.28,841.89];}
function blankItem(w,h){const c=document.createElement('canvas'),k=120/Math.max(w,h);c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(h*k));const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);return{id:uid++,src:{type:'img',blank:true,w,h,name:'空白頁',thumb:c.toDataURL()},rot:0,fi:-1,pi:0,marks:[]};}
function insertBlank(after,n){const idx=after!=null?after:(A.sel.size?Math.max(...A.items.map((it,i)=>A.sel.has(it.id)?i:-1)):A.items.length-1);const[w,h]=itemSize(A.items[idx]||A.items[A.items.length-1]);const add=[];for(let i=0;i<(n||1);i++)add.push(blankItem(w,h));A.items.splice(idx+1,0,...add);return idx+2;}
(()=>{const b=document.createElement('button');b.id='bBlank';b.textContent='插入空白頁';b.title='加在勾選的頁後面（沒勾就加在最後），大小跟前一頁一樣';const r=document.getElementById('bRev');if(r)r.after(b);
  b.onclick=()=>{if(!A.items.length)return toast('先加入檔案');const at=insertBlank();commit();toast('已在第 '+at+' 頁插入空白頁');};})();
reg('page.insertBlank','插入空白頁','after（插在第幾頁後面，0＝最前面，不給＝勾選的頁後面或最後）, count（幾頁，預設 1）',a=>{if(!A.items.length)throw new Error('還沒有加入檔案');const n=Math.max(1,Math.min(50,Math.round(+a.count||1)));const at=insertBlank(a.after!=null?clamp(Math.round(+a.after),0,A.items.length)-1:null,n);return{page:at,total:A.items.length};});
/* v77：做表單欄位（像 Acrobat 的「準備表單」）：編輯畫面「做表單欄位」拖一個框＝{k:'fld',ft:'text'|'multi'|'check',name,cx,cy,w,h}，
   匯出時 annotObjs() 用 fldWidget() 寫成真的 AcroForm 欄位（欄位和 Widget 合在同一個物件，附外觀），Catalog 的 AcroForm 會加進去。 */
function fldFonts(W){if(!W._fo)W._fo={helv:W.add(['<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>']),zadb:W.add(['<< /Type /Font /Subtype /Type1 /BaseFont /ZapfDingbats >>'])};return W._fo;}
function fldWidget(W,m,pageNum){const fo=fldFonts(W),x0=m.cx-m.w/2,y0=m.cy-m.h/2,x1=x0+m.w,y1=y0+m.h,R=`[${fx(x0)} ${fx(y0)} ${fx(x1)} ${fx(y1)}]`,w=fx(m.w),h=fx(m.h);
  const box=`q 1 g 0 0 ${w} ${h} re f 0.55 0.55 0.55 RG 0.75 w 0.375 0.375 ${fx(m.w-.75)} ${fx(m.h-.75)} re S Q\n`;
  if(m.ft==='radio')return radioWidget(W,m,pageNum,R);
  if(m.ft==='combo'){const ap=W.stream(`/Type /XObject /Subtype /Form /BBox [0 0 ${w} ${h}] /Resources << /Font << /Helv ${fo.helv} 0 R >> >>`,enc(box+`q 0.4 g ${fx(m.w-m.h*.75)} ${fx(m.h*.62)} m ${fx(m.w-m.h*.25)} ${fx(m.h*.62)} l ${fx(m.w-m.h*.5)} ${fx(m.h*.32)} l f Q\n/Tx BMC EMC\n`));
    const opts=(m.opts||[]).map(o=>pdfText(o)).join(' ');
    return W.add([`<< /Type /Annot /Subtype /Widget /FT /Ch /Ff 131072 /T ${pdfText(m.name)} /Opt [${opts}] /V () /Rect ${R} /F 4 /P ${pageNum} 0 R /DA (/Helv 0 Tf 0 g) /MK << /BC [0.55 0.55 0.55] /BG [1 1 1] >> /AP << /N ${ap} 0 R >> >>`]);}
  if(m.ft==='check'){const sz=Math.min(m.w,m.h)*.8,on=W.stream(`/Type /XObject /Subtype /Form /BBox [0 0 ${w} ${h}] /Resources << /Font << /ZaDb ${fo.zadb} 0 R >> >>`,enc(box+(()=>{const W2=m.w,H2=m.h,k=Math.min(W2,H2);const P=(u,v)=>fx(W2/2+(u-.5)*k*.8)+' '+fx(H2/2+(v-.5)*k*.8);return`q 0 G ${fx(Math.max(1,k*.12))} w 1 J 1 j ${P(.12,.52)} m ${P(.4,.2)} l ${P(.9,.85)} l S Q\n`;})())),off=W.stream(`/Type /XObject /Subtype /Form /BBox [0 0 ${w} ${h}]`,enc(box));
    return W.add([`<< /Type /Annot /Subtype /Widget /FT /Btn /T ${pdfText(m.name)} /V /Off /AS /Off /Rect ${R} /F 4 /P ${pageNum} 0 R /DA (/ZaDb 0 Tf 0 g) /MK << /BC [0.55 0.55 0.55] /BG [1 1 1] /CA (4) >> /AP << /N << /Yes ${on} 0 R /Off ${off} 0 R >> >> >>`]);}
  const ap=W.stream(`/Type /XObject /Subtype /Form /BBox [0 0 ${w} ${h}] /Resources << /Font << /Helv ${fo.helv} 0 R >> >>`,enc(box+'/Tx BMC EMC\n'));
  const _n=W.add([`<< /Type /Annot /Subtype /Widget /FT /Tx /T ${pdfText(m.name)}${(m.ft==='multi'?4096:0)|(m.calc?1:0)?' /Ff '+((m.ft==='multi'?4096:0)|(m.calc?1:0)):''} /V () /Rect ${R} /F 4 /P ${pageNum} 0 R /DA (/Helv 0 Tf 0 g) /MK << /BC [0.55 0.55 0.55] /BG [1 1 1] >> /AP << /N ${ap} 0 R >>${window.pdfFldAA?pdfFldAA(m):''} >>`]);if(m.calc)(W._calc=W._calc||[]).push({n:_n,name:m.name});return _n;}
function allFldNames(){const n=new Set();A.items.forEach(it=>(it.marks||[]).forEach(m=>{if(m.k==='fld')n.add(m.name);}));return n;}
function fldName(ft){const base=ft==='check'?'勾選':ft==='multi'?'多行文字':ft==='radio'?'單選':ft==='combo'?'下拉選單':'文字',used=allFldNames();let i=1;while(used.has(base+i))i++;return base+i;}
async function fldRename(idx){const it=A.items[E.i],m=it.marks[idx];if(!m)return;
  if(m.ft==='combo'||m.ft==='radio'){const w=await rabyChoose('要改什麼？',m.ft==='combo'?[['name','名字'],['opts','選項']]:[['grp','這一組的名字'],['val','這個選項的值']]);if(!w)return;
    if(w==='opts')return fldOpts(it,m);if(w==='val'){const v=await rabyAsk('這個選項的值（填表後會記成這個）',m.val||'');if(v==null||!String(v).trim())return;const nv=String(v).trim().slice(0,40);if(radioVals(m.name).has(nv)&&nv!==m.val)return toast('這一組已經有「'+nv+'」');const list=it.marks.slice();list[idx]={...m,val:nv};setMarks(list,true);commit();renderMarksDom();return;}
    if(w==='grp'){const v=await rabyAsk('這一組單選的名字（同一組只能選一個）',m.name);if(v==null)return;const nv=String(v).trim().slice(0,60);if(!nv||nv===m.name)return;if(allFldNames().has(nv)&&!radioGroups().has(nv))return toast('已經有叫「'+nv+'」的別種欄位');const old=m.name;A.items.forEach(t=>{if((t.marks||[]).some(x=>x.k==='fld'&&x.ft==='radio'&&x.name===old))t.marks=t.marks.map(x=>x.k==='fld'&&x.ft==='radio'&&x.name===old?{...x,name:nv}:x);});E.radioGrp=nv;commit();renderMarksDom();return;}}const v=await rabyAsk('欄位名稱（填完表單後用來辨認是哪一格，不會印出來）',m.name);if(v==null)return;const nv=String(v).trim().slice(0,60);if(!nv)return;
  if(nv!==m.name&&allFldNames().has(nv))return toast('已經有一個叫「'+nv+'」的欄位，換個名字');const list=it.marks.slice();list[idx]={...m,name:nv};setMarks(list,true);commit();renderMarksDom();}
(function(){
  const _sm=setMode;setMode=async function(m){_sm.apply(this,arguments);if(m!=='fld')return;
    $('#edHint')&&($('#edHint').textContent='在頁面上拖一個框，做成可以填的欄位。點兩下欄位改名字。匯出後用任何 PDF 閱讀器都能填。');
    const v=await rabyChoose('要做哪一種欄位？',[['text','一行文字','姓名、電話、日期'],['multi','多行文字','備註、意見'],['check','勾選框','同意、是否']],{def:['text','multi','check'].indexOf(E.fldType||'text')});if(v)E.fldType=v;else setMode('move');};
  reg('form.addField','做一個可以填的表單欄位（像 Acrobat 準備表單）','page（第幾頁，1 起算，預設目前這頁）, type（text／multi／check）, name, x, y, w, h（單位 pt，從頁面左上角算）',a=>{const i=a.page?(+a.page-1):(E.i||0),it=A.items[i];if(!it)throw new Error('沒有第 '+(i+1)+' 頁');
    const ft=['text','multi','check'].includes(a.type)?a.type:'text',[PW,PH]=itemSize(it),w=+a.w||(ft==='check'?14:180),h=+a.h||(ft==='check'?14:ft==='multi'?60:20),x=a.x!=null?+a.x:72,y=a.y!=null?+a.y:72;
    const name=a.name?String(a.name):fldName(ft);if(allFldNames().has(name))throw new Error('已經有叫「'+name+'」的欄位');
    it.marks=[...(it.marks||[]),{k:'fld',ft,name,cx:x+w/2,cy:PH-y-h/2,w,h,a:0}];commit();if(typeof renderMarksDom==='function'&&E.i===i&&E.on)renderMarksDom();return name;});
  reg('form.newFields','列出自己做的表單欄位','',()=>{const out=[];A.items.forEach((it,i)=>(it.marks||[]).forEach(m=>{if(m.k==='fld')out.push({page:i+1,type:m.ft,name:m.name});}));return out;});
})();

/* v84：表單欄位多了「單選」（同一組只能選一個，PDF 的 Radio：一個上層欄位＋每個選項一個 Widget）和「下拉選單」（Combo，/Opt 選項）。
   單選的上層欄位在 fldFinish() 才寫（要等所有頁的選項都收齊）；選項的狀態名稱用 UTF-8 加 #XX 編成 PDF 名稱。 */
function pdfName(t){return '/'+[...new TextEncoder().encode(String(t))].map(b=>(b>0x20&&b<0x7f&&!'#()<>[]{}/%'.includes(String.fromCharCode(b)))?String.fromCharCode(b):'#'+b.toString(16).padStart(2,'0')).join('');}
function radioGroups(){const g=new Set();A.items.forEach(it=>(it.marks||[]).forEach(m=>{if(m.k==='fld'&&m.ft==='radio')g.add(m.name);}));return g;}
function radioVals(name){const v=new Set();A.items.forEach(it=>(it.marks||[]).forEach(m=>{if(m.k==='fld'&&m.ft==='radio'&&m.name===name)v.add(m.val);}));return v;}
function radioVal(name){const v=radioVals(name);let i=1;while(v.has('選項'+i))i++;return '選項'+i;}
function radioWidget(W,m,pageNum,R){const g=(W._radio=W._radio||new Map());let e=g.get(m.name);if(!e){e={num:W.alloc(),kids:[],name:m.name};g.set(m.name,e);(W._flds=W._flds||[]).push(e.num);}
  const w=fx(m.w),h=fx(m.h),k=Math.min(m.w,m.h),cx=m.w/2,cy=m.h/2,K=.5523;
  const circ=(r)=>`${fx(cx+r)} ${fx(cy)} m ${fx(cx+r)} ${fx(cy+r*K)} ${fx(cx+r*K)} ${fx(cy+r)} ${fx(cx)} ${fx(cy+r)} c ${fx(cx-r*K)} ${fx(cy+r)} ${fx(cx-r)} ${fx(cy+r*K)} ${fx(cx-r)} ${fx(cy)} c ${fx(cx-r)} ${fx(cy-r*K)} ${fx(cx-r*K)} ${fx(cy-r)} ${fx(cx)} ${fx(cy-r)} c ${fx(cx+r*K)} ${fx(cy-r)} ${fx(cx+r)} ${fx(cy-r*K)} ${fx(cx+r)} ${fx(cy)} c`;
  const ring=`q 1 g ${circ(k/2-.5)} f 0.55 0.55 0.55 RG 0.75 w ${circ(k/2-.5)} S Q\n`;
  const off=W.stream(`/Type /XObject /Subtype /Form /BBox [0 0 ${w} ${h}]`,enc(ring)),on=W.stream(`/Type /XObject /Subtype /Form /BBox [0 0 ${w} ${h}]`,enc(ring+`q 0 g ${circ(k*.22)} f Q\n`));
  const st=pdfName(m.val||'選項');const n=W.add([`<< /Type /Annot /Subtype /Widget /Parent ${e.num} 0 R /Rect ${R} /F 4 /P ${pageNum} 0 R /AS /Off /MK << /BC [0.55 0.55 0.55] /BG [1 1 1] /CA (l) >> /AP << /N << ${st} ${on} 0 R /Off ${off} 0 R >> /D << ${st} ${on} 0 R /Off ${off} 0 R >> >> >>`]);e.kids.push(n);return n;}
function fldFinish(W){if(!W._radio)return;for(const e of W._radio.values()){if(W.objs[e.num])continue;W.objs[e.num]=[`<< /FT /Btn /Ff 49152 /T ${pdfText(e.name)} /V /Off /DA (/ZaDb 0 Tf 0 g) /Kids [${e.kids.map(n=>n+' 0 R').join(' ')}] >>`];}}
async function fldOpts(it,m){const v=await rabyAsk('下拉選單的選項（用逗號或「、」分開）',(m.opts||['選項一','選項二','選項三']).join('、'));if(v==null)return;const o=String(v).split(/[,，、\n]/).map(x=>x.trim()).filter(Boolean).slice(0,100);if(!o.length)return toast('至少要一個選項');
  const idx=it.marks.indexOf(m);if(idx<0)return;const list=it.marks.slice();list[idx]={...m,opts:o};it.marks=list;commit();if(typeof renderMarksDom==='function'&&E.on)renderMarksDom();toast('已設定 '+o.length+' 個選項');}
(function(){
  const _sm=setMode;setMode=async function(m){if(m!=='fld')return _sm.apply(this,arguments);
    /* 用新的選單取代 v77 的（多了單選、下拉） */
    const _rc=window.rabyChoose;window.rabyChoose=async function(q,opts,o){if(q==='要做哪一種欄位？'){window.rabyChoose=_rc;const g=E.radioGrp&&radioGroups().has(E.radioGrp)?E.radioGrp:null;
        const list=[['text','一行文字','姓名、電話、日期'],['multi','多行文字','備註、意見'],['check','勾選框','同意、是否'],['radio','單選（新的一組）','男／女、方案 A／B，一組只能選一個'],['combo','下拉選單','從清單挑一個']];if(g)list.splice(4,0,['radio+','單選（加到「'+g+'」）','同一組再加一個選項']);
        const v=await _rc.call(this,q,list,{def:Math.max(0,list.findIndex(x=>x[0]===(E.fldType||'text')))});if(v==='radio')E.radioGrp=null;return v==='radio+'?'radio':v;}return _rc.apply(this,arguments);};
    try{return await _sm.apply(this,arguments);}finally{window.rabyChoose=_rc;}};
  const C=CMDS['form.addField'];if(C){const run0=C.run;C.params='page, type（text／multi／check／radio／combo）, name（單選＝組名，同一組用同一個名字）, value（單選這個選項的值）, options（下拉的選項陣列）, x, y, w, h（pt，從左上角）';
    C.run=a=>{if(a.type!=='radio'&&a.type!=='combo')return run0(a);const i=a.page?(+a.page-1):(E.i||0),it=A.items[i];if(!it)throw new Error('沒有第 '+(i+1)+' 頁');const ft=a.type,[PW,PH]=itemSize(it);
      const w=+a.w||(ft==='radio'?14:160),h=+a.h||(ft==='radio'?14:20),x=a.x!=null?+a.x:72,y=a.y!=null?+a.y:72;let name=a.name?String(a.name):(ft==='radio'?(E.radioGrp||fldName('radio')):fldName(ft));
      if(ft==='combo'&&allFldNames().has(name))throw new Error('已經有叫「'+name+'」的欄位');if(ft==='radio'&&allFldNames().has(name)&&!radioGroups().has(name))throw new Error('「'+name+'」已經是別種欄位');
      const m={k:'fld',ft,name,cx:x+w/2,cy:PH-y-h/2,w,h,a:0};if(ft==='radio'){E.radioGrp=name;m.val=a.value?String(a.value):radioVal(name);if(radioVals(name).has(m.val))throw new Error('這一組已經有「'+m.val+'」');}else m.opts=(Array.isArray(a.options)?a.options:['選項一','選項二']).map(String);
      it.marks=[...(it.marks||[]),m];commit();if(typeof renderMarksDom==='function'&&E.i===i&&E.on)renderMarksDom();return name;};}
})();

/* v87：步驟記錄（F9／「步驟」按鈕，shared/history.js）。PDF 的頁面物件很大，所以只比對頁面順序、旋轉、記號陣列（換新陣列才算改）、浮水印、頁碼、表單值。 */
(function(){
  function label(a,b){if(!a)return'開始';const ia=a.items.map(i=>i.id),ib=b.items.map(i=>i.id);
    if(ib.length>ia.length)return'加入 '+(ib.length-ia.length)+' 頁';if(ib.length<ia.length)return'刪除 '+(ia.length-ib.length)+' 頁';if(ia.join()!==ib.join())return'調整頁面順序';
    const A0=new Map(a.items.map(i=>[i.id,i]));let rot=0,mk=0,pg=0;b.items.forEach((x,k)=>{const y=A0.get(x.id);if(!y)return;if(y.rot!==x.rot)rot++;if(y.marks!==x.marks){mk++;pg=k+1;}});
    if(rot)return'旋轉 '+rot+' 頁';if(mk)return mk>1?'編輯 '+mk+' 頁':'編輯第 '+pg+' 頁';
    if(JSON.stringify(a.wm)!==JSON.stringify(b.wm))return'浮水印';if(JSON.stringify(a.pn)!==JSON.stringify(b.pn))return'頁碼';
    const fa=JSON.stringify([...a.fills].map(([d,o])=>o)),fb=JSON.stringify([...b.fills].map(([d,o])=>o));if(fa!==fb)return'填表單';if(a.img!==b.img)return'圖片設定';return null;}
  const _c=commit;commit=function(){const prev=hist[hi];_c.apply(this,arguments);const h=hist[hi];if(!h)return;let lab;try{lab=label(prev,h);}catch(e){lab='編輯';}h.label=lab||'編輯';window.rabyHist&&rabyHist.refresh();};
  const _r=restore;restore=function(){const v=_r.apply(this,arguments);window.rabyHist&&rabyHist.refresh();return v;};
  window.RABY_HIST={list:()=>{hist.forEach((h,i)=>{if(!h.label)h.label=i?'編輯':'開始';});return hist;},cur:()=>hi,go:i=>restore(i),max:60};
})();

/* v94：連結（像 Acrobat 的「連結」工具）：記號 {k:'lnk',cx,cy,w,h,url} 或 {page}（跳到這份檔案第幾頁）。編輯畫面「連結」模式拖一個框，問網址或頁碼；
   匯出 /Link 註解（/URI 或 /Dest），框不畫出來（/Border [0 0 0]）。「自動把網址變連結」：用 renderPage 收集的字找 http(s)://、www.、email。 */
function linkAnnot(W,m){const x0=m.cx-m.w/2,y0=m.cy-m.h/2,x1=x0+m.w,y1=y0+m.h,R=`[${fx(x0)} ${fx(y0)} ${fx(x1)} ${fx(y1)}]`;let act='';
  if(m.page){const n=(W._nums||[])[m.page-1];if(n==null)return null;act=`/Dest [${n} 0 R /Fit]`;}else if(m.url){let u=String(m.url).trim();if(/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(u))u='mailto:'+u;else if(!/^[a-z][a-z0-9+.-]*:/i.test(u))u='https://'+u;act=`/A << /S /URI /URI (${u.replace(/[\\()]/g,c=>'\\'+c).replace(/[^\x20-\x7e]/g,c=>encodeURIComponent(c))}) >>`;}else return null;
  return W.add([`<< /Type /Annot /Subtype /Link /Rect ${R} /Border [0 0 0] /F 4 ${act} >>`]);}
async function linkAsk(it,m){const v=await rabyAsk('連到哪裡？打網址（例如 www.example.com）、email，或「第 3 頁」跳到這份檔案的某一頁',m.page?'第 '+m.page+' 頁':(m.url||'https://'));
  const idx=it.marks.indexOf(m);if(v==null||!String(v).trim()||String(v).trim()==='https://'){if(idx>=0&&!m.url&&!m.page){setMarks(it.marks.filter((_,j)=>j!==idx));renderMarksDom();}return;}
  const t=String(v).trim(),pm=/^第?\s*(\d+)\s*頁?$/.exec(t);const nm={...m};delete nm.url;delete nm.page;if(pm){const n=+pm[1];if(n<1||n>A.items.length){toast('這份檔案只有 '+A.items.length+' 頁');return;}nm.page=n;}else nm.url=t.slice(0,500);
  if(idx<0)return;const list=it.marks.slice();list[idx]=nm;setMarks(list,true);commit();renderMarksDom();toast(nm.page?'已連到第 '+nm.page+' 頁':'已設定連結');}
const URL_RE=/(https?:\/\/[^\s<>"'，。、）)]+|www\.[^\s<>"'，。、）)]+|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;
async function linkAuto(pages){let n=0;const list=pages&&pages.length?pages.map(p=>p-1):A.items.map((_,i)=>i);
  for(const i of list){const it=A.items[i];if(!it||!it.src||it.src.type!=='pdf')continue;const R=await renderPage(it.src.page,1,{collect:true});const add=[];
    for(const l of textLines(R.runs||[])){if(l.vert)continue;const G=lineGlyphs(l),ix=[];let t='';G.forEach((g,gi)=>{for(let q=0;q<g.u.length;q++)ix.push(gi);t+=g.u;});URL_RE.lastIndex=0;let mm;
      while((mm=URL_RE.exec(t))){const url=mm[0].replace(/[.,;:]+$/,''),g0=G[ix[mm.index]],g1=G[ix[mm.index+url.length-1]];if(!g0||!g1)continue;
        const u0=g0.p,u1=g1.p+Math.max(g1.w,l.size*.25),cu=(u0+u1)/2,cv=l.size*.36,cx=l.x+l.cos*cu-l.sin*cv,cy=l.y+l.sin*cu+l.cos*cv;
        if((it.marks||[]).some(q=>q.k==='lnk'&&Math.abs(q.cx-cx)<2&&Math.abs(q.cy-cy)<2)||add.some(q=>Math.abs(q.cx-cx)<2&&Math.abs(q.cy-cy)<2))continue;
        add.push({k:'lnk',cx,cy,w:u1-u0,h:l.size*1.18,a:-Math.atan2(l.sin,l.cos)*180/Math.PI,url});}}
    if(add.length){it.marks=[...(it.marks||[]),...add];n+=add.length;}}
  if(n)commit();return n;}
reg('link.add','加連結（網址、email 或跳到第幾頁）','page（第幾頁，1 起算）, x, y, w, h（pt，從頁面左上角）, url 或 to（跳到第幾頁）',a=>{const i=a.page?(+a.page-1):(E.i||0),it=A.items[i];if(!it)throw new Error('沒有第 '+(i+1)+' 頁');const[PW,PH]=itemSize(it);
  const w=+a.w||120,h=+a.h||16,x=a.x!=null?+a.x:72,y=a.y!=null?+a.y:72,m={k:'lnk',cx:x+w/2,cy:PH-y-h/2,w,h,a:0};if(a.to){const n=+a.to;if(!(n>=1&&n<=A.items.length))throw new Error('沒有第 '+n+' 頁');m.page=n;}else if(a.url)m.url=String(a.url);else throw new Error('要給 url 或 to');
  it.marks=[...(it.marks||[]),m];commit();if(typeof renderMarksDom==='function'&&E.i===i&&E.on)renderMarksDom();return true;});
reg('link.auto','自動把頁面上的網址、email 變成可以點的連結','pages（頁碼陣列，預設全部）',a=>linkAuto(a.pages));
reg('link.list','列出加的連結','',()=>{const out=[];A.items.forEach((it,i)=>(it.marks||[]).forEach(m=>{if(m.k==='lnk')out.push({page:i+1,url:m.url||null,to:m.page||null});}));return out;});
(function(){const tools=$('#edTools'),ref=tools&&tools.querySelector('[data-mode="fld"]');if(ref){const b=document.createElement('button');b.dataset.mode='lnk';b.title='拖一個框做成可以點的連結（網址、email、跳到第幾頁）';b.textContent='連結';b.onclick=()=>setMode('lnk');ref.after(b);
    const b2=document.createElement('button');b2.textContent='網址變連結';b2.title='自動把頁面上的網址、email 變成可以點的連結';b2.onclick=async()=>{try{const n=await linkAuto([E.i+1]);renderMarksDom();toast(n?'這一頁找到 '+n+' 個網址／email，已變成連結':'這一頁沒有找到網址或 email');}catch(e){toast(e.message);}};b.after(b2);}
  const _sm=setMode;setMode=async function(m){const r=await _sm.apply(this,arguments);if(m==='lnk'){$('#edHint')&&($('#edHint').textContent='在頁面上拖一個框，打網址、email，或「第 3 頁」。點兩下連結框可以改。匯出後在任何 PDF 閱讀器都能點。');}return r;};})();
/* v100：轉成印刷四色（像 Acrobat 印刷製作的「轉換色彩」）：匯出時勾「印刷用（轉成 CMYK 四色）」，把做好的 PDF 再讀一次：
   - 內容（頁面、表單 XObject、花紋、註解外觀）：rg/RG → k/K；cs/CS 設成 RGB 類（DeviceRGB、CalRGB、ICCBased N=3，含資源裡的名字）後的 sc/scn 3 個數字 → 4 個；灰階 g/G 不動（印刷就是 K）。
   - 圖片：RGB（含 ICC、Indexed 的 RGB 色表）解碼後轉 CMYK 用 Flate 存（JPG 照片會變大）；JPX／CCITT／JBIG2、行內小圖不動（寫進 notes）。
   - 漸層：ColorSpace RGB 的 Type 2／3 函數 C0/C1 轉成 4 色；取樣函數的漸層保留 RGB（notes）。頁面透明群組 /CS 改 DeviceCMYK。
   換算用 rabyColor.toCmyk 的對照表（v486，不是印刷廠自己的描述檔），正式印刷以印刷廠打樣為準。 */
const CKT=new Uint8Array(65536);for(let m=1;m<256;m++)for(let d=0;d<=m;d++)CKT[m*256+d]=Math.round(d/m*255);
/* v486：換算改用 color.js 的對照表（橘、紅、藍印出來更接近畫面）；預覽和匯出同一套 */
const cmyk1=(r,g,b,img)=>{if(window.rabyColor&&rabyColor.toCmyk)return rabyColor.toCmyk(r,g,b,img);const k=1-Math.max(r,g,b);if(k>=.9999)return[0,0,0,1];return[(1-r-k)/(1-k),(1-g-k)/(1-k),(1-b-k)/(1-k),k];};
async function cmykPDF(blob){const doc=await PDFDoc.load(await blob.arrayBuffer(),'cmyk'),notes=new Set(),done=new Map(),jobs=new Set(),st={ops:0,img:0,sh:0};
  const R=x=>doc.res(x),isRGBcs=async(v,res)=>{try{v=R(v);if(v instanceof Name&&/^(DeviceRGB|RGB|CalRGB)$/.test(v.s))return true;if(v instanceof Name){const d=res instanceof Map?R(res.get('ColorSpace')):null;if(d instanceof Map&&d.has(v.s))return isRGBcs(d.get(v.s),null);return false;}
      if(Array.isArray(v)){const t=R(v[0]);if(t instanceof Name&&t.s==='CalRGB')return true;if(t instanceof Name&&t.s==='ICCBased'){const s=R(v[1]);return s instanceof Stream&&nnum(R(s.dict.get('N')),3)===3;}}}catch(e){}return false;};
  const f3=v=>String(+(+v).toFixed(4));
  async function convContent(bytes,res){const ops=parseContent(bytes);const parts=[];let pos=0,fillRGB=false,strokeRGB=false,changed=false;
    const put=(o,txt)=>{parts.push(bytes.subarray(pos,o.s),enc(txt));pos=o.e;changed=true;st.ops++;};
    for(const o of ops){const a=o.a;
      if((o.op==='rg'||o.op==='RG')&&a.length===3&&a.every(x=>typeof x==='number')){const c=cmyk1(a[0],a[1],a[2]);put(o,c.map(f3).join(' ')+(o.op==='rg'?' k':' K'));}
      else if((o.op==='cs'||o.op==='CS')&&a[0]instanceof Name){const rgb=await isRGBcs(a[0],res);if(o.op==='cs')fillRGB=rgb;else strokeRGB=rgb;if(rgb)put(o,'/DeviceCMYK '+o.op);}
      else if(/^(sc|scn|SC|SCN)$/.test(o.op)&&(/^s/.test(o.op)?fillRGB:strokeRGB)&&a.length===3&&a.every(x=>typeof x==='number')){const c=cmyk1(a[0],a[1],a[2]);put(o,c.map(f3).join(' ')+' '+o.op);}
      else if(o.op==='BI'){const cs=o.a[0]&&o.a[0].get&&(o.a[0].get('CS')||o.a[0].get('ColorSpace'));if(cs&&await isRGBcs(cs,res))notes.add('有很小的行內圖片保留原本的 RGB 顏色');}}
    if(!changed)return null;parts.push(bytes.subarray(pos));let n=0;for(const p of parts)n+=p.length;const out=new Uint8Array(n);let q=0;for(const p of parts){out.set(p,q);q+=p.length;}return out;}
  /* 走過頁面和裡面用到的表單、花紋、註解外觀，每個 stream 用它自己的資源（沒有就用上一層的） */
  async function doStream(ref,res){if(!(ref instanceof Ref)||done.has(ref.n))return;done.set(ref.n,null);const s=doc.get(ref.n);if(!(s instanceof Stream))return;
    const own=R(s.dict.get('Resources')),rs=own instanceof Map?own:res;let bytes=null;try{bytes=await sBytes(doc,s);}catch(e){}
    if(bytes){const nb=await convContent(bytes,rs);if(nb){const d=new Map(s.dict);for(const k of['Filter','DecodeParms','DP','Length'])d.delete(k);const z=await deflate(nb);d.set('Filter',new Name('FlateDecode'));done.set(ref.n,new Stream(d,z));}}
    const g=R(s.dict.get('Group'));if(g instanceof Map&&g.has('CS')&&await isRGBcs(g.get('CS'),rs)){const cur=done.get(ref.n)||s,d=new Map(cur.dict),g2=new Map(g);g2.set('CS',new Name('DeviceCMYK'));d.set('Group',g2);done.set(ref.n,new Stream(d,cur.data));}
    await doRes(rs);}
  async function doRes(res){if(!(res instanceof Map))return;const xo=R(res.get('XObject'));if(xo instanceof Map)for(const[,v]of xo){const x=R(v);if(x instanceof Stream&&nameIs(R(x.dict.get('Subtype')),'Form'))await doStream(v,res);}
    const pt=R(res.get('Pattern'));if(pt instanceof Map)for(const[,v]of pt){const x=R(v);if(x instanceof Stream)await doStream(v,res);}}
  for(const pg of doc.pages){const res=R(pg.inh.Resources);let c=pg.dict.get('Contents');c=Array.isArray(R(c))?R(c):[c];for(const r of c)await doStream(r,res);
    const ann=R(pg.dict.get('Annots'));if(Array.isArray(ann))for(const a of ann){const ad=R(a);const ap=ad instanceof Map&&R(ad.get('AP'));if(ap instanceof Map)for(const[,v]of ap){const vv=R(v);if(v instanceof Ref)await doStream(v,res);else if(vv instanceof Map)for(const[,w]of vv)await doStream(w,res);}}
    const g=R(pg.dict.get('Group'));if(g instanceof Map&&await isRGBcs(g.get('CS'),res)&&pg.num!=null){const d=new Map(pg.dict),g2=new Map(g);g2.set('CS',new Name('DeviceCMYK'));d.set('Group',g2);done.set(pg.num,d);}}
  /* 圖片、漸層 */
  const convFn=f=>{f=R(f);if(!(f instanceof Map))return null;const ty=nnum(R(f.get('FunctionType')),-1);
    if(ty===2){const c0=(narr(doc,f.get('C0'))||[0,0,0]),c1=(narr(doc,f.get('C1'))||[1,1,1]);if(c0.length!==3||c1.length!==3)return null;const o=new Map(f);o.set('C0',cmyk1(...c0));o.set('C1',cmyk1(...c1));o.delete('Range');return o;}
    if(ty===3){const fs=R(f.get('Functions'));if(!Array.isArray(fs))return null;const out=[];for(const x of fs){const c=convFn(x);if(!c)return null;out.push(c);}const o=new Map(f);o.set('Functions',out);o.delete('Range');return o;}return null;};
  async function convShading(sh){if(!(sh instanceof Map)||!sh.has('ShadingType')||!await isRGBcs(sh.get('ColorSpace'),null))return null;const fn=R(sh.get('Function'));let nf=null;
    if(Array.isArray(fn)){notes.add('有些漸層保留原本的 RGB 顏色');return null;}nf=convFn(fn);if(!nf){notes.add('有些漸層保留原本的 RGB 顏色');return null;}const o=new Map(sh);o.set('ColorSpace',new Name('DeviceCMYK'));o.set('Function',nf);o.delete('Background');st.sh++;return o;}
  const walkSh=async v=>{if(v instanceof Map){const c=await convShading(v);if(c)return c;let ch=false;const o=new Map();for(const[k,x]of v){const y=await walkSh(x);if(y!==x)ch=true;o.set(k,y);}return ch?o:v;}return v;};
  for(const[n,e]of doc.x){if(e.t!==1&&e.t!==2)continue;let v;try{v=doc.get(n);}catch(er){continue;}if(v==null)continue;
    if(v instanceof Stream&&nameIs(R(v.dict.get('Subtype')),'Image')&&!done.has(n)){const d=v.dict,cs=d.get('ColorSpace');if(R(d.get('ImageMask'))===true||!cs)continue;
      const fl=[].concat(R(d.get('Filter'))||[]).map(x=>R(x)).map(x=>x instanceof Name?x.s:'');if(fl.some(x=>/CCITT|JBIG2/.test(x)))continue;
      const csv=R(cs);if(Array.isArray(csv)&&nameIs(R(csv[0]),'Indexed')&&await isRGBcs(csv[1],null)){const hi=nnum(R(csv[2]),255),lk0=R(csv[3]),lk=lk0 instanceof Str?strBytes(lk0.raw):lk0 instanceof Stream?(await sBytes(doc,lk0)||new Uint8Array(0)):new Uint8Array(0);
        const nl=new Uint8Array((hi+1)*4);for(let i=0;i<=hi;i++){const c=cmyk1((lk[i*3]||0)/255,(lk[i*3+1]||0)/255,(lk[i*3+2]||0)/255);for(let k=0;k<4;k++)nl[i*4+k]=Math.round(c[k]*255);}
        const nd=new Map(d);nd.set('ColorSpace',[new Name('Indexed'),new Name('DeviceCMYK'),hi,new Str(enc(hexOf(nl)))]);done.set(n,new Stream(nd,v.data));st.img++;continue;}
      if(!await isRGBcs(cs,null))continue;const w=nnum(R(d.get('Width')),0),h=nnum(R(d.get('Height')),0);if(!(w>0&&h>0)||w*h>4e7)continue;
      try{const nd0=new Map(d);nd0.delete('SMask');nd0.delete('Mask');const im=await decodeImage({doc,notes:new Set()},new Stream(nd0,v.data),new Map(),null);if(!im||im.mask)continue;
        const c=mkCanvas(w,h),x=c.getContext('2d');x.drawImage(im.img,0,0,w,h);const px=x.getImageData(0,0,w,h).data,out=new Uint8Array(w*h*4);
        if(window.rabyColor&&rabyColor.cmykPixels)rabyColor.cmykPixels(px,out);else for(let i=0;i<px.length;i+=4){const r=px[i],g=px[i+1],b=px[i+2],m=r>g?(r>b?r:b):(g>b?g:b),o=m*256+m;/* 青＝(最大−紅)÷最大…先算成對照表 */out[i]=CKT[o-r];out[i+1]=CKT[o-g];out[i+2]=CKT[o-b];out[i+3]=255-m;}
        const nd=new Map(d);for(const k of['Filter','DecodeParms','DP','Decode','Length','Intent'])nd.delete(k);nd.set('ColorSpace',new Name('DeviceCMYK'));nd.set('BitsPerComponent',8);nd.set('Filter',new Name('FlateDecode'));/* 壓縮很花時間，在背景同時壓 3 張 */done.set(n,null);const job=deflate(out).then(z=>{done.set(n,new Stream(nd,z));st.img++;},()=>{done.delete(n);notes.add('有些圖片轉不了，保留 RGB');}).then(()=>jobs.delete(job));jobs.add(job);if(jobs.size>=3)await Promise.race(jobs);}catch(er){notes.add('有些圖片轉不了，保留 RGB');}continue;}
    if(!done.has(n)&&v instanceof Map){const y=await walkSh(v);if(y!==v)done.set(n,y);}
    else if(!done.has(n)&&v instanceof Stream&&v.dict.has('ShadingType')){const y=await convShading(v.dict);if(y)done.set(n,new Stream(y,v.data));}}
  await Promise.all(jobs);
  /* 寫出 */const W=new Writer();let max=0;for(const[n]of doc.x)max=Math.max(max,n);while(W.objs.length<=max)W.alloc();
  for(const[n,e]of doc.x){if(e.t!==1&&e.t!==2)continue;let v=done.has(n)&&done.get(n)?done.get(n):doc.get(n);if(v==null)continue;if(v instanceof Stream&&/^(XRef|ObjStm)$/.test((R(v.dict.get('Type'))||{}).s||''))continue;const out=[];ser(v,out,r=>r.n+' 0 R');W.set(n,out);}
  const root=doc.trailer.get('Root'),inf=doc.trailer.get('Info');const info=inf instanceof Ref?inf.n:W.add(['<< /Producer (Raby PDF) >>']);const b2=W.build(root.n,info);b2.cmykStats=st;b2.cmykNotes=[...notes];return b2;}
(function(){
  const _m=makeOutPDF;makeOutPDF=async function(o){if(!o||!o.cmyk)return _m.apply(this,arguments);const{password,lock}=o;const r=await _m.call(this,{...o,password:'',lock:false});let blob=await cmykPDF(r.blob);const st=blob.cmykStats,nt=blob.cmykNotes;
    let msg=r.msg+`，已轉成印刷四色（${st.ops} 處顏色、${st.img} 張圖片、${st.sh} 個漸層）`+(nt.length?'。'+nt.join('；'):'')+'。顏色照一般銅版紙換算，正式印刷以印刷廠打樣為準';
    if(password){blob=await encryptPDF(blob,password,!!lock);msg+='，打開要輸入密碼';}return{blob,msg};};
  const ex=$('#formFlat'),rowF=ex&&ex.closest('.row');if(rowF){const r=el('div','row');r.innerHTML='<label class="chk" title="把 RGB 的字、色塊、照片、漸層換成印刷用的 CMYK 四色（簡單換算，不是 ICC 色彩管理）"><input type="checkbox" id="cmykOut"> 印刷用（轉成 CMYK 四色）</label>';rowF.after(r);}
  const _e=exportPDF;exportPDF=async function(){if(!$('#cmykOut')||!$('#cmykOut').checked)return _e.apply(this,arguments);if(!A.items.length)return toast('還沒有加入任何檔案');toast('正在匯出並轉成印刷四色…');
    try{const{blob,msg}=await makeOutPDF({compress:$('#cmp').value,password:$('#pwOpen').value,lock:$('#pwLock').checked,formFlat:$('#formFlat').checked,cmyk:true});download(blob,($('#outName').value.trim()||'raby-pdf')+'-CMYK-'+stamp()+'.pdf');toast(msg);}catch(e){toast('匯出失敗：'+e.message);}};
  $('#bExport').onclick=exportPDF;
  const C0=CMDS['export.pdf'];if(C0){const run0=C0.run;C0.params+='、cmyk（true＝轉成印刷四色）';C0.run=async a=>{if(!a||!a.cmyk)return run0(a);if(!A.items.length)throw new Error('還沒有加入任何檔案');const{blob,msg}=await makeOutPDF(a);download(blob,(a.name||$('#outName').value.trim()||'raby-pdf')+'-CMYK-'+stamp()+'.pdf');toast(msg);window.raby.lastResult={size:blob.size,cmyk:blob.cmykStats||null};return'nocommit';};}
})();
/* v106：裁切頁面（像 Acrobat 的裁切頁面）：item.crop={t,r,b,l}（pt，照畫面上看到的方向，換新物件），匯出時寫 CropBox（`cropCalc` 依旋轉換成原本頁面的方向），
   頁碼、浮水印會放在裁切後的範圍裡。「自動裁掉白邊」：低解析畫一次，找不是白色的範圍，四邊再留 pad。縮圖上用暗色框表示裁掉的地方。 */
const MM=72/25.4;
function cropCalc(box,rot,c){let[x0,y0,x1,y1]=box;const t=+c.t||0,r=+c.r||0,b=+c.b||0,l=+c.l||0;rot=((rot%360)+360)%360;
  if(rot===0){x0+=l;x1-=r;y0+=b;y1-=t;}else if(rot===90){x0+=t;y1-=r;x1-=b;y0+=l;}else if(rot===180){y0+=t;y1-=b;x1-=l;x0+=r;}else{x1-=t;y0+=r;x0+=b;y1-=l;}
  if(x1-x0<10){const m=(x0+x1)/2;x0=m-5;x1=m+5;}if(y1-y0<10){const m=(y0+y1)/2;y0=m-5;y1=m+5;}return[x0,y0,x1,y1];}
async function autoCropOf(it,pad){const sz=viewSize(it),k=Math.min(1,600/Math.max(sz.w,sz.h));let cv;
  if(it.src.type==='pdf'){const r=await renderItem(it,k,true);cv=r.canvas;}else return null;const W=cv.width,H=cv.height,d=cv.getContext('2d').getImageData(0,0,W,H).data;let x0=W,y0=H,x1=-1,y1=-1;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=(y*W+x)*4;if(d[i+3]>20&&(d[i]<244||d[i+1]<244||d[i+2]<244)){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}}
  if(x1<0)return null;const sx=sz.w/W,sy=sz.h/H,p=pad*MM;return{t:Math.max(0,y0*sy-p),b:Math.max(0,(H-1-y1)*sy-p),l:Math.max(0,x0*sx-p),r:Math.max(0,(W-1-x1)*sx-p)};}
reg('pages.crop','裁切頁面（四邊裁掉幾公釐，或自動裁掉白邊）','pages（"1-3"、"all"、"selected"）, top, right, bottom, left（公釐）, auto（true＝自動裁白邊）, pad（自動時四邊留白公釐，預設 5）, clear（true＝取消裁切）',async a=>{
  const list=pagesOf(a.pages||(A.sel.size?'selected':'all'));if(!list.length)throw new Error('沒有選到頁面');let n=0;
  for(const i of list){const it=A.items[i];if(a.clear){if(it.crop){A.items[i]={...it};delete A.items[i].crop;n++;}continue;}
    let c;if(a.auto){c=await autoCropOf(it,a.pad==null?5:+a.pad);if(!c)continue;}else c={t:(+a.top||0)*MM,r:(+a.right||0)*MM,b:(+a.bottom||0)*MM,l:(+a.left||0)*MM};
    const v=viewSize(it);if(c.l+c.r>v.w-20||c.t+c.b>v.h-20)throw new Error('第 '+(i+1)+' 頁裁太多了（頁面只有 '+Math.round(v.w/MM)+'×'+Math.round(v.h/MM)+' 公釐）');A.items[i]={...it,crop:c};n++;}
  return n;});
(function(){
  const _rf=refresh;refresh=function(){_rf.apply(this,arguments);document.querySelectorAll('#grid .tile').forEach(t=>{const it=A.items[+t.dataset.i];if(!it||!it.crop)return;const p=t.querySelector('.paper');if(!p)return;const v=viewSize(it),c=it.crop;p.style.position='relative';
    const o=el('div','cropOv');o.style.cssText=`position:absolute;left:${c.l/v.w*100}%;top:${c.t/v.h*100}%;right:${c.r/v.w*100}%;bottom:${c.b/v.h*100}%;outline:1.5px dashed #31a8ff;box-shadow:0 0 0 999px rgba(0,0,0,.45);pointer-events:none;z-index:2`;p.style.overflow='hidden';p.append(o);});};
  const doCrop=async a=>{const n=await runCmd('pages.crop',a);commit();return n;};
  async function ui(){if(!A.items.length)return toast('還沒有加入任何檔案');const scope=A.sel.size?'selected':'all';const how=await rabyChoose('裁切'+(A.sel.size?'選取的 '+A.sel.size+' 頁':'全部頁面')+'：',[['auto','自動裁掉白邊','找出有內容的範圍，四邊留 5 公釐'],['manual','自己輸入四邊','上、右、下、左各裁幾公釐'],['clear','取消裁切','回到原本大小']]);if(how==null)return;
    try{if(how==='clear'){await doCrop({pages:scope,clear:true});return toast('已取消裁切');}
      if(how==='auto'){const n=await doCrop({pages:scope,auto:true});return toast(n?'已自動裁掉白邊（'+n+' 頁），縮圖上暗的地方會被裁掉':'沒有找到可以裁的白邊');}
      const v=await rabyAsk('上、右、下、左各裁幾公釐？（用空白或逗號隔開，例如 10 10 10 10）','10 10 10 10');if(v==null)return;const q=String(v).split(/[\s,，]+/).map(Number).filter(x=>!isNaN(x));if(!q.length)return;const[t,r=t,b=t,l=r]=q;
      await doCrop({pages:scope,top:t,right:r,bottom:b,left:l});toast('已裁切，匯出後才會真的變小（原本的內容還在，只是看不到）');}catch(e){toast(e.message);}}
  const ref=document.getElementById('bBlank');if(ref){const b=document.createElement('button');b.id='bCrop';b.textContent='裁切頁面';b.title='裁掉頁面四邊（可自動裁白邊），勾選的頁或全部';b.onclick=ui;ref.after(b);}
})();

/* v113：頁首頁尾文字（像 Acrobat 的頁首頁尾）：設定在 `A.pn.hf={on,tl,tc,tr,bl,bc,br,size,color,skip}`（跟頁碼放一起，所以進復原記錄；改的時候換新物件）。
   buildPDF 包一層：只有呼叫時的 opt.pn 就是 A.pn（正式匯出、右邊預覽、轉圖片／Word）才加；內部用途（壓平、比對、單頁拆分）會傳新的 pn 物件，所以不會加。
   每個位置變成一個暫時的 text 記號（中文字也能用，走原本改字的字型／補字流程），靠右／置中用 textBox 寬度往回推；位置算在裁切（v106）後的範圍內。
   {頁}＝頁碼（照頁碼設定的起始號碼和跳過頁數）、{總頁}、{日期}、{檔名}。 */
(function(){const HF_POS=['tl','tc','tr','bl','bc','br'],MM=72/25.4;
  const today=()=>{const d=new Date(),z=n=>String(n).padStart(2,'0');return d.getFullYear()+'/'+z(d.getMonth()+1)+'/'+z(d.getDate());};
  async function hfMarks(it,i,n,hf,pn){const sk=Math.max(0,+hf.skip||0);if(i<sk)return[];const out=[],size=clamp(+hf.size||9,5,30),v=viewSize(it),c=it.crop||{t:0,r:0,b:0,l:0},mg=12*MM;
    const ps=Math.max(0,+pn.skip||0),num=(+pn.start||1)+i-ps,tot=(+pn.start||1)+n-ps-1,nm=String((it.src&&it.src.name)||'').replace(/\.[^.]+$/,'');
    const t=(-totalRot(it)+360)%360,rad=-t*Math.PI/180,dx=Math.cos(rad),dy=Math.sin(rad);
    for(const k of HF_POS){const raw=String(hf[k]||'').trim();if(!raw)continue;const text=raw.replace(/\{頁\}/g,String(num)).replace(/\{總頁\}/g,String(tot)).replace(/\{日期\}/g,today()).replace(/\{檔名\}/g,nm).replace(/\{編號\}/g,()=>{const bn=Math.max(0,hf.bs!=null?+hf.bs||0:1)+i,d=hf.bd!=null?+hf.bd||0:6;return String(hf.bp||'')+(d?String(bn).padStart(d,'0'):String(bn));});
      const top=k[0]==='t',al=k[1],vy=top?c.t+mg*.75+size*.85:v.h-c.b-mg*.75,vx=al==='l'?c.l+mg:al==='r'?v.w-c.r-mg:(c.l+v.w-c.r)/2;
      const p=await viewToPage(it,vx,vy),m={k:'text',x:p[0],y:p[1],size,color:/^#[0-9a-f]{6}$/i.test(hf.color||'')?hf.color:'#555555',text,font:'sans',bold:false,a:t,hf:1};
      const w=al==='l'?0:textBox(m).w*(al==='r'?1:.5);m.x-=dx*w;m.y-=dy*w;out.push(m);}
    return out;}
  const _b=buildPDF;buildPDF=async function(items,opt){const hf=opt&&opt.pn&&opt.pn.hf;if(hf&&hf.on&&opt.pn===A.pn&&HF_POS.some(k=>String(hf[k]||'').trim())){const n=items.length,arr=[];for(let i=0;i<n;i++){const it=items[i],extra=await hfMarks(it,i,n,hf,opt.pn);arr.push(extra.length?{...it,marks:[...(it.marks||[]),...extra]}:it);}items=arr;}
    return _b.call(this,items,opt);};
  reg('headerfooter.set','頁首頁尾文字：在每一頁的上下角落加字','on（true／false）, tl, tc, tr, bl, bc, br（左上、中上、右上、左下、中下、右下的文字，可用 {頁}、{總頁}、{日期}、{檔名}、{編號}）, size（pt，預設 9）, color, skip（前幾頁不加）, prefix／start／digits（{編號} 流水號的前綴、起始號碼、補零位數）',a=>{
    const hf={...(A.pn.hf||{on:false,size:9,color:'#555555',skip:0})};for(const k of HF_POS)if(a[k]!=null)hf[k]=String(a[k]);if(a.size!=null)hf.size=clamp(+a.size,5,30);if(a.color)hf.color=a.color;if(a.skip!=null)hf.skip=clamp(+a.skip|0,0,99);if(a.prefix!=null)hf.bp=String(a.prefix).slice(0,40);if(a.start!=null)hf.bs=Math.max(0,+a.start|0);if(a.digits!=null)hf.bd=clamp(+a.digits|0,0,12);hf.on=a.on!=null?!!a.on:true;A.pn={...A.pn,hf};});
  const ids={tl:'#hfTL',tc:'#hfTC',tr:'#hfTR',bl:'#hfBL',bc:'#hfBC',br:'#hfBR'};let tm=0;
  function fromUI(){const hf={on:$('#hfOn').checked,size:+$('#hfSize').value||9,color:$('#hfColor').value,skip:+$('#hfSkip').value||0,bp:$('#hfBp')?$('#hfBp').value:'',bs:$('#hfBs')?+$('#hfBs').value||0:1,bd:$('#hfBd')?+$('#hfBd').value:6};for(const k of HF_POS)hf[k]=$(ids[k]).value;A.pn={...A.pn,hf};$('#hfBox').hidden=!hf.on;clearTimeout(tm);tm=setTimeout(()=>commit(),500);}
  function toUI(){const hf=A.pn.hf||{};$('#hfOn').checked=!!hf.on;$('#hfBox').hidden=!hf.on;for(const k of HF_POS)$(ids[k]).value=hf[k]||'';$('#hfSize').value=hf.size||9;$('#hfColor').value=hf.color||'#555555';$('#hfSkip').value=String(hf.skip||0);if($('#hfBp')){$('#hfBp').value=hf.bp||'';$('#hfBs').value=hf.bs!=null?hf.bs:1;$('#hfBd').value=String(hf.bd!=null?hf.bd:6);}}
  if($('#hfOn')){$('#hfOn').onchange=()=>{if($('#hfOn').checked&&!HF_POS.some(k=>$(ids[k]).value)){$('#hfTR').value='{日期}';$('#hfBC').value='第 {頁} 頁，共 {總頁} 頁';}fromUI();};
    for(const k of HF_POS)$(ids[k]).addEventListener('input',fromUI);['#hfSize','#hfColor','#hfSkip','#hfBs','#hfBd'].forEach(s=>$(s)&&$(s).addEventListener('change',fromUI));if($('#hfBp'))$('#hfBp').addEventListener('input',fromUI);if($('#hfBates'))$('#hfBates').onclick=()=>{$('#hfBR').value='{編號}';fromUI();toast('右下角會放流水號，例如 '+($('#hfBp').value||'')+String(+$('#hfBs').value||0).padStart(+$('#hfBd').value||0,'0'));};
    const _sf=syncForm;syncForm=function(){_sf.apply(this,arguments);toUI();};toUI();}
})();
/* v115 調整頁面大小（像 Acrobat 列印的「調整成紙張大小」，但存成真的頁面）：item.fit={w,h（pt，畫面看到的方向）,m 留白,orient 'auto'|'keep',up 可放大}。
   不破壞原檔：匯出時 MediaBox 換成新紙張，原本內容（含改字、簽名等記號）用 cm 縮放置中、剪在原本範圍內；註解記號座標一起換算；
   原檔自己的連結／註解拿掉（位置對不上），表單欄位壓平成內容。頁碼、浮水印照新紙張放。 */
const PAPER={a4:[595.28,841.89,'A4'],a3:[841.89,1190.55,'A3'],a5:[419.53,595.28,'A5'],b5:[498.9,708.66,'B5'],letter:[612,792,'Letter'],legal:[612,1008,'Legal']};
function fitCalc(box,rot,f){const[x0,y0,x1,y1]=box,bw=x1-x0,bh=y1-y0,sw=((rot%180)+180)%180!==0,vw=sw?bh:bw,vh=sw?bw:bh;let TW=+f.w,TH=+f.h;
  if(f.orient!=='keep'&&(vw>vh)!==(TW>TH))[TW,TH]=[TH,TW];const m=Math.max(0,+f.m||0);let s=Math.min((TW-2*m)/vw,(TH-2*m)/vh);if(!f.up&&f.up!==undefined&&s>1)s=1;
  const tw=sw?TH:TW,th=sw?TW:TH,ox=(tw-s*bw)/2-s*x0,oy=(th-s*bh)/2-s*y0;return{box:[0,0,tw,th],m:[s,0,0,s,ox,oy],s};}
function fitMarks(marks,M){const[s,,,,ox,oy]=M,f=m=>{const o={...m};if(o.cx!=null)o.cx=o.cx*s+ox;if(o.cy!=null)o.cy=o.cy*s+oy;if(o.x!=null)o.x=o.x*s+ox;if(o.y!=null)o.y=o.y*s+oy;
    for(const k of['w','h','size'])if(typeof o[k]==='number')o[k]*=s;if(Array.isArray(o.rs))o.rs=o.rs.map(f);return o;};return(marks||[]).map(f);}
reg('pages.resize','調整頁面大小（全部統一成 A4 之類，內容等比例縮放置中）','pages（"all"、"selected"、"1-3"）, size（a4、a3、a5、b5、letter、legal）或 w、h（公釐）, margin（四邊留白公釐，預設 0）, orient（auto＝直橫跟著頁面、keep＝照給的方向）, up（false＝比紙小的不放大）, clear（true＝回到原本大小）',a=>{
  const list=pagesOf(a.pages||(A.sel.size?'selected':'all'));if(!list.length)throw new Error('沒有選到頁面');let n=0,ann=0;
  let w,h;if(!a.clear){if(a.size){const P=PAPER[String(a.size).toLowerCase()];if(!P)throw new Error('沒有這種紙張：'+a.size+'（可用 a4、a3、a5、b5、letter、legal）');[w,h]=P;}else{w=(+a.w||0)*MM;h=(+a.h||0)*MM;}
    if(!(w>=36&&h>=36))throw new Error('紙張太小了');}
  for(const i of list){const it=A.items[i];if(a.clear){if(it.fit){A.items[i]={...it};delete A.items[i].fit;n++;}continue;}
    if(it.src.type==='pdf'){const an=it.src.page.doc.res(it.src.page.dict.get('Annots'));if(Array.isArray(an)&&an.length)ann++;}
    A.items[i]={...it,fit:{w,h,m:(+a.margin||0)*MM,orient:a.orient==='keep'?'keep':'auto',up:a.up!==false,name:a.size?PAPER[String(a.size).toLowerCase()][2]:Math.round(w/MM)+'×'+Math.round(h/MM)}};n++;}
  return{pages:n,droppedAnnots:ann};});
(function(){
  const _rf=refresh;refresh=function(){_rf.apply(this,arguments);document.querySelectorAll('#grid .tile').forEach(t=>{const it=A.items[+t.dataset.i];if(!it||!it.fit)return;const p=t;if(p.querySelector('.fitTag'))return;
    const g=el('div','fitTag',it.fit.name||'新尺寸');g.title='匯出時會變成這個紙張大小（內容等比例縮放置中）';g.style.cssText='position:absolute;right:4px;top:4px;z-index:3;background:#31a8ff;color:#fff;font-size:10px;font-weight:700;padding:1px 6px;border-radius:8px;pointer-events:none';
    if(getComputedStyle(p).position==='static')p.style.position='relative';p.append(g);});};
  async function ui(){if(!A.items.length)return toast('還沒有加入任何檔案');const scope=A.sel.size?'selected':'all',what=A.sel.size?'選取的 '+A.sel.size+' 頁':'全部頁面';
    const sz=await rabyChoose('把'+what+'統一成哪種紙張？（內容等比例縮放置中，直橫跟著每一頁）',[['a4','A4','210×297 公釐'],['a3','A3','297×420 公釐'],['a5','A5','148×210 公釐'],['b5','B5','176×250 公釐'],['letter','Letter','美規信紙 8.5×11 吋'],['custom','自己輸入','寬×高 公釐'],['clear','回到原本大小','取消調整']]);
    if(!sz)return;try{if(sz==='clear'){await runCmd('pages.resize',{pages:scope,clear:true});commit();return toast('已回到原本大小');}
      const a={pages:scope};if(sz==='custom'){const v=await rabyAsk('紙張寬×高（公釐），例如 210 297','210 297');if(v==null)return;const q=String(v).split(/[\s,，x×*]+/).map(Number).filter(x=>x>0);if(q.length<2)return toast('要填寬和高');a.w=q[0];a.h=q[1];}else a.size=sz;
      const mg=await rabyAsk('四邊留白幾公釐？（0＝盡量撐滿）','0');if(mg==null)return;a.margin=+mg||0;
      const r=await runCmd('pages.resize',a);commit();toast('已設定 '+r.pages+' 頁，匯出時變成新紙張大小'+(r.droppedAnnots?'；其中 '+r.droppedAnnots+' 頁原本的連結／註解會拿掉（位置對不上）':''));}catch(e){toast(e.message);}}
  const ref=document.getElementById('bCrop');if(ref){const b=document.createElement('button');b.id='bResize';b.textContent='頁面大小';b.title='全部（或勾選的）頁面統一成 A4 等紙張大小，內容等比例縮放置中';b.onclick=ui;ref.after(b);}
})();
/* v126 取出檔案裡的圖片（設計師常要從客戶給的 PDF 拿回原圖）：每頁的資源裡找圖片（含表單 XObject 裡的、去重複），
   JPG 而且是一般 RGB／灰階、沒有透明遮罩的＝原始檔案直接存（畫質不變）；其他（Flate、CMYK、有透明）解出來存 PNG。小於 min 像素的（線條、小圖示）跳過。打包 ZIP。 */
(function(){
  async function extractImages(o={}){const idx=pagesOf(o.pages||(A.sel.size?'selected':'all')),min=+o.min||24,seen=new Set(),files=[],notes=new Set();let skipped=0;
    for(const i of idx){const it=A.items[i];if(!it||it.src.type!=='pdf'){if(it&&it.src.type==='img'&&it.src.jpeg&&!seen.has(it.src)){seen.add(it.src);files.push({name:`第${i+1}頁_圖片.jpg`,blob:new Blob([it.src.jpeg],{type:'image/jpeg'})});}continue;}
      const pg=it.src.page,doc=pg.doc,R={doc,notes:new Set()};let k=0;
      const walk=async(res,depth)=>{res=doc.res(res);if(!(res instanceof Map)||depth>6)return;const xo=doc.res(res.get('XObject'));if(!(xo instanceof Map))return;
        for(const[,ref]of xo){const st=doc.res(ref);if(!(st instanceof Stream))continue;const key=st;const sub=doc.res(st.dict.get('Subtype'));
          if(sub instanceof Name&&sub.s==='Form'){if(key&&seen.has(key))continue;if(key)seen.add(key);await walk(st.dict.get('Resources'),depth+1);continue;}
          if(!(sub instanceof Name&&sub.s==='Image'))continue;if(key){if(seen.has(key))continue;seen.add(key);}
          const g=kk=>doc.res(st.dict.get(kk)),w=nnum(g('Width'),0),h=nnum(g('Height'),0);if(g('ImageMask')===true||w<min||h<min){skipped++;continue;}
          let flt=g('Filter');flt=Array.isArray(flt)?flt.map(f=>doc.res(f)):[flt];const fn=flt.filter(Boolean).map(f=>f.s),cs=g('ColorSpace'),csn=cs instanceof Name?cs.s:Array.isArray(cs)&&doc.res(cs[0]) instanceof Name?doc.res(cs[0]).s:'';
          const plainJpg=fn.length&&/^(DCTDecode|DCT)$/.test(fn[fn.length-1])&&!g('SMask')&&!g('Mask')&&/^(DeviceRGB|DeviceGray|CalRGB|CalGray|ICCBased)$/.test(csn)&&!(csn==='ICCBased'&&nnum(doc.res(doc.res(cs[1])&&doc.res(cs[1]).dict&&doc.res(cs[1]).dict.get('N')),3)===4);
          k++;const base=`第${i+1}頁_圖${k}`;
          try{if(plainJpg){const df=await decodeFull(st,st.dict);if(df.img==='DCTDecode'){files.push({name:base+'.jpg',blob:new Blob([df.data],{type:'image/jpeg'}),w,h});continue;}}
            const im=await decodeImage(R,st,res,null);if(!im||!im.img)continue;const c=mkCanvas(im.w,im.h);c.getContext('2d').drawImage(im.img,0,0);const b=await new Promise(r=>c.toBlob(r,'image/png'));c.width=1;files.push({name:base+'.png',blob:b,w,h});}catch(e){notes.add('有一張圖片讀取失敗：'+e.message);}}};
      await walk(pg.inh.Resources,0);if(o.onProgress)o.onProgress(i+1,idx.length);}
    if(!files.length)throw new Error('這些頁面裡沒有找到圖片'+(skipped?'（有 '+skipped+' 個太小的圖示或線條遮罩已跳過）':'')+'；如果是掃描檔或整頁都是圖，可以用「轉成圖片」');
    const nm=($('#outName')&&$('#outName').value.trim())||'raby-pdf';
    if(!o.noDownload){if(files.length===1)download(files[0].blob,nm+'_'+files[0].name);else download(await rabyZip(files.map(f=>({name:f.name,blob:f.blob}))),nm+'_圖片.zip');}
    return{count:files.length,files:files.map(f=>({name:f.name,w:f.w,h:f.h,size:f.blob.size})),skipped,notes:[...notes]};}
  window.extractImages=extractImages;
  reg('images.extract','取出 PDF 裡的圖片（原始畫質，JPG 直接存、其他存 PNG，打包 ZIP）','pages（"all"、"selected"、"1-3"）, min（小於幾像素跳過，預設 24）, noDownload',async a=>{const r=await extractImages(a);return{nocommit:true,result:r};});
  const foot=document.querySelector('#imgOk')&&document.querySelector('#imgOk').parentElement;if(foot){const b=el('button','','只取出裡面的圖片');b.id='imgExtract';b.title='不轉整頁，只把 PDF 裡放的照片、圖片用原始畫質拿出來';
    b.onclick=async()=>{b.disabled=true;try{const rg=$('#imgRange').value,pages=rg==='range'?($('#imgPages').value.trim()||'all'):rg;const r=await extractImages({pages,onProgress:(n,t)=>{$('#imgProg').textContent='找圖片 '+n+'/'+t;}});
        $('#imgProg').textContent='';toast('已取出 '+r.count+' 張圖片'+(r.skipped?'（跳過 '+r.skipped+' 個小圖示）':'')+(r.notes.length?'；'+r.notes.join('；'):''));}catch(e){toast(e.message);}finally{b.disabled=false;}};foot.prepend(b);}
})();

/* v128 插入檔案到指定位置／取代頁面（像 Acrobat 組織頁面的「插入」「取代」）：addFiles(files,{at 第幾個位置（0＝最前面）, replace:[頁面 id]})，新加的頁會被勾選。 */
(function(){
  function insertPos(where){const n=A.items.length,sel=A.items.map((it,i)=>A.sel.has(it.id)?i:-1).filter(i=>i>=0);
    if(where==='first')return 0;if(where==='end')return n;if(where==='before')return sel.length?sel[0]:0;return sel.length?sel[sel.length-1]+1:n;}
  async function pickFiles(){return new Promise(res=>{const i=document.createElement('input');i.type='file';i.multiple=true;i.accept='.pdf,application/pdf,image/*,.docx,.xlsx,.pptx';i.onchange=()=>res([...i.files]);i.addEventListener('cancel',()=>res([]));i.click();});}
  async function ui(){if(!A.items.length){$('#fIn').click();return;}const hasSel=A.sel.size>0;
    const it=[['after',hasSel?'放在勾選的頁後面':'放在最後面',hasSel?'勾選的最後一頁後面':''],['before','放在勾選的頁前面',hasSel?'':'沒有勾選＝放在最前面'],['first','放在最前面','當封面'],['end','放在最後面','']];
    if(hasSel)it.push(['replace','取代勾選的 '+A.sel.size+' 頁','勾選的頁拿掉，新檔的頁放在那裡']);
    const w=await rabyChoose('新檔案的頁要放在哪裡？',it,{def:0});if(!w)return;const files=await pickFiles();if(!files.length)return;
    if(w==='replace')await addFilesUI(files,{replace:[...A.sel]});else await addFilesUI(files,{at:insertPos(w)});}
  const ref=document.getElementById('bBlank');if(ref){const b=document.createElement('button');b.id='bInsFile';b.textContent='插入檔案';b.title='把另一個 PDF、圖片或 Office 檔的頁，插在指定位置或取代勾選的頁';b.onclick=ui;ref.before(b);}
  reg('pages.insertFile','把檔案的頁插在指定位置，或取代某些頁','url（檔案網址）或 file, at（插在第幾頁後面，0＝最前面；省略＝最後）, replace（要取代的頁碼，例如 "2-3"）',async a=>{
    let f=a.file;if(!f&&a.url){const b=await (await fetch(a.url)).blob();f=new File([b],decodeURIComponent((a.url.split('/').pop()||'file.pdf').split('?')[0]),{type:b.type||'application/pdf'});}if(!f)throw new Error('要給 url 或 file');
    if(a.replace!=null){const ids=pagesOf(String(a.replace)).map(i=>A.items[i].id);if(!ids.length)throw new Error('找不到要取代的頁');await addFiles([f],{replace:ids});}
    else await addFiles([f],{at:a.at==null?A.items.length:+a.at});return{nocommit:true,result:{pages:A.items.length}};});
})();

/* v137 移動／縮放／刪除／換掉頁面上原本的圖片（學 Acrobat「編輯 PDF」的做法）。
   畫頁面時記下每張圖片是內容裡第幾個指令（q.oi，只有頁面最上層的圖片；表單 XObject 裡的不行）和當時的座標矩陣 q.ctm。
   記號 {k:'imgx',oi,c0（原本矩陣）,T（多套一層的矩陣）,del}：畫面和匯出都只是在那個 Do 指令前面多套一層 T（匯出時把「/Im1 Do」改寫成「q T cm /Im1 Do Q」），刪除＝拿掉那個指令。
   圖片本身的資料完全不動，所以畫質不變。換圖片＝刪掉原本的，在同一個位置放新的圖片記號。 */
(function(){
  const qbox=q=>{const xs=q.map(p=>p[0]),ys=q.map(p=>p[1]);return{x0:Math.min(...xs),y0:Math.min(...ys),x1:Math.max(...xs),y1:Math.max(...ys)};};
  async function pageImgs(it){const pg=await itemPage(it);const r=await renderPage(pg,.25,{rot:it.rot,imgx:imgxOf(it),skip:editSkip(it)});return{pg,imgs:r.imgs.filter(q=>q.oi>=0),base:pageBase(pg,1,it.rot).base};}
  function setX(it,oi,fn){const ms=(it.marks||[]).slice(),i=ms.findIndex(m=>m.k==='imgx'&&m.oi===oi);const old=i>=0?ms[i]:null;const nm=fn(old);if(i>=0)ms.splice(i,1);if(nm)ms.push(nm);it.marks=ms;}
  /* cur＝現在畫出來的矩陣；S＝在頁面座標再做的變換 */
  function moveImg(it,q,S){setX(it,q.oi,old=>{const c0=old?old.c0:q.ctm.slice(),C2=mmul(q.ctm,S);return{k:'imgx',oi:q.oi,c0,T:mmul(C2,minv(c0))};});}
  function delImg(it,q){setX(it,q.oi,old=>({k:'imgx',oi:q.oi,c0:old?old.c0:q.ctm.slice(),T:null,del:true}));}
  async function replaceImg(it,q,url){const im=new Image();im.src=url;await im.decode();const b=qbox(q),bw=b.x1-b.x0,bh=b.y1-b.y0,k=Math.min(bw/im.naturalWidth,bh/im.naturalHeight);
    delImg(it,q);const id='rep:'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);A.assets.set(id,{url,w:im.naturalWidth,h:im.naturalHeight,kind:'img'});
    it.marks=[...it.marks,{k:'img',asset:id,cx:(b.x0+b.x1)/2,cy:(b.y0+b.y1)/2,w:im.naturalWidth*k,h:im.naturalHeight*k,a:0,blend:'normal'}];}
  const fileUrl=f=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(f);});
  /* 指令（座標都是 pt、從頁面左上角算，往下為正） */
  const itemOf=a=>{const i=a.page!=null?+a.page-1:(E.on?E.i:0);const it=A.items[i];if(!it)throw new Error('沒有第 '+(i+1)+' 頁');if(it.src.type!=='pdf')throw new Error('這頁不是 PDF（圖片頁直接用「轉成圖片」以外的方式改）');return it;};
  reg('images.list','列出這頁原本的圖片（可以移動、縮放、刪除、換掉的）','page（第幾頁，不給＝目前編輯的頁）',async a=>{const it=itemOf(a),{imgs,base}=await pageImgs(it);
    return{nocommit:true,result:imgs.map((q,i)=>{const b=qbox(q.map(p=>mapp(base,p[0],p[1])));return{index:i+1,x:+b.x0.toFixed(1),y:+b.y0.toFixed(1),w:+(b.x1-b.x0).toFixed(1),h:+(b.y1-b.y0).toFixed(1)};})};});
  reg('image.edit','移動、縮放、刪除或換掉頁面上原本的圖片（畫質不變）','page, index（第幾張，見 images.list）, dx, dy（pt，往右／往下為正）, scale（倍數，以圖片中心縮放）, delete（true）, url（換成這張圖片）',async a=>{
    const it=itemOf(a),{imgs,base}=await pageImgs(it),q=imgs[(+a.index||1)-1];if(!q)throw new Error('這頁沒有第 '+(a.index||1)+' 張圖片（共 '+imgs.length+' 張）');
    if(a.delete){delImg(it,q);return'刪掉了';}if(a.url){await replaceImg(it,q,a.url);return'換好了';}
    const b=qbox(q),cx=(b.x0+b.x1)/2,cy=(b.y0+b.y1)/2,k=a.scale!=null?+a.scale:1,iv=minv(base),o=mapp(iv,0,0),d=mapp(iv,+a.dx||0,+a.dy||0);moveImg(it,q,[k,0,0,k,cx-k*cx+d[0]-o[0],cy-k*cy+d[1]-o[1]]);return'好了';});
  /* 編輯畫面：「圖片」模式 */
  const tools=$('#edTools');if(tools&&!tools.querySelector('[data-mode=imgx]')){const b=document.createElement('button');b.dataset.mode='imgx';b.textContent='圖片';b.title='移動、縮放、刪除、換掉頁面上原本的圖片（I）';const ed=tools.querySelector('[data-mode=edit]');ed.after(b);b.onclick=()=>{setMode('imgx');toast('點頁面上的圖片：拖曳移動、拖右下角縮放、Delete 刪除，或按「換圖片」');};}
  const page=$('#edPage'),lay=document.createElement('div');lay.id='imgxLay';page.append(lay);
  const st=document.createElement('style');st.textContent='#imgxLay{position:absolute;inset:0;pointer-events:none;display:none}#edPage[data-mode=imgx] #imgxLay{display:block}#imgxLay .ib{position:absolute;outline:1px dashed #31a8ff99;pointer-events:auto;cursor:move}#imgxLay .ib:hover{outline:2px solid #31a8ff}#imgxLay .ib.on{outline:2px solid #31a8ff;background:#31a8ff14}#imgxLay .ih{position:absolute;right:-7px;bottom:-7px;width:12px;height:12px;background:#fff;border:2px solid #31a8ff;border-radius:3px;cursor:nwse-resize}#imgxLay .ibar{position:absolute;display:flex;gap:4px;pointer-events:auto;white-space:nowrap}#imgxLay .ibar button{padding:3px 8px;font-size:12px}';document.head.append(st);
  let sel=-1;
  function build(){lay.textContent='';if(!E.on||E.mode!=='imgx'||!E.res)return;const it=A.items[E.i];if(!it||it.src.type!=='pdf'){return;}
    const imgs=(E.res.imgs||[]).filter(q=>q.oi>=0);imgs.forEach(q=>{const pts=q.map(p=>toView(p[0],p[1])),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),L=Math.min(...xs),T=Math.min(...ys),Wd=Math.max(...xs)-L,Ht=Math.max(...ys)-T;
      const d=document.createElement('div');d.className='ib'+(q.oi===sel?' on':'');d.style.cssText=`left:${L}px;top:${T}px;width:${Wd}px;height:${Ht}px`;d.title='拖曳移動，拖右下角縮放';const h=document.createElement('div');h.className='ih';d.append(h);lay.append(d);
      d.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();e.stopPropagation();sel=q.oi;[...lay.querySelectorAll('.ib')].forEach(x=>x.classList.toggle('on',x===d));
        const rs=e.target===h,x0=e.clientX,y0=e.clientY;let dx=0,dy=0,k=1;d.setPointerCapture(e.pointerId);
        const mv=ev=>{dx=ev.clientX-x0;dy=ev.clientY-y0;if(rs){k=Math.max(.05,Math.max((Wd+dx)/Wd,(Ht+dy)/Ht));d.style.width=Wd*k+'px';d.style.height=Ht*k+'px';}else{d.style.left=L+dx+'px';d.style.top=T+dy+'px';}};
        const up=()=>{d.removeEventListener('pointermove',mv);d.removeEventListener('pointerup',up);if(Math.abs(dx)<2&&Math.abs(dy)<2){build();return;}
          const s=E.scale;let S;if(rs){/* 以左上角（畫面上）為固定點縮放 */const a=mapp(minv(E.cssBase),L,T);S=[k,0,0,k,a[0]-k*a[0],a[1]-k*a[1]];}else{const p0=mapp(minv(E.cssBase),L,T),p1=mapp(minv(E.cssBase),L+dx,T+dy);S=[1,0,0,1,p1[0]-p0[0],p1[1]-p0[1]];}
          moveImg(it,q,S);commit();drawEditor(true);};
        d.addEventListener('pointermove',mv);d.addEventListener('pointerup',up);});
      if(q.oi===sel){const bar=document.createElement('div');bar.className='ibar';bar.style.cssText=`left:${L}px;top:${Math.max(0,T-30)}px`;
        const del=document.createElement('button');del.textContent='刪除';del.onclick=e=>{e.stopPropagation();delImg(it,q);sel=-1;commit();drawEditor(true);};
        const rep=document.createElement('button');rep.textContent='換圖片…';rep.onclick=e=>{e.stopPropagation();const i=document.createElement('input');i.type='file';i.accept='image/*';i.onchange=async()=>{if(!i.files[0])return;try{await replaceImg(it,q,await fileUrl(i.files[0]));sel=-1;commit();drawEditor(true);toast('已換成新圖片（放在原本的範圍裡，比例不變）');}catch(er){toast(er.message);}};i.click();};
        bar.append(del,rep);bar.addEventListener('pointerdown',e=>e.stopPropagation());lay.append(bar);}});
    if(!imgs.length&&(E.res.imgs||[]).length)toast('這頁的圖片在群組（表單物件）裡，目前不能單獨移動');}
  const _de=drawEditor;drawEditor=async function(){const r=await _de.apply(this,arguments);build();return r;};
  const _sm=setMode;setMode=function(m){_sm.apply(this,arguments);if(m!=='imgx')sel=-1;build();};
  page.addEventListener('pointerdown',e=>{if(E.mode!=='imgx')return;if(e.target.closest('#imgxLay .ib,#imgxLay .ibar'))return;e.stopPropagation();e.preventDefault();if(sel>=0){sel=-1;build();}},true);
  addEventListener('keydown',e=>{if(!E.on||E.mode!=='imgx'||sel<0)return;const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName))return;
    if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();e.stopImmediatePropagation();const it=A.items[E.i],q=(E.res.imgs||[]).find(x=>x.oi===sel);if(q){delImg(it,q);sel=-1;commit();drawEditor(true);}}
    else if(e.key==='Escape'){sel=-1;build();}
    else if(/^Arrow/.test(e.key)){e.preventDefault();e.stopImmediatePropagation();const it=A.items[E.i],q=(E.res.imgs||[]).find(x=>x.oi===sel);if(!q)return;const st=e.shiftKey?10:1;const dx=e.key==='ArrowLeft'?-st:e.key==='ArrowRight'?st:0,dy=e.key==='ArrowUp'?st:e.key==='ArrowDown'?-st:0;moveImg(it,q,[1,0,0,1,dx,dy]);commit();drawEditor(true);}},true);
  addEventListener('keydown',e=>{if(!E.on||e.ctrlKey||e.metaKey||e.altKey)return;const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)||ae.isContentEditable)return;if((e.key==='i'||e.key==='I')&&E.mode!=='imgx'&&!E.pop){setMode('imgx');}});
})();

/* v144 掃描優化（像手機掃描 App 和 Acrobat「增強掃描」的做法，自己寫）：手機拍的文件、掃描檔變成乾淨的頁面。
   1) 拉正紙張：縮到長邊 600，Otsu 門檻找最大的亮色區塊（紙），四個角＝x+y、x−y 最大最小的點，面積在 25%～97% 才做；用投影變換（homography）反算每個像素拉成長方形（寬高取對邊平均長度）。
   2) 拉直：取暗的點（字），角度 −8°～8° 每 0.2° 做水平投影，方差最大的角度＝字的行最平，轉回來（白色補邊）。
   3) 去陰影：背景亮度＝縮小圖先取局部最大（蓋掉字）再模糊，每點除以背景亮度（變白），黑點往下壓。
   4) 模式：彩色／灰階／黑白（去陰影後用 Otsu 切）。結果存成 JPG 頁面（原本是 PDF 頁時用 item.fit 保持原本的紙張大小），會進自動存檔（A.assets 'scan:…'）。不是 AI，文字不會變成可以搜尋（要再用文字辨識）。 */
(function(){
  function otsu(h,n){let sum=0;for(let i=0;i<256;i++)sum+=i*h[i];let sB=0,wB=0,best=0,th=128;for(let i=0;i<256;i++){wB+=h[i];if(!wB)continue;const wF=n-wB;if(!wF)break;sB+=i*h[i];const mB=sB/wB,mF=(sum-sB)/wF,v=wB*wF*(mB-mF)*(mB-mF);if(v>best){best=v;th=i;}}return th;}
  function grayOf(c,w,h){const x=document.createElement('canvas');x.width=w;x.height=h;const g=x.getContext('2d',{willReadFrequently:true});g.drawImage(c,0,0,w,h);const d=g.getImageData(0,0,w,h).data,o=new Uint8Array(w*h);for(let i=0;i<w*h;i++)o[i]=(d[i*4]*77+d[i*4+1]*150+d[i*4+2]*29)>>8;return o;}
  function solveH(src,dst){/* dst→src 的 3×3（用來反算） */const A=[],b=[];for(let i=0;i<4;i++){const[x,y]=dst[i],[u,v]=src[i];A.push([x,y,1,0,0,0,-u*x,-u*y]);b.push(u);A.push([0,0,0,x,y,1,-v*x,-v*y]);b.push(v);}
    for(let i=0;i<8;i++){let p=i;for(let r=i+1;r<8;r++)if(Math.abs(A[r][i])>Math.abs(A[p][i]))p=r;[A[i],A[p]]=[A[p],A[i]];[b[i],b[p]]=[b[p],b[i]];for(let r=0;r<8;r++){if(r===i)continue;const f=A[r][i]/A[i][i];for(let c=i;c<8;c++)A[r][c]-=f*A[i][c];b[r]-=f*b[i];}}
    const h=b.map((v,i)=>v/A[i][i]);return[...h,1];}
  function findPaper(c){const W=c.width,H=c.height,k=600/Math.max(W,H),w=Math.round(W*k),h=Math.round(H*k),g=grayOf(c,w,h),hist=new Array(256).fill(0);g.forEach(v=>hist[v]++);const th=otsu(hist,w*h);
    const lab=new Int32Array(w*h).fill(-1);let best=null;const st=new Int32Array(w*h);
    for(let s=0;s<w*h;s++){if(lab[s]>=0||g[s]<=th)continue;let sp=0,n=0,id=s;st[sp++]=s;lab[s]=id;const pts=[];let t=false;
      while(sp){const p=st[--sp];n++;const x=p%w,y=(p-x)/w;if(n%3===0)pts.push([x,y]);for(const q of[x>0?p-1:-1,x<w-1?p+1:-1,y>0?p-w:-1,y<h-1?p+w:-1])if(q>=0&&lab[q]<0&&g[q]>th){lab[q]=id;st[sp++]=q;}}
      if(!best||n>best.n)best={n,pts};}
    if(!best||best.n<w*h*.25||best.n>w*h*.97)return null;
    let tl,tr,br,bl;for(const p of best.pts){const s=p[0]+p[1],d=p[0]-p[1];if(!tl||s<tl[0]+tl[1])tl=p;if(!br||s>br[0]+br[1])br=p;if(!tr||d>tr[0]-tr[1])tr=p;if(!bl||d<bl[0]-bl[1])bl=p;}
    const q=[tl,tr,br,bl].map(p=>[(p[0]+.5)/k,(p[1]+.5)/k]);/* 四邊形面積要夠大、不能太扭 */const area=Math.abs((q[0][0]*q[1][1]-q[1][0]*q[0][1])+(q[1][0]*q[2][1]-q[2][0]*q[1][1])+(q[2][0]*q[3][1]-q[3][0]*q[2][1])+(q[3][0]*q[0][1]-q[0][0]*q[3][1]))/2;
    if(area<W*H*.2)return null;return q;}
  function warp(c,q){const L=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);let ow=Math.round((L(q[0],q[1])+L(q[3],q[2]))/2),oh=Math.round((L(q[0],q[3])+L(q[1],q[2]))/2);const cap=Math.min(1,3200/Math.max(ow,oh));ow=Math.round(ow*cap);oh=Math.round(oh*cap);
    const Hm=solveH(q,[[0,0],[ow,0],[ow,oh],[0,oh]]),W=c.width,H=c.height,sd=c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,W,H).data,o=document.createElement('canvas');o.width=ow;o.height=oh;const ox=o.getContext('2d'),od=ox.createImageData(ow,oh),D=od.data;
    for(let y=0;y<oh;y++)for(let x=0;x<ow;x++){const X=x+.5,Y=y+.5,z=Hm[6]*X+Hm[7]*Y+1,u=(Hm[0]*X+Hm[1]*Y+Hm[2])/z-.5,v=(Hm[3]*X+Hm[4]*Y+Hm[5])/z-.5;const x0=Math.max(0,Math.min(W-2,Math.floor(u))),y0=Math.max(0,Math.min(H-2,Math.floor(v))),fx=Math.max(0,Math.min(1,u-x0)),fy=Math.max(0,Math.min(1,v-y0)),i=(y0*W+x0)*4,j=(y*ow+x)*4;
      for(let ch=0;ch<3;ch++)D[j+ch]=(sd[i+ch]*(1-fx)+sd[i+4+ch]*fx)*(1-fy)+(sd[i+W*4+ch]*(1-fx)+sd[i+W*4+4+ch]*fx)*fy;D[j+3]=255;}
    ox.putImageData(od,0,0);return o;}
  function skewAngle(c){const W=c.width,H=c.height,k=Math.min(1,1000/Math.max(W,H)),w=Math.round(W*k),h=Math.round(H*k),g=grayOf(c,w,h),hist=new Array(256).fill(0);g.forEach(v=>hist[v]++);const th=Math.min(otsu(hist,w*h),160);
    const P=[];for(let y=0;y<h;y+=1)for(let x=0;x<w;x+=1)if(g[y*w+x]<th)P.push(x-w/2,y-h/2);if(P.length<200)return 0;const stride=P.length>120000?Math.ceil(P.length/120000)*2:2;
    let best=0,bv=-1,v0=0;const bins=new Float64Array(h*2+4);for(let a=-8;a<=8.001;a+=.2){const r=a*Math.PI/180,s=Math.sin(r),co=Math.cos(r);bins.fill(0);for(let i=0;i<P.length;i+=stride){const yy=Math.round(-P[i]*s+P[i+1]*co+h);if(yy>=0&&yy<bins.length)bins[yy]++;}
      let m=0,v=0,n=bins.length;for(let i=0;i<n;i++)m+=bins[i];m/=n;for(let i=0;i<n;i++)v+=(bins[i]-m)*(bins[i]-m);if(Math.abs(a)<.01)v0=v;if(v>bv){bv=v;best=a;}}
    /* 0° 跟最好的角度差不多（不到 12%）＝本來就是正的，不轉（避免亂轉） */return Math.abs(best)<.15||bv<v0*1.12?0:best;}
  function rotate(c,deg){if(!deg)return c;const r=deg*Math.PI/180,W=c.width,H=c.height,o=document.createElement('canvas');o.width=W;o.height=H;const x=o.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,W,H);x.translate(W/2,H/2);x.rotate(-r);x.drawImage(c,-W/2,-H/2);return o;}
  function flatten(c,mode){const W=c.width,H=c.height,x=c.getContext('2d',{willReadFrequently:true}),im=x.getImageData(0,0,W,H),d=im.data;
    /* 背景亮度：縮到長邊 300，局部最大（半徑 3）蓋掉字，再模糊 */const k=300/Math.max(W,H),w=Math.max(8,Math.round(W*k)),h=Math.max(8,Math.round(H*k)),g=grayOf(c,w,h),mx=new Uint8Array(w*h),R=3;
    for(let y=0;y<h;y++)for(let X=0;X<w;X++){let m=0;for(let dy=-R;dy<=R;dy++){const yy=Math.min(h-1,Math.max(0,y+dy));for(let dx=-R;dx<=R;dx++){const xx=Math.min(w-1,Math.max(0,X+dx));const v=g[yy*w+xx];if(v>m)m=v;}}mx[y*w+X]=m;}
    const bc=document.createElement('canvas');bc.width=w;bc.height=h;const bx=bc.getContext('2d'),bi=bx.createImageData(w,h);for(let i=0;i<w*h;i++){bi.data[i*4]=bi.data[i*4+1]=bi.data[i*4+2]=mx[i];bi.data[i*4+3]=255;}bx.putImageData(bi,0,0);
    const big=document.createElement('canvas');big.width=W;big.height=H;const gx=big.getContext('2d',{willReadFrequently:true});gx.filter=`blur(${Math.max(2,W/w*2)}px)`;gx.drawImage(bc,0,0,W,H);const bd=gx.getImageData(0,0,W,H).data;
    const hist=new Array(256).fill(0);
    for(let i=0;i<W*H;i++){const b=Math.max(40,bd[i*4]),j=i*4;for(let ch=0;ch<3;ch++){let v=d[j+ch]/b*255;v=(v-30)*255/(250-30);d[j+ch]=v<0?0:v>255?255:v;}
      if(mode!=='color'){const L=(d[j]*77+d[j+1]*150+d[j+2]*29)>>8;d[j]=d[j+1]=d[j+2]=L;hist[L]++;}}
    if(mode==='bw'){const th=Math.min(200,Math.max(90,otsu(hist,W*H)+10));for(let i=0;i<W*H*4;i+=4){const v=d[i]<th?0:255;d[i]=d[i+1]=d[i+2]=v;}}
    x.putImageData(im,0,0);return c;}
  async function srcCanvas(it){if(it.src.type==='pdf'){const v=viewSize(it),k=Math.min(300/72,3200/Math.max(v.w,v.h));return(await renderItem(it,k,true)).canvas;}
    const bm=await createImageBitmap(new Blob([it.src.jpeg],{type:'image/jpeg'}));const r=((it.rot%360)+360)%360,c=document.createElement('canvas');c.width=r%180?bm.height:bm.width;c.height=r%180?bm.width:bm.height;const x=c.getContext('2d');x.translate(c.width/2,c.height/2);x.rotate(r*Math.PI/180);x.drawImage(bm,-bm.width/2,-bm.height/2);return c;}
  async function toSrc(c,name){const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.88)),t=document.createElement('canvas'),s=Math.min(1,220/Math.max(c.width,c.height));t.width=Math.max(1,Math.round(c.width*s));t.height=Math.max(1,Math.round(c.height*s));t.getContext('2d').drawImage(c,0,0,t.width,t.height);
    return{type:'img',jpeg:new Uint8Array(await blob.arrayBuffer()),w:c.width,h:c.height,name:name||'掃描',thumb:t.toDataURL('image/jpeg',.7)};}
  async function enhance(it,o){let c=await srcCanvas(it);const info={paper:false,angle:0};
    if(o.paper!==false){const q=findPaper(c);if(q){c=warp(c,q);info.paper=true;}}
    if(o.deskew!==false){const a=skewAngle(c);if(a){c=rotate(c,a);info.angle=+a.toFixed(1);}}
    if(o.mode!=='none')flatten(c,o.mode||'gray');const src=await toSrc(c,it.src.name);
    const n={...it,src,rot:0,marks:[],scanOf:it.src.type==='pdf'?1:0};delete n.crop;if(it.src.type==='pdf'){const v=viewSize(it);n.fit={w:v.w,h:v.h,m:0,orient:'keep',up:true,name:'原本大小'};}
    /* 自動存檔：把 JPG 放進 assets */const key='scan:'+it.fi+'_'+it.pi;let bin='';for(let i=0;i<src.jpeg.length;i+=32768)bin+=String.fromCharCode.apply(null,src.jpeg.subarray(i,i+32768));A.assets.set(key,'data:image/jpeg;base64,'+btoa(bin));n.scanKey=key;
    return{item:n,info};}
  reg('pages.enhanceScan','掃描優化：手機拍的文件、掃描檔拉正紙張、拉直、去陰影變白，可變灰階或黑白','pages（"1-3"、"all"、"selected"，不給＝勾選的或全部）, mode（color 彩色、gray 灰階、bw 黑白、none 只拉正不調色，預設 gray）, paper（false＝不找紙張邊緣）, deskew（false＝不拉直）',async a=>{
    const list=pagesOf(a.pages||(A.sel.size?'selected':'all'));if(!list.length)throw new Error('沒有選到頁面');const out=[];
    for(const i of list){const it=A.items[i];if(it.src.blank)continue;const r=await enhance(it,{mode:a.mode,paper:a.paper,deskew:a.deskew});A.items[i]={...r.item,id:it.id};out.push({page:i+1,...r.info});}
    return out;});
  /* 自動存檔：items 存 sk（scanKey），載入時用 assets 裡的 JPG 換回優化過的頁面 */
  window.__scanSrc=async(u,name)=>{const b=await (await fetch(u)).blob(),bm=await createImageBitmap(b),c=document.createElement('canvas');c.width=bm.width;c.height=bm.height;c.getContext('2d').drawImage(bm,0,0);const r=await toSrc(c,name);r.jpeg=new Uint8Array(await b.arrayBuffer());return r;};
  async function ui(){if(!A.items.length)return toast('還沒有加入任何檔案');const mode=await rabyChoose('掃描優化'+(A.sel.size?'（勾選的 '+A.sel.size+' 頁）':'（全部頁面）')+'：拉正紙張、拉直、去陰影',[['gray','灰階（一般文件）','背景變白、字變清楚'],['bw','黑白（最清楚、檔案小）','只剩黑字白底，適合合約、表格'],['color','彩色','保留印章、螢光筆的顏色'],['none','只拉正、拉直','顏色不動']]);if(!mode)return;
    toast('正在優化…');try{const r=await runCmd('pages.enhanceScan',{mode});commit();const p=r.filter(x=>x.paper).length,s=r.filter(x=>x.angle).length;toast('已優化 '+r.length+' 頁'+(p?'，'+p+' 頁拉正了紙張':'')+(s?'，'+s+' 頁拉直了':'')+'。不滿意按復原。字還不能搜尋，需要的話再按「文字辨識」');}catch(e){toast(e.message);}}
  const ref=document.getElementById('bCrop');if(ref){const b=document.createElement('button');b.id='bScan';b.textContent='掃描優化';b.title='手機拍的文件或掃描檔：自動拉正紙張、拉直、去陰影變白（灰階／黑白／彩色）';b.onclick=ui;ref.before(b);}
  window.__scan={findPaper,skewAngle,warp,flatten};
})();

/* v151 書籤：保留原檔書籤（照新頁序，刪掉的頁不留）、自己加書籤（item.bm），合併多檔時每個檔案一層、原檔書籤放在它下面。 */
(function(){
  function dests(doc){if(doc._dests!==undefined)return doc._dests;const m=new Map();try{const root=doc.res(doc.trailer.get('Root'));const old=doc.res(root.get('Dests'));if(old instanceof Map)for(const[k,v]of old)m.set(k,v);
      const nm=doc.res(root.get('Names')),dt=nm instanceof Map?doc.res(nm.get('Dests')):null;const walk=(n,d)=>{n=doc.res(n);if(!(n instanceof Map)||d>30)return;const a=doc.res(n.get('Names'));if(Array.isArray(a))for(let i=0;i+1<a.length;i+=2)m.set(txtOf(doc.res(a[i])),a[i+1]);const k=doc.res(n.get('Kids'));if(Array.isArray(k))k.forEach(x=>walk(x,d+1));};if(dt)walk(dt,0);}catch(e){}
    return doc._dests=m;}
  function pageOf(doc,d){let v=doc.res(d);if(v instanceof Name||v instanceof Str){v=dests(doc).get(v instanceof Name?v.s:txtOf(v));v=doc.res(v);}if(v instanceof Map)v=doc.res(v.get('D'));if(Array.isArray(v)&&v[0]instanceof Ref)return v[0].n;if(Array.isArray(v)&&typeof v[0]==='number'&&doc.pages[v[0]])return doc.pages[v[0]].num;return null;}
  function srcOutline(doc){if(doc._ol!==undefined)return doc._ol;let out=[];try{const root=doc.res(doc.trailer.get('Root')),O=doc.res(root.get('Outlines'));const seen=new Set();let budget=5000;
      const walk=(first,d)=>{const arr=[];let r=first;while(r&&budget-->0){const key=r instanceof Ref?r.n:null;if(key!=null){if(seen.has(key))break;seen.add(key);}const n=doc.res(r);if(!(n instanceof Map))break;
          let pg=null;if(n.has('Dest'))pg=pageOf(doc,n.get('Dest'));else{const a=doc.res(n.get('A'));if(a instanceof Map&&nameIs(doc.res(a.get('S')),'GoTo'))pg=pageOf(doc,a.get('D'));}
          arr.push({title:txtOf(doc.res(n.get('Title')))||'（沒有名字）',pnum:pg,kids:d<12&&n.get('First')?walk(n.get('First'),d+1):[]});r=n.get('Next');}return arr;};
      if(O instanceof Map&&O.get('First'))out=walk(O.get('First'),0);}catch(e){out=[];}return doc._ol=out;}
  window.pdfSrcOutline=srcOutline;
  // 原本書籤 → 新頁序；那一頁被刪掉的話，有子書籤就保留（跳到第一個還在的子書籤），沒有就拿掉
  function mapTree(list,loc){const out=[];for(const b of list){const kids=mapTree(b.kids,loc);let page=b.pnum!=null?loc(b.pnum):null;if(page==null&&kids.length)page=kids[0].page;if(page==null)continue;out.push({title:b.title,page,kids});}return out;}
  function tree(items,opt){const files=opt.files||[];const docPages=new Map();items.forEach((it,i)=>{if(it.src&&it.src.type==='pdf'&&it.src.page){const d=it.src.page.doc;if(!docPages.has(d))docPages.set(d,new Map());const m=docPages.get(d);if(!m.has(it.src.page.num))m.set(it.src.page.num,i);}});
    const keep=opt.keepOl!==false,runs=opt.bm===false?[]:bookmarkRuns(items,files);const user=[];items.forEach((it,i)=>{if(it.bm)user.push({title:String(it.bm),page:i,kids:[],u:1});});
    const origFor=(doc,lo,hi)=>{if(!keep)return[];const m=docPages.get(doc);if(!m)return[];return mapTree(srcOutline(doc),n=>{const i=m.get(n);return i!=null&&i>=lo&&i<=hi?i:null;});};
    const byPage=(a,b)=>a.page-b.page;let top=[];
    if(runs.length){runs.forEach((r,k)=>{const hi=k<runs.length-1?runs[k+1].page-1:items.length-1;const docs=new Set();for(let i=r.page;i<=hi;i++){const it=items[i];if(it.src&&it.src.type==='pdf'&&it.src.page)docs.add(it.src.page.doc);}
        let kids=[];docs.forEach(d=>kids=kids.concat(origFor(d,r.page,hi)));kids=kids.concat(user.filter(u=>u.page>=r.page&&u.page<=hi)).sort(byPage);top.push({title:r.title,page:r.page,kids});});
      top=top.concat(user.filter(u=>!runs.some((r,k)=>u.page>=r.page&&u.page<=(k<runs.length-1?runs[k+1].page-1:items.length-1)))).sort(byPage);}
    else{docPages.forEach((m,d)=>top=top.concat(origFor(d,0,items.length-1)));top=top.concat(user).sort(byPage);}
    return top;}
  window.pdfOutlineTree=(items,opt)=>(window.pdfOlOverride&&window.pdfOlOverride(items))||tree(items,opt||{});window.pdfOutlineAuto=tree;
  outlineObjs=function(W,items,nums,opt){const top=((window.pdfOlOverride&&window.pdfOlOverride(items))||tree(items,opt||{}));if(!top.length)return '';const root=W.alloc();
    const write=(list,parent)=>{const ids=list.map(()=>W.alloc());let total=0;list.forEach((b,i)=>{const c=b.kids.length?write(b.kids,ids[i]):null;total+=1;
        W.set(ids[i],[`<< /Title ${pdfHexStr(b.title)} /Parent ${parent} 0 R${i?` /Prev ${ids[i-1]} 0 R`:''}${i<list.length-1?` /Next ${ids[i+1]} 0 R`:''}${c?` /First ${c.first} 0 R /Last ${c.last} 0 R /Count -${c.n}`:''} /Dest [${nums[b.page]} 0 R /Fit] >>`]);});
      return{first:ids[0],last:ids[ids.length-1],n:list.length};};
    const r=write(top,root);W.set(root,[`<< /Type /Outlines /First ${r.first} 0 R /Last ${r.last} 0 R /Count ${r.n} >>`]);return ` /Outlines ${root} 0 R /PageMode /UseOutlines`;};
  if(A.keepOl===undefined)A.keepOl=true;
  const flat=(l,d,o)=>{l.forEach(b=>{o.push({title:b.title,page:b.page+1,level:d,mine:!!b.u});flat(b.kids,d+1,o);});return o;};
  const pagesArg=v=>{if(v==null||v==='selected')return A.items.map((it,i)=>A.sel.has(it.id)?i:-1).filter(i=>i>=0);if(typeof v==='number')return[v-1];return String(v).split(/[,，]/).flatMap(p=>{const q=p.split('-').map(x=>+x);return q.length>1?Array.from({length:q[1]-q[0]+1},(_,k)=>q[0]+k-1):[q[0]-1];}).filter(i=>i>=0&&i<A.items.length);};
  reg('bookmarks.list','列出匯出時會有的書籤','',()=>({nocommit:true,result:flat(((window.pdfOlOverride&&window.pdfOlOverride(A.items))||tree(A.items,A)),0,[])}));
  reg('bookmark.add','在某一頁加書籤（名字）','page（第幾頁，預設勾選的第一頁）、title',a=>{const ix=a.page!=null?pagesArg(a.page):pagesArg('selected');const i=ix[0];if(i==null)throw new Error('要指定第幾頁（或先勾選一頁）');A.items[i]={...A.items[i],bm:String(a.title||('第 '+(i+1)+' 頁')).slice(0,120)};return{page:i+1};});
  reg('bookmark.remove','拿掉自己加的書籤','page',a=>{const ix=pagesArg(a.page);let n=0;ix.forEach(i=>{if(A.items[i].bm){const it={...A.items[i]};delete it.bm;A.items[i]=it;n++;}});return{removed:n};});
  reg('bookmarks.keepOriginal','保留原本 PDF 的書籤（開／關）','on',a=>{A.keepOl=a.on!==false;const c=document.getElementById('olKeep');if(c)c.checked=A.keepOl;return{on:A.keepOl};});
  // 介面：縮圖左上角綠色書籤標籤（點＝改名／拿掉），右邊「書籤」區多「保留原檔書籤」＋「看書籤」，上方「加書籤」
  const _rf=refresh;refresh=function(){_rf.apply(this,arguments);document.querySelectorAll('#grid .tile').forEach(t=>{const it=A.items[+t.dataset.i];const old=t.querySelector('.bmTag');if(!it||!it.bm){if(old)old.remove();return;}if(old&&old.textContent==='🔖 '+it.bm)return;if(old)old.remove();
      const g=el('div','bmTag','🔖 '+it.bm);g.title='書籤（點一下改名或拿掉）';g.style.cssText='position:absolute;left:4px;top:4px;z-index:3;max-width:80%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:#2fa36b;color:#fff;font-size:10px;font-weight:700;padding:1px 6px;border-radius:8px;cursor:pointer';
      g.onclick=async e=>{e.stopPropagation();const i=A.items.indexOf(it);const v=await rabyAsk('書籤名字（清空＝拿掉這個書籤）',it.bm);if(v==null)return;if(String(v).trim())await runCmd('bookmark.add',{page:i+1,title:String(v).trim()});else await runCmd('bookmark.remove',{page:i+1});commit();};
      if(getComputedStyle(t).position==='static')t.style.position='relative';t.append(g);});};
  async function addUI(){if(!A.items.length)return toast('還沒有加入任何檔案');let ix=pagesArg('selected');if(!ix.length)return toast('先勾選要加書籤的那一頁');if(ix.length>1)toast('勾了好幾頁，書籤加在第一頁（第 '+(ix[0]+1)+' 頁）');
    const v=await rabyAsk('書籤名字（之後在閱讀器的書籤欄點它就會跳到這一頁）',A.items[ix[0]].bm||('第 '+(ix[0]+1)+' 頁'));if(v==null||!String(v).trim())return;await runCmd('bookmark.add',{page:ix[0]+1,title:String(v).trim()});commit();toast('已加書籤，匯出後在閱讀器左邊的書籤欄看得到');}
  async function viewUI(){const l=flat(((window.pdfOlOverride&&window.pdfOlOverride(A.items))||tree(A.items,A)),0,[]);if(!l.length)return toast('目前沒有書籤：點選一頁，用選單「頁面 → 書籤 → 在選到的頁加書籤」');const v=await rabyChoose('匯出時的書籤（點一個跳到那一頁）',l.slice(0,60).map((b,i)=>[String(i),'\u3000'.repeat(b.level)+(b.mine?'🔖 ':'')+b.title,'第 '+b.page+' 頁'+(b.mine?'（自己加的）':'')]));
    if(v==null)return;const b=l[+v];const t=document.querySelectorAll('#grid .tile')[b.page-1];if(t){t.scrollIntoView({block:'center'});t.animate([{outline:'3px solid #2fa36b'},{outline:'3px solid transparent'}],{duration:1200});}}
  const bmRow=document.getElementById('bmOn');if(bmRow){const row=bmRow.closest('.row');const r2=el('div','row');r2.innerHTML='<label class="chk" title="原本 PDF 裡的書籤（目錄）照新的頁序留下來，刪掉的頁不留"><input type="checkbox" id="olKeep" checked> 保留原本 PDF 的書籤</label>';row.after(r2);
    const c=r2.querySelector('input');c.checked=A.keepOl!==false;c.onchange=()=>{A.keepOl=c.checked;};const b=el('button',null,'看書籤…');b.id='bBmView';b.title='列出匯出時會有的書籤';b.onclick=viewUI;const ad=el('button',null,'＋ 在勾選的頁加書籤');ad.id='bBmAdd';ad.title='在勾選的頁加一個書籤（匯出後閱讀器的書籤欄點了會跳過去）';ad.onclick=addUI;const r3=el('div','row');r3.append(ad,b);r2.after(r3);}
})();
/* v158 文件資訊＋移除隱藏資訊（像 Acrobat 的「內容」和「移除隱藏資訊」）：
   A.meta={title,author,subject,keywords}（寫進 Info，有標題就 /DisplayDocTitle，瀏覽器分頁顯示標題不是檔名）；
   A.clean={on,comments}：匯出時拿掉每頁的中繼資料（Metadata、PieceInfo、Thumb）、頁面動作 AA、附件和多媒體註解、會執行程式的連結（JavaScript、Launch、SubmitForm、ImportData），comments＝連原本的留言、螢光筆等註解也拿掉。
   我們本來就不會複製原檔的文件層級東西（原本的 Info、XMP、文件 JavaScript、附件清單），所以那些一律不會帶出去。 */
(function(){
  if(!A.meta)A.meta={title:'',author:'',subject:'',keywords:''};if(!A.clean)A.clean={on:false,comments:false};
  const pad=n=>String(n).padStart(2,'0');
  const pdfDate=d=>{const o=-d.getTimezoneOffset(),sg=o>=0?'+':'-',ao=Math.abs(o);return`D:${d.getFullYear()}${pad(d.getMonth()+1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}${sg}${pad(ao/60|0)}'${pad(ao%60)}'`;};
  window.pdfInfoDict=function(opt){const m=(opt&&opt.meta)||{},o=['<< /Producer (Raby PDF)'];const add=(k,v)=>{v=String(v||'').trim();if(v)o.push(` /${k} ${pdfHexStr(v.slice(0,500))}`);};
    add('Title',m.title);add('Author',m.author);add('Subject',m.subject);add('Keywords',m.keywords);const d=pdfDate(new Date());o.push(` /CreationDate (${d}) /ModDate (${d}) >>`);return o.join('');};
  window.pdfMetaCat=opt=>opt&&opt.meta&&String(opt.meta.title||'').trim()?' /ViewerPreferences << /DisplayDocTitle true >>':'';
  const MEDIA=['FileAttachment','Sound','Movie','Screen','RichMedia','3D'],MARKUP=['Text','FreeText','Line','Square','Circle','Polygon','PolyLine','Highlight','Underline','Squiggly','StrikeOut','Stamp','Caret','Ink','Popup','Redact'];
  const BAD=['JavaScript','Launch','SubmitForm','ImportData','ResetForm','Rendition','Sound','Movie'];
  window.pdfCleanPage=function(doc,dict,c){if(!c||!c.on)return;['Metadata','PieceInfo','Thumb','AA','SeparationInfo'].forEach(k=>dict.delete(k));
    const an=doc.res(dict.get('Annots'));if(!Array.isArray(an))return;let gone=0;
    const keep=an.filter(r=>{const a=doc.res(r);if(!(a instanceof Map))return false;const st=doc.res(a.get('Subtype')),nm=st&&st.s;
      if(MEDIA.includes(nm)){gone++;return false;}if(c.comments&&MARKUP.includes(nm)){gone++;return false;}
      const act=doc.res(a.get('A'));if(act instanceof Map){const s=doc.res(act.get('S'));if(s&&BAD.includes(s.s)){gone++;return false;}}
      if(a.get('AA')&&nm!=='Widget'){gone++;return false;}return true;});
    if(keep.length)dict.set('Annots',keep);else dict.delete('Annots');window.__pdfCleanGone=(window.__pdfCleanGone||0)+gone;};
  reg('doc.properties','設定文件資訊（標題、作者、主旨、關鍵字）','title, author, subject, keywords',a=>{for(const k of['title','author','subject','keywords'])if(a[k]!=null)A.meta={...A.meta,[k]:String(a[k]).slice(0,500)};syncMeta();return{...A.meta};});
  reg('doc.clean','匯出時移除隱藏資訊（開／關）','on, comments（true＝連原本的留言註解也拿掉）',a=>{A.clean={on:a.on!==false,comments:!!a.comments};syncMeta();return{...A.clean};});
  // 介面：匯出段落多兩列
  const ref=document.getElementById('formFlat');let ck,ck2,mb;
  function syncMeta(){if(ck)ck.checked=!!A.clean.on;if(ck2){ck2.checked=!!A.clean.comments;ck2.disabled=!A.clean.on;}if(mb)mb.textContent=A.meta.title?'文件資訊：'+A.meta.title.slice(0,14):'文件資訊（標題、作者）…';try{auto.touch();}catch(e){}}
  if(ref){const row0=ref.closest('.row');
    const r1=el('div','row');r1.innerHTML='<label class="chk" title="拿掉中繼資料、附件、會自動執行的程式動作，傳給客戶或公開前建議勾"><input type="checkbox" id="cleanOn"> 移除隱藏資訊（中繼資料、附件、程式動作）</label>';
    const r2=el('div','row');r2.innerHTML='<label class="chk" style="margin-left:22px"><input type="checkbox" id="cleanCm"> 連原本的留言、螢光筆也拿掉</label>';
    const r3=el('div','row');mb=el('button','','文件資訊（標題、作者）…');mb.id='bMeta';mb.title='在 PDF 閱讀器的「內容」看得到；有標題時，瀏覽器分頁會顯示標題而不是檔名';r3.append(mb);
    row0.after(r1,r2,r3);ck=r1.querySelector('input');ck2=r2.querySelector('input');
    ck.onchange=()=>{A.clean={...A.clean,on:ck.checked};syncMeta();};ck2.onchange=()=>{A.clean={...A.clean,comments:ck2.checked};syncMeta();};
    mb.onclick=async()=>{const L=[['title','標題'],['author','作者'],['subject','主旨'],['keywords','關鍵字（用逗號隔開）']];const v={...A.meta};
      for(const[k,t]of L){const x=await rabyAsk(t,v[k]||'');if(x==null)return;v[k]=String(x).trim();}A.meta=v;syncMeta();toast('已設定文件資訊，匯出時會寫進去');};
    syncMeta();}
  window.pdfMeta={sync:syncMeta};
  // 匯出後提示拿掉幾個東西
  const _mk=makeOutPDF;makeOutPDF=async function(o){window.__pdfCleanGone=0;const r=await _mk.apply(this,arguments);if(A.clean&&A.clean.on&&window.__pdfCleanGone)setTimeout(()=>toast('已移除隱藏資訊（拿掉 '+window.__pdfCleanGone+' 個附件／程式動作／註解）'),1600);return r;};
})();

/* v165 附件（像 Acrobat 的「附加檔案」）：A.atts=[{id,name,desc,mime,data(Uint8Array),mt}]，匯出時寫成文件層級的 EmbeddedFiles（Names 樹）。
   原檔裡本來的附件：A.keepAtt（預設開）時一起帶出去（同名同大小只放一個）；勾「移除隱藏資訊」時原檔附件不帶。 */
(function(){
  if(!A.atts)A.atts=[];if(A.keepAtt==null)A.keepAtt=true;let aid=1;
  const MIME={pdf:'application/pdf',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',csv:'text/csv',txt:'text/plain',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',zip:'application/zip',ai:'application/postscript',psd:'image/vnd.adobe.photoshop',svg:'image/svg+xml',mp4:'video/mp4',mov:'video/quicktime',json:'application/json'};
  const mimeOf=n=>MIME[(String(n).split('.').pop()||'').toLowerCase()]||'application/octet-stream';
  // 讀原檔的附件
  async function srcAtts(doc){if(doc._atts)return doc._atts;const out=[];try{const root=doc.res(doc.trailer.get('Root')),nm=doc.res(root.get('Names')),ef=nm instanceof Map?doc.res(nm.get('EmbeddedFiles')):null;const specs=[];let budget=2000;
      const walk=(n,d)=>{n=doc.res(n);if(!(n instanceof Map)||d>20||budget--<0)return;const a=doc.res(n.get('Names'));if(Array.isArray(a))for(let i=0;i+1<a.length;i+=2)specs.push([txtOf(doc.res(a[i])),doc.res(a[i+1])]);const k=doc.res(n.get('Kids'));if(Array.isArray(k))k.forEach(x=>walk(x,d+1));};if(ef)walk(ef,0);
      for(const[key,fs]of specs){if(!(fs instanceof Map))continue;const E=doc.res(fs.get('EF'));if(!(E instanceof Map))continue;const st=doc.res(E.get('UF')||E.get('F'));if(!st||!st.dict)continue;
        let data;try{data=await decodeStream(st);}catch(e){continue;}const name=txtOf(doc.res(fs.get('UF')))||txtOf(doc.res(fs.get('F')))||key||'附件';
        const sub=doc.res(st.dict.get('Subtype'));out.push({id:'s'+out.length,name,desc:txtOf(doc.res(fs.get('Desc'))),mime:sub&&sub.s?sub.s.replace(/#2F/gi,'/'):mimeOf(name),data,orig:true,from:doc.name});}}catch(e){}
    return doc._atts=out;}
  async function origAll(items){const docs=[];for(const it of items||A.items){const d=it.src&&it.src.page&&it.src.page.doc;if(d&&!docs.includes(d))docs.push(d);}const out=[];for(const d of docs)for(const a of await srcAtts(d))out.push(a);return out;}
  const pdfStr=t=>'('+String(t).replace(/[^\x20-\x7e]/g,'_').replace(/[\\()]/g,m=>'\\'+m)+')';
  const nameTok=m=>'/'+String(m).replace(/[^A-Za-z0-9.+\-]/g,c=>'#'+c.charCodeAt(0).toString(16).padStart(2,'0').toUpperCase());
  const pad=n=>String(n).padStart(2,'0');const pdfDate=t=>{const d=new Date(t||Date.now());return`D:${d.getFullYear()}${pad(d.getMonth()+1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;};
  async function zOf(a){if(a._z&&a._zd===a.data)return a._z;const z=a.data.length>=256?await deflate(a.data):null;a._z=z&&z.length<a.data.length?z:'raw';a._zd=a.data;return a._z;}
  window.pdfAttachCat=async function(W,items,opt,hasOl){if(!opt||opt.atts!==A.atts)return'';let list=[...A.atts];
    if(A.keepAtt&&!(A.clean&&A.clean.on))for(const o of await origAll(items))if(!list.some(a=>a.name===o.name&&a.data.length===o.data.length))list.push(o);
    if(!list.length)return'';const used=new Set(),ent=[];
    for(const a of list){let key=a.name,k=2;while(used.has(key)){const m=a.name.match(/^(.*?)(\.[^.]*)?$/);key=m[1]+'-'+(k++)+(m[2]||'');}used.add(key);
      const z=await zOf(a),dict=`/Type /EmbeddedFile /Subtype ${nameTok(a.mime||mimeOf(a.name))} /Params << /Size ${a.data.length} /ModDate (${pdfDate(a.mt)}) >>`;
      const sn=z==='raw'?W.stream(dict,a.data):W.stream(dict+' /Filter /FlateDecode',z);
      const fs=W.add([`<< /Type /Filespec /F ${pdfStr(key)} /UF ${pdfHexStr(key)}${a.desc?' /Desc '+pdfHexStr(a.desc):''} /EF << /F ${sn} 0 R /UF ${sn} 0 R >> /AFRelationship /Supplement >>`]);ent.push([pdfHexStr(key),fs]);}
    ent.sort((x,y)=>x[0]<y[0]?-1:x[0]>y[0]?1:0);window.__pdfAttN=ent.length;
    return ` /Names << /EmbeddedFiles << /Names [${ent.map(e=>e[0]+' '+e[1]+' 0 R').join(' ')}] >> >>`+(hasOl?'':' /PageMode /UseAttachments');};
  async function addAtt(file,o){o=o||{};const data=new Uint8Array(await file.arrayBuffer());if(data.length>200*1024*1024)throw new Error('附件太大（上限 200MB）');
    const a={id:aid++,name:String(o.name||file.name||'附件').slice(0,200),desc:String(o.desc||'').slice(0,500),mime:file.type||mimeOf(o.name||file.name),data,mt:file.lastModified||Date.now()};A.atts=[...A.atts,a];sync();return{name:a.name,size:data.length};}
  const fmt=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB';
  async function list(){const o=A.keepAtt&&!(A.clean&&A.clean.on)?await origAll():[];return[...A.atts.map(a=>({name:a.name,size:a.data.length,desc:a.desc,from:'自己加的'})),...o.filter(x=>!A.atts.some(a=>a.name===x.name&&a.data.length===x.data.length)).map(a=>({name:a.name,size:a.data.length,desc:a.desc,from:'原檔：'+a.from}))];}
  reg('attach.add','加附件：把任何檔案（Excel、原始設計檔、照片…）夾帶在 PDF 裡','url 或 file, name（檔名）, desc（說明）',async a=>{let f=a.file;if(!f&&a.url){const b=await (await fetch(a.url)).blob();f=new File([b],a.name||decodeURIComponent(a.url.split('/').pop().split('?')[0]),{type:b.type});}if(!f)throw new Error('要給 url 或 file');return{nocommit:true,result:await addAtt(f,a)};});
  reg('attach.remove','拿掉自己加的附件','name 或 index',a=>{const i=a.name!=null?A.atts.findIndex(x=>x.name===a.name):+a.index;if(!(i>=0&&i<A.atts.length))throw new Error('找不到這個附件');A.atts=A.atts.filter((x,j)=>j!==i);sync();return{nocommit:true,result:A.atts.length};});
  reg('attach.list','列出匯出時會夾帶的附件（自己加的＋原檔本來的）','',async()=>({nocommit:true,result:await list()}));
  reg('attach.keepOriginal','原檔本來的附件要不要一起帶出去','on（true／false）',a=>{A.keepAtt=a.on!==false;sync();return{nocommit:true,result:A.keepAtt};});
  reg('attach.save','把某個附件另存到電腦','name',async a=>{const all=[...A.atts,...await origAll()];const x=all.find(z=>z.name===a.name);if(!x)throw new Error('找不到這個附件');download(new Blob([x.data],{type:x.mime}),x.name);return{nocommit:true};});
  // 介面
  let btn,pan;function sync(){if(btn)list().then(l=>{btn.textContent=l.length?'附件（'+l.length+'）…':'附件…';});if(pan&&pan.isConnected)draw();try{auto.touch();}catch(e){}}
  async function draw(){const l=await list();const box=pan.querySelector('.attList');box.textContent='';if(!l.length){const e=document.createElement('div');e.style.cssText='color:var(--mut);padding:8px 2px';e.textContent='還沒有附件。按「＋ 加檔案」把 Excel、原始設計檔、照片等夾帶在 PDF 裡，收到的人在 PDF 閱讀器的「附件」就能打開。';box.append(e);}
    l.forEach((a,i)=>{const r=document.createElement('div');r.className='attRow';const t=document.createElement('div');t.style.cssText='flex:1;min-width:0';const n=document.createElement('div');n.textContent='📎 '+a.name;n.style.cssText='white-space:nowrap;overflow:hidden;text-overflow:ellipsis';const s=document.createElement('div');s.style.cssText='font-size:11px;color:var(--mut)';s.textContent=fmt(a.size)+'　'+a.from+(a.desc?'　'+a.desc:'');t.append(n,s);
      const sv=document.createElement('button');sv.textContent='另存';sv.onclick=()=>runCmd('attach.save',{name:a.name});r.append(t,sv);
      if(i<A.atts.length){const d=document.createElement('button');d.textContent='拿掉';d.onclick=()=>runCmd('attach.remove',{index:i});r.append(d);}box.append(r);});
    const kc=pan.querySelector('#attKeep');kc.checked=!!A.keepAtt;kc.disabled=!!(A.clean&&A.clean.on);pan.querySelector('.attNote').textContent=A.clean&&A.clean.on?'已勾「移除隱藏資訊」：原檔本來的附件不會帶出去（自己加的會）':'';}
  function open(){if(pan&&pan.isConnected){pan.remove();return;}pan=document.createElement('div');pan.className='attPan';
    pan.style.cssText='position:fixed;right:24px;top:90px;width:380px;max-height:70vh;overflow:auto;z-index:60;background:var(--panel,#222);border:1px solid var(--line,#444);border-radius:var(--r4,14px);box-shadow:var(--sh3,0 10px 40px #0008);padding:14px;color:var(--tx,#eee);font-size:13px';
    pan.innerHTML='<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><b style="flex:1">附件（夾帶在 PDF 裡的檔案）</b><button class="attX">✕</button></div><div class="attList" style="display:flex;flex-direction:column;gap:6px"></div><div style="display:flex;gap:8px;margin-top:10px"><button class="attAdd">＋ 加檔案</button></div><label class="chk" style="display:block;margin-top:10px"><input type="checkbox" id="attKeep"> 原檔本來的附件一起帶出去</label><div class="attNote" style="font-size:11px;color:var(--mut);margin-top:4px"></div>';
    const st=document.createElement('style');st.textContent='.attRow{display:flex;gap:6px;align-items:center;padding:6px 8px;background:var(--panel2,#2a2a2a);border-radius:var(--r2,8px)}';pan.append(st);
    pan.querySelector('.attX').onclick=()=>pan.remove();pan.querySelector('#attKeep').onchange=e=>runCmd('attach.keepOriginal',{on:e.target.checked});
    pan.querySelector('.attAdd').onclick=()=>{const i=document.createElement('input');i.type='file';i.multiple=true;i.style.display='none';document.body.append(i);i.onchange=async()=>{const fl=[...i.files];i.remove();let n=0;for(const f of fl){try{await addAtt(f,{});n++;}catch(e){toast(f.name+'：'+e.message);}}if(n)toast('已加入 '+n+' 個附件，匯出時會夾帶在 PDF 裡');};i.click();};
    document.body.append(pan);draw();}
  window.pdfAttach={open,list,add:addAtt,sync};
  const mb=document.getElementById('bMeta');if(mb){btn=document.createElement('button');btn.id='bAtt';btn.textContent='附件…';btn.title='把 Excel、原始設計檔、照片等檔案夾帶在 PDF 裡（PDF 閱讀器的「附件」打得開）';btn.onclick=open;btn.style.marginLeft='6px';mb.after(btn);}
  ['cleanOn'].forEach(id=>{const c=document.getElementById(id);if(c)c.addEventListener('change',()=>sync());});
  const _mk=makeOutPDF;makeOutPDF=async function(o){window.__pdfAttN=0;const r=await _mk.apply(this,arguments);if(window.__pdfAttN)setTimeout(()=>toast('已夾帶 '+window.__pdfAttN+' 個附件'),2600);return r;};
  setTimeout(sync,0);
})();

/* v170 塗黑常見個資（像 Acrobat 塗黑的「尋找特定格式」：電話、Email、身分證、信用卡…）：每種是一條規則，交給原本的 redact 找字（findBoxes 會先拿掉空白，所以 0912 345 678 也找得到）。
   信用卡號另外做 Luhn 檢查，不合的不塗（避免把一般長數字塗掉）。先「找」列出數量和例子，確定再塗黑。 */
(function(){
  const NB='(?<![A-Za-z0-9])',NA='(?![A-Za-z0-9])';
  const PAT=[['id','身分證／居留證字號',NB+'[A-Z][12A-D89]\\d{8}'+NA],['mobile','手機號碼',NB+'(?:\\+?886[- ]?|0)9\\d{2}[- ]?\\d{3}[- ]?\\d{3}'+NA],['tel','市話（含區碼）','(?:\\(0[2-8]\\d?\\)|'+NB+'0[2-8]\\d?[- ])[- ]?\\d{3,4}[- ]?\\d{4}'+NA],
    ['email','Email','[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}'],['card','信用卡號',NB+'(?:\\d{4}[- ]?){3}\\d{4}'+NA],['date','日期（2026/1/5、2026年1月5日）',NB+'(?:19|20)\\d{2}[/.\\-年]\\d{1,2}[/.\\-月]\\d{1,2}日?'],
    ['tax','統一編號（8 位數字，可能誤判）',NB+'\\d{8}'+NA],['url','網址','(?:https?://|www\\.)[^\\s，。、）)]+']];
  // 一行的字：字跟字中間空得比較開就補一個空白（很多 PDF 字之間沒有空白字元），規則才分得出一個個詞
  function lineText(l){let s='',end=null;for(const r of l.runs){const sc=Math.hypot(r.m0[0],r.m0[1])||1;for(const g of r.g){const u=g.u||'';if(!u)continue;const p=(g.x-l.x)*l.cos+(g.y-l.y)*l.sin,w=(g.t||0)*sc;
      if(/^\s+$/.test(u)){if(!s.endsWith(' '))s+=' ';end=p+w;continue;}if(end!=null&&p-end>l.size*.2&&!s.endsWith(' '))s+=' ';s+=u;end=p+w;}}return s;}
  const luhn=s=>{const d=s.replace(/\D/g,'');if(d.length<13||d.length>19)return false;let t=0;for(let i=0;i<d.length;i++){let v=+d[d.length-1-i];if(i%2){v*=2;if(v>9)v-=9;}t+=v;}return t%10===0;};
  async function scan(kinds,pages){const out=[];for(const k of kinds){const p=PAT.find(x=>x[0]===k);if(!p)throw new Error('沒有這種：'+k);
      for(const i of pagesOf(pages||'all')){const it=A.items[i];if(!it||!it.src||it.src.type!=='pdf')continue;const{lines}=await pageLines(it);
        for(const l of lines){if(l.vert)continue;const S=lineText(l);const re=new RegExp(p[2],'g');let m;while((m=re.exec(S))){if(!m[0].length){re.lastIndex++;continue;}if(k==='card'&&!luhn(m[0]))continue;out.push({k,page:i+1,text:m[0].trim()});}}}}
    return out;}
  async function apply(kinds,pages){let n=0;const found=await scan(kinds,pages);const texts=new Map();found.forEach(f=>{if(!texts.has(f.page))texts.set(f.page,new Set());texts.get(f.page).add(f.text);});
    for(const[pg,set]of texts){const it=A.items[pg-1];for(const t of set){const bx=await findBoxes(it,t.replace(/\s+/g,'').replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),true);if(bx.length){it.marks=[...(it.marks||[]),...bx.map(b=>({...b,pii:1}))];n+=bx.length;}}}
    return{count:n,found:found.length};}
  window.pdfPII={PAT,scan,apply};
  reg('redact.patterns','找出常見個資（電話、Email、身分證、信用卡…）並塗黑','kinds（'+PAT.map(p=>p[0]).join('、')+' 的陣列）, pages（可省略＝全部）, dry（true＝只列出找到的，不塗黑）',async a=>{
    const kinds=(a.kinds&&a.kinds.length?a.kinds:['id','mobile','tel','email','card']).map(String);if(a.dry)return{nocommit:true,result:await scan(kinds,a.pages)};
    const r=await apply(kinds,a.pages);toast(r.count?`已塗黑 ${r.count} 處。匯出時這些字會從檔案刪掉`:'沒有找到');return r.count?r:{nocommit:true,result:r};});
  async function ui(){if(!A.items.length)return toast('還沒有加入任何檔案');
    const sel=await rabyPick();if(!sel||!sel.length)return;toast('正在找…');let found;try{found=await scan(sel);}catch(e){return toast(e.message);}
    if(!found.length)return toast('沒有找到這些個資');const ex=[...new Set(found.map(f=>f.text))].slice(0,6).join('、');
    const ok=await rabyConfirm(`找到 ${found.length} 處（例如：${ex}）。全部塗黑嗎？匯出時這些字會從檔案真的刪掉。`);if(!ok)return;
    const r=await runCmd('redact.patterns',{kinds:sel});if(r&&r.count){commit();try{window.drawEditor&&drawEditor();}catch(e){}}}
  function rabyPick(){return new Promise(res=>{const d=document.createElement('dialog');d.style.cssText='background:var(--panel,#222);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:var(--r4,14px);padding:16px;min-width:320px';
      d.innerHTML='<b>要找哪些個資？</b><div class="piiL" style="display:flex;flex-direction:column;gap:6px;margin:10px 0"></div><div style="font-size:11px;color:var(--mut);margin-bottom:8px">只找得到真的文字（掃描檔要先文字辨識）。塗黑前會先告訴你找到幾處。</div><div style="display:flex;gap:6px;justify-content:flex-end"><button class="no">取消</button><button class="pri ok">找</button></div>';
      const L=d.querySelector('.piiL');PAT.forEach(([k,n])=>{const lb=document.createElement('label');lb.className='chk';const c=document.createElement('input');c.type='checkbox';c.value=k;c.checked=['id','mobile','tel','email','card'].includes(k);lb.append(c,' '+n);L.append(lb);});
      d.querySelector('.no').onclick=()=>{d.close();d.remove();res(null);};d.querySelector('.ok').onclick=()=>{const v=[...L.querySelectorAll('input:checked')].map(c=>c.value);d.close();d.remove();res(v);};
      d.addEventListener('cancel',()=>{d.remove();res(null);});document.body.append(d);d.showModal();});}
  window.pdfPIIui=ui;
  const go=document.getElementById('edRedGo');if(go){const b=document.createElement('button');b.id='edRedPII';b.textContent='找個資…';b.title='一次找出電話、Email、身分證字號、信用卡號等，確認後全部塗黑';b.onclick=ui;go.after(b);}
})();
/* v173 測量（像 Acrobat 的「測量」工具）：編輯畫面「測量」模式，選距離／周長／面積，在頁面上點點：
   距離＝點兩下（兩個點），周長、面積＝一點一點點，點兩下、按 Enter 或點回第一點完成；Shift＝鎖 45°；Backspace 刪上一點；Esc 取消。
   比例尺 A.msr={r（1 單位紙上長度＝實際幾倍）,u（mm cm m km in ft）}，每個記號記住做的當下的比例尺 m.sc。
   記號 {k:'msr',t:'dist'|'peri'|'area',pts:[[x,y]（頁面 pt）],sc,color}；匯出成真的 PDF 註解（Line／PolyLine／Polygon，含 /Measure 比例尺字典、Contents＝結果、AP 外觀畫線和數字），Acrobat 留言清單看得到。 */
(function(){
  const UNITS={mm:1,cm:10,m:1000,km:1e6,in:25.4,ft:304.8},UN={mm:'公釐',cm:'公分',m:'公尺',km:'公里',in:'英寸',ft:'英尺'},PTMM=25.4/72;
  A.msr=A.msr||(()=>{try{const v=JSON.parse(localStorage.getItem('raby_pdf_msr')||'null');if(v&&UNITS[v.u]&&v.r>0)return v;}catch(e){}return{r:1,u:'mm'};})();
  E.msrT=E.msrT||'dist';
  const len=(p,closed)=>{let s=0;for(let i=1;i<p.length;i++)s+=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);if(closed&&p.length>2)s+=Math.hypot(p[0][0]-p[p.length-1][0],p[0][1]-p[p.length-1][1]);return s;};
  const area=p=>{let s=0;for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];s+=a[0]*b[1]-b[0]*a[1];}return Math.abs(s)/2;};
  const num=v=>{const a=Math.abs(v),d=a>=1000?0:a>=100?1:a>=10?2:3;return(+v.toFixed(d)).toLocaleString('en-US',{maximumFractionDigits:d});};
  function value(m){const s=m.sc||{r:1,u:'mm'},k=PTMM*s.r/UNITS[s.u];if(m.t==='area')return{v:area(m.pts)*k*k,u:s.u,sq:true};return{v:len(m.pts,false)*k,u:s.u};}
  const label=m=>{const r=value(m);return num(r.v)+' '+r.u+(r.sq?'²':'');};
  const kindName={dist:'距離',peri:'周長',area:'面積'};
  function anchor(m){const p=m.pts;if(m.t==='area'){let x=0,y=0;p.forEach(q=>{x+=q[0];y+=q[1];});return[x/p.length,y/p.length];}const i=Math.max(1,Math.ceil((p.length-1)/2));return[(p[i-1][0]+p[i][0])/2,(p[i-1][1]+p[i][1])/2];}
  window.pdfMsr={value,label,len,area,UNITS};
  /* 編輯畫面：畫在 #edOv 上的 SVG（滑鼠穿透），每個結果一個可點的標籤（選取、刪除） */
  function svgOf(){const ov=$('#edOv');let s=ov.querySelector('svg.msrSvg');if(!s){s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('class','msrSvg');s.style.cssText='position:absolute;left:0;top:0;overflow:visible;pointer-events:none;z-index:3';ov.append(s);}
    const pg=$('#edPage');s.setAttribute('width',pg.clientWidth);s.setAttribute('height',pg.clientHeight);return s;}
  function shape(m,draft){const P=m.pts.map(q=>toView(q[0],q[1]));if(draft&&E.msrHover)P.push(toView(E.msrHover[0],E.msrHover[1]));const c=m.color||'#e11d48',d=P.map((q,i)=>(i?'L':'M')+q[0].toFixed(1)+' '+q[1].toFixed(1)).join(' ')+(m.t==='area'&&P.length>2?' Z':'');
    let h=`<path d="${d}" fill="${m.t==='area'?c+'26':'none'}" stroke="${c}" stroke-width="1.6"${draft?' stroke-dasharray="5 3"':''}/>`;P.forEach(q=>h+=`<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="2.6" fill="#fff" stroke="${c}" stroke-width="1.2"/>`);
    if(m.t==='dist'&&P.length===2){const a=Math.atan2(P[1][1]-P[0][1],P[1][0]-P[0][0]),n=[-Math.sin(a)*5,Math.cos(a)*5];P.forEach(q=>h+=`<line x1="${q[0]-n[0]}" y1="${q[1]-n[1]}" x2="${q[0]+n[0]}" y2="${q[1]+n[1]}" stroke="${c}" stroke-width="1.6"/>`);}return h;}
  function drawMsr(){const it=A.items[E.i];if(!it||!E.cssBase||!$('#edOv'))return;const s=svgOf();let h='';(it.marks||[]).forEach(m=>{if(m.k==='msr')h+=shape(m);});
    const D=E.msrDraft;if(D&&D.pts.length){h+=shape(D,true);const tmp={...D,pts:E.msrHover?[...D.pts,E.msrHover]:D.pts};if(tmp.pts.length>=2){const a=anchor(tmp),v=toView(a[0],a[1]);h+=`<text x="${v[0]}" y="${v[1]-6}" fill="#e11d48" font-size="12" font-weight="700" text-anchor="middle" paint-order="stroke" stroke="#fff" stroke-width="3">${esc(label(tmp))}</text>`;}}
    s.innerHTML=h;}
  function esc(t){return String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}
  const _rm=renderMarksDom;renderMarksDom=function(){_rm.apply(this,arguments);const it=A.items[E.i],ov=$('#edOv');if(!it||!E.cssBase||!ov)return;drawMsr();
    (it.marks||[]).forEach((m,idx)=>{if(m.k!=='msr')return;const a=anchor(m),v=toView(a[0],a[1]),d=el('div','mkm'+(idx===E.sel?' sel':''));d.dataset.i=idx;
      d.style.cssText=`position:absolute;left:${v[0]}px;top:${v[1]}px;transform:translate(-50%,-125%);background:${idx===E.sel?'#e11d48':'#fff'};color:${idx===E.sel?'#fff':'#be123c'};border:1.5px solid #e11d48;border-radius:6px;padding:1px 6px;font:700 11px sans-serif;white-space:nowrap;cursor:pointer;z-index:4;user-select:none;pointer-events:auto`;
      d.textContent=kindName[m.t]+' '+label(m);d.title=`比例尺 1:${m.sc?m.sc.r:1}（${UN[(m.sc||{}).u||'mm']}）。點一下選取，Delete 刪除`;
      d.onpointerdown=e=>{e.stopPropagation();e.preventDefault();E.sel=idx;renderMarksDom();};
      if(idx===E.sel){const x=el('button','mkdel','✕');x.style.cssText='position:absolute;right:-10px;top:-10px';x.title='刪除（Delete）';x.onpointerdown=e=>{e.stopPropagation();e.preventDefault();removeMark(idx);};d.append(x);}ov.append(d);});};
  /* 加到記號 */
  function finish(){const D=E.msrDraft;E.msrDraft=null;E.msrHover=null;if(!D)return null;const need=D.t==='area'?3:2;if(D.pts.length<need){drawMsr();return null;}
    const it=A.items[E.i],m={k:'msr',t:D.t,pts:D.pts.map(q=>[+q[0].toFixed(2),+q[1].toFixed(2)]),sc:{...A.msr},color:'#e11d48'};it.marks=[...(it.marks||[]),m];E.sel=it.marks.length-1;commit();renderMarksDom();toast(kindName[m.t]+'：'+label(m));return m;}
  const snap=(a,p)=>{const dx=p[0]-a[0],dy=p[1]-a[1],L=Math.hypot(dx,dy),t=Math.round(Math.atan2(dy,dx)/(Math.PI/4))*(Math.PI/4);return[a[0]+L*Math.cos(t),a[1]+L*Math.sin(t)];};
  const inPage=e=>{const pg=$('#edPage');return pg&&e.target instanceof Node&&pg.contains(e.target)&&E.on;};
  window.addEventListener('pointerdown',e=>{if(E.mode!=='msr'||e.button!==0||!inPage(e)||!E.cssBase)return;if(e.target.closest('.mkm,#edPop'))return;e.preventDefault();e.stopImmediatePropagation();
    let p=toPage(e);const D=E.msrDraft;if(D&&e.shiftKey&&D.pts.length)p=snap(D.pts[D.pts.length-1],p);
    if(!D){E.sel=-1;E.msrDraft={t:E.msrT,pts:[p]};renderMarksDom();return;}
    const now=performance.now(),lc=E.msrLast,dbl=lc&&now-lc.t<450&&Math.hypot(e.clientX-lc.x,e.clientY-lc.y)<6;E.msrLast={t:now,x:e.clientX,y:e.clientY};
    if(D.t!=='dist'&&dbl){finish();return;}
    if(D.t==='area'&&D.pts.length>=3){const f=toView(D.pts[0][0],D.pts[0][1]),v=toView(p[0],p[1]);if(Math.hypot(f[0]-v[0],f[1]-v[1])<9){finish();return;}}
    D.pts.push(p);if(D.t==='dist'&&D.pts.length>=2)finish();else drawMsr();},true);
  window.addEventListener('pointermove',e=>{if(E.mode!=='msr'||!E.msrDraft||!E.cssBase||!$('#edPage'))return;let p=toPage(e);const D=E.msrDraft;if(e.shiftKey&&D.pts.length)p=snap(D.pts[D.pts.length-1],p);E.msrHover=p;drawMsr();},true);
  window.addEventListener('keydown',e=>{if(E.mode!=='msr'||!E.msrDraft||!E.on)return;
    if(e.key==='Enter'){e.preventDefault();e.stopImmediatePropagation();finish();}else if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();E.msrDraft=null;E.msrHover=null;drawMsr();}
    else if(e.key==='Backspace'){e.preventDefault();e.stopImmediatePropagation();E.msrDraft.pts.pop();if(!E.msrDraft.pts.length)E.msrDraft=null;drawMsr();}},true);
  /* 比例尺 */
  function setScale(r,u){if(!(r>0))throw new Error('比例要大於 0');if(!UNITS[u])throw new Error('單位只能是 '+Object.keys(UNITS).join('、'));A.msr={r,u};try{localStorage.setItem('raby_pdf_msr',JSON.stringify(A.msr));}catch(e){}return A.msr;}
  async function askScale(){const v=await rabyAsk('比例尺：打「1:100 m」＝圖上 1 公釐等於實際 100 公釐，用公尺顯示。單位可用 mm、cm、m、km、in、ft。量實際紙張大小打「1:1 mm」',`1:${A.msr.r} ${A.msr.u}`);if(v==null)return false;
    const m=/^\s*(?:(\d*\.?\d+)\s*[:：]\s*)?(\d*\.?\d+)\s*([a-z]+)?\s*$/i.exec(String(v));if(!m){toast('看不懂，請打像「1:100 m」這樣');return false;}const a=m[1]?+m[1]:1,b=+m[2],u=(m[3]||A.msr.u).toLowerCase();try{setScale(b/a,u);}catch(e){toast(e.message);return false;}toast(`比例尺 1:${+(b/a).toFixed(4)}，用${UN[u]}顯示（之後量的才會用新的比例尺）`);return true;}
  async function pick(){const v=await rabyChoose('要量什麼？',[['dist','距離','點兩個點'],['peri','周長','一點一點點，點兩下或 Enter 完成'],['area','面積','圍一圈，點回第一點或 Enter 完成'],['scale',`比例尺（目前 1:${+A.msr.r.toFixed(4)} ${A.msr.u}）`,'例如建築圖 1:100']],{def:['dist','peri','area'].indexOf(E.msrT)});
    if(v==='scale'){await askScale();return pick();}if(!v)return false;E.msrT=v;E.msrDraft=null;setMode('msr');return true;}
  const tools=$('#edTools'),ref=tools&&tools.querySelector('[data-mode="lnk"]');if(ref){const b=document.createElement('button');b.dataset.mode='msr';b.title='量頁面上的距離、周長、面積（可設比例尺，例如建築圖 1:100）';b.textContent='測量';b.onclick=()=>pick();(ref.nextElementSibling&&!ref.nextElementSibling.dataset.mode?ref.nextElementSibling:ref).after(b);}
  const _sm=setMode;setMode=async function(m){if(m!=='msr'){E.msrDraft=null;E.msrHover=null;}const r=await _sm.apply(this,arguments);if(m==='msr'&&$('#edHint'))$('#edHint').textContent=`測量${kindName[E.msrT]}：${E.msrT==='dist'?'點兩個點':'一點一點點，點兩下、按 Enter'+(E.msrT==='area'?' 或點回第一點':'')+'完成'}。Shift＝鎖 45°、Backspace 刪上一點、Esc 取消。比例尺 1:${+A.msr.r.toFixed(4)}（${UN[A.msr.u]}），再按一次「測量」可換種類或比例尺。`;if(m==='msr'&&$('#edPage'))$('#edPage').style.cursor='crosshair';return r;};
  /* 匯出：Line／PolyLine／Polygon 註解 */
  const _ao=annotObjs;annotObjs=async function(W,it,pageNum){const out=await _ao.apply(this,arguments);
    for(const m of it.marks||[]){if(m.k!=='msr'||!m.pts||m.pts.length<2)continue;const P=m.pts,c=cssRgb(m.color||'#e11d48').map(fx).join(' '),lb=label(m),a=anchor(m),fs=9,tw=lb.length*fs*.56+4;
      const xs=P.map(q=>q[0]).concat([a[0]-tw/2,a[0]+tw/2]),ys=P.map(q=>q[1]).concat([a[1]+fs*1.6]),x0=Math.min(...xs)-4,y0=Math.min(...ys)-4,x1=Math.max(...xs)+4,y1=Math.max(...ys)+4;
      const path=P.map((q,i)=>`${fx(q[0])} ${fx(q[1])} ${i?'l':'m'}`).join(' ')+(m.t==='area'?' h':''),lit=lb.replace(/[\\()]/g,ch=>'\\'+ch).replace('²','\\262');
      let ap=`q ${c} RG 1.2 w 1 J 1 j ${path} S Q\n`;if(m.t==='area')ap=`q /G0 gs ${c} rg ${path} f Q\n`+ap;
      ap+=`q 1 1 1 rg ${fx(a[0]-tw/2)} ${fx(a[1]+2)} ${fx(tw)} ${fx(fs*1.3)} re f Q BT /Helv ${fs} Tf ${c} rg ${fx(a[0]-tw/2+2)} ${fx(a[1]+2+fs*.3)} Td (${lit}) Tj ET\n`;
      const st=W.stream(`/Type /XObject /Subtype /Form /BBox [${fx(x0)} ${fx(y0)} ${fx(x1)} ${fx(y1)}] /Resources << /Font << /Helv << /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >> >> /ExtGState << /G0 << /ca 0.15 >> >> >>`,enc(ap));
      const sc=m.sc||{r:1,u:'mm'},cf=PTMM*sc.r/UNITS[sc.u],meas=`/Measure << /Type /Measure /Subtype /RL /R (1 pt = ${num(cf)} ${sc.u}) /X [<< /Type /NumberFormat /U (${sc.u}) /C ${cf.toFixed(8)} /D 100 >>] /D [<< /Type /NumberFormat /U (${sc.u}) /C 1 /D 100 >>] /A [<< /Type /NumberFormat /U (sq ${sc.u}) /C 1 /D 100 >>] >>`;
      const verts=P.map(q=>fx(q[0])+' '+fx(q[1])).join(' '),common=`/Rect [${fx(x0)} ${fx(y0)} ${fx(x1)} ${fx(y1)}] /C [${c}] /F 4 /P ${pageNum} 0 R /M ${pdfDate()} /Contents ${pdfText(kindName[m.t]+' '+lb)} /AP << /N ${st} 0 R >> ${meas}`;
      let d;if(m.t==='dist')d=`<< /Type /Annot /Subtype /Line /L [${verts}] /LE [/Butt /Butt] /IT /LineDimension /Cap true ${common} >>`;
      else if(m.t==='area')d=`<< /Type /Annot /Subtype /Polygon /Vertices [${verts}] /IT /PolygonDimension /IC [${c}] ${common} >>`;else d=`<< /Type /Annot /Subtype /PolyLine /Vertices [${verts}] /IT /PolyLineDimension ${common} >>`;
      out.push(W.add([d]));}
    return out;};
  /* 改頁面大小時一起換算點的位置 */
  if(typeof fitMarks==='function'){const _fm=fitMarks;fitMarks=function(marks,M){const r=_fm.apply(this,arguments),[s,,,,ox,oy]=M;return r.map(o=>o.k==='msr'&&o.pts?{...o,pts:o.pts.map(q=>[q[0]*s+ox,q[1]*s+oy]),sc:{...(o.sc||{r:1,u:'mm'}),r:(o.sc||{r:1}).r/s}}:o);};}
  reg('measure.add','在頁面上量距離／周長／面積（會變成 PDF 註解）','page（第幾頁）, type（dist、peri、area）, points（[[x,y]…] pt，從頁面左上角）, scale（例如 100＝1:100）, unit（mm、cm、m、km、in、ft）',a=>{const i=a.page?(+a.page-1):(E.i||0),it=A.items[i];if(!it)throw new Error('沒有第 '+(i+1)+' 頁');
    const t=a.type||'dist';if(!kindName[t])throw new Error('type 只能是 dist、peri、area');const pts=(a.points||[]).map(q=>[+q[0],+q[1]]);if(pts.length<(t==='area'?3:2)||pts.some(q=>!isFinite(q[0])||!isFinite(q[1])))throw new Error(t==='area'?'面積至少要 3 個點':'至少要 2 個點');
    const[,PH]=itemSize(it),sc={r:a.scale!=null?+a.scale:A.msr.r,u:a.unit||A.msr.u};if(!(sc.r>0)||!UNITS[sc.u])throw new Error('比例尺或單位不對');const m={k:'msr',t,pts:(t==='dist'?pts.slice(0,2):pts).map(q=>[q[0],PH-q[1]]),sc,color:'#e11d48'};
    it.marks=[...(it.marks||[]),m];commit();if(E.on&&E.i===i)renderMarksDom();const r=value(m);return{value:+r.v.toFixed(4),unit:r.u+(r.sq?'²':''),label:label(m)};});
  reg('measure.scale','設定測量的比例尺','scale（例如 100＝1:100）, unit（mm、cm、m、km、in、ft）',a=>{const r=setScale(a.scale!=null?+a.scale:A.msr.r,a.unit||A.msr.u);return{nocommit:true,result:r};});
  reg('measure.list','列出量過的結果','',()=>{const out=[];A.items.forEach((it,i)=>(it.marks||[]).forEach(m=>{if(m.k==='msr'){const r=value(m);out.push({page:i+1,type:m.t,value:+r.v.toFixed(4),unit:r.u+(r.sq?'²':''),label:label(m)});}}));return{nocommit:true,result:out};});
})();
/* v183 標註圖形（像 Acrobat 留言工具的矩形、橢圓、直線、箭頭）：編輯畫面「圖形」模式，先選種類，在頁面上拖一下畫出來。
   記號 {k:'shp',t:'rect'|'ellipse'|'line'|'arrow',p0,p1（頁面 pt），color,w（線粗 pt）,text（留言）}；點圖形＝選取，點兩下＝寫留言，Delete 刪，Shift＝正方／正圓／45°。
   匯出成真的 PDF 註解（Square／Circle／Line，箭頭用 /LE /OpenArrow，含 AP 外觀、/Contents 留言），Acrobat 的留言清單看得到、可以回覆。 */
(function(){
  const NAMES={rect:'矩形',ellipse:'橢圓',line:'直線',arrow:'箭頭'};E.shpT=E.shpT||'rect';E.shpC=E.shpC||'#e11d48';E.shpW=E.shpW||2;
  const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  function svgOf(){const ov=$('#edOv');let s=ov.querySelector('svg.shpSvg');if(!s){s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('class','shpSvg');s.style.cssText='position:absolute;left:0;top:0;overflow:visible;pointer-events:none;z-index:3';ov.append(s);}
    const pg=$('#edPage');s.setAttribute('width',pg.clientWidth);s.setAttribute('height',pg.clientHeight);return s;}
  function headV(a,b,L){const ang=Math.atan2(b[1]-a[1],b[0]-a[0]),s=.45;return[[b[0]-L*Math.cos(ang-s),b[1]-L*Math.sin(ang-s)],[b[0]-L*Math.cos(ang+s),b[1]-L*Math.sin(ang+s)]];}
  function shape(m,idx){const a=toView(m.p0[0],m.p0[1]),b=toView(m.p1[0],m.p1[1]),k=E.cssBase?Math.hypot(E.cssBase[0],E.cssBase[1]):1,w=Math.max(1,(m.w||2)*k),c=m.color||'#e11d48',sel=idx===E.sel;
    const pe=idx==null?'':` data-si="${idx}" style="pointer-events:${m.t==='rect'||m.t==='ellipse'?'visibleStroke':'stroke'};cursor:pointer"`,hit=idx==null?'':` stroke-width="${Math.max(w,10)}"`;
    const x=Math.min(a[0],b[0]),y=Math.min(a[1],b[1]),W=Math.abs(b[0]-a[0]),H=Math.abs(b[1]-a[1]);let g='';
    const sty=`fill="none" stroke="${c}" stroke-width="${w}"${sel?' stroke-dasharray="6 3"':''}`;
    if(m.t==='rect')g=`<rect x="${x}" y="${y}" width="${W}" height="${H}" ${sty}/>`+(idx!=null?`<rect x="${x}" y="${y}" width="${W}" height="${H}" fill="none" stroke="transparent"${hit}${pe}/>`:'');
    else if(m.t==='ellipse')g=`<ellipse cx="${x+W/2}" cy="${y+H/2}" rx="${W/2}" ry="${H/2}" ${sty}/>`+(idx!=null?`<ellipse cx="${x+W/2}" cy="${y+H/2}" rx="${W/2}" ry="${H/2}" fill="none" stroke="transparent"${hit}${pe}/>`:'');
    else{g=`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" ${sty} stroke-linecap="round"/>`;if(m.t==='arrow'){const h=headV(a,b,Math.max(9,w*4));g+=`<polyline points="${h[0].join(',')} ${b.join(',')} ${h[1].join(',')}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;}
      if(idx!=null)g+=`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="transparent"${hit}${pe}/>`;}
    if(m.text){g+=`<text x="${Math.max(a[0],b[0])+4}" y="${Math.min(a[1],b[1])-4}" font-size="11" fill="${c}" paint-order="stroke" stroke="#fff" stroke-width="3">💬 ${esc(m.text.slice(0,24))}${m.text.length>24?'…':''}</text>`;}return g;}
  function drawShp(){const it=A.items[E.i];if(!it||!E.cssBase||!$('#edOv'))return;const s=svgOf();let h='';(it.marks||[]).forEach((m,i)=>{if(m.k==='shp')h+=shape(m,i);});if(E.shpDraft)h+=shape(E.shpDraft,null);s.innerHTML=h;
    s.querySelectorAll('[data-si]').forEach(n=>{const i=+n.dataset.si;n.addEventListener('pointerdown',e=>{e.stopPropagation();e.preventDefault();
      const now=performance.now(),lc=E.shpLast;E.shpLast={t:now,i};if(lc&&lc.i===i&&now-lc.t<450){comment(i);return;}E.sel=i;renderMarksDom();});});}
  async function comment(i){const it=A.items[E.i],m=it&&it.marks[i];if(!m)return;const v=await rabyAsk('這個圖形的留言（會跟著 PDF 註解，Acrobat 的留言清單看得到；空白＝不留言）',m.text||'');if(v==null)return;
    setMarks(it.marks.map((x,j)=>j===i?{...x,text:String(v).trim()||undefined}:x));commit();renderMarksDom();}
  const _rm=renderMarksDom;renderMarksDom=function(){_rm.apply(this,arguments);drawShp();};
  const inPage=e=>{const pg=$('#edPage');return pg&&e.target instanceof Node&&pg.contains(e.target)&&E.on;};
  const cons=(t,a,p)=>{let dx=p[0]-a[0],dy=p[1]-a[1];if(t==='rect'||t==='ellipse'){const L=Math.max(Math.abs(dx),Math.abs(dy));return[a[0]+Math.sign(dx||1)*L,a[1]+Math.sign(dy||1)*L];}
    const L=Math.hypot(dx,dy),ang=Math.round(Math.atan2(dy,dx)/(Math.PI/4))*(Math.PI/4);return[a[0]+L*Math.cos(ang),a[1]+L*Math.sin(ang)];};
  window.addEventListener('pointerdown',e=>{if(E.mode!=='shp'||e.button!==0||!inPage(e)||!E.cssBase)return;if(e.target.closest('[data-si],.mkm,#edPop,.mk'))return;e.preventDefault();e.stopImmediatePropagation();
    const p0=toPage(e);E.sel=-1;E.shpDraft={k:'shp',t:E.shpT,p0,p1:p0,color:E.shpC,w:E.shpW};drawShp();
    const mv=ev=>{let p=toPage(ev);if(ev.shiftKey)p=cons(E.shpT,p0,p);E.shpDraft.p1=p;drawShp();};
    const up=()=>{removeEventListener('pointermove',mv,true);removeEventListener('pointerup',up,true);const D=E.shpDraft;E.shpDraft=null;if(!D)return;const a=toView(D.p0[0],D.p0[1]),b=toView(D.p1[0],D.p1[1]);
      if(Math.hypot(b[0]-a[0],b[1]-a[1])<6){drawShp();return;}add(E.i,D);};addEventListener('pointermove',mv,true);addEventListener('pointerup',up,true);},true);
  function add(i,D){const it=A.items[i],m={k:'shp',t:D.t,p0:D.p0.map(v=>+v.toFixed(2)),p1:D.p1.map(v=>+v.toFixed(2)),color:D.color||'#e11d48',w:+D.w||2};if(D.text)m.text=D.text;
    if(E.on&&i===E.i){setMarks([...(it.marks||[]),m]);E.sel=it.marks.length-1;}else it.marks=[...(it.marks||[]),m];commit();if(E.on&&E.i===i)renderMarksDom();return m;}
  async function pick(){const v=await rabyChoose('要畫什麼？（拖一下畫出來，Shift＝正方／正圓／45°；點兩下圖形可以寫留言）',[['rect','矩形','框起來'],['ellipse','橢圓','圈起來'],['arrow','箭頭','指給對方看'],['line','直線','劃線'],['color','顏色和粗細…',`目前 ${E.shpC}、${E.shpW} pt`]],{def:['rect','ellipse','arrow','line'].indexOf(E.shpT)});
    if(v==='color'){const c=await rabyChoose('顏色',[['#e11d48','紅'],['#f59e0b','橘'],['#16a34a','綠'],['#2563eb','藍'],['#111111','黑']]);if(c)E.shpC=c;const w=await rabyChoose('粗細',[['1','細 1 pt'],['2','一般 2 pt'],['4','粗 4 pt']]);if(w)E.shpW=+w;return pick();}
    if(!v)return false;E.shpT=v;setMode('shp');return true;}
  const tools=$('#edTools'),ref=tools&&tools.querySelector('[data-mode="msr"]');if(tools){const b=document.createElement('button');b.dataset.mode='shp';b.title='畫矩形、橢圓、箭頭、直線（會變成 PDF 留言註解）';b.textContent='圖形';b.onclick=()=>pick();if(ref)ref.after(b);else tools.append(b);}
  const _sm=setMode;setMode=async function(m){if(m!=='shp')E.shpDraft=null;const r=await _sm.apply(this,arguments);if(m==='shp'&&$('#edHint'))$('#edHint').textContent=`畫${NAMES[E.shpT]}：在頁面上拖一下。Shift＝正方／正圓／45°。點圖形選取、點兩下寫留言、Delete 刪除。`;return r;};
  /* 匯出 */
  const _ao=annotObjs;annotObjs=async function(W,it,pageNum){const out=await _ao.apply(this,arguments);
    for(const m of it.marks||[]){if(m.k!=='shp')continue;const c=cssRgb(m.color||'#e11d48').map(fx).join(' '),w=+m.w||2,a=m.p0,b=m.p1,pad=w/2+(m.t==='arrow'?w*4+2:1);
      const x0=Math.min(a[0],b[0])-pad,y0=Math.min(a[1],b[1])-pad,x1=Math.max(a[0],b[0])+pad,y1=Math.max(a[1],b[1])+pad;let ap=`q ${c} RG ${fx(w)} w 1 J 1 j\n`;
      if(m.t==='rect')ap+=`${fx(Math.min(a[0],b[0]))} ${fx(Math.min(a[1],b[1]))} ${fx(Math.abs(b[0]-a[0]))} ${fx(Math.abs(b[1]-a[1]))} re S\n`;
      else if(m.t==='ellipse'){const cx=(a[0]+b[0])/2,cy=(a[1]+b[1])/2,rx=Math.abs(b[0]-a[0])/2,ry=Math.abs(b[1]-a[1])/2,K=.5523;ap+=`${fx(cx+rx)} ${fx(cy)} m ${fx(cx+rx)} ${fx(cy+ry*K)} ${fx(cx+rx*K)} ${fx(cy+ry)} ${fx(cx)} ${fx(cy+ry)} c ${fx(cx-rx*K)} ${fx(cy+ry)} ${fx(cx-rx)} ${fx(cy+ry*K)} ${fx(cx-rx)} ${fx(cy)} c ${fx(cx-rx)} ${fx(cy-ry*K)} ${fx(cx-rx*K)} ${fx(cy-ry)} ${fx(cx)} ${fx(cy-ry)} c ${fx(cx+rx*K)} ${fx(cy-ry)} ${fx(cx+rx)} ${fx(cy-ry*K)} ${fx(cx+rx)} ${fx(cy)} c S\n`;}
      else{ap+=`${fx(a[0])} ${fx(a[1])} m ${fx(b[0])} ${fx(b[1])} l S\n`;if(m.t==='arrow'){const h=headV(a,b,Math.max(6,w*4));ap+=`${fx(h[0][0])} ${fx(h[0][1])} m ${fx(b[0])} ${fx(b[1])} l ${fx(h[1][0])} ${fx(h[1][1])} l S\n`;}}
      ap+='Q\n';const st=W.stream(`/Type /XObject /Subtype /Form /BBox [${fx(x0)} ${fx(y0)} ${fx(x1)} ${fx(y1)}]`,enc(ap));
      const common=`/Rect [${fx(x0)} ${fx(y0)} ${fx(x1)} ${fx(y1)}] /C [${c}] /BS << /W ${fx(w)} >> /F 4 /P ${pageNum} 0 R /M ${pdfDate()} /T ${pdfText(m.author||'Raby')}${m.text?' /Contents '+pdfText(m.text):''} /AP << /N ${st} 0 R >>`;let d;
      if(m.t==='rect')d=`<< /Type /Annot /Subtype /Square ${common} >>`;else if(m.t==='ellipse')d=`<< /Type /Annot /Subtype /Circle ${common} >>`;
      else d=`<< /Type /Annot /Subtype /Line /L [${fx(a[0])} ${fx(a[1])} ${fx(b[0])} ${fx(b[1])}] /LE [/None /${m.t==='arrow'?'OpenArrow':'None'}] ${common} >>`;out.push(W.add([d]));}
    return out;};
  if(typeof fitMarks==='function'){const _fm=fitMarks;fitMarks=function(marks,M){const r=_fm.apply(this,arguments),[s,,,,ox,oy]=M;return r.map(o=>o.k==='shp'?{...o,p0:[o.p0[0]*s+ox,o.p0[1]*s+oy],p1:[o.p1[0]*s+ox,o.p1[1]*s+oy],w:(o.w||2)*s}:o);};}
  window.pdfShapes={add,NAMES};
  reg('shape.add','在頁面上畫標註圖形（矩形、橢圓、直線、箭頭，會變成 PDF 留言註解）','page（第幾頁）, type（rect、ellipse、line、arrow）, from（[x,y] pt，從頁面左上角）, to（[x,y]）, color（#色碼）, width（線粗 pt）, text（留言）',a=>{const i=a.page?(+a.page-1):(E.i||0),it=A.items[i];if(!it)throw new Error('沒有第 '+(i+1)+' 頁');
    const t=a.type||'rect';if(!NAMES[t])throw new Error('type 只能是 rect、ellipse、line、arrow');const f=(a.from||[]).map(Number),to=(a.to||[]).map(Number);if(f.length<2||to.length<2||[...f,...to].some(v=>!isFinite(v)))throw new Error('from、to 要是 [x,y]');
    const[,PH]=itemSize(it);const m=add(i,{t,p0:[f[0],PH-f[1]],p1:[to[0],PH-to[1]],color:a.color||'#e11d48',w:a.width||2,text:a.text});return{page:i+1,type:t};});
  reg('shape.list','列出頁面上的標註圖形','',()=>{const out=[];A.items.forEach((it,i)=>{const[,PH]=itemSize(it);(it.marks||[]).forEach(m=>{if(m.k==='shp')out.push({page:i+1,type:m.t,from:[m.p0[0],PH-m.p0[1]],to:[m.p1[0],PH-m.p1[1]],color:m.color,text:m.text||''});});});return{nocommit:true,result:out};});
})();
/* v190 印前檢查（像出版軟體的 Preflight，做法自己寫）：送印前檢查每頁：紙張大小（大小不一）、有沒有出血框、圖片實際解析度（放在頁面上的大小算，低於 150 紅、低於門檻黃）、
   RGB 圖片和 RGB 色（rg/RG/DeviceRGB）、特別色（Separation／DeviceN）、沒有內嵌的字型、透明效果（SMask、ca/CA<1、混合模式）、註解表單（印出來可能不見）。
   只是「檢查和提醒」，不改檔案；RGB 可以用匯出的「印刷用（CMYK）」轉。 */
(function(){
  const R=(doc,v)=>doc.res(v);
  const dn=t=>{try{return decodeURIComponent(t.replace(/#([0-9a-f]{2})/gi,'%$1'));}catch(e){return t.replace(/#20/g,' ');}};
  function csName(doc,cs){cs=R(doc,cs);if(cs instanceof Name)return cs.s;if(Array.isArray(cs)){const h=R(doc,cs[0]);if(h instanceof Name){if(h.s==='ICCBased'){const s=R(doc,cs[1]),n=s&&s.dict?nnum(R(doc,s.dict.get('N')),3):3;return n===4?'DeviceCMYK':n===1?'DeviceGray':'DeviceRGB';}
        if(h.s==='Indexed')return csName(doc,cs[1]);if(h.s==='Separation'){const nm=R(doc,cs[1]);return 'Sep:'+(nm instanceof Name?nm.s:'?');}if(h.s==='DeviceN'){const ns=R(doc,cs[1]);return 'Sep:'+(Array.isArray(ns)?ns.map(x=>{x=R(doc,x);return x instanceof Name?x.s:'?';}).join('+'):'?');}return h.s;}}return '';}
  async function checkPage(it,idx,o,acc){const pg=it.src.page,doc=pg.doc,P={page:idx+1,issues:[]};const add=(lv,t)=>P.issues.push({lv,t});
    const [w,h]=itemSize(it);P.mm=[Math.round(w/72*25.4),Math.round(h/72*25.4)];
    if(!pg.dict.get('BleedBox')&&!pg.dict.get('TrimBox')&&!pg.inh.BleedBox)acc.noBleed++;
    const seenX=new Set(),fonts=acc.fonts;let rgbOps=0,trans=false;const spots=acc.spots;
    const scanOps=async(bytes,res)=>{if(!bytes)return;let ops;try{ops=parseContent(bytes);}catch(e){return;}const csr=R(doc,res&&R(doc,res).get&&R(doc,res).get('ColorSpace'));
      for(const x of ops){const op=x.op;if(op==='rg'||op==='RG'){const a=x.args||x.a||[];if(!(a.length>=3&&a[0]===a[1]&&a[1]===a[2]))rgbOps++;}
        else if((op==='cs'||op==='CS')&&(x.args||x.a||[])[0] instanceof Name){const n=(x.args||x.a)[0].s;let c=n;if(csr instanceof Map&&csr.has(n))c=csName(doc,csr.get(n));if(c==='DeviceRGB'||c==='CalRGB')rgbOps++;if(c.startsWith('Sep:'))c.slice(4).split('+').forEach(s=>s!=='All'&&s!=='None'&&spots.add(s));}}};
    const walk=async(res,depth)=>{res=R(doc,res);if(!(res instanceof Map)||depth>6)return;
      const fd=R(doc,res.get('Font'));if(fd instanceof Map)for(const[,fr]of fd){const f=R(doc,fr);if(!(f instanceof Map))continue;const key=fr instanceof Ref?fr.n:f;if(acc.seenF.has(key))continue;acc.seenF.add(key);
        const st=R(doc,f.get('Subtype')),bn=R(doc,f.get('BaseFont')),name=bn instanceof Name?bn.s.replace(/^[A-Z]{6}\+/,''):'(沒有名字)';if(st instanceof Name&&st.s==='Type3')continue;
        let d=f;if(st instanceof Name&&st.s==='Type0'){const df=R(doc,f.get('DescendantFonts'));d=Array.isArray(df)?R(doc,df[0]):null;}const desc=d instanceof Map?R(doc,d.get('FontDescriptor')):null;
        const emb=desc instanceof Map&&(desc.get('FontFile')||desc.get('FontFile2')||desc.get('FontFile3'));const fi=fonts.get(name)||{name,emb:true,pages:new Set()};if(!emb)fi.emb=false;fi.pages.add(idx+1);fonts.set(name,fi);}
      const eg=R(doc,res.get('ExtGState'));if(eg instanceof Map)for(const[,er]of eg){const e=R(doc,er);if(!(e instanceof Map))continue;const ca=nnum(R(doc,e.get('ca')),1),CA=nnum(R(doc,e.get('CA')),1),sm=R(doc,e.get('SMask')),bm=R(doc,e.get('BM'));
        if(ca<1||CA<1||(sm&&!(sm instanceof Name&&sm.s==='None'))||(bm instanceof Name&&!/^(Normal|Compatible)$/.test(bm.s)))trans=true;}
      const cs=R(doc,res.get('ColorSpace'));if(cs instanceof Map)for(const[,c]of cs){const n=csName(doc,c);if(n.startsWith('Sep:'))n.slice(4).split('+').forEach(s=>s!=='All'&&s!=='None'&&spots.add(s));}
      const xo=R(doc,res.get('XObject'));if(xo instanceof Map)for(const[,ref]of xo){const s=R(doc,ref);if(!(s instanceof Stream)||seenX.has(s))continue;seenX.add(s);const sub=R(doc,s.dict.get('Subtype'));
        if(sub instanceof Name&&sub.s==='Form'){await walk(s.dict.get('Resources')||res,depth+1);await scanOps(await sBytes(doc,s),s.dict.get('Resources')||res);}
        else if(sub instanceof Name&&sub.s==='Image'){if(R(doc,s.dict.get('ImageMask'))===true)continue;const c=csName(doc,s.dict.get('ColorSpace'));if(s.dict.get('SMask'))trans=true;
          if(c==='DeviceRGB'||c==='CalRGB')acc.rgbImg.add(s);else if(c==='DeviceCMYK')acc.cmykImg.add(s);if(c.startsWith('Sep:'))c.slice(4).split('+').forEach(x=>spots.add(x));}}};
    await walk(pg.inh.Resources,0);try{const po=await pageOps(pg);await scanOps(po.bytes,pg.inh.Resources);}catch(e){}
    /* 圖片實際解析度：照放在頁面上的大小 */
    let low=[];try{const rr=await renderPage(pg,.15,{collect:true});for(const q of rr.imgs||[]){const m=q.ctm,wi=Math.hypot(m[0],m[1])/72,hi=Math.hypot(m[2],m[3])/72;if(wi<.2||hi<.2||!q.iw)continue;
        const ppi=Math.round(Math.min(q.iw/wi,q.ih/hi));acc.imgN++;if(ppi<acc.minPpi.v)acc.minPpi={v:ppi,page:idx+1};if(ppi<o.ppi)low.push({ppi,w:Math.round(wi*25.4),h:Math.round(hi*25.4)});}}catch(e){}
    for(const l of low)add(l.ppi<150?'bad':'warn',`圖片解析度 ${l.ppi} ppi（放 ${l.w}×${l.h} 公釐）`);
    if(rgbOps)add('warn',`有 ${rgbOps} 處用 RGB 顏色（文字或圖形）`);if(trans){acc.transPages.push(idx+1);}
    const an=R(doc,pg.dict.get('Annots'));if(Array.isArray(an)){const n=an.map(a=>R(doc,a)).filter(a=>a instanceof Map&&!nameIs(R(doc,a.get('Subtype')),'Link')).length;if(n)add('info',`有 ${n} 個註解／表單欄位（印刷廠可能印不出來，可以在匯出時壓平）`);}
    return P;}
  async function preflight(o={}){o=Object.assign({ppi:300},o);const idx=pagesOf(o.pages||'all');const acc={fonts:new Map(),seenF:new Set(),spots:new Set(),rgbImg:new Set(),cmykImg:new Set(),imgN:0,minPpi:{v:1e9,page:0},noBleed:0,transPages:[]};
    const pages=[];const sizes=new Map();
    for(const i of idx){const it=A.items[i];if(!it)continue;if(it.src.type!=='pdf'){const[w,h]=itemSize(it);const P={page:i+1,mm:[Math.round(w/72*25.4),Math.round(h/72*25.4)],issues:[]};if(it.src.type==='img'&&!it.src.blank){P.issues.push({lv:'info',t:'整頁是加進來的圖片（RGB）'});acc.rgbImgPages=(acc.rgbImgPages||0)+1;}pages.push(P);}
      else pages.push(await checkPage(it,i,o,acc));const P=pages[pages.length-1],k=P.mm.join('×');sizes.set(k,(sizes.get(k)||0)+1);if(o.onProgress)o.onProgress(pages.length,idx.length);}
    const sum=[];const S=(lv,t)=>sum.push({lv,t});
    if(sizes.size>1)S('warn','頁面大小不一樣：'+[...sizes].map(([k,n])=>`${k} 公釐 ${n} 頁`).join('、'));else if(sizes.size)S('ok','頁面大小都一樣：'+[...sizes.keys()][0]+' 公釐');
    if(acc.noBleed)S('warn',`${acc.noBleed} 頁沒有出血設定（滿版的底色、照片切邊可能會露白；要的話在原始設計檔加 3 公釐出血再匯出）`);else if(pages.length)S('ok','有出血框');
    if(acc.imgN){if(acc.minPpi.v<150)S('bad',`有圖片解析度太低：最低 ${acc.minPpi.v} ppi（第 ${acc.minPpi.page} 頁），印出來會糊`);else if(acc.minPpi.v<o.ppi)S('warn',`最低圖片解析度 ${acc.minPpi.v} ppi（第 ${acc.minPpi.page} 頁），印刷建議 ${o.ppi}`);else S('ok',`${acc.imgN} 張圖片解析度都在 ${o.ppi} ppi 以上`);}
    const rgbP=pages.filter(p=>p.issues.some(x=>/RGB 顏色/.test(x.t))).length;
    if(acc.rgbImg.size||rgbP||acc.rgbImgPages)S('warn',`有 RGB 顏色：${acc.rgbImg.size+(acc.rgbImgPages||0)} 張 RGB 圖片、${rgbP} 頁有 RGB 文字或圖形（可以在匯出勾「印刷用（轉成 CMYK 四色）」）`);else S('ok','沒有 RGB 顏色'+(acc.cmykImg.size?`（${acc.cmykImg.size} 張 CMYK 圖片）`:''));
    if(acc.spots.size)S('info','有特別色：'+[...acc.spots].map(dn).join('、')+'（要跟印刷廠確認是不是真的要印特別色）');
    const bad=[...acc.fonts.values()].filter(f=>!f.emb);if(bad.length)S('bad',`${bad.length} 個字型沒有內嵌：`+bad.slice(0,8).map(f=>`${f.name}（第 ${[...f.pages].slice(0,3).join('、')} 頁）`).join('、')+'；印刷廠沒有這些字會換成別的字，請在原始檔內嵌字型或轉外框');
    else if(acc.fonts.size)S('ok',`${acc.fonts.size} 個字型都有內嵌`);
    if(acc.transPages.length)S('info',`第 ${acc.transPages.slice(0,10).join('、')}${acc.transPages.length>10?'…':''} 頁有透明效果（半透明、陰影、混合模式），舊的印刷流程可能要先平面化`);
    const nAn=pages.filter(p=>p.issues.some(x=>/註解/.test(x.t))).length;if(nAn)S('info',`${nAn} 頁有註解或表單欄位`);
    const score=sum.some(x=>x.lv==='bad')?'bad':sum.some(x=>x.lv==='warn')?'warn':'ok';
    return{score,summary:sum,pages:pages.filter(p=>p.issues.length),fonts:[...acc.fonts.values()].map(f=>({name:f.name,embedded:f.emb,pages:[...f.pages]})),spots:[...acc.spots].map(dn),images:acc.imgN,minPpi:acc.imgN?acc.minPpi.v:null};}
  function show(r){const dl=document.createElement('dialog');dl.className='pfDlg';dl.style.cssText='max-width:640px;width:92vw;background:var(--panel,#222);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:14px;padding:16px';
    const ic={ok:'✅',warn:'⚠️',bad:'⛔',info:'ℹ️'},col={ok:'#7c7',warn:'#eb5',bad:'#f66',info:'#8bf'};const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    const head={ok:'看起來可以送印',warn:'可以印，但有幾個地方建議確認',bad:'有會影響印刷品質的問題'}[r.score];
    dl.innerHTML=`<h3 style="margin:0 0 6px">印前檢查：<span style="color:${col[r.score]}">${head}</span></h3><p style="opacity:.7;font-size:12px;margin:0 0 10px">只檢查、不改檔案。正式顏色和裁切以印刷廠打樣為準。</p>
      <div>${r.summary.map(x=>`<div style="padding:5px 0;border-bottom:1px solid var(--line,#333)">${ic[x.lv]} ${esc(x.t)}</div>`).join('')}</div>
      ${r.pages.length?`<details style="margin-top:10px"><summary>每頁細節（${r.pages.length} 頁）</summary><div style="max-height:240px;overflow:auto;font-size:12px">${r.pages.map(p=>`<div style="margin:6px 0"><b>第 ${p.page} 頁</b>（${p.mm.join('×')} 公釐）${p.issues.map(x=>`<div style="color:${col[x.lv]}">${ic[x.lv]} ${esc(x.t)}</div>`).join('')}</div>`).join('')}</div></details>`:''}
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px">${r.summary.some(x=>/RGB/.test(x.t)&&x.lv!=='ok')&&document.getElementById('cmykOut')?'<button data-cmyk>匯出時轉成 CMYK</button>':''}<button data-x class="pri">好</button></div>`;
    document.body.append(dl);dl.querySelector('[data-x]').onclick=()=>{dl.close();dl.remove();};const cb=dl.querySelector('[data-cmyk]');if(cb)cb.onclick=()=>{const c=document.getElementById('cmykOut');c.checked=true;c.dispatchEvent(new Event('change',{bubbles:true}));toast('已勾「印刷用（轉成 CMYK 四色）」，匯出時會轉');dl.close();dl.remove();};
    dl.addEventListener('keydown',e=>e.stopPropagation());dl.showModal();}
  window.pdfPreflight=preflight;
  reg('preflight.run','印前檢查（解析度、RGB、字型內嵌、出血、特別色、透明）','pages（"all"、"selected"、"1-3"）, ppi（解析度門檻，預設 300）, show（true＝跳出報告）',async a=>{const r=await preflight(a||{});if(a&&a.show)show(r);return{nocommit:true,result:r};});
  const mb=document.getElementById('bMeta');if(mb){const b=document.createElement('button');b.id='bPreflight';b.textContent='印前檢查';b.title='送印前檢查：圖片解析度、RGB 顏色、字型有沒有內嵌、出血、特別色';b.style.marginLeft='6px';
    b.onclick=async()=>{if(!A.items.length)return toast('請先加入 PDF');b.disabled=true;const t=b.textContent;try{const r=await preflight({onProgress:(n,m)=>{b.textContent=`檢查中 ${n}/${m}`;}});show(r);}catch(e){toast(e.message);}finally{b.disabled=false;b.textContent=t;}};
    (document.getElementById('bAtt')||mb).after(b);}
})();
/* v196 拆分（像 Acrobat 的「分割文件」）：「拆成單頁」改成「拆分…」：每 N 頁一份、照頁碼範圍（1-3, 4-8, 9）、照最上層書籤（每章一份，名字＝書籤）、或每份不超過幾 MB（先算每頁大概大小再分組，是約略值）。
   預設打包成一個 ZIP（不會一直跳下載）。頁碼、頁首頁尾不加（跟原本拆單頁一樣）。 */
(function(){
  const safe=s=>String(s||'').replace(/[\\/:*?"<>|\n\r\t]/g,'_').trim().slice(0,60)||'未命名';
  function parseRanges(str,n){const out=[];for(const part of String(str||'').split(/[,，、;；\s]+/).filter(Boolean)){const m=part.match(/^(\d+)(?:[-~～－](\d+|end|最後))?$/i);if(!m)throw new Error('看不懂「'+part+'」，請寫成 1-3, 4, 5-10');
      const a=+m[1],b=m[2]==null?a:/^\d+$/.test(m[2])?+m[2]:n;if(a<1||b>n||a>b)throw new Error('「'+part+'」超出範圍（共 '+n+' 頁）');out.push({a:a-1,b:b-1});}if(!out.length)throw new Error('請輸入頁碼範圍');return out;}
  async function plan(o){const n=A.items.length;if(!n)throw new Error('還沒有加入任何檔案');const mode=o.mode||'every';let parts=[];
    if(mode==='every'){const k=Math.max(1,Math.min(n,Math.round(+o.n||1)));for(let i=0;i<n;i+=k)parts.push({a:i,b:Math.min(n,i+k)-1});}
    else if(mode==='ranges')parts=parseRanges(o.ranges,n);
    else if(mode==='bookmarks'){const top=window.pdfOutlineTree?pdfOutlineTree(A.items,{...A,files:A.files}):[];const marks=top.filter(b=>b.page!=null).sort((x,y)=>x.page-y.page);if(!marks.length)throw new Error('這份文件沒有書籤，請改用「每幾頁一份」或頁碼範圍');
      const seen=new Set();const u=marks.filter(b=>{if(seen.has(b.page))return false;seen.add(b.page);return true;});if(u[0].page>0)parts.push({a:0,b:u[0].page-1,name:'開頭'});u.forEach((b,i)=>parts.push({a:b.page,b:i<u.length-1?u[i+1].page-1:n-1,name:b.title}));}
    else if(mode==='size'){const lim=Math.max(.1,+o.mb||5)*1048576,sz=[];for(let i=0;i<n;i++){const bl=await buildPDF([A.items[i]],{...A,pn:{...A.pn,on:false}});sz.push(bl.size);if(o.onProgress)o.onProgress('估算大小',i+1,n);}
      let a=0,acc=0;for(let i=0;i<n;i++){if(i>a&&acc+sz[i]>lim){parts.push({a,b:i-1});a=i;acc=0;}acc+=sz[i];}parts.push({a,b:n-1});}
    else throw new Error('沒有這種拆法：'+mode);return parts;}
  async function split(o){o=o||{};const parts=await plan(o);const nm=($('#outName')&&$('#outName').value.trim())||'raby-pdf';const files=[];const used=new Set();
    for(let i=0;i<parts.length;i++){const p=parts[i];const items=A.items.slice(p.a,p.b+1);const blob=await buildPDF(items,{...A,pn:{...A.pn,on:false}});
      let base=p.name?`${nm}-${String(i+1).padStart(2,'0')}-${safe(p.name)}`:p.a===p.b?`${nm}-第${String(p.a+1).padStart(3,'0')}頁`:`${nm}-第${p.a+1}-${p.b+1}頁`;let f=base+'.pdf',k=2;while(used.has(f))f=base+'-'+(k++)+'.pdf';used.add(f);
      files.push({name:f,blob,pages:p.b-p.a+1});if(o.onProgress)o.onProgress('拆分',i+1,parts.length);}
    if(!o.noDownload){if(o.zip===false){for(const f of files){download(f.blob,f.name);await new Promise(r=>setTimeout(r,350));}}else download(await rabyZip(files.map(f=>({name:f.name,blob:f.blob}))),nm+'-拆分.zip');}
    return{count:files.length,files:files.map(f=>({name:f.name,pages:f.pages,size:f.blob.size}))};}
  window.pdfSplit=split;
  function ui(){if(!A.items.length)return toast('還沒有加入任何檔案');const n=A.items.length;let hasBm=false;try{hasBm=!!(window.pdfOutlineTree&&pdfOutlineTree(A.items,{...A,files:A.files}).length);}catch(e){}
    const st=Object.assign({mode:'every',n:1,ranges:'',mb:5,zip:true},JSON.parse(localStorage.getItem('raby_pdf_split')||'{}'));if(st.mode==='bookmarks'&&!hasBm)st.mode='every';
    const dl=document.createElement('dialog');dl.className='spDlg';dl.style.cssText='background:var(--panel,#222);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:14px;padding:16px;width:400px';
    const r=(v,t,extra)=>`<label style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="radio" name="spm" value="${v}"${st.mode===v?' checked':''}${v==='bookmarks'&&!hasBm?' disabled':''}> ${t} ${extra||''}</label>`;
    dl.innerHTML=`<h3 style="margin:0 0 8px">拆分（共 ${n} 頁）</h3>
      ${r('every','每',`<input type="number" data-k="n" min="1" max="${n}" value="${st.n}" style="width:60px"> 頁一份`)}
      ${r('ranges','照頁碼範圍',`<input data-k="ranges" value="${st.ranges}" placeholder="例如 1-3, 4-8, 9-end" style="flex:1">`)}
      ${r('bookmarks','照書籤（每一章一份，檔名＝書籤）',hasBm?'':'<span style="opacity:.6">（這份沒有書籤）</span>')}
      ${r('size','每份不超過',`<input type="number" data-k="mb" min="0.1" step="0.5" value="${st.mb}" style="width:60px"> MB（約略）`)}
      <label style="display:flex;gap:8px;margin:10px 0"><input type="checkbox" data-k="zip"${st.zip?' checked':''}> 打包成一個 ZIP（不勾＝每份分開下載）</label>
      <p class="spInfo" style="font-size:12px;opacity:.75;margin:6px 0"></p><div style="display:flex;justify-content:flex-end;gap:8px"><button data-x>取消</button><button data-ok class="pri">拆分</button></div>`;
    document.body.append(dl);const rd=()=>{st.mode=(dl.querySelector('input[name=spm]:checked')||{}).value||'every';dl.querySelectorAll('[data-k]').forEach(e=>{st[e.dataset.k]=e.type==='checkbox'?e.checked:e.type==='number'?+e.value:e.value;});};
    const info=async()=>{rd();const el2=dl.querySelector('.spInfo');if(st.mode==='size'){el2.textContent='會先算每頁大概多大，再分組。';return;}try{const p=await plan(st);el2.textContent=`會拆成 ${p.length} 份：`+p.slice(0,6).map(x=>(x.name?x.name+' ':'')+(x.a===x.b?`第 ${x.a+1} 頁`:`${x.a+1}-${x.b+1}`)).join('、')+(p.length>6?'…':'');}catch(e){el2.textContent=e.message;}};
    dl.addEventListener('input',info);dl.addEventListener('change',info);info();dl.querySelector('[data-x]').onclick=()=>{dl.close();dl.remove();};
    dl.querySelector('[data-ok]').onclick=async()=>{rd();localStorage.setItem('raby_pdf_split',JSON.stringify(st));const b=dl.querySelector('[data-ok]');b.disabled=true;
      try{const res=await split({...st,onProgress:(w,i,m)=>{b.textContent=`${w} ${i}/${m}`;}});toast(`已拆成 ${res.count} 份`+(st.zip?'（ZIP）':'（瀏覽器若詢問，請允許下載多個檔案）'));}catch(e){toast('拆分失敗：'+e.message);}dl.close();dl.remove();};
    dl.addEventListener('keydown',e=>e.stopPropagation());dl.showModal();}
  const bs=$('#bSplit');if(bs){bs.onclick=ui;bs.textContent='拆分…';bs.title='拆成好幾個 PDF：每幾頁一份、照頁碼範圍、照書籤、照檔案大小（Shift+S）';}
  reg('pages.split','把文件拆成好幾個 PDF（預設打包 ZIP）','mode（every 每 N 頁、ranges 頁碼範圍、bookmarks 照最上層書籤、size 每份不超過幾 MB）, n, ranges（"1-3, 4-8, 9-end"）, mb, zip（預設 true）, noDownload',async a=>({nocommit:true,result:await split(a||{})}));
})();
/* v202 多頁合一／小冊子（像印刷對話框的「多頁」「小冊子」，做法自己寫）：先照常做好整份（改字、簽名、註解外觀都在，表單壓平），
   再用自己的讀取器重讀，每一頁的內容變成表單物件（Form XObject，向量不變、字還能選），排到新的紙上：
   mode 2／4／6／8／9／16＝一張紙放幾頁（自動挑直橫和欄列讓頁面最大），booklet＝騎馬釘小冊子（補空白頁到 4 的倍數，第 i 張正面＝最後-2i 和 2i、背面＝2i+1 和 最後-1-2i，折起來順序就對）。
   紙張 same＝跟原本第一頁一樣（小冊子＝兩頁並排的大小）、a4、a3、letter；margin、gap 公釐；border 細框；order lr 先橫後直、tb 先直後橫。
   原本的連結、留言在新檔案裡會拿掉（照實講）。 */
(function(){
  const MM=72/25.4,PAP={a4:[595.28,841.89],a3:[841.89,1190.55],a5:[419.53,595.28],letter:[612,792]},f=v=>String(+(+v).toFixed(3));
  const GRID={2:[2,1],4:[2,2],6:[3,2],8:[4,2],9:[3,3],16:[4,4]};
  async function impose(o){o=o||{};const mode=String(o.mode||'2');const items=o.pages?pagesOfArg(o.pages):A.items;if(!items.length)throw new Error('沒有頁面');
    const blob=await buildPDF(items,{...A,formFlat:true,pn:items===A.items?A.pn:{...A.pn}});const doc=await PDFDoc.load(await blob.arrayBuffer(),'nup');const R=v=>doc.res(v);
    const W=new Writer(),pagesNum=W.alloc(),cp=makeCopier(W,doc,new Map(),null),forms=[];
    for(const pg of doc.pages){const b=doc.box(pg),bx=b.cb||b.mb,res=R(pg.inh.Resources);let cs=R(pg.dict.get('Contents'));cs=Array.isArray(cs)?cs:cs?[cs]:[];const parts=[];
      for(const r of cs){const s=R(r);if(s instanceof Stream){try{parts.push(await decodeStream(s));}catch(e){}}}let n=0;for(const p of parts)n+=p.length+1;const body=new Uint8Array(n);let q=0;for(const p of parts){body.set(p,q);q+=p.length;body[q++]=10;}
      const rn=W.alloc(),ro=[];ser(res instanceof Map?res:new Map(),ro,cp.mapRef);W.set(rn,ro);
      const num=W.stream(`/Type /XObject /Subtype /Form /BBox [${bx.map(f).join(' ')}] /Resources ${rn} 0 R /Filter /FlateDecode`,await deflate(body));
      const w=bx[2]-bx[0],h=bx[3]-bx[1],rot=b.rot;forms.push({num,bx,rot,vw:rot%180?h:w,vh:rot%180?w:h});}
    await cp.flush();
    const N=forms.length,fp=forms[0];let slots=[],PW,PH,cols,rows;
    const paper=(o.paper||'same').toLowerCase(),m=Math.max(0,+o.margin||0)*MM,g=Math.max(0,o.gap==null?(mode==='booklet'?0:4):+o.gap)*MM;
    if(mode==='booklet'){const n4=Math.ceil(N/4)*4,seq=[];for(let i=0;i<n4/4;i++){seq.push([n4-1-2*i,2*i],[2*i+1,n4-2-2*i]);}slots=seq.map(s=>s.map(k=>k<N?k:-1));cols=2;rows=1;
      if(paper==='same'){PW=fp.vw*2+2*m+g;PH=fp.vh+2*m;}else{const p=PAP[paper]||PAP.a4;PW=Math.max(p[0],p[1]);PH=Math.min(p[0],p[1]);}}
    else{const gr=GRID[mode];if(!gr)throw new Error('沒有這個版型：'+mode);const per=gr[0]*gr[1];
      const base=paper==='same'?[fp.vw,fp.vh]:(PAP[paper]||PAP.a4),opts=[];for(const [pw,ph] of [[Math.min(...base),Math.max(...base)],[Math.max(...base),Math.min(...base)]])for(const [c,r] of [gr,[gr[1],gr[0]]]){if(o.orient==='p'&&pw>ph||o.orient==='l'&&pw<ph)continue;const cw=(pw-2*m-(c-1)*g)/c,ch=(ph-2*m-(r-1)*g)/r;opts.push({pw,ph,c,r,s:Math.min(cw/fp.vw,ch/fp.vh)});}
      opts.sort((a,b)=>b.s-a.s);const best=opts[0];PW=best.pw;PH=best.ph;cols=best.c;rows=best.r;for(let i=0;i<N;i+=per){const s=[];for(let k=0;k<per;k++)s.push(i+k<N?i+k:-1);slots.push(s);}}
    const cw=(PW-2*m-(cols-1)*g)/cols,ch=(PH-2*m-(rows-1)*g)/rows,pnums=[];
    for(const s of slots){let txt='';const xo=[];s.forEach((k,j)=>{if(k<0)return;const F=forms[k];const c=o.order==='tb'?Math.floor(j/rows):j%cols,r=o.order==='tb'?j%rows:Math.floor(j/cols);
        const sc=Math.min(cw/F.vw,ch/F.vh),dw=F.vw*sc,dh=F.vh*sc;let tx=m+c*(cw+g)+(cw-dw)/2,ty=PH-m-(r+1)*ch-r*g+(ch-dh)/2;
        if(mode==='booklet')tx=j===0?m+cw-dw:m+cw+g;
        const[x0,y0,x1,y1]=F.bx;let M=F.rot===90?[0,-1,1,0,-y0,x1]:F.rot===180?[-1,0,0,-1,x1,y1]:F.rot===270?[0,1,-1,0,y1,-x0]:[1,0,0,1,-x0,-y0];
        M=[M[0]*sc,M[1]*sc,M[2]*sc,M[3]*sc,M[4]*sc+tx,M[5]*sc+ty];txt+=`q ${M.map(f).join(' ')} cm /P${j} Do Q\n`;xo.push(`/P${j} ${F.num} 0 R`);
        if(o.border)txt+=`q 0.5 w 0.6 G ${f(tx)} ${f(ty)} ${f(dw)} ${f(dh)} re S Q\n`;});
      if(mode==='booklet'&&o.fold!==false)txt+=`q 0.4 w 0.75 G [3 3] 0 d ${f(PW/2)} 0 m ${f(PW/2)} ${f(Math.min(m,12))} l S ${f(PW/2)} ${f(PH)} m ${f(PW/2)} ${f(PH-Math.min(m,12))} l S Q\n`;
      const cn=await zStream(W,txt);pnums.push(W.add([`<< /Type /Page /Parent ${pagesNum} 0 R /MediaBox [0 0 ${f(PW)} ${f(PH)}] /Resources << /XObject << ${xo.join(' ')} >> >> /Contents ${cn} 0 R >>`]));}
    W.set(pagesNum,[`<< /Type /Pages /Kids [${pnums.map(n=>n+' 0 R').join(' ')}] /Count ${pnums.length} >>`]);const cat=W.add([`<< /Type /Catalog /Pages ${pagesNum} 0 R >>`]),info=W.add(['<< /Producer (Raby PDF) >>']);
    const out=W.build(cat,info);out.sheets=pnums.length;out.pages=N;out.paper=[Math.round(PW/MM),Math.round(PH/MM)];out.cells=mode==='booklet'?2:cols*rows;return out;}
  function pagesOfArg(v){if(v==null||v==='all')return A.items;if(v==='selected')return A.items.filter(it=>A.sel.has(it.id));const n=A.items.length,ids=new Set();String(v).split(/[,，]/).forEach(p=>{const q=p.trim().split('-').map(x=>x==='end'?n:+x);if(q.length>1){for(let i=q[0];i<=q[1];i++)ids.add(i-1);}else if(q[0])ids.add(q[0]-1);});return [...ids].filter(i=>i>=0&&i<n).sort((a,b)=>a-b).map(i=>A.items[i]);}
  window.pdfImpose=impose;
  reg('export.nup','多頁合一／小冊子：把好幾頁排在一張紙上，或排成可以對折裝訂的小冊子','mode（2、4、6、8、9、16＝一張放幾頁，booklet＝騎馬釘小冊子）, paper（same＝跟原本一樣、a4、a3、a5、letter）, orient（p 直、l 橫，不給＝自動）, margin（四邊留白公釐）, gap（頁面之間公釐）, border（true＝每頁加細框）, order（lr 先橫後直、tb 先直後橫）, pages（"all"、"selected"、"1-8"）, name, noDownload',async a=>{a=a||{};const b=await impose(a);if(!a.noDownload)download(b,(a.name||'raby-pdf-'+(a.mode==='booklet'?'小冊子':a.mode+'合一'))+'.pdf');return{nocommit:true,result:{sheets:b.sheets,pages:b.pages,paperMM:b.paper,perSheet:b.cells,size:b.size}};});
  const KEY='raby_pdf_nup';const cfg=()=>{try{return Object.assign({mode:'2',paper:'a4',orient:'',margin:8,gap:4,border:false,order:'lr'},JSON.parse(localStorage.getItem(KEY)||'{}'));}catch(e){return{mode:'2',paper:'a4',margin:8,gap:4};}};
  function dlg(){if(!A.items.length)return toast('請先加入 PDF');const c=cfg(),d=document.createElement('dialog');d.className='nupDlg';d.style.cssText='background:var(--panel,#222);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:16px;padding:16px 18px;min-width:360px';
    d.innerHTML=`<h3 style="margin:0 0 8px">多頁合一／小冊子</h3><div style="font-size:12px;color:var(--mut,#999);margin-bottom:8px">做一份新的 PDF 給你印（原本的不會改）。原本的連結、留言在新檔案裡會拿掉。</div>
    <div class="row"><label>排法 <select data-k="mode"><option value="2">一張 2 頁</option><option value="4">一張 4 頁</option><option value="6">一張 6 頁</option><option value="8">一張 8 頁</option><option value="9">一張 9 頁</option><option value="16">一張 16 頁</option><option value="booklet">小冊子（對折裝訂）</option></select></label></div>
    <div class="row"><label>紙張 <select data-k="paper"><option value="a4">A4</option><option value="a3">A3</option><option value="letter">Letter</option><option value="same">跟原本一樣大</option></select></label> <label>方向 <select data-k="orient"><option value="">自動</option><option value="p">直</option><option value="l">橫</option></select></label></div>
    <div class="row"><label>留白 <input data-k="margin" type="number" min="0" max="40" style="width:56px"> 公釐</label> <label>間距 <input data-k="gap" type="number" min="0" max="30" style="width:56px"> 公釐</label></div>
    <div class="row"><label>順序 <select data-k="order"><option value="lr">先左右再往下</option><option value="tb">先往下再左右</option></select></label> <label class="chk"><input data-k="border" type="checkbox"> 每頁加細框</label></div>
    <div data-info style="font-size:12px;color:var(--mut,#999);margin:6px 0"></div><div style="display:flex;gap:8px;justify-content:flex-end"><button data-x>取消</button><button data-ok class="pri">做成 PDF</button></div>`;
    d.querySelectorAll('[data-k]').forEach(e=>{const k=e.dataset.k;if(e.type==='checkbox')e.checked=!!c[k];else e.value=c[k]==null?'':c[k];});
    const info=()=>{const md=d.querySelector('[data-k=mode]').value,n=A.items.length;d.querySelector('[data-info]').textContent=md==='booklet'?`${n} 頁 → ${Math.ceil(n/4)} 張紙（正反兩面，補 ${Math.ceil(n/4)*4-n} 頁空白），印好對折就是小冊子；印表機選「短邊翻頁」`:`${n} 頁 → ${Math.ceil(n/+md)} 張`;};info();d.querySelector('[data-k=mode]').onchange=info;
    d.querySelector('[data-x]').onclick=()=>d.close();d.addEventListener('close',()=>d.remove());
    d.querySelector('[data-ok]').onclick=async()=>{const o={};d.querySelectorAll('[data-k]').forEach(e=>{const k=e.dataset.k;o[k]=e.type==='checkbox'?e.checked:e.type==='number'?+e.value:e.value;});try{localStorage.setItem(KEY,JSON.stringify(o));}catch(e){}
      const ok=d.querySelector('[data-ok]');ok.disabled=true;ok.textContent='做檔案中…';try{const b=await impose(o);download(b,'raby-pdf-'+(o.mode==='booklet'?'小冊子':o.mode+'合一')+'.pdf');toast(`好了：${b.pages} 頁排成 ${b.sheets} 頁（紙 ${b.paper[0]}×${b.paper[1]} 公釐）`);d.close();}catch(e){toast(e.message);ok.disabled=false;ok.textContent='做成 PDF';}};
    document.body.append(d);d.showModal();}
  window.pdfImposeUI=dlg;
  const ref=document.getElementById('bPreflight')||document.getElementById('bMeta');if(ref){const b=document.createElement('button');b.id='bImpose';b.textContent='多頁合一／小冊子';b.title='好幾頁排在一張紙上（省紙、講義），或排成對折裝訂的小冊子';b.style.marginLeft='6px';b.onclick=dlg;ref.after(b);}
})();

/* v208 PDF 轉 Excel：每頁的字照位置排成表格（一頁一張工作表，或全部放一張）。
   做法：textLines 取橫的字行，行裡字距大於 0.9 倍字級的地方切開成格子；同一條基準線（差半個字級內）＝同一列；
   有 2 格以上的列，把格子的左右範圍合併成「欄」，每格放進重疊最多的那一欄。數字（千分位、小數、%、括號負數）存成真的數字。
   限制：合併儲存格、框線、底色、圖片不轉；掃描檔要先文字辨識；排版很自由的頁面會變成一欄一欄的字。 */
(function(){
  const NUMRE=/^[-−]?\(?[-−]?(?:NT\$|\$|¥|€|£)?\s?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?\)?%?$/;
  function numOf(t){const s=t.replace(/\s/g,'');if(!NUMRE.test(s))return null;if(/^0\d/.test(s.replace(/^[-−(]+/,'')))return null;let neg=/^[-−]|^\(.*\)$/.test(s);let v=parseFloat(s.replace(/[^\d.]/g,''));if(!isFinite(v))return null;const pct=/%$/.test(s);if(pct)v/=100;if(neg)v=-v;
    const dec=(s.split('.')[1]||'').replace(/\D/g,'').length;return{v,st:pct?(dec?5:4):(/,/.test(s)?(dec?3:2):(dec?6:0))};}
  function colName(i){let s='';i++;while(i>0){const m=(i-1)%26;s=String.fromCharCode(65+m)+s;i=Math.floor((i-1)/26);}return s;}
  const wid=t=>[...t].reduce((a,c)=>a+(/[\u2e80-\uffff]/.test(c)?2:1),0);
  async function pageTable(pg){const r=await renderPage(pg,1,{}),TL=textLines(r.runs),ocr=!TL.some(l=>!l.inv)&&TL.some(l=>l.inv),P=[];let skipped=0;r.canvas.width=1;
    for(const l of TL){if(l.inv&&!ocr)continue;if(l.vert||Math.abs(l.sin)>.05){skipped++;continue;}const G=lineGlyphs(l),sz=l.size,F=l.F||{},bold=!!F.bold||/bold|black|heavy|semibold/i.test(l.fname||'');
      const gx=u=>mapp(r.base,l.x+u*l.cos,l.y+u*l.sin),y=gx(0)[1];let cur=null;const flush=()=>{if(cur&&cur.g.some(q=>q.u.trim()))P.push(cur);cur=null;};
      for(const g of G){const a=gx(g.p)[0],b=gx(g.p+g.w)[0],q={u:g.u,x0:Math.min(a,b),x1:Math.max(a,b)};if(!cur){if(!g.u.trim())continue;cur={g:[q],sz,bold,y};continue;}const last=cur.g[cur.g.length-1];if(q.x0-last.x1>.9*sz&&g.u.trim()){flush();cur={g:[q],sz,bold,y};continue;}cur.g.push(q);}
      flush();}
    /* 欄位靠很近（例如靠右的數字後面緊接著靠左的備註）：如果字的開頭剛好對齊別列常用的左邊界、或前一個字剛好對齊常用的右邊界，而且中間有一點空隙，就從那裡切開 */
    const trim=pc=>{while(pc.g.length&&!pc.g[0].u.trim())pc.g.shift();while(pc.g.length&&!pc.g[pc.g.length-1].u.trim())pc.g.pop();return pc;};P.forEach(trim);
    const near=(arr,v,tol,yy)=>arr.filter(e=>Math.abs(e.v-v)<tol&&Math.abs(e.y-yy)>1).length;
    {const Ls=P.map(pc=>({v:pc.g[0].x0,y:pc.y})),Rs=P.map(pc=>({v:pc.g[pc.g.length-1].x1,y:pc.y})),Q=[];
      for(const pc of P){let st=0;for(let k=1;k<pc.g.length;k++){const a=pc.g[k-1],b=pc.g[k];if(!b.u.trim()||b.x0-a.x1<.12*pc.sz)continue;let pk=k;while(pk>0&&!pc.g[pk-1].u.trim())pk--;const aa=pc.g[pk-1]||a;
          if(near(Ls,b.x0,.3*pc.sz,pc.y)>=2||near(Rs,aa.x1,.3*pc.sz,pc.y)>=2){Q.push(trim({...pc,g:pc.g.slice(st,k)}));st=k;}}Q.push(trim({...pc,g:pc.g.slice(st)}));}
      P.length=0;for(const pc of Q)if(pc.g.length){let t='';pc.g.forEach((q,k)=>{if(k&&q.x0-pc.g[k-1].x1>.22*pc.sz&&!/\s$/.test(t)&&q.u.trim())t+=' ';t+=q.u;});P.push({t:t.trim(),x0:pc.g[0].x0,x1:pc.g[pc.g.length-1].x1,y:pc.y,sz:pc.sz,bold:pc.bold});}}
    if(!P.length)return{rows:[],ncol:0,skipped,empty:true};
    P.sort((a,b)=>a.y-b.y||a.x0-b.x0);const rows=[];for(const p of P){const R=rows[rows.length-1];if(R&&Math.abs(R.y-p.y)<.5*Math.min(R.sz,p.sz))R.ps.push(p);else rows.push({y:p.y,sz:p.sz,ps:[p]});}
    rows.forEach(R=>R.ps.sort((a,b)=>a.x0-b.x0));
    let iv=[];for(const R of rows)if(R.ps.length>1)for(const p of R.ps)iv.push([p.x0,p.x1]);iv.sort((a,b)=>a[0]-b[0]);const cols=[];for(const[a,b]of iv){const c=cols[cols.length-1];if(c&&a<=c[1]+1)c[1]=Math.max(c[1],b);else cols.push([a,b]);}
    if(!cols.length)cols.push([0,1e9]);
    /* 靠左的標題和靠右的數字不會重疊：兩欄從來沒有在同一列同時出現、又靠得很近，就併成一欄 */
    {const med=rows.map(R=>R.sz).sort((a,b)=>a-b)[rows.length>>1]||10;let again=true;while(again&&cols.length>1){again=false;const own=p=>{let bi=0,bo=-1e9;cols.forEach(([a,b],i)=>{const o=Math.min(b,p.x1)-Math.max(a,p.x0);if(o>bo){bo=o;bi=i;}});return bi;};
      const use=rows.filter(R=>R.ps.length>1).map(R=>new Set(R.ps.map(own)));for(let i=0;i<cols.length-1;i++){if(cols[i+1][0]-cols[i][1]>4*med)continue;if(use.some(u=>u.has(i)&&u.has(i+1)))continue;cols[i]=[cols[i][0],Math.max(cols[i][1],cols[i+1][1])];cols.splice(i+1,1);again=true;break;}}}
    const pick=p=>{let bi=0,bo=-1e9;cols.forEach(([a,b],i)=>{const o=Math.min(b,p.x1)-Math.max(a,p.x0);const sc=o>0?o:-(Math.max(a,p.x0)-Math.min(b,p.x1));if(sc>bo){bo=sc;bi=i;}});return bi;};
    const out=[];let prevY=null;for(const R of rows){const cells=[];for(const p of R.ps){const i=R.ps.length>1?pick(p):(p.x1-p.x0>(cols.length>1?cols[Math.min(1,cols.length-1)][1]-cols[0][0]:1e9)?0:pick(p));if(cells[i])cells[i].t+=' '+p.t;else cells[i]={t:p.t,bold:p.bold};}
      if(prevY!=null&&R.y-prevY>R.sz*2.6)out.push([]);out.push(cells);prevY=R.y;}
    return{rows:out,ncol:cols.length,skipped};}
  function sheetXml(rows,ncol){const cw=Array(Math.max(1,ncol)).fill(8);let x='';rows.forEach((cells,ri)=>{let c='';const multi=ncol<2||cells.filter(Boolean).length>1;cells.forEach((cl,ci)=>{if(!cl)return;const ref=colName(ci)+(ri+1);if(multi)cw[ci]=Math.max(cw[ci]||8,Math.min(60,wid(cl.t)+2));const n=numOf(cl.t);
        if(n)c+=`<c r="${ref}"${n.st?` s="${n.st}"`:''}><v>${n.v}</v></c>`;else c+=`<c r="${ref}" t="inlineStr"${cl.bold?' s="1"':''}><is><t xml:space="preserve">${xmlEsc(cl.t)}</t></is></c>`;});x+=`<row r="${ri+1}">${c}</row>`;});
    return`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${cw.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${x}</sheetData></worksheet>`;}
  async function pdfToExcel(o){o=o||{};const idx=pagesOf(o.pages||'all'),nm=($('#outName').value.trim()||'raby-pdf');if(!idx.length)throw new Error('沒有頁面');const prog=o.onProgress||(()=>{});
    const blob=await buildPDF(idx.map(i=>A.items[i]),A),doc=await PDFDoc.load(await blob.arrayBuffer(),'out'),sheets=[],notes=new Set();let all=[],allN=0,cells=0;
    for(let k=0;k<doc.pages.length;k++){prog(k,doc.pages.length);const T=await pageTable(doc.pages[k]);if(T.skipped)notes.add('直排或斜的字沒有轉進去');if(T.empty){notes.add('第 '+(idx[k]+1)+' 頁沒有可以讀的字（掃描檔請先做文字辨識）');}
      T.rows.forEach(r=>r.forEach(c=>{if(c)cells++;}));if(o.oneSheet){if(all.length)all.push([]);all.push(...T.rows);allN=Math.max(allN,T.ncol);}else sheets.push({name:'第'+(idx[k]+1)+'頁',xml:sheetXml(T.rows,T.ncol)});}
    if(o.oneSheet)sheets.push({name:'全部',xml:sheetXml(all,allN)});prog(doc.pages.length,doc.pages.length);if(!cells)throw new Error('找不到可以轉的字（掃描檔請先做文字辨識）');
    const E=s=>new TextEncoder().encode(s),files=[];
    files.push({name:'[Content_Types].xml',data:E(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((s,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`)});
    files.push({name:'_rels/.rels',data:E(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`)});
    files.push({name:'xl/workbook.xml',data:E(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s,i)=>`<sheet name="${xmlEsc(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`)});
    files.push({name:'xl/_rels/workbook.xml.rels',data:E(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((s,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`)});
    files.push({name:'xl/styles.xml',data:E(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="0"/><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="9" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="2" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`)});
    sheets.forEach((s,i)=>files.push({name:`xl/worksheets/sheet${i+1}.xml`,data:E(s.xml)}));
    const out=new Blob([zipStore(files)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});if(!o.noDownload)download(out,nm+'-'+stamp()+'.xlsx');window.__pdfXlsx=out;
    return{sheets:sheets.length,cells,size:out.size,notes:[...notes]};}
  async function excelGo(){if(!A.items.length)return toast('還沒有加入任何檔案');const v=await rabyChoose('轉成 Excel：表格要怎麼放？',[['page','每一頁一張工作表'],['one','全部放在同一張工作表']]);if(!v)return;
    const b=$('#bExcel'),t0=b.textContent;b.disabled=true;try{const r=await pdfToExcel({pages:A.sel.size?'selected':'all',oneSheet:v==='one',onProgress:(k,n)=>{b.textContent=`轉換中 ${k+1}/${n}`;}});
      toast('已轉成 Excel（'+r.cells+' 格）。'+(r.notes.length?'注意：'+r.notes.join('；'):'合併儲存格、框線、底色不會轉，請檢查欄位有沒有對齊。'));}catch(e){toast('轉換失敗：'+e.message);}finally{b.disabled=false;b.textContent=t0;}}
  const w=$('#bWord');if(w&&!$('#bExcel')){const b=document.createElement('button');b.id='bExcel';b.textContent='轉成 Excel';b.title='把表格轉成 Excel（.xlsx），數字可以直接計算。有勾選頁面就只轉勾選的';b.onclick=excelGo;w.after(b);}
  reg('export.excel','轉成 Excel（.xlsx，表格照位置排成格子）','pages（可省略＝全部）, oneSheet（true＝全部放一張）, noDownload',async a=>({nocommit:true,result:await pdfToExcel(a||{})}));
  window.pdfToExcel=pdfToExcel;
})();

/* v214 PDF 轉 PowerPoint（像 Acrobat 匯出成 PowerPoint）：一頁一張投影片。
   每頁先把「要轉成文字方塊的字」以外的東西（照片、色塊、線條、直排或斜的字）畫成一張背景圖，墊在最下面；
   橫排的字變成可以改的文字方塊：同一段（字級、顏色、粗細一樣、左邊對齊、行距固定、旁邊沒有同一行的別的字）併成一個方塊，原本的換行保留成換行（不會自己重新換行，位置才準），
   行距用固定點數，字型照原本的有無襯線／粗斜體挑常見字型。投影片大小＝第一頁的大小，其他頁大小不同時等比例縮放置中。pptx 自己寫（母片、版面配置、佈景主題都是最小的）。 */
(function(){
  const EMU=12700,esc=s=>xmlEsc(s);
  async function pageSlide(pg,SC){const r=await renderPage(pg,SC,{}),W=r.W/SC,H=r.H/SC,TL=textLines(r.runs),notes=new Set();const ocrOnly=!TL.some(l=>!l.inv)&&TL.some(l=>l.inv);
    const els=[],skip=new Set();
    for(const l of TL){if(l.vert||Math.abs(l.sin)>.05){notes.add('直排或斜的字放在背景圖裡（看得到但不能改）');continue;}if(l.inv&&!ocrOnly)continue;
      const a=mapp(r.base,l.x,l.y),b=mapp(r.base,l.x+l.len*l.cos,l.y+l.len*l.sin),F=l.F||{};
      els.push({x:Math.min(a[0],b[0])/SC,base:a[1]/SC,w:Math.abs(b[0]-a[0])/SC,size:l.size,text:l.text,bold:!!F.bold||/bold|black|heavy|semibold/i.test(l.fname||''),italic:!!F.italic||/italic|oblique/i.test(l.fname||''),serif:!!F.serif,color:l.color,inv:l.inv,fn:l.fname||''});
      if(!l.inv)l.runs.forEach(x=>{if(x.top)skip.add(x.id);});}
    r.canvas.width=1;
    const g=await renderPage(pg,SC,{skip,collect:false}),gc=g.canvas;
    if(ocrOnly){notes.add('掃描頁：辨識出來的字放成文字方塊，背景圖上原本的字塗成紙的顏色');const gx=gc.getContext('2d'),sd=gx.getImageData(0,0,gc.width,gc.height).data,ch=[[],[],[]];for(let i=0;i<sd.length;i+=4*97){ch[0].push(sd[i]);ch[1].push(sd[i+1]);ch[2].push(sd[i+2]);}
      const bg=ch.map(a=>a.sort((x,y)=>x-y)[Math.floor(a.length*.9)]);gx.fillStyle=`rgb(${bg})`;for(const e of els){gx.fillRect((e.x-e.size*.2)*SC,(e.base-e.size*1.05)*SC,(e.w+e.size*.4)*SC,e.size*1.45*SC);}}
    /* 背景是不是整張白的（就不放圖） */
    let blank=true;{const t=document.createElement('canvas');t.width=64;t.height=Math.max(1,Math.round(64*gc.height/gc.width));const tx=t.getContext('2d');tx.drawImage(gc,0,0,t.width,t.height);const d=tx.getImageData(0,0,t.width,t.height).data;for(let i=0;i<d.length;i+=4)if(d[i]<248||d[i+1]<248||d[i+2]<248){blank=false;break;}}
    let img=null;if(!blank){const bl=await new Promise(res=>gc.toBlob(res,'image/jpeg',.9));img=new Uint8Array(await bl.arrayBuffer());}gc.width=1;
    /* 併段落 */
    els.sort((a,b)=>a.base-b.base||a.x-b.x);const sameRow=e=>els.some(o=>o!==e&&Math.abs(o.base-e.base)<e.size*.35);
    const paras=[];for(const e of els){const lp=paras[paras.length-1],alone=!sameRow(e);
      if(lp&&alone&&lp.alone&&Math.abs(lp.size-e.size)<e.size*.12&&lp.bold===e.bold&&lp.italic===e.italic&&lp.color===e.color&&lp.fn===e.fn&&Math.abs(lp.x-e.x)<e.size*1.2&&e.base-lp.lastBase>e.size*.8&&e.base-lp.lastBase<e.size*2.2&&(lp.lines.length<2||Math.abs((e.base-lp.lastBase)-lp.pitch)<e.size*.2)){
        lp.pitch=e.base-lp.lastBase;lp.lastBase=e.base;lp.lines.push(e.text);lp.w=Math.max(lp.x+lp.w,e.x+e.w)-Math.min(lp.x,e.x);lp.x=Math.min(lp.x,e.x);continue;}
      paras.push({...e,alone,lines:[e.text],lastBase:e.base,pitch:0});}
    return{W,H,img,paras,notes,textN:els.length};}
  function slideXml(s,SW,SH,rid){const k=Math.min(SW/s.W,SH/s.H),ox=(SW-s.W*k)/2,oy=(SH-s.H*k)/2,E=v=>Math.round(v*EMU);let id=2,sp='';
    if(s.img)sp+=`<p:pic><p:nvPicPr><p:cNvPr id="${id++}" name="背景"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${E(ox)}" y="${E(oy)}"/><a:ext cx="${E(s.W*k)}" cy="${E(s.H*k)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
    for(const p of s.paras){const sz=p.size*k,L=(p.lines.length>1?p.pitch:p.size*1.2)*k,top=oy+p.base*k-L*.8-sz*.02,h=L*p.lines.length+sz*.1,w=p.w*k*1.04+sz*.5;
      const col=(String(p.color).match(/\d+/g)||[0,0,0]).slice(0,3).map(v=>(+v).toString(16).padStart(2,'0')).join('').toUpperCase(),fa=p.serif?'Times New Roman':'Arial',fe=p.serif?'新細明體':'微軟正黑體';
      const rPr=`<a:rPr lang="zh-TW" altLang="en-US" sz="${Math.max(100,Math.round(sz*100))}" b="${p.bold?1:0}" i="${p.italic?1:0}" dirty="0"><a:solidFill><a:srgbClr val="${col}"/></a:solidFill><a:latin typeface="${fa}"/><a:ea typeface="${fe}"/><a:cs typeface="${fa}"/></a:rPr>`;
      const runs=p.lines.map((t,i)=>(i?`<a:br>${rPr}</a:br>`:'')+`<a:r>${rPr}<a:t>${esc(t)}</a:t></a:r>`).join('');
      sp+=`<p:sp><p:nvSpPr><p:cNvPr id="${id++}" name="文字 ${id-2}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${E(ox+p.x*k-sz*.05)}" y="${E(top)}"/><a:ext cx="${E(w)}" cy="${E(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>`+
        `<p:txBody><a:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" rtlCol="0" anchor="t"><a:noAutofit/></a:bodyPr><a:lstStyle/><a:p><a:pPr><a:lnSpc><a:spcPts val="${Math.max(100,Math.round(L*100))}"/></a:lnSpc><a:spcBef><a:spcPts val="0"/></a:spcBef><a:spcAft><a:spcPts val="0"/></a:spcAft></a:pPr>${runs}<a:endParaRPr lang="zh-TW" sz="${Math.max(100,Math.round(sz*100))}"/></a:p></p:txBody></p:sp>`;}
    return`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${sp}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;}
  const NS='xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships/',CT='application/vnd.openxmlformats-officedocument.presentationml.';
  const theme=()=>{const fill='<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>',ln=w=>`<a:ln w="${w}"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>`;
    return`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Raby"><a:themeElements><a:clrScheme name="Raby"><a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1F2937"/></a:dk2><a:lt2><a:srgbClr val="F3F4F6"/></a:lt2><a:accent1><a:srgbClr val="3B82F6"/></a:accent1><a:accent2><a:srgbClr val="F97316"/></a:accent2><a:accent3><a:srgbClr val="10B981"/></a:accent3><a:accent4><a:srgbClr val="EAB308"/></a:accent4><a:accent5><a:srgbClr val="8B5CF6"/></a:accent5><a:accent6><a:srgbClr val="EF4444"/></a:accent6><a:hlink><a:srgbClr val="2563EB"/></a:hlink><a:folHlink><a:srgbClr val="7C3AED"/></a:folHlink></a:clrScheme>`+
      `<a:fontScheme name="Raby"><a:majorFont><a:latin typeface="Arial"/><a:ea typeface="微軟正黑體"/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Arial"/><a:ea typeface="微軟正黑體"/><a:cs typeface=""/></a:minorFont></a:fontScheme>`+
      `<a:fmtScheme name="Raby"><a:fillStyleLst>${fill}${fill}${fill}</a:fillStyleLst><a:lnStyleLst>${ln(6350)}${ln(12700)}${ln(19050)}</a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst>${fill}${fill}${fill}</a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`;};
  const emptyTree='<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>';
  async function pdfToPpt(o){o=o||{};const idx=pagesOf(o.pages||'all'),nm=($('#outName').value.trim()||'raby-pdf');if(!idx.length)throw new Error('沒有頁面');const prog=o.onProgress||(()=>{});
    const blob=await buildPDF(idx.map(i=>A.items[i]),A),doc=await PDFDoc.load(await blob.arrayBuffer(),'out'),S=[],notes=new Set();let textN=0;
    for(let k=0;k<doc.pages.length;k++){prog(k,doc.pages.length);const s=await pageSlide(doc.pages[k],2);s.notes.forEach(n=>notes.add(n));textN+=s.textN;S.push(s);}prog(doc.pages.length,doc.pages.length);
    if(!textN)notes.add('讀不到文字（可能是掃描檔，請先文字辨識），轉出來只有圖片');
    /* 投影片大小＝第一頁；PowerPoint 上限約 142 公分 */
    let SW=S[0].W,SH=S[0].H;const mx=4032;if(Math.max(SW,SH)>mx){const f=mx/Math.max(SW,SH);SW*=f;SH*=f;}if(S.some(s=>Math.abs(s.W/s.H-SW/SH)>.01))notes.add('有些頁面的大小跟第一頁不同，已等比例縮放放在投影片中間');
    const E=s=>new TextEncoder().encode(s),files=[],x='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
    files.push({name:'[Content_Types].xml',data:E(x+`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/ppt/presentation.xml" ContentType="${CT}presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="${CT}slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="${CT}slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>${S.map((_,i)=>`<Override PartName="/ppt/slides/slide${i+1}.xml" ContentType="${CT}slide+xml"/>`).join('')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`)});
    files.push({name:'_rels/.rels',data:E(x+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}officeDocument" Target="ppt/presentation.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`)});
    const now=new Date().toISOString().replace(/\.\d+Z$/,'Z');
    files.push({name:'docProps/core.xml',data:E(x+`<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(nm)}</dc:title><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created></cp:coreProperties>`)});
    files.push({name:'ppt/presentation.xml',data:E(x+`<p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${S.map((_,i)=>`<p:sldId id="${256+i}" r:id="rId${i+3}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${Math.round(SW*EMU)}" cy="${Math.round(SH*EMU)}"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle><a:defPPr><a:defRPr lang="zh-TW"/></a:defPPr></p:defaultTextStyle></p:presentation>`)});
    files.push({name:'ppt/_rels/presentation.xml.rels',data:E(x+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}slideMaster" Target="slideMasters/slideMaster1.xml"/><Relationship Id="rId2" Type="${REL}theme" Target="theme/theme1.xml"/>${S.map((_,i)=>`<Relationship Id="rId${i+3}" Type="${REL}slide" Target="slides/slide${i+1}.xml"/>`).join('')}</Relationships>`)});
    files.push({name:'ppt/slideMasters/slideMaster1.xml',data:E(x+`<p:sldMaster ${NS}>${emptyTree}<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle><a:lvl1pPr><a:defRPr sz="4400"/></a:lvl1pPr></p:titleStyle><p:bodyStyle><a:lvl1pPr><a:defRPr sz="1800"/></a:lvl1pPr></p:bodyStyle><p:otherStyle><a:lvl1pPr><a:defRPr sz="1800"/></a:lvl1pPr></p:otherStyle></p:txStyles></p:sldMaster>`)});
    files.push({name:'ppt/slideMasters/_rels/slideMaster1.xml.rels',data:E(x+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="${REL}theme" Target="../theme/theme1.xml"/></Relationships>`)});
    files.push({name:'ppt/slideLayouts/slideLayout1.xml',data:E(x+`<p:sldLayout ${NS} type="blank" preserve="1">${emptyTree.replace('<p:cSld>','<p:cSld name="空白">')}<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`)});
    files.push({name:'ppt/slideLayouts/_rels/slideLayout1.xml.rels',data:E(x+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`)});
    files.push({name:'ppt/theme/theme1.xml',data:E(theme())});
    S.forEach((s,i)=>{files.push({name:`ppt/slides/slide${i+1}.xml`,data:E(slideXml(s,SW,SH,'rId2'))});
      files.push({name:`ppt/slides/_rels/slide${i+1}.xml.rels`,data:E(x+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}slideLayout" Target="../slideLayouts/slideLayout1.xml"/>${s.img?`<Relationship Id="rId2" Type="${REL}image" Target="../media/image${i+1}.jpeg"/>`:''}</Relationships>`)});
      if(s.img)files.push({name:`ppt/media/image${i+1}.jpeg`,data:s.img});});
    const out=new Blob([zipStore(files)],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'});if(!o.noDownload)download(out,nm+'-'+stamp()+'.pptx');window.__pdfPptx=out;
    return{slides:S.length,textBoxes:S.reduce((n,s)=>n+s.paras.length,0),size:out.size,notes:[...notes]};}
  async function go(){if(!A.items.length)return toast('還沒有加入任何檔案');const b=$('#bPpt'),t0=b.textContent;b.disabled=true;
    try{const r=await pdfToPpt({pages:A.sel.size?'selected':'all',onProgress:(k,n)=>{b.textContent=`轉換中 ${k+1}/${n}`;}});toast(`已轉成 PowerPoint（${r.slides} 張投影片、${r.textBoxes} 個文字方塊）。`+(r.notes.length?'注意：'+r.notes.join('；'):'照片、色塊、線條在背景圖裡，字可以直接改。'));}catch(e){toast('轉換失敗：'+e.message);}finally{b.disabled=false;b.textContent=t0;}}
  const w=$('#bExcel')||$('#bWord');if(w&&!$('#bPpt')){const b=document.createElement('button');b.id='bPpt';b.textContent='轉成 PowerPoint';b.title='一頁一張投影片：字變成可以改的文字方塊，圖形放在背景。有勾選頁面就只轉勾選的';b.onclick=go;w.after(b);}
  reg('export.ppt','轉成 PowerPoint（.pptx，一頁一張投影片，字可以改）','pages（可省略＝全部）, noDownload',async a=>({nocommit:true,result:await pdfToPpt(a||{})}));
  window.pdfToPpt=pdfToPpt;
})();

/* v220 PDF 批次處理（像 Acrobat 的「動作精靈」）：一次選很多個檔案（PDF、圖片、Word、Excel、PowerPoint），每個檔案各自
   套用同一組處理（右邊目前設定的浮水印／頁碼／頁首頁尾、壓縮、移除隱藏資訊、表單固定、轉印刷四色、加密碼），各自輸出一個 PDF，打包成 ZIP。
   做法：每個檔案暫時把 A.items 換成那個檔案的頁面（commit、toast 暫時關掉，不進復原記錄、不會被自動存檔），用原本的 makeOutPDF 做，做完把目前的文件換回來。 */
(function(){
  async function batch(files,o){o=o||{};if(!files||!files.length)throw new Error('請選要處理的檔案');
    const keep={items:A.items,sel:A.sel,files:A.files,fills:A.fills,meta:A.meta,atts:A.atts,wm:A.wm,pn:A.pn,clean:A.clean,noWelcome:A.noWelcome},realCommit=commit,realToast=toast,msgs=[],out=[],fail=[];
    const wm=o.watermark===false?{...A.wm,text:'',img:''}:A.wm,pn0=A.pn,pn={...pn0,on:o.pageNumbers===false?false:pn0.on,hf:pn0.hf?{...pn0.hf,on:o.headerFooter===false?false:pn0.hf.on}:pn0.hf};
    commit=function(){};toast=function(m){msgs.push(String(m));};
    try{for(let i=0;i<files.length;i++){const f=files[i];o.onProgress&&o.onProgress(i,files.length,f.name);
        A.items=[];A.sel=new Set();A.files=[];A.fills=new Map();A.meta=null;A.atts=[];A.wm=wm;A.pn=pn;A.clean=o.clean?{on:true,comments:!!o.cleanComments}:keep.clean;
        try{await addFiles([f]);if(!A.items.length)throw new Error(msgs.filter(m=>/沒有成功|不支援|密碼/.test(m)).pop()||'讀不到這個檔案');
          const r=await makeOutPDF({compress:o.compress||'none',password:o.password||'',lock:!!o.lock,formFlat:!!o.formFlat,cmyk:!!o.cmyk});
          const base=f.name.replace(/\.[^.]+$/,'');out.push({name:base+(o.suffix==null?'-處理後':o.suffix)+'.pdf',blob:r.blob,pages:A.items.length,in:f.size});}
        catch(e){fail.push(f.name+'：'+e.message);}}}
    finally{commit=realCommit;toast=realToast;Object.assign(A,keep);}
    o.onProgress&&o.onProgress(files.length,files.length,'');
    const names=new Set();out.forEach(x=>{let n=x.name,k=2;while(names.has(n))n=x.name.replace(/\.pdf$/,'')+'-'+(k++)+'.pdf';names.add(n);x.name=n;});
    if(!o.noDownload&&out.length){if(out.length===1||o.zip===false)out.forEach(x=>download(x.blob,x.name));else download(await rabyZip(out.map(x=>({name:x.name,blob:x.blob}))),'批次處理-'+stamp()+'.zip');}
    return{done:out.length,failed:fail,files:out.map(x=>({name:x.name,size:x.blob.size,pages:x.pages,before:x.in})),blobs:o.noDownload?out:undefined};}
  reg('batch.run','批次處理：很多個檔案各自套用同一組處理，各自輸出 PDF（打包 ZIP）','urls（檔案網址陣列）或 files, compress（none／normal／small）, watermark／pageNumbers／headerFooter（false＝不套目前的設定）, clean, cleanComments, formFlat, cmyk, password, lock, suffix（檔名後面加的字，預設「-處理後」）, zip, noDownload',async a=>{
    let files=a.files;if(!files&&Array.isArray(a.urls))files=await Promise.all(a.urls.map(async u=>{const r=await fetch(u);if(!r.ok)throw new Error('讀不到 '+u);const b=await r.blob();return new File([b],decodeURIComponent(u.split('/').pop().split('?')[0]),{type:b.type});}));
    const r=await batch(files,a);window.raby.lastResult=r;return{nocommit:true,result:r};});
  /* 介面 */
  function ui(){document.querySelector('.bDlg')?.remove();const st=JSON.parse(localStorage.getItem('raby_pdf_batch')||'null')||{compress:'normal',clean:false,formFlat:false,cmyk:false,lock:false,suffix:'-處理後',zip:true,wm:true,pn:true,hf:true};
    const d=document.createElement('dialog');d.className='bDlg';d.style.cssText='background:var(--panel);color:var(--tx);border:1px solid var(--line);border-radius:var(--r3,14px);padding:16px 18px;width:440px;max-width:94vw';
    const hasWm=!!(A.wm&&(A.wm.text||A.wm.img)),hasPn=!!(A.pn&&A.pn.on),hasHf=!!(A.pn&&A.pn.hf&&A.pn.hf.on);
    d.innerHTML=`<h3 style="margin:0 0 4px">批次處理</h3><p class="hint" style="margin:0 0 10px">很多個檔案各自做一樣的處理，每個檔案輸出一個 PDF。目前畫面上的文件不會被改到。</p>
      <div style="display:flex;gap:8px;align-items:center;margin-bottom:8px"><button class="bPick">選檔案…</button><span class="bCnt hint">還沒選</span></div>
      <div class="bOpts" style="display:grid;gap:5px;font-size:13px">
      <label><input type="checkbox" class="oWm" ${hasWm?'':'disabled'}> 加浮水印${hasWm?`（目前：「${(A.wm.text||'Logo 圖片').replace(/</g,'&lt;').slice(0,20)}」）`:'（先在右邊設定浮水印字）'}</label>
      <label><input type="checkbox" class="oPn" ${hasPn?'':'disabled'}> 加頁碼${hasPn?'（照右邊的設定）':'（先在右邊打開頁碼）'}</label>
      <label><input type="checkbox" class="oHf" ${hasHf?'':'disabled'}> 加頁首頁尾${hasHf?'（照右邊的設定）':'（先在右邊打開頁首頁尾）'}</label>
      <label>壓縮 <select class="oCmp"><option value="none">不壓縮</option><option value="normal">一般</option><option value="small">最小</option></select></label>
      <label><input type="checkbox" class="oCl"> 移除隱藏資訊（附件、程式動作、舊的文件資訊）</label>
      <label><input type="checkbox" class="oFf"> 表單填好的內容固定成文字</label>
      <label><input type="checkbox" class="oCk"> 轉成印刷四色（CMYK）</label>
      <label>開啟密碼 <input type="password" class="oPw" autocomplete="new-password" placeholder="不加就空白" style="width:150px"></label>
      <label><input type="checkbox" class="oLk"> 只能看和列印（不能改、不能複製）</label>
      <label>檔名後面加 <input class="oSf" style="width:120px"></label>
      <label><input type="checkbox" class="oZip"> 打包成一個 ZIP</label></div>
      <div class="bProg hint" style="min-height:18px;margin-top:8px"></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px"><button class="bX">關閉</button><button class="bGo pri" disabled>開始處理</button></div>`;
    document.body.append(d);d.showModal();const q=s=>d.querySelector(s);let files=[];
    q('.oWm').checked=hasWm&&st.wm;q('.oPn').checked=hasPn&&st.pn;q('.oHf').checked=hasHf&&st.hf;q('.oCmp').value=st.compress;q('.oCl').checked=st.clean;q('.oFf').checked=st.formFlat;q('.oCk').checked=st.cmyk;q('.oLk').checked=st.lock;q('.oSf').value=st.suffix;q('.oZip').checked=st.zip;
    q('.bPick').onclick=()=>{const i=document.createElement('input');i.type='file';i.multiple=true;i.accept='.pdf,.docx,.xlsx,.pptx,image/*';i.onchange=()=>{files=[...i.files];q('.bCnt').textContent=files.length?`${files.length} 個檔案：`+files.slice(0,3).map(f=>f.name).join('、')+(files.length>3?'…':''):'還沒選';q('.bGo').disabled=!files.length;};i.click();};
    q('.bX').onclick=()=>{d.close();d.remove();};
    q('.bGo').onclick=async()=>{const o={compress:q('.oCmp').value,clean:q('.oCl').checked,formFlat:q('.oFf').checked,cmyk:q('.oCk').checked,lock:q('.oLk').checked,suffix:q('.oSf').value,zip:q('.oZip').checked,watermark:q('.oWm').checked,pageNumbers:q('.oPn').checked,headerFooter:q('.oHf').checked,password:q('.oPw').value};
      localStorage.setItem('raby_pdf_batch',JSON.stringify({compress:o.compress,clean:o.clean,formFlat:o.formFlat,cmyk:o.cmyk,lock:o.lock,suffix:o.suffix,zip:o.zip,wm:o.watermark,pn:o.pageNumbers,hf:o.headerFooter}));
      if(o.lock&&!o.password){q('.bProg').textContent='「只能看和列印」要設開啟密碼（可以跟別人說的那種）';return;}
      q('.bGo').disabled=true;q('.bPick').disabled=true;o.onProgress=(i,n,name)=>{q('.bProg').textContent=i<n?`處理中 ${i+1}／${n}：${name}`:'打包中…';};
      try{const r=await batch(files,o);q('.bProg').textContent=`完成 ${r.done} 個`+(r.failed.length?`，${r.failed.length} 個沒成功：`+r.failed.join('；'):'');toast(`批次處理完成：${r.done} 個檔案`);}
      catch(e){q('.bProg').textContent=e.message;}q('.bGo').disabled=false;q('.bPick').disabled=false;};}
  const ref=document.getElementById('bImpose')||document.getElementById('bPreflight');if(ref){const b=document.createElement('button');b.id='bBatch';b.textContent='批次處理…';b.title='很多個檔案各自加浮水印、頁碼、壓縮、密碼…，一次輸出（像 Acrobat 的動作精靈）';b.onclick=ui;ref.after(b);}
  window.pdfBatch={batch,ui};
})();

/* v226 PDF 頁碼標籤（像 Acrobat 整理頁面的「頁碼標籤」）：閱讀器頁碼欄顯示的號碼可以跟實際頁數不同，例如封面、目錄用 i、ii，正文從 1 開始，附錄 A-1。
   `item.lab={s:'D'|'r'|'R'|'a'|'A'|'',p 前綴,st 起始號碼}`＝從這一頁開始一段新的編號（換新物件，跟著復原、自動存檔）。
   匯出寫成 Catalog `/PageLabels << /Nums [...] >>`（只在正式匯出 opt.pn===A.pn 時）；第一頁沒設定時補「1、2、3」。
   打開的 PDF 原本有頁碼標籤時，加進來時會照原本的設好（只算那個檔案自己的頁）。 */
(function(){
  const ROM=n=>{if(n<=0||n>=4000)return String(n);const V=[[1000,'m'],[900,'cm'],[500,'d'],[400,'cd'],[100,'c'],[90,'xc'],[50,'l'],[40,'xl'],[10,'x'],[9,'ix'],[5,'v'],[4,'iv'],[1,'i']];let o='';for(const[v,t]of V)while(n>=v){o+=t;n-=v;}return o;};
  const LET=n=>{if(n<=0)return'';const c=String.fromCharCode(97+(n-1)%26);return c.repeat(Math.floor((n-1)/26)+1);};
  function fmt(l,n){const v=l.s==='D'?String(n):l.s==='r'?ROM(n):l.s==='R'?ROM(n).toUpperCase():l.s==='a'?LET(n):l.s==='A'?LET(n).toUpperCase():'';return(l.p||'')+v;}
  function labels(items){items=items||A.items;if(!items.some(i=>i.lab))return null;let cur={s:'D',p:'',st:1},k=0;return items.map(it=>{if(it.lab){cur=it.lab;k=0;}const n=(cur.st||1)+k;k++;return fmt(cur,n);});}
  const hex=t=>'<FEFF'+[...String(t)].map(c=>{const u=c.codePointAt(0);if(u>0xffff){const v=u-0x10000;return((0xd800+(v>>10)).toString(16)+(0xdc00+(v&1023)).toString(16)).toUpperCase();}return u.toString(16).padStart(4,'0').toUpperCase();}).join('')+'>';
  function catPart(items){if(!items.some(i=>i.lab))return'';const nums=[];if(!items[0].lab)nums.push('0 << /S /D >>');
    items.forEach((it,i)=>{const l=it.lab;if(!l)return;let d='<<';if(l.s)d+=' /S /'+l.s;if(l.p)d+=' /P '+hex(l.p);if((l.st||1)!==1)d+=' /St '+Math.max(1,Math.round(l.st));d+=' >>';nums.push(i+' '+d);});return' /PageLabels << /Nums ['+nums.join(' ')+'] >>';}
  const _ac=window.pdfAttachCat;window.pdfAttachCat=async function(W,items,opt,hasOl){const a=_ac?await _ac.apply(this,arguments):'';return a+(opt&&opt.pn===A.pn?catPart(items):'');};
  // 原檔的頁碼標籤
  function srcLabels(doc){if(doc._plab!==undefined)return doc._plab;const out=new Map();try{const root=doc.res(doc.trailer.get('Root')),T=doc.res(root.get('PageLabels'));let budget=3000;
      const walk=(n,d)=>{n=doc.res(n);if(!(n instanceof Map)||d>20||budget--<0)return;const a=doc.res(n.get('Nums'));if(Array.isArray(a))for(let i=0;i+1<a.length;i+=2){const k=doc.res(a[i]),v=doc.res(a[i+1]);if(typeof k!=='number'||!(v instanceof Map))continue;
          const S=doc.res(v.get('S')),P=doc.res(v.get('P')),St=doc.res(v.get('St'));out.set(k,{s:S instanceof Name&&/^[DRrAa]$/.test(S.s)?S.s:'',p:P?txtOf(P):'',st:typeof St==='number'?St:1});}
        const k=doc.res(n.get('Kids'));if(Array.isArray(k))k.forEach(x=>walk(x,d+1));};if(T)walk(T,0);}catch(e){}return doc._plab=out;}
  const _af=addFiles;addFiles=async function(files,o){const before=new Set(A.items.map(i=>i.id));const r=await _af.apply(this,arguments);let n=0;
    for(const it of A.items){if(before.has(it.id)||it.lab||!it.src||it.src.type!=='pdf'||!it.src.page)continue;const m=srcLabels(it.src.page.doc);if(!m.size)continue;
      const L=m.get(it.pi);if(L){it.lab={...L};n++;}else if(it.pi===0){it.lab={s:'D',p:'',st:1};}}
    if(n){setTimeout(()=>toast('原本的 PDF 有頁碼標籤（例如 i、ii），已照原本設好；選單「頁面 → 書籤 → 頁碼標籤」可以改'),2600);refresh();}return r;};
  // 縮圖標籤
  const _rf=refresh;refresh=function(){_rf.apply(this,arguments);const L=labels();document.querySelectorAll('#grid .tile').forEach(t=>{const old=t.querySelector('.plTag');if(old)old.remove();if(!L)return;const i=+t.dataset.i,it=A.items[i];if(!it)return;if(getComputedStyle(t).position==='static')t.style.position='relative';
      const g=el('div','plTag',L[i]||'');g.title=it.lab?'這頁開始新的頁碼標籤（點一下改）':'頁碼標籤';g.style.cssText='position:absolute;left:4px;bottom:4px;z-index:3;font-size:11px;padding:1px 6px;border-radius:8px;max-width:70%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;cursor:pointer;'+(it.lab?'background:#6b4fd8;color:#fff':'background:rgba(0,0,0,.55);color:#ddd');
      g.onclick=e=>{e.stopPropagation();setUI(i);};t.append(g);});};
  const STY=[['D','1、2、3'],['r','i、ii、iii（小寫羅馬）'],['R','I、II、III（大寫羅馬）'],['a','a、b、c'],['A','A、B、C'],['','不要數字（只有前綴）']];
  function set(i,l){const it=A.items[i];if(!it)throw new Error('沒有第 '+(i+1)+' 頁');if(l==null)delete it.lab;else it.lab={s:l.s,p:String(l.p||'').slice(0,40),st:Math.max(1,Math.round(+l.st||1))};commit();}
  async function setUI(i){if(i==null){const s=[...A.sel].map(id=>A.items.findIndex(x=>x.id===id)).filter(x=>x>=0).sort((a,b)=>a-b);i=s.length?s[0]:0;}if(!A.items.length)return toast('先加入 PDF');
    const it=A.items[i],cur=it.lab||{s:'D',p:'',st:1};const L=labels();
    const v=await rabyChoose('第 '+(i+1)+' 頁開始的頁碼標籤'+(L?'（現在顯示「'+L[i]+'」）':''),[...STY.map(([k,t])=>[k||'none',t]),...(it.lab&&i>0?[['del','拿掉（接著前面的編號）']]:[]),...(A.items.some(x=>x.lab)?[['clear','全部拿掉（閱讀器照實際頁數）']]:[])]);if(v==null)return;
    if(v==='clear'){A.items.forEach(x=>delete x.lab);commit();return toast('已拿掉所有頁碼標籤');}if(v==='del'){set(i,null);return toast('已拿掉');}
    const p=await rabyAsk('前綴（可以空白，例如「附錄 A-」）',cur.p||'');if(p==null)return;let st=1;if(v!=='none'){const x=await rabyAsk('從第幾號開始',String(cur.st||1));if(x==null)return;st=+x||1;}
    set(i,{s:v==='none'?'':v,p,st});const L2=labels();toast('第 '+(i+1)+' 頁起：'+L2.slice(i,i+3).join('、')+'…（閱讀器頁碼欄會顯示這個）');}
  const ad=document.getElementById('bBmAdd');if(ad){const b=el('button',null,'頁碼標籤（i、ii、1）…');b.id='bLabel';b.title='閱讀器頁碼欄顯示的號碼：封面目錄用 i、ii，正文從 1 開始';b.onclick=()=>setUI();ad.parentNode.append(b);}
  const STN={decimal:'D',roman:'r',Roman:'R',letters:'a',Letters:'A',none:''};
  reg('pages.label','頁碼標籤：從某一頁開始用另一種編號（閱讀器頁碼欄顯示的號碼）','page（從 1 算）, style（decimal、roman、Roman、letters、Letters、none）, prefix（前綴）, start（起始號碼）, remove（true＝拿掉這頁的設定）',a=>{const i=(+a.page||1)-1;
    if(a.remove)set(i,null);else{const st=a.style in STN?STN[a.style]:(/^[DRrAa]?$/.test(a.style||'D')?(a.style??'D'):null);if(st==null)throw new Error('style 要是 decimal、roman、Roman、letters、Letters、none');set(i,{s:st,p:a.prefix||'',st:a.start||1});}
    return{nocommit:true,result:labels()};});
  reg('pages.labels','列出每一頁的頁碼標籤','',()=>({nocommit:true,result:labels()||A.items.map((_,i)=>String(i+1))}));
  reg('pages.labelClear','拿掉所有頁碼標籤','',()=>{A.items.forEach(x=>delete x.lab);});
  window.pdfLabels={labels,fmt,catPart,srcLabels,setUI};
})();
/* v232 全文搜尋（像閱讀器的「進階搜尋」）：Ctrl+F 或上方「搜尋」開 .fdPan2。每頁 pageLines() 取字（快取 SC：item→{sig,rows}），每行把字照位置接起來（字距大於字級 0.2 倍補一個空白），
   搜尋支援分大小寫、整個字、規則；查詢裡的空白可對到「有或沒有空白」。結果點一下＝打開編輯畫面到那一頁並閃一下框；可以把全部結果加螢光筆或塗黑。 */
(function(){
  const SC=new WeakMap();
  async function rowsOf(it){if(!it||it.src.type!=='pdf')return[];const sig=it.rot+'|'+it.src.page.num;const c=SC.get(it);if(c&&c.sig===sig)return c.rows;const{lines}=await pageLines(it),rows=[];
    for(const l of lines){if(l.vert)continue;const G=[];for(const r of l.runs){const sc=Math.hypot(r.m0[0],r.m0[1])||1;for(const g of r.g){if(!g.u||/^\s+$/.test(g.u))continue;G.push({u:g.u,p:(g.x-l.x)*l.cos+(g.y-l.y)*l.sin,w:(g.t||0)*sc});}}
      G.sort((a,b)=>a.p-b.p);let s='',map=[],end=null;for(let i=0;i<G.length;i++){const g=G[i];if(end!=null&&g.p-end>l.size*.2){s+=' ';map.push(-1);}for(let j=0;j<g.u.length;j++){s+=g.u[j];map.push(i);}end=g.p+Math.max(g.w,0);}
      if(s)rows.push({l,G,s,map});}
    SC.set(it,{sig,rows});return rows;}
  const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  function makeRe(q,o){q=String(q||'');if(!q.trim())throw new Error('請打要找的字');let src;if(o.regex){src=q;}else{src=q.trim().split(/\s+/).map(esc).join('\\s?');}
    if(o.whole)src='(?<![A-Za-z0-9_])(?:'+src+')(?![A-Za-z0-9_])';try{return new RegExp(src,'g'+(o.matchCase?'':'i'));}catch(e){throw new Error('找字的規則寫錯了');}}
  function boxOf(row,a,b){const{l,G,map}=row;let i0=-1,i1=-1;for(let k=a;k<b;k++){if(map[k]>=0){if(i0<0)i0=map[k];i1=map[k];}}if(i0<0)return null;const g0=G[i0],g1=G[i1],u0=g0.p-l.size*.06,u1=g1.p+Math.max(g1.w,l.size*.3)+l.size*.06,cu=(u0+u1)/2,cv=l.size*.33;
    return{cx:l.x+l.cos*cu-l.sin*cv,cy:l.y+l.sin*cu+l.cos*cv,w:u1-u0,h:l.size*1.25,a:-Math.atan2(l.sin,l.cos)*180/Math.PI};}
  let hits=[],cur=-1,lastQ=null;
  async function search(q,o,onP){o=o||{};const re=makeRe(q,o);hits=[];cur=-1;lastQ={q,o};const N=A.items.length;
    for(let i=0;i<N;i++){const it=A.items[i];const rows=await rowsOf(it);for(const row of rows){re.lastIndex=0;let m;while((m=re.exec(row.s))){if(!m[0].length){re.lastIndex++;continue;}const bx=boxOf(row,m.index,m.index+m[0].length);if(!bx)continue;
          const a=Math.max(0,m.index-18),b=Math.min(row.s.length,m.index+m[0].length+18);hits.push({i,id:it.id,box:bx,text:m[0],pre:(a>0?'…':'')+row.s.slice(a,m.index),post:row.s.slice(m.index+m[0].length,b)+(b<row.s.length?'…':'')});if(hits.length>=2000)break;}
        if(hits.length>=2000)break;}if(onP)onP(i+1,N);if(hits.length>=2000)break;}
    return hits;}
  function flash(h){const pg=$('#edPage');if(!pg||!E.on)return;pg.querySelectorAll('.fdFlash').forEach(x=>x.remove());const s=E.scale||1,b=h.box,M=E.cssBase||[s,0,0,-s,0,0],X=M[0]*b.cx+M[2]*b.cy+M[4],Y=M[1]*b.cx+M[3]*b.cy+M[5],t=-(b.a||0)*Math.PI/180,ang=Math.atan2(M[1]*Math.cos(t)+M[3]*Math.sin(t),M[0]*Math.cos(t)+M[2]*Math.sin(t))*180/Math.PI,d=document.createElement('div');d.className='fdFlash';
    d.style.cssText=`position:absolute;left:${X-b.w*s/2}px;top:${Y-b.h*s/2}px;width:${b.w*s}px;height:${b.h*s}px;transform:rotate(${ang}deg);border:2px solid #ff7a00;background:rgba(255,160,0,.28);border-radius:3px;pointer-events:none;z-index:9;transition:opacity 1.2s`;pg.append(d);
    const sc=$('#edScroll');if(sc){const r=d.getBoundingClientRect(),R=sc.getBoundingClientRect();if(r.top<R.top+40||r.bottom>R.bottom-40)sc.scrollTop+=r.top-R.top-R.height/3;if(r.left<R.left||r.right>R.right)sc.scrollLeft+=r.left-R.left-R.width/3;}
    setTimeout(()=>{d.style.opacity='0';},1600);setTimeout(()=>d.remove(),3000);}
  async function go(k){if(!hits.length)return null;cur=((k%hits.length)+hits.length)%hits.length;const h=hits[cur];const i=A.items.findIndex(x=>x.id===h.id);if(i<0)return null;
    if(!E.on||E.i!==i){if(E.on){E.i=i;await drawEditor(true);}else{openEditor(i);await new Promise(r=>setTimeout(r,60));for(let t=0;t<60&&(!E.res||E.i!==i);t++)await new Promise(r=>setTimeout(r,50));}}
    await new Promise(r=>setTimeout(r,30));flash(h);if(pan)mark();return h;}
  function addMarks(kind){let n=0;const by=new Map();hits.forEach(h=>{if(!by.has(h.id))by.set(h.id,[]);by.get(h.id).push(h);});
    for(const[id,hs]of by){const it=A.items.find(x=>x.id===id);if(!it)continue;const add=hs.map(h=>kind==='redact'?{k:'box',redact:true,color:'#000000',...h.box}:{k:'hl',type:'hl',color:HLC.yellow,rs:[{...h.box,h:h.box.h*.95}],text:h.text});it.marks=[...(it.marks||[]),...add];n+=add.length;}
    return n;}
  let pan=null;
  function ui(){if(pan){pan.hidden=false;pan.querySelector('input').focus();pan.querySelector('input').select();return;}pan=document.createElement('div');pan.className='fdPan2';pan.style.cssText='position:fixed;right:16px;top:96px;width:340px;max-height:78vh;display:flex;flex-direction:column;background:var(--panel,#222);border:1px solid var(--line,#444);border-radius:12px;box-shadow:var(--sh3,0 8px 30px #0008);padding:10px;z-index:90;font-size:13px';
    pan.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center;font-weight:700;margin-bottom:6px">搜尋整份文件<button class="fdX">✕</button></div><div style="display:flex;gap:4px"><input class="fdQ" type="search" placeholder="要找的字（Enter 找下一個）" style="flex:1;min-width:0"><button class="fdPrev" title="上一個（Shift+Enter）">▲</button><button class="fdNext" title="下一個（Enter）">▼</button></div>'+
      '<div style="display:flex;flex-wrap:wrap;gap:8px;margin:6px 0;font-size:12px"><label><input type=checkbox class="fdCase"> 分大小寫</label><label><input type=checkbox class="fdWhole"> 整個字</label><label><input type=checkbox class="fdRe"> 用規則</label></div><div class="fdInfo hint" style="font-size:12px;opacity:.75;margin-bottom:4px"></div><div class="fdList" style="overflow:auto;flex:1;min-height:40px"></div>'+
      '<div style="display:flex;gap:4px;margin-top:6px"><button class="fdHl" style="flex:1">全部加螢光筆</button><button class="fdRed" style="flex:1">全部塗黑</button></div>';
    document.body.append(pan);const q=pan.querySelector('.fdQ'),info=pan.querySelector('.fdInfo');
    const opts=()=>({matchCase:pan.querySelector('.fdCase').checked,whole:pan.querySelector('.fdWhole').checked,regex:pan.querySelector('.fdRe').checked});
    const run=async()=>{try{info.textContent='搜尋中…';await search(q.value,opts(),(a,b)=>{info.textContent=`搜尋中… ${a}/${b} 頁`;});const pages=new Set(hits.map(h=>h.id)).size;info.textContent=hits.length?`找到 ${hits.length} 處（${pages} 頁）${hits.length>=2000?'，只列前 2000 處':''}`:'沒有找到。掃描檔要先「文字辨識」才找得到字。';list();}catch(e){info.textContent=e.message;hits=[];list();}};
    let qt=0;const dirty=()=>{clearTimeout(qt);qt=setTimeout(run,350);};q.addEventListener('input',dirty);pan.querySelectorAll('input[type=checkbox]').forEach(c=>c.onchange=run);
    q.addEventListener('keydown',async e=>{e.stopPropagation();if(e.key==='Escape'){pan.hidden=true;return;}if(e.key==='Enter'){e.preventDefault();if(!lastQ||lastQ.q!==q.value)await run();go(cur+(e.shiftKey?-1:1));}});
    pan.querySelector('.fdNext').onclick=()=>go(cur+1);pan.querySelector('.fdPrev').onclick=()=>go(cur-1);pan.querySelector('.fdX').onclick=()=>{pan.hidden=true;};
    pan.querySelector('.fdHl').onclick=()=>{if(!hits.length)return toast('先搜尋');const n=addMarks('hl');commit();toast(`畫了 ${n} 處螢光筆（匯出成真的註解）`);};
    pan.querySelector('.fdRed').onclick=async()=>{if(!hits.length)return toast('先搜尋');if(!await rabyConfirm(`把找到的 ${hits.length} 處都塗黑？匯出時這些字會從檔案裡刪掉。`))return;const n=addMarks('redact');commit();toast(`塗黑了 ${n} 處`);};
    q.focus();}
  function list(){if(!pan)return;const box=pan.querySelector('.fdList');box.textContent='';let lastI=-1;hits.slice(0,500).forEach((h,k)=>{const i=A.items.findIndex(x=>x.id===h.id);if(i!==lastI){const t=document.createElement('div');t.style.cssText='font-size:11px;opacity:.6;margin:6px 0 2px';t.textContent='第 '+(i+1)+' 頁';box.append(t);lastI=i;}
      const r=document.createElement('div');r.className='fdHit';r.dataset.k=k;r.style.cssText='padding:4px 6px;border-radius:6px;cursor:pointer;line-height:1.4;word-break:break-all';const a=document.createElement('span');a.textContent=h.pre;const m=document.createElement('b');m.textContent=h.text;m.style.cssText='background:#ffd54a;color:#000;border-radius:2px;padding:0 1px';const c=document.createElement('span');c.textContent=h.post;r.append(a,m,c);r.onclick=()=>go(k);box.append(r);});
    if(hits.length>500){const t=document.createElement('div');t.className='hint';t.style.fontSize='11px';t.textContent='（還有 '+(hits.length-500)+' 處沒列出，用 ▼ 繼續跳）';box.append(t);}mark();}
  function mark(){if(!pan)return;pan.querySelectorAll('.fdHit').forEach(r=>{r.style.background=+r.dataset.k===cur?'var(--acc,#e5484d)':'';r.style.color=+r.dataset.k===cur?'#fff':'';});const on=pan.querySelector(`.fdHit[data-k="${cur}"]`);on&&on.scrollIntoView({block:'nearest'});}
  addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&(e.key==='f'||e.key==='F')){if(document.querySelector('dialog[open]'))return;e.preventDefault();e.stopImmediatePropagation();ui();}
    else if(e.key==='F3'&&hits.length){e.preventDefault();go(cur+(e.shiftKey?-1:1));}},true);
  const anchor=$('#bBmView')||$('#bBmAdd');const host=$('#bar2');if(host){const b=document.createElement('button');b.id='bFind';b.textContent='搜尋';b.title='搜尋整份文件（Ctrl+F）：列出每一處、跳到那一頁，可以全部加螢光筆或塗黑';b.onclick=ui;host.prepend(b);}
  /* 頁面換了（刪頁、改旋轉…）結果就舊了 */
  const _c=commit;commit=function(){const r=_c.apply(this,arguments);if(hits.length&&hits.some(h=>!A.items.some(x=>x.id===h.id))){hits=hits.filter(h=>A.items.some(x=>x.id===h.id));list();}return r;};
  reg('find.text','搜尋整份文件的字，回傳每一處（頁、前後文）','text, matchCase, whole（整個字）, regex',async a=>{await search(a.text,{matchCase:!!a.matchCase,whole:!!a.whole,regex:!!a.regex});if(pan)list();return{nocommit:true,result:hits.map(h=>({page:A.items.findIndex(x=>x.id===h.id)+1,text:h.text,context:h.pre+'['+h.text+']'+h.post}))};});
  reg('find.go','跳到第幾個搜尋結果（打開編輯畫面那一頁並閃一下）','index（從 1 開始）',async a=>{const h=await go((+a.index||1)-1);return{nocommit:true,result:h?{page:A.items.findIndex(x=>x.id===h.id)+1,text:h.text}:null};});
  reg('find.markAll','把上次搜尋的結果全部加螢光筆或塗黑','as（highlight／redact）',a=>{if(!hits.length)throw new Error('先用 find.text 搜尋');return addMarks(a.as==='redact'?'redact':'hl');});
  window.pdfFind={search,go,ui,hits:()=>hits};
})();
/* v238 審閱章（像 Acrobat 的「印章」留言工具：核准、退回、機密、草稿…，可帶名字和日期）。
   記號 {k:'rst',t（標題）,c（顏色）,sub（第二行：名字＋日期，放的時候決定）,cx,cy（中心，頁面 pt，PDF 座標 y 往上）,w,h,text（留言）}。
   畫面：stampCv() 畫成圖（圓角雙框、粗體標題、小字第二行，稍微透明像蓋上去），放進 #edOv 的 SVG <image>；點＝選取、拖＝移動、點兩下＝寫留言、Delete 刪。
   匯出：真的 /Stamp 註解（Acrobat 留言清單看得到「印章」），外觀是 4 倍解析的圖（RGB＋SMask，Flate），/Contents 是標題＋第二行＋留言。名字存 localStorage raby_pdf_stampname。 */
(function(){
  const KINDS=[['approved','核准','#15803d'],['rejected','退回','#dc2626'],['confidential','機密','#dc2626'],['draft','草稿','#475569'],['final','定稿','#1d4ed8'],['review','請審閱','#ea580c'],['received','已收到','#1d4ed8'],['paid','已付款','#15803d'],['void','作廢','#dc2626'],['copy','副本','#64748b']];
  const NAMEKEY='raby_pdf_stampname';const who=()=>localStorage.getItem(NAMEKEY)||'';
  const now=()=>{const d=new Date(),z=n=>String(n).padStart(2,'0');return`${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`;};
  const CACHE=new Map();
  function stampCv(m,k){const key=[m.t,m.sub||'',m.c,m.w,m.h,k].join('|');if(CACHE.has(key))return CACHE.get(key);const W=Math.max(8,Math.round(m.w*k)),H=Math.max(8,Math.round(m.h*k)),c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');
    const lw=Math.max(1.5,H*.045),r=H*.16;x.globalAlpha=.9;x.strokeStyle=m.c;x.fillStyle=m.c;const rr=(p)=>{x.beginPath();x.roundRect(p,p,W-2*p,H-2*p,Math.max(1,r-p*.5));x.stroke();};x.lineWidth=lw;rr(lw/2+1);x.lineWidth=lw*.45;rr(lw*2.1);
    const sub=m.sub||'';const th=sub?H*.46:H*.56;let fs=th;x.textAlign='center';x.textBaseline='middle';const fam='"Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif';x.font=`900 ${fs}px ${fam}`;while(fs>6&&x.measureText(m.t).width>W*.82){fs*=.92;x.font=`900 ${fs}px ${fam}`;}
    x.fillText(m.t,W/2,sub?H*.42:H*.53);if(sub){let s2=H*.16;x.font=`600 ${s2}px ${fam}`;while(s2>5&&x.measureText(sub).width>W*.84){s2*=.92;x.font=`600 ${s2}px ${fam}`;}x.fillText(sub,W/2,H*.75);}
    if(CACHE.size>60)CACHE.clear();CACHE.set(key,c);return c;}
  function make(o){const kd=KINDS.find(q=>q[0]===o.kind||q[1]===o.kind);const t=String(o.title||(kd?kd[1]:'')||'核准').slice(0,12);const c=o.color||(kd?kd[2]:'#dc2626');
    const parts=[];const nm=o.name!=null?String(o.name):who();if(nm)parts.push(nm);if(o.date!==false)parts.push(typeof o.date==='string'?o.date:now());const sub=parts.join('  ');
    const w=+o.w||Math.max(110,26*Math.max(2,[...t].length)+(sub?20:0)),h=+o.h||(sub?w*.42:w*.36);const m={k:'rst',t,c,cx:+o.cx,cy:+o.cy,w:Math.round(w),h:Math.round(h)};if(sub)m.sub=sub;if(o.text)m.text=String(o.text);return m;}
  function svgOf(){const ov=$('#edOv');let s=ov.querySelector('svg.rstSvg');if(!s){s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('class','rstSvg');s.style.cssText='position:absolute;left:0;top:0;overflow:visible;pointer-events:none;z-index:3';ov.append(s);}const pg=$('#edPage');s.setAttribute('width',pg.clientWidth);s.setAttribute('height',pg.clientHeight);return s;}
  function viewBox(m){const a=toView(m.cx-m.w/2,m.cy+m.h/2),b=toView(m.cx+m.w/2,m.cy-m.h/2);return{x:Math.min(a[0],b[0]),y:Math.min(a[1],b[1]),w:Math.abs(b[0]-a[0]),h:Math.abs(b[1]-a[1])};}
  function draw(){const it=A.items[E.i];if(!it||!E.cssBase||!$('#edOv'))return;const s=svgOf();s.textContent='';const NS='http://www.w3.org/2000/svg';
    (it.marks||[]).forEach((m,i)=>{if(m.k!=='rst')return;const b=viewBox(m);const im=document.createElementNS(NS,'image');im.setAttribute('x',b.x);im.setAttribute('y',b.y);im.setAttribute('width',b.w);im.setAttribute('height',b.h);im.setAttribute('href',stampCv(m,Math.max(1,b.w/m.w)*(devicePixelRatio||1)).toDataURL());
      im.style.cssText='pointer-events:all;cursor:move';im.dataset.ri=i;s.append(im);if(i===E.sel){const r=document.createElementNS(NS,'rect');Object.entries({x:b.x-3,y:b.y-3,width:b.w+6,height:b.h+6,fill:'none',stroke:'#2563eb','stroke-dasharray':'5 3'}).forEach(([k,v])=>r.setAttribute(k,v));s.append(r);}
      if(m.text){const t=document.createElementNS(NS,'text');t.setAttribute('x',b.x+b.w+4);t.setAttribute('y',b.y+10);t.setAttribute('font-size','11');t.setAttribute('fill',m.c);t.textContent='💬';s.append(t);}
      im.addEventListener('pointerdown',e=>{e.stopPropagation();e.preventDefault();const nowT=performance.now(),lc=E.rstLast;E.rstLast={t:nowT,i};if(lc&&lc.i===i&&nowT-lc.t<450){comment(i);return;}E.sel=i;renderMarksDom();
        const p0=toPage(e),o={cx:m.cx,cy:m.cy};let moved=false;const mv=ev=>{const p=toPage(ev);const dx=p[0]-p0[0],dy=p[1]-p0[1];if(!moved&&Math.hypot(dx,dy)<1)return;moved=true;const it2=A.items[E.i];const arr=it2.marks.map((x,j)=>j===i?{...x,cx:+(o.cx+dx).toFixed(2),cy:+(o.cy+dy).toFixed(2)}:x);setMarks(arr);draw();};
        const up=()=>{removeEventListener('pointermove',mv,true);removeEventListener('pointerup',up,true);if(moved){commit();renderMarksDom();}};addEventListener('pointermove',mv,true);addEventListener('pointerup',up,true);});});}
  async function comment(i){const it=A.items[E.i],m=it&&it.marks[i];if(!m)return;const v=await rabyAsk('這個章的留言（Acrobat 的留言清單看得到；空白＝不留言）',m.text||'');if(v==null)return;setMarks(it.marks.map((x,j)=>j===i?{...x,text:String(v).trim()||undefined}:x));commit();renderMarksDom();}
  const _rm=renderMarksDom;renderMarksDom=function(){_rm.apply(this,arguments);draw();};
  function add(i,m){const it=A.items[i];if(E.on&&i===E.i){setMarks([...(it.marks||[]),m]);E.sel=it.marks.length-1;}else it.marks=[...(it.marks||[]),m];commit();if(E.on&&E.i===i)renderMarksDom();return m;}
  const inPage=e=>{const pg=$('#edPage');return pg&&e.target instanceof Node&&pg.contains(e.target)&&E.on;};
  window.addEventListener('pointerdown',e=>{if(E.mode!=='rst'||e.button!==0||!inPage(e)||!E.cssBase)return;if(e.target.closest('[data-ri],[data-si],.mkm,#edPop,.mk'))return;e.preventDefault();e.stopImmediatePropagation();
    const p=toPage(e);add(E.i,make({...(E.rstOpt||{kind:'approved'}),cx:p[0],cy:p[1]}));},true);
  async function pick(){const opts=KINDS.map(([k,t,c])=>[k,t,'']).concat([['custom','自己打字…','例如「已核對」「OK」'],['name','我的名字…',who()?'目前：'+who():'會印在日期前面']]);
    const v=await rabyChoose('要蓋哪個章？（點頁面蓋上去，可以拖、點兩下寫留言、Delete 刪）',opts,{check:['帶名字和日期',E.rstDate!==false]});if(!v)return false;const val=v.value||v,chk=v.checked;E.rstDate=chk!==false;
    if(val==='name'){const n=await rabyAsk('印在章上的名字（只存在這台電腦）',who());if(n!=null)localStorage.setItem(NAMEKEY,String(n).trim().slice(0,20));return pick();}
    let o={kind:val};if(val==='custom'){const t=await rabyAsk('章上的字（12 字內）','已核對');if(!t)return false;const c=await rabyChoose('顏色',[['#dc2626','紅'],['#15803d','綠'],['#1d4ed8','藍'],['#ea580c','橘'],['#475569','灰']]);o={title:t,color:c||'#dc2626'};}
    if(!E.rstDate){o.date=false;o.name='';}E.rstOpt=o;setMode('rst');return true;}
  const tools=$('#edTools'),ref=tools&&tools.querySelector('[data-mode="shp"]');if(tools){const b=document.createElement('button');b.dataset.mode='rst';b.id='edRst';b.title='核准、退回、機密、草稿…（會變成 PDF 的印章留言）';b.textContent='審閱章';b.onclick=()=>pick();if(ref)ref.after(b);else tools.append(b);}
  const _sm=setMode;setMode=async function(m){const r=await _sm.apply(this,arguments);if(m==='rst'&&$('#edHint'))$('#edHint').textContent='點頁面蓋章。章可以拖動，點兩下寫留言，Delete 刪除。';return r;};
  /* 匯出成 /Stamp 註解 */
  const _ao=annotObjs;annotObjs=async function(W,it,pageNum){const out=await _ao.apply(this,arguments);
    for(const m of it.marks||[]){if(m.k!=='rst')continue;const K=4,c=stampCv(m,K),g=c.getContext('2d'),d=g.getImageData(0,0,c.width,c.height).data,n=c.width*c.height,rgb=new Uint8Array(n*3),al=new Uint8Array(n);
      for(let i=0,j=0;i<n;i++,j+=4){al[i]=d[j+3];}
      for(let i=0,j=0;i<n;i++,j+=4){rgb[i*3]=d[j];rgb[i*3+1]=d[j+1];rgb[i*3+2]=d[j+2];}
      const sm=W.stream(`/Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode`,await deflate(al));
      const im=W.stream(`/Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Interpolate true /SMask ${sm} 0 R /Filter /FlateDecode`,await deflate(rgb));
      const x0=m.cx-m.w/2,y0=m.cy-m.h/2,x1=m.cx+m.w/2,y1=m.cy+m.h/2;const ap=W.stream(`/Type /XObject /Subtype /Form /BBox [${fx(x0)} ${fx(y0)} ${fx(x1)} ${fx(y1)}] /Resources << /XObject << /S0 ${im} 0 R >> >>`,enc(`q ${fx(m.w)} 0 0 ${fx(m.h)} ${fx(x0)} ${fx(y0)} cm /S0 Do Q`));
      const nm=({核准:'Approved',退回:'NotApproved',機密:'Confidential',草稿:'Draft',定稿:'Final',作廢:'Void'})[m.t]||'Raby';const cont=[m.t,m.sub,m.text].filter(Boolean).join('\n');
      out.push(W.add([`<< /Type /Annot /Subtype /Stamp /Name /${nm} /Rect [${fx(x0)} ${fx(y0)} ${fx(x1)} ${fx(y1)}] /C [${cssRgb(m.c).map(fx).join(' ')}] /F 4 /P ${pageNum} 0 R /M ${pdfDate()} /T ${pdfText(who()||'Raby')} /Contents ${pdfText(cont)} /AP << /N ${ap} 0 R >> >>`]));}
    return out;};
  if(typeof fitMarks==='function'){const _fm=fitMarks;fitMarks=function(marks,M){const r=_fm.apply(this,arguments),[s,,,,ox,oy]=M;return r.map(o=>o.k==='rst'?{...o,cx:o.cx*s+ox,cy:o.cy*s+oy,w:o.w*s,h:o.h*s}:o);};}
  reg('reviewStamp.add','蓋審閱章（核准、退回、機密、草稿、定稿、請審閱、已收到、已付款、作廢、副本，或自己打字），會變成 PDF 印章留言','page, kind（approved／rejected／confidential／draft／final／review／received／paid／void／copy 或中文）或 title＋color, x, y（章的中心，pt，從頁面左上角）, width, name（不給＝用存的名字）, date（false＝不帶日期，或自己給字串）, text（留言）',a=>{
    const i=a.page?(+a.page-1):(E.i||0),it=A.items[i];if(!it)throw new Error('沒有第 '+(i+1)+' 頁');const[PW,PH]=itemSize(it);const x=a.x!=null?+a.x:PW-110,y=a.y!=null?+a.y:70;if(!isFinite(x)||!isFinite(y))throw new Error('x、y 要是數字');
    if(!a.title&&a.kind&&!KINDS.some(q=>q[0]===a.kind||q[1]===a.kind))throw new Error('沒有這種章');const m=make({kind:a.kind||'approved',title:a.title,color:a.color,name:a.name,date:a.date,text:a.text,w:a.width,cx:x,cy:PH-y});add(i,m);return{page:i+1,title:m.t,sub:m.sub||''};});
  reg('reviewStamp.list','列出頁面上的審閱章','',()=>{const out=[];A.items.forEach((it,i)=>{const[,PH]=itemSize(it);(it.marks||[]).forEach(m=>{if(m.k==='rst')out.push({page:i+1,title:m.t,sub:m.sub||'',x:m.cx,y:PH-m.cy,w:m.w,h:m.h,text:m.text||''});});});return{nocommit:true,result:out};});
  reg('reviewStamp.name','設定審閱章上的名字（只存在這台電腦）','name',a=>{localStorage.setItem(NAMEKEY,String(a.name||'').trim().slice(0,20));return{nocommit:true,result:who()};});
  window.pdfReviewStamp={make,stampCv,KINDS};
})();
/* v244 自動找表單欄位（像 Acrobat 準備表單的自動偵測）：每頁畫成 144dpi 黑白圖，找相連的深色區塊：
   底線（高 ≤3pt、長 ≥36pt，上方 12pt 內沒有字壓在線上；被字隔開的底線（_____）照同一條高度接起來）＝一行文字欄位（高＝上方空白，最多 20pt）；
   空的方框（寬 ≥40pt、高 12-80pt、裡面幾乎沒東西）＝文字欄位（高 >40pt 是多行）；小正方形空框（7-22pt）＝勾選框。整張表格（很大的格線）跳過。
   名稱：底線／方框用左邊同一行最近的字（去掉冒號、底線），勾選框用右邊的字；找不到就照「文字1」編。已經有欄位（自己做的或原本表單）的位置不會重複做。
   限制：表格裡的空格不做（要自己拖）；掃描檔（圖片）也能找線，但名字會是「文字1」這種（沒有字可以讀）；虛線底線、點點線（……）找不到。 */
(function(){
  async function detect(it){const v=viewSize(it),k=2;const r=await renderItem(it,k,true);const cv=r.canvas,W=cv.width,H=cv.height,d=cv.getContext('2d',{willReadFrequently:true}).getImageData(0,0,W,H).data;
    const dk=new Uint8Array(W*H),p32=new Uint32Array(d.buffer);for(let i=0;i<dk.length;i++){if(p32[i]===0xffffffff)continue;const j=i*4;dk[i]=(d[j+3]>100&&(d[j]*.3+d[j+1]*.59+d[j+2]*.11)<150)?1:0;}
    /* 相連區塊：一列一列找連續的深色段，跟上一列碰得到（斜的也算）的併在一起 */const par=[],RS=[],f=x=>{while(par[x]!==x){par[x]=par[par[x]];x=par[x];}return x;};let p0=0,p1=0,nx=dk.indexOf(1);/* nx＝下一個深色點，空白的列直接跳過 */
    for(let y=0;y<H&&nx>=0;y++){const o=y*W,s0=par.length;let q=p0;while(nx>=0&&nx<o+W){const x=nx-o;let e=dk.indexOf(0,o+x)-o;if(e<0||e>W)e=W;const id=par.length;par.push(id);RS.push([x,e-1,y]);
        while(q<p1&&RS[q][1]<x-1)q++;for(let k=q;k<p1&&RS[k][0]<=e;k++){const a=f(id),b=f(k);if(a!==b)par[Math.max(a,b)]=Math.min(a,b);}nx=dk.indexOf(1,o+e);}
      p0=s0;p1=par.length;}
    const B=new Map();RS.forEach(([x0,x1,y],i)=>{const id=f(i);let b=B.get(id);if(!b){b={x0,y0:y,x1,y1:y,n:0};B.set(id,b);}if(x0<b.x0)b.x0=x0;if(x1>b.x1)b.x1=x1;if(y>b.y1)b.y1=y;b.n+=x1-x0+1;});
    const darkIn=(x0,y0,x1,y1)=>{x0=Math.max(0,Math.round(x0));y0=Math.max(0,Math.round(y0));x1=Math.min(W-1,Math.round(x1));y1=Math.min(H-1,Math.round(y1));let c=0,t=0;for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){t++;c+=dk[y*W+x];}return t?c/t:0;};
    const pt=k,out=[];let unders=[];
    for(const b of B.values()){const w=b.x1-b.x0+1,h=b.y1-b.y0+1;
      if(w>W*.6&&h>80*pt)continue;/* 大表格 */
      if(h<=3*pt&&w>=4*pt&&b.n>w*h*.6)unders.push({...b});
      else if(w>=7*pt&&w<=22*pt&&h>=7*pt&&h<=22*pt&&Math.abs(w-h)<.25*Math.max(w,h)&&darkIn(b.x0+w*.22,b.y0+h*.22,b.x1-w*.22,b.y1-h*.22)<.12&&b.n<w*h*.6)out.push({ft:'check',x:b.x0,y:b.y0,w,h});
      else if(w>=40*pt&&h>=12*pt&&h<=80*pt&&b.n<(w+h)*2*3.5*pt&&darkIn(b.x0+3*pt,b.y0+3*pt,b.x1-3*pt,b.y1-3*pt)<.004){const ins=1.5*pt;out.push({ft:h>40*pt?'multi':'text',x:b.x0+ins,y:b.y0+ins,w:w-ins*2,h:h-ins*2,box:1});}}
    /* 底線被字隔開（_ _ _）時接起來 */unders.sort((a,b)=>a.y1-b.y1||a.x0-b.x0);const M=[];for(const u of unders){const l=M.find(m=>Math.abs(m.y1-u.y1)<=1.5*pt&&u.x0-m.x1<=3*pt&&u.x0>=m.x0);if(l){l.x1=Math.max(l.x1,u.x1);l.y0=Math.min(l.y0,u.y0);}else M.push({...u});}
    for(const u of M){const w=u.x1-u.x0+1;if(w<36*pt)continue;/* 方框的上下邊不算 */if(out.some(o=>o.box&&u.x0>=o.x-3*pt&&u.x1<=o.x+o.w+3*pt&&u.y1>=o.y-4*pt&&u.y0<=o.y+o.h+4*pt))continue;
      /* 字壓在線上（文字底線、超連結）不算 */if(darkIn(u.x0,u.y0-12*pt,u.x1,u.y0-2*pt)>.06)continue;
      let sp=2*pt;while(sp<20*pt&&u.y0-sp-1>0&&darkIn(u.x0,u.y0-sp-1*pt,u.x1,u.y0-sp)<.01)sp+=1*pt;out.push({ft:'text',x:u.x0,y:u.y0-sp,w,h:sp-1*pt,line:1});}
    const res=out.filter(o=>o.h>=6*pt).map(o=>({ft:o.ft,x:o.x/k,y:o.y/k,w:o.w/k,h:o.h/k}));return{fields:res,size:v};}
  function nameOf(lines,o){let best=null,bd=1e9;for(const l of lines){if(l.vert||Math.abs(l.sin)>.05)continue;const base=l.y,le=l.x,re=l.x+l.len;
      if(o.ft==='check'){const cy=o.y+o.h/2;if(Math.abs(base-l.size*.35-cy)>l.size*.9)continue;if(le<o.x+o.w-2||le-(o.x+o.w)>l.size*3)continue;const dd=le-(o.x+o.w);if(dd<bd){bd=dd;best=l.text;}}
      else{const yb=o.y+o.h;if(base<o.y-l.size*.3||base>yb+l.size*.4)continue;if(le>o.x+2)continue;let t=l.text;const cut=t.search(/[_＿]{3,}/);if(cut>=0)t=t.slice(0,cut);
        const dd=o.x-Math.min(re,o.x);if(dd<bd&&dd<200){bd=dd;best=t;}}}
    if(!best)return null;let s=best.replace(/[_＿]+/g,' ').replace(/[：:＊*\s]+$/,'').replace(/^[\s□☐■☑\d.、)）]+/,'').trim();if(o.ft!=='check'){const seg=s.split(/[\u2e80-\uffff]/.test(s)?/\s+/:/\s{2,}|\t/);s=seg[seg.length-1].trim();}return s.slice(0,30)||null;}
  async function autoFields(o={}){const list=o.pages?pagesOf(o.pages):A.items.map((_,i)=>i);if(!list.length)throw new Error('沒有頁面');const used=allFldNames(),made=[];let skipped=0;
    for(const i of list){const it=A.items[i];if(!it||it.src.type!=='pdf'&&it.src.type!=='img')continue;const {fields}=await detect(it);if(!fields.length)continue;
      let lines=[];try{const [,PH0]=itemSize(it);if(it.src.type==='pdf'&&!(((it.rot||0)+(it.src.page.doc.box(it.src.page).rot||0))%360))lines=(await pageLines(it)).lines.map(l=>({...l,y:PH0-l.y,sin:-l.sin}));}catch(e){}
      /* 原本就有的表單欄位：照 widget 位置跳過 */const exist=[];try{pageFields(it).forEach(([f,w])=>exist.push(w.rect));}catch(e){}
      const [PW,PH]=itemSize(it),marks=[...(it.marks||[])];
      for(const fd of fields){const cx=fd.x+fd.w/2,cy=PH-fd.y-fd.h/2;const hit=marks.some(m=>m.k==='fld'&&Math.abs(m.cx-cx)<Math.max(m.w,fd.w)/2&&Math.abs(m.cy-cy)<Math.max(m.h,fd.h)/2)||exist.some(r=>{const x0=Math.min(r[0],r[2]),x1=Math.max(r[0],r[2]),y0=Math.min(r[1],r[3]),y1=Math.max(r[1],r[3]);return cx>x0&&cx<x1&&cy>y0&&cy<y1;});
        if(hit){skipped++;continue;}let nm=nameOf(lines,fd);if(nm){let b=nm,j=2;while(used.has(nm))nm=b+'-'+(j++);}else{const base=fd.ft==='check'?'勾選':fd.ft==='multi'?'多行文字':'文字';let j=1;while(used.has(base+j))j++;nm=base+j;}
        if(o.dry){made.push({page:i+1,type:fd.ft,name:nm,x:+fd.x.toFixed(1),y:+fd.y.toFixed(1),w:+fd.w.toFixed(1),h:+fd.h.toFixed(1)});used.add(nm);continue;}
        used.add(nm);marks.push({k:'fld',ft:fd.ft,name:nm,cx,cy,w:fd.w,h:fd.h,a:0});made.push({page:i+1,type:fd.ft,name:nm});}
      if(!o.dry&&marks.length!==(it.marks||[]).length)it.marks=marks;if(o.onProgress)o.onProgress(i,list.length);}
    if(!o.dry&&made.length){commit();if(E.on&&typeof renderMarksDom==='function')renderMarksDom();}return{fields:made,skipped};}
  reg('form.autoDetect','自動找表單欄位：底線、空的方框做成文字欄位，小方框做成勾選框，名稱用旁邊的字','pages（"1-2"、"all"，預設全部）, dry（true＝只列出不做）',async a=>({nocommit:true,result:await autoFields({pages:a.pages,dry:!!a.dry})}));/* autoFields 自己會記一步，不要再記第二步（以前要按兩次 Ctrl+Z） */
  const _sm=setMode;setMode=async function(m){if(m!=='fld')return _sm.apply(this,arguments);const orig=window.rabyChoose;let done=false;
    window.rabyChoose=async function(q,opts,o){if(q==='要做哪一種欄位？'&&!done){done=true;window.rabyChoose=orig;const list=[...opts,['auto','自動找欄位（整份文件）','找底線、空方框、勾選框，名字用旁邊的字']];const v=await orig.call(this,q,list,o);
        if(v==='auto'){toast('找欄位中…');try{const r=await autoFields({});toast(r.fields.length?`找到 ${r.fields.length} 個欄位（${[...new Set(r.fields.map(f=>f.name))].slice(0,4).join('、')}${r.fields.length>4?'…':''}），點兩下可改名`:'沒有找到底線、方框或勾選框'+(r.skipped?`（${r.skipped} 個已經有欄位）`:''));}catch(e){toast(e.message);}return 'text';}return v;}return orig.apply(this,arguments);};
    try{return await _sm.apply(this,arguments);}finally{if(!done)window.rabyChoose=orig;}};
  window.pdfAutoFields=autoFields;
})();
/* v250 存成 PDF/A（長期保存格式，PDF/A-2b，像 Acrobat「PDF 標準」）：匯出時勾「長期保存格式（PDF/A）」，把做好的 PDF 再讀一次改成符合規定：
   - 文件：加 XMP 中繼資料（pdfaid part 2／B，標題作者跟文件資訊一致）、sRGB 色彩描述檔（自己產生的 ICC v2，OutputIntent GTS_PDFA1）、檔案 ID；不能加密。
   - 拿掉：JavaScript、開啟程式等不允許的動作、附件、自動動作（AA）、表單的 NeedAppearances／XFA、圖片的 Interpolate、轉換函數（TR／HTP）、其他物件自己的 Metadata。
   - 註解：一律設成「可列印、不隱藏」；聲音、影片、3D、附件註解拿掉；沒有外觀的註解拿掉。
   - 字型沒內嵌（例如原檔用電腦內建的 Arial、頁碼的 Helvetica、表單外觀的字）或用到印刷四色（DeviceCMYK）的頁面：整頁畫成 200dpi 圖片，原本的字變成看不見的字疊在原位（還是可以搜尋、複製），連結保留，其他註解拿掉。
   驗證用 veraPDF（/home/user/vera/vp --flavour 2b）。 */
(function(){
  const R0=(doc,x)=>doc.res(x),isN=(v,s)=>v instanceof Name&&v.s===s;
  /* ---- sRGB ICC v2（自己產生）---- */
  function srgbICC(){const parts=[],tags=[];const be32=(a,v)=>{a.push((v>>>24)&255,(v>>>16)&255,(v>>>8)&255,v&255);},be16=(a,v)=>{a.push((v>>>8)&255,v&255);},s15=(a,v)=>be32(a,Math.round(v*65536)|0),str=(a,s)=>{for(const c of s)a.push(c.charCodeAt(0));};
    const xyz=(x,y,z)=>{const a=[];str(a,'XYZ ');be32(a,0);s15(a,x);s15(a,y);s15(a,z);return a;};
    const desc=t=>{const a=[];str(a,'desc');be32(a,0);be32(a,t.length+1);str(a,t);a.push(0);be32(a,0);be32(a,0);be16(a,0);a.push(0);for(let i=0;i<67;i++)a.push(0);return a;};
    const text=t=>{const a=[];str(a,'text');be32(a,0);str(a,t);a.push(0);return a;};
    const curv=()=>{const a=[];str(a,'curv');be32(a,0);const n=1024;be32(a,n);for(let i=0;i<n;i++){const v=i/(n-1),l=v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);be16(a,Math.round(l*65535));}return a;};
    const T=[['desc',desc('sRGB IEC61966-2.1')],['cprt',text('No copyright, use freely')],['wtpt',xyz(.9642,1,.8249)],['rXYZ',xyz(.4361,.2225,.0139)],['gXYZ',xyz(.3851,.7169,.0971)],['bXYZ',xyz(.1431,.0606,.7141)]],tr=curv();
    let off=128+4+12*(T.length+3);const data=[];const ent=[];const pad=()=>{while((off+data.length)%4)data.push(0);};
    for(const[s,b]of T){pad();ent.push([s,off+data.length,b.length]);data.push(...b);}pad();const tro=off+data.length;data.push(...tr);['rTRC','gTRC','bTRC'].forEach(s=>ent.push([s,tro,tr.length]));pad();
    const total=off+data.length,h=[];be32(h,total);be32(h,0);be32(h,0x02100000);str(h,'mntr');str(h,'RGB ');str(h,'XYZ ');[2026,1,1,0,0,0].forEach(v=>be16(h,v));str(h,'acsp');be32(h,0);be32(h,0);be32(h,0);be32(h,0);be32(h,0);be32(h,0);be32(h,0);s15(h,.9642);s15(h,1);s15(h,.8249);be32(h,0);while(h.length<128)h.push(0);
    const tt=[];be32(tt,ent.length);for(const[s,o,n]of ent){str(tt,s);be32(tt,o);be32(tt,n);}const out=new Uint8Array(total);out.set(h,0);out.set(tt,128);out.set(data,off);return out;}
  const xesc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  function xmp(m,iso){const alt=v=>`<rdf:Alt><rdf:li xml:lang="x-default">${xesc(v)}</rdf:li></rdf:Alt>`;let b='';
    if(m.title)b+=`<dc:title>${alt(m.title)}</dc:title>`;if(m.author)b+=`<dc:creator><rdf:Seq><rdf:li>${xesc(m.author)}</rdf:li></rdf:Seq></dc:creator>`;if(m.subject)b+=`<dc:description>${alt(m.subject)}</dc:description>`;if(m.keywords)b+=`<pdf:Keywords>${xesc(m.keywords)}</pdf:Keywords>`;
    return`<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>\n<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/"><pdfaid:part>2</pdfaid:part><pdfaid:conformance>B</pdfaid:conformance>${b}<pdf:Producer>Raby PDF</pdf:Producer><xmp:CreateDate>${iso}</xmp:CreateDate><xmp:ModifyDate>${iso}</xmp:ModifyDate><xmp:MetadataDate>${iso}</xmp:MetadataDate></rdf:Description></rdf:RDF></x:xmpmeta>\n<?xpacket end="w"?>`;}
  const pad2=n=>String(n).padStart(2,'0');
  function dates(d){const o=-d.getTimezoneOffset(),sg=o>=0?'+':'-',ao=Math.abs(o),Y=d.getFullYear(),M=pad2(d.getMonth()+1),D=pad2(d.getDate()),h=pad2(d.getHours()),mi=pad2(d.getMinutes()),s=pad2(d.getSeconds());
    return{pdf:`D:${Y}${M}${D}${h}${mi}${s}${sg}${pad2(ao/60|0)}'${pad2(ao%60)}'`,iso:`${Y}-${M}-${D}T${h}:${mi}:${s}${sg}${pad2(ao/60|0)}:${pad2(ao%60)}`};}
  /* ---- 檢查一頁要不要轉成圖片 ---- */
  function fontEmb(doc,f){f=R0(doc,f);if(!(f instanceof Map))return true;const st=R0(doc,f.get('Subtype'));if(isN(st,'Type3'))return true;let fd=null;
    if(isN(st,'Type0')){const ds=R0(doc,f.get('DescendantFonts'));const d0=Array.isArray(ds)?R0(doc,ds[0]):null;fd=d0 instanceof Map?R0(doc,d0.get('FontDescriptor')):null;}else fd=R0(doc,f.get('FontDescriptor'));
    return fd instanceof Map&&['FontFile','FontFile2','FontFile3'].some(k=>fd.has(k));}
  function csCMYK(doc,cs,depth){cs=R0(doc,cs);if(depth>5)return false;if(cs instanceof Name)return/^(DeviceCMYK|CMYK)$/.test(cs.s);if(Array.isArray(cs)){const t=R0(doc,cs[0]);if(!(t instanceof Name))return false;
      if(t.s==='Indexed'||t.s==='I')return csCMYK(doc,cs[1],depth+1);if(t.s==='Separation'||t.s==='DeviceN')return csCMYK(doc,cs[t.s==='Separation'?2:2],depth+1);if(t.s==='Pattern'&&cs[1])return csCMYK(doc,cs[1],depth+1);}return false;}
  async function scanRes(doc,res,seen,st,depth){res=R0(doc,res);if(!(res instanceof Map)||depth>8)return;
    const cs=R0(doc,res.get('ColorSpace'));if(cs instanceof Map)for(const[,v]of cs)if(csCMYK(doc,v,0))st.cmyk=true;
    const sh=R0(doc,res.get('Shading'));if(sh instanceof Map)for(const[,v]of sh){const s=R0(doc,v),d=s instanceof Stream?s.dict:s;if(d instanceof Map&&csCMYK(doc,d.get('ColorSpace'),0))st.cmyk=true;}
    const xo=R0(doc,res.get('XObject'));if(xo instanceof Map)for(const[,v]of xo){const x=R0(doc,v);if(!(x instanceof Stream)||seen.has(x))continue;seen.add(x);const t=R0(doc,x.dict.get('Subtype'));
      if(isN(t,'Image')){if(csCMYK(doc,x.dict.get('ColorSpace'),0))st.cmyk=true;}else if(isN(t,'Form')){await scanOps(doc,x,st);await scanRes(doc,x.dict.get('Resources'),seen,st,depth+1);}}
    const pt=R0(doc,res.get('Pattern'));if(pt instanceof Map)for(const[,v]of pt){const x=R0(doc,v);if(x instanceof Stream&&!seen.has(x)){seen.add(x);await scanOps(doc,x,st);await scanRes(doc,x.dict.get('Resources'),seen,st,depth+1);}else if(x instanceof Map){const s=R0(doc,x.get('Shading'));const d=s instanceof Stream?s.dict:s;if(d instanceof Map&&csCMYK(doc,d.get('ColorSpace'),0))st.cmyk=true;}}}
  async function scanOps(doc,s,st){try{const ops=await opsOf(doc,s);for(const o of ops){if(o.op==='k'||o.op==='K'){st.cmyk=true;return;}if((o.op==='cs'||o.op==='CS')&&o.a[0]instanceof Name&&/^(DeviceCMYK)$/.test(o.a[0].s)){st.cmyk=true;return;}}}catch(e){}}
  async function needsFlat(doc,pg){const st={cmyk:false,font:false};const res=R0(doc,pg.inh.Resources);let c=pg.dict.get('Contents');const cr=R0(doc,c);for(const x of Array.isArray(cr)?cr:[c]){const s=R0(doc,x);if(s instanceof Stream)await scanOps(doc,s,st);}
    const seen=new Set();await scanRes(doc,res,seen,st,0);
    const an=R0(doc,pg.dict.get('Annots'));if(Array.isArray(an))for(const a of an){const ad=R0(doc,a);if(!(ad instanceof Map))continue;const ap=R0(doc,ad.get('AP'));if(!(ap instanceof Map))continue;
      for(const[,v]of ap){const vv=R0(doc,v);const list=vv instanceof Stream?[vv]:vv instanceof Map?[...vv.values()].map(w=>R0(doc,w)).filter(w=>w instanceof Stream):[];
        for(const s of list){await scanOps(doc,s,st);const r=R0(doc,s.dict.get('Resources'));await scanRes(doc,r,seen,st,1);const F=r instanceof Map?R0(doc,r.get('Font')):null;if(F instanceof Map)for(const[,f]of F)if(!fontEmb(doc,f))st.font=true;}}}
    if(!st.font){const r=await renderPage(pg,.25,{annots:false});r.canvas.width=1;if(r.runs.some(x=>x.F&&!x.F.embedded&&!x.F.t3&&x.tmode!==3&&x.tmode!==7&&x.g&&x.g.some(g=>g.u&&g.u.trim())))st.font=true;}
    return st;}
  /* ---- 轉成圖片＋看不見的字 ---- */
  async function flatPage(W,S,doc,pg){const k=200/72,r=await renderPage(pg,k,{});const PW=r.W/k,PH=r.H/k;const b=await new Promise(res=>r.canvas.toBlob(res,'image/jpeg',.9)),jd=new Uint8Array(await b.arrayBuffer());
    const im=W.stream(`/Type /XObject /Subtype /Image /Width ${r.W} /Height ${r.H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`,jd);
    let s=`q ${fx(PW)} 0 0 ${fx(PH)} 0 0 cm /RabyIm Do Q\n`;const lines=textLines(r.runs);let tf=false;const P=(x,y)=>{const p=mapp(r.base,x,y);return[p[0]/k,PH-p[1]/k];};
    for(const l of lines){const t=String(l.text||'').replace(/\s+/g,' ').trim();if(!t)continue;const u=[...t].map(ch=>{const c=ch.codePointAt(0);if(c<0x10000)return c.toString(16).padStart(4,'0');const v=c-0x10000;return((0xD800+(v>>10)).toString(16)+(0xDC00+(v&1023)).toString(16));}).join('');
      const p0=P(l.x,l.y),p1=P(l.x+l.cos*Math.max(l.len,1),l.y+l.sin*Math.max(l.len,1)),p2=P(l.x-l.sin*l.size,l.y+l.cos*l.size),vx=[p1[0]-p0[0],p1[1]-p0[1]],vy=[p2[0]-p0[0],p2[1]-p0[1]],w=Math.hypot(...vx),h=Math.hypot(...vy);if(!(w>.5&&h>.5))continue;
      const n=u.length/4,fs=h,tz=Math.max(10,Math.min(1000,w/(n*fs)*100));if(!tf){s+='q BT 3 Tr\n';tf=true;}s+=`/RabyOCR ${fx(fs)} Tf ${fx(tz)} Tz ${[vx[0]/w,vx[1]/w,vy[0]/h,vy[1]/h,p0[0],p0[1]].map(v=>(+v).toFixed(5)).join(' ')} Tm <${u}> Tj\n`;}
    if(tf)s+='ET Q\n';const fn=tf?ocrFont(W,S):0;const cn=W.stream('/Filter /FlateDecode',await deflate(enc(s)));r.canvas.width=1;
    return{box:[0,0,PW,PH],im,cn,fn,base:r.base,k,PH,text:lines.length};}
  const BADACT=new Set(['Launch','Sound','Movie','ResetForm','ImportData','Hide','SetOCGState','Rendition','Trans','GoTo3DView','JavaScript']),BADANN=new Set(['Sound','Movie','Screen','3D','FileAttachment','RichMedia','TrapNet']);
  const NAMED=new Set(['NextPage','PrevPage','FirstPage','LastPage']);
  async function toPDFA(blob,meta){const doc=await PDFDoc.load(await blob.arrayBuffer(),'pdfa'),R=x=>doc.res(x),done=new Map(),st={flat:[],flatWhy:{font:0,cmyk:0},act:0,ann:0,att:false,interp:0,text:0};
    const badAct=a=>{a=R(a);if(!(a instanceof Map))return false;const s=R(a.get('S'));if(!(s instanceof Name))return false;if(BADACT.has(s.s))return true;if(s.s==='Named'){const n=R(a.get('N'));return!(n instanceof Name&&NAMED.has(n.s));}return false;};
    const fixMap=(m,isCat)=>{let ch=false;const o=new Map(m);for(const k of['AA','JS'])if(o.has(k)&&!(k==='JS'&&!o.has('S'))){o.delete(k);ch=true;st.act++;}
      for(const k of['A','OpenAction','Next'])if(o.has(k)&&badAct(o.get(k))){o.delete(k);ch=true;st.act++;}
      if(!isCat&&o.has('Metadata')&&!isN(R(o.get('Type')),'Catalog')){o.delete('Metadata');ch=true;}
      const t=R(o.get('Type'));if(isN(t,'ExtGState')||o.has('TR')||o.has('HTP')){for(const k of['TR','HTP'])if(o.has(k)){o.delete(k);ch=true;}if(o.has('TR2')&&!isN(R(o.get('TR2')),'Default')){o.delete('TR2');ch=true;}}
      return ch?o:m;};
    const fixAnnot=a=>{const o=new Map(a);const s=R(o.get('Subtype'));if(isN(s,'Popup'))return o;const f=nnum(R(o.get('F')),0);o.set('F',(f|4)&~(1|2|32|256));return o;};
    /* 頁面 */
    const W=new Writer();let max=0;for(const[n]of doc.x)max=Math.max(max,n);while(W.objs.length<=max)W.alloc();const S={};
    for(let i=0;i<doc.pages.length;i++){const pg=doc.pages[i];if(pg.num==null)continue;const need=await needsFlat(doc,pg);const d=new Map(pg.dict);
      if(need.font||need.cmyk){st.flat.push(i+1);if(need.font)st.flatWhy.font++;else st.flatWhy.cmyk++;const f=await flatPage(W,S,doc,pg);st.text+=f.text;
        for(const k of['Contents','Resources','MediaBox','CropBox','BleedBox','TrimBox','ArtBox','Rotate','Group','Annots','AA','Metadata','PieceInfo','Thumb','StructParents','Tabs'])d.delete(k);
        d.set('MediaBox',f.box);const fonts=new Map();if(f.fn)fonts.set('RabyOCR',new NewRef(f.fn));d.set('Resources',new Map([['XObject',new Map([['RabyIm',new NewRef(f.im)]])],['Font',fonts]]));d.set('Contents',new NewRef(f.cn));
        const an=R(pg.dict.get('Annots'));if(Array.isArray(an)){const keep=[];for(const a of an){const ad=R(a);if(!(ad instanceof Map)||!isN(R(ad.get('Subtype')),'Link'))continue;const rc=narr(doc,ad.get('Rect'));if(!rc)continue;
            const q=[[rc[0],rc[1]],[rc[2],rc[3]]].map(p=>{const m=mapp(f.base,p[0],p[1]);return[m[0]/f.k,f.PH-m[1]/f.k];});const o=fixMap(fixAnnot(ad));o.set('Rect',[Math.min(q[0][0],q[1][0]),Math.min(q[0][1],q[1][1]),Math.max(q[0][0],q[1][0]),Math.max(q[0][1],q[1][1])]);o.delete('P');o.delete('QuadPoints');
            if(o.has('A')||o.has('Dest'))keep.push(new NewRef(W.add((()=>{const out=[];ser(o,out,r=>r.n+' 0 R');return out;})())));}
          st.ann+=an.length-keep.length;if(keep.length)d.set('Annots',keep);}
        done.set(pg.num,d);}
      else{const an=R(pg.dict.get('Annots'));if(Array.isArray(an)){const keep=[];for(const a of an){const ad=R(a);if(!(ad instanceof Map)){continue;}const s=R(ad.get('Subtype'));
            if(s instanceof Name&&BADANN.has(s.s)){st.ann++;continue;}if(!isN(s,'Popup')&&!isN(s,'Link')&&!(R(ad.get('AP')) instanceof Map)){const rc=narr(doc,ad.get('Rect'));if(rc&&Math.abs(rc[2]-rc[0])>0&&Math.abs(rc[3]-rc[1])>0){st.ann++;continue;}}keep.push(a);
            if(a instanceof Ref)done.set(a.n,fixMap(fixAnnot(ad)));}
          d.set('Annots',keep.map(a=>a instanceof Ref?a:fixAnnot(R(a))));}
        done.set(pg.num,fixMap(d));}}
    /* 其他物件 */
    for(const[n,e]of doc.x){if(e.t!==1&&e.t!==2||done.has(n))continue;let v;try{v=doc.get(n);}catch(er){continue;}if(v==null)continue;
      if(v instanceof Stream){const d=v.dict,t=R(d.get('Subtype'));let nd=null;if(isN(t,'Image')){if(d.has('Interpolate')||d.has('OPI')||d.has('Alternates')){nd=new Map(d);if(R(d.get('Interpolate'))===true)st.interp++;nd.delete('Interpolate');nd.delete('OPI');nd.delete('Alternates');}}
        else if(isN(t,'Form')&&(d.has('OPI')||d.has('Subtype2')||d.has('Metadata'))){nd=new Map(d);nd.delete('OPI');nd.delete('Subtype2');nd.delete('Metadata');}
        else if(isN(R(d.get('Type')),'Metadata')||isN(t,'XML'))continue;
        if(nd)done.set(n,new Stream(nd,v.data));}
      else if(v instanceof Map){const s=R(v.get('Subtype'));let o=fixMap(v);if(s instanceof Name&&(R(v.get('Rect'))!=null)&&!isN(R(v.get('Type')),'XObject'))o=fixAnnot(o);if(o!==v)done.set(n,o);}}
    /* 文件 */
    const rootRef=doc.trailer.get('Root'),cat=new Map(R(rootRef));const dt=dates(new Date()),m=meta||{};
    for(const k of['AA','Perms','Requirements','Collection','NeedsRendering'])cat.delete(k);const oa=cat.get('OpenAction');if(oa&&badAct(oa)){cat.delete('OpenAction');st.act++;}
    const nm=R(cat.get('Names'));if(nm instanceof Map){const n2=new Map(nm);if(n2.has('EmbeddedFiles'))st.att=true;n2.delete('JavaScript');n2.delete('EmbeddedFiles');n2.delete('AlternatePresentations');if(n2.size)cat.set('Names',n2);else cat.delete('Names');}
    if(isN(R(cat.get('PageMode')),'UseAttachments'))cat.set('PageMode',new Name('UseNone'));
    const af=R(cat.get('AcroForm'));if(af instanceof Map){const a2=new Map(af);a2.delete('NeedAppearances');a2.delete('XFA');cat.set('AcroForm',a2);}
    const oc=R(cat.get('OCProperties'));if(oc instanceof Map){const o2=new Map(oc),D=R(o2.get('D'));if(D instanceof Map){const d2=new Map(D);d2.delete('AS');if(!d2.has('Name'))d2.set('Name',new Str(enc('(Default)')));o2.set('D',d2);}o2.delete('Configs');cat.set('OCProperties',o2);}
    const icc=srgbICC(),iccN=W.stream('/N 3 /Filter /FlateDecode',await deflate(icc));
    cat.set('OutputIntents',[new Map([['Type',new Name('OutputIntent')],['S',new Name('GTS_PDFA1')],['OutputConditionIdentifier',new Str(enc('(sRGB IEC61966-2.1)'))],['Info',new Str(enc('(sRGB IEC61966-2.1)'))],['DestOutputProfile',new NewRef(iccN)]])]);
    const xb=new TextEncoder().encode(xmp(m,dt.iso)),mdN=W.add([`<< /Type /Metadata /Subtype /XML /Length ${xb.length} >>\nstream\n`,xb,'\nendstream']);cat.set('Metadata',new NewRef(mdN));cat.delete('Version');
    done.set(rootRef.n,cat);
    const inf=['<< /Producer (Raby PDF)'];const add=(k,v)=>{v=String(v||'').trim();if(v)inf.push(` /${k} ${pdfHexStr(v.slice(0,500))}`);};add('Title',m.title);add('Author',m.author);add('Subject',m.subject);add('Keywords',m.keywords);inf.push(` /CreationDate (${dt.pdf}) /ModDate (${dt.pdf}) >>`);
    const oldInfo=doc.trailer.get('Info');
    for(const[n,e]of doc.x){if(e.t!==1&&e.t!==2)continue;if(oldInfo instanceof Ref&&oldInfo.n===n)continue;let v=done.has(n)?done.get(n):doc.get(n);if(v==null)continue;if(v instanceof Stream&&/^(XRef|ObjStm|Metadata)$/.test((R(v.dict.get('Type'))||{}).s||''))continue;const out=[];ser(v,out,r=>r.n+' 0 R');W.set(n,out);}
    const infoN=W.add([inf.join('')]);const id=[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,'0')).join('');
    const out=W.build(rootRef.n,infoN,`/ID [<${id}> <${id}>] `);out.pdfaStats=st;return out;}
  window.pdfToPDFA=toPDFA;window.pdfSrgbICC=srgbICC;
  const msgOf=st=>{const a=[];if(st.flat.length)a.push(`第 ${st.flat.join('、')} 頁${st.flatWhy.font?'有沒內嵌的字型':''}${st.flatWhy.font&&st.flatWhy.cmyk?'或':''}${st.flatWhy.cmyk?'用到印刷四色':''}，整頁轉成圖片（字還是可以搜尋、複製）`);if(st.flat.length&&A.pn&&A.pn.on)a.push('提醒：「編號」頁碼用的字型沒內嵌，會讓每頁都變圖片；想保留可以選取的字，請改用「頁首頁尾」放頁碼');if(st.att)a.push('附件拿掉了（PDF/A-2 不能帶一般附件）');if(st.act)a.push(`拿掉 ${st.act} 個不允許的動作（JavaScript 等）`);if(st.ann)a.push(`拿掉 ${st.ann} 個不允許的註解`);return a;};
  const _m=makeOutPDF;makeOutPDF=async function(o){if(!o||!o.pdfa)return _m.apply(this,arguments);if(o.password)throw new Error('PDF/A 不能加密碼（長期保存的檔案規定不能加密），請把密碼拿掉');if(o.cmyk)throw new Error('PDF/A 跟「轉成 CMYK」不能一起用（這裡的 PDF/A 是 sRGB 色彩）');
    const r=await _m.call(this,{...o,pdfa:false,password:'',lock:false});const blob=await toPDFA(r.blob,A.meta);const extra=msgOf(blob.pdfaStats);return{blob,msg:r.msg+'，已存成 PDF/A-2b（長期保存格式）'+(extra.length?'。'+extra.join('；'):'')};};
  const ex=$('#cmykOut'),row=ex&&ex.closest('.row');if(row){const r=el('div','row');r.innerHTML='<label class="chk" title="存成 PDF/A-2b：政府、法院、檔案室常要求的長期保存格式。字型內嵌、色彩固定、沒有 JavaScript 和附件、不能加密"><input type="checkbox" id="pdfaOut"> 長期保存格式（PDF/A）</label>';row.after(r);}
  const _e=exportPDF;exportPDF=async function(){if(!$('#pdfaOut')||!$('#pdfaOut').checked)return _e.apply(this,arguments);if(!A.items.length)return toast('還沒有加入任何檔案');toast('正在匯出並轉成 PDF/A…');
    try{const{blob,msg}=await makeOutPDF({compress:$('#cmp').value,password:$('#pwOpen').value,lock:$('#pwLock').checked,formFlat:$('#formFlat').checked,cmyk:$('#cmykOut')&&$('#cmykOut').checked,pdfa:true});download(blob,($('#outName').value.trim()||'raby-pdf')+'-PDFA-'+stamp()+'.pdf');toast(msg);}catch(e){toast('匯出失敗：'+e.message);}};
  $('#bExport').onclick=exportPDF;
  const C0=CMDS['export.pdf'];if(C0){const run0=C0.run;C0.params+='、pdfa（true＝存成 PDF/A-2b 長期保存格式）';C0.run=async a=>{if(!a||!a.pdfa)return run0(a);if(!A.items.length)throw new Error('還沒有加入任何檔案');const{blob,msg}=await makeOutPDF(a);
    if(!a.noDownload)download(blob,(a.name||$('#outName').value.trim()||'raby-pdf')+'-PDFA-'+stamp()+'.pdf');toast(msg);window.raby.lastResult={size:blob.size,pdfa:blob.pdfaStats,msg,blob:a.noDownload?blob:undefined};return'nocommit';};}
})();
/* v256 背景／信紙（像 PDF 軟體的「加背景」「疊加頁面」）：A.bg={on,name,kind:'pdf'|'img',data(Uint8Array),page（PDF 的第幾頁）,mode:'under'|'over',which:'all'|'first'|'rest'|'odd'|'even',fit:'stretch'|'fit'|'fill',op}。
   做法：buildPDF 包一層（只在正式匯出、預覽這種 opt.pn===A.pn 的時候），做好後用自己的讀取器重讀一次：信紙 PDF 的那一頁複製成表單物件（向量、字還能選），圖片變成圖片物件，
   每一頁的 Contents 前面（下面）或後面（上面，原本內容包在 q／Q 裡）多一段「q 矩陣 cm /RbBg Do Q」，Resources 加 /RbBg（有不透明度時加 /RbBgA）。照頁面的旋轉、裁切範圍放正。
   不進復原記錄；自動存檔有存。 */
(function(){
  if(!A.bg)A.bg={on:false,mode:'under',which:'all',fit:'stretch',op:1,page:1};
  const f=v=>String(+(+v).toFixed(4));
  const inv=m=>{const d=m[0]*m[3]-m[1]*m[2];return[m[3]/d,-m[1]/d,-m[2]/d,m[0]/d,(m[2]*m[5]-m[3]*m[4])/d,(m[1]*m[4]-m[0]*m[5])/d];};
  const mul=(a,b)=>[a[0]*b[0]+a[1]*b[2],a[0]*b[1]+a[1]*b[3],a[2]*b[0]+a[3]*b[2],a[2]*b[1]+a[3]*b[3],a[4]*b[0]+a[5]*b[2]+b[4],a[4]*b[1]+a[5]*b[3]+b[5]];/* 先 a 再 b */
  const upright=(bx,rot)=>{const[x0,y0,x1,y1]=bx;return rot===90?[0,-1,1,0,-y0,x1]:rot===180?[-1,0,0,-1,x1,y1]:rot===270?[0,1,-1,0,y1,-x0]:[1,0,0,1,-x0,-y0];};
  const norm=b=>[Math.min(b[0],b[2]),Math.min(b[1],b[3]),Math.max(b[0],b[2]),Math.max(b[1],b[3])];
  function wantPage(i,n,which){return which==='first'?i===0:which==='rest'?i>0:which==='odd'?i%2===0:which==='even'?i%2===1:true;}
  async function bgObj(W,bg){if(bg.kind==='pdf'){if(!bg._doc)Object.defineProperty(bg,'_doc',{value:await PDFDoc.load(bg.data.slice().buffer,'bg'),enumerable:false,writable:true,configurable:true});const G=bg._doc;const pg=G.pages[Math.max(0,Math.min(G.pages.length-1,(bg.page||1)-1))];if(!pg)throw new Error('信紙 PDF 沒有頁面');
      const cp=makeCopier(W,G,new Map(),null),b=G.box(pg),bx=norm(b.cb||b.mb),res=G.res(pg.inh.Resources);let cs=G.res(pg.dict.get('Contents'));cs=Array.isArray(cs)?cs:cs?[cs]:[];const parts=[];
      for(const r of cs){const s=G.res(r);if(s instanceof Stream){try{parts.push(await decodeStream(s));}catch(e){}}}let n=0;for(const p of parts)n+=p.length+1;const body=new Uint8Array(n);let q=0;for(const p of parts){body.set(p,q);q+=p.length;body[q++]=10;}
      const rn=W.alloc(),ro=[];ser(res instanceof Map?res:new Map(),ro,cp.mapRef);W.set(rn,ro);const num=W.stream(`/Type /XObject /Subtype /Form /BBox [${bx.map(f).join(' ')}] /Resources ${rn} 0 R /Filter /FlateDecode`,await deflate(body));await cp.flush();
      const rot=((b.rot||0)%360+360)%360,w=bx[2]-bx[0],h=bx[3]-bx[1];return{num,M0:upright(bx,rot),vw:rot%180?h:w,vh:rot%180?w:h};}
    const bm=await createImageBitmap(new Blob([bg.data]));const c=document.createElement('canvas');c.width=bm.width;c.height=bm.height;const x=c.getContext('2d');x.drawImage(bm,0,0);bm.close();
    const d=x.getImageData(0,0,c.width,c.height).data,N=c.width*c.height,rgb=new Uint8Array(N*3),al=new Uint8Array(N);let hasA=false;for(let i=0;i<N;i++){rgb[i*3]=d[i*4];rgb[i*3+1]=d[i*4+1];rgb[i*3+2]=d[i*4+2];al[i]=d[i*4+3];if(d[i*4+3]<255)hasA=true;}
    let sm='';if(hasA){const sn=W.stream(`/Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode`,await deflate(al));sm=` /SMask ${sn} 0 R`;}
    const num=W.stream(`/Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode${sm}`,await deflate(rgb));
    return{num,M0:[c.width,0,0,c.height,0,0],vw:c.width,vh:c.height,img:true};}
  async function addBg(blob,bg){const doc=await PDFDoc.load(await blob.arrayBuffer(),'bgout'),R=v=>doc.res(v),W=new Writer();let max=0;for(const[n]of doc.x)max=Math.max(max,n);while(W.objs.length<=max)W.alloc();
    const B=await bgObj(W,bg),op=Math.max(.02,Math.min(1,+bg.op||1));let gsn=0;if(op<1)gsn=W.add([`<< /Type /ExtGState /ca ${f(op)} /CA ${f(op)} >>`]);
    const done=new Map(),total=doc.pages.length;let cnt=0;
    for(let i=0;i<total;i++){const pg=doc.pages[i];if(!wantPage(i,total,bg.which))continue;const b=doc.box(pg),bx=norm(b.cb||b.mb),rot=((b.rot||0)%360+360)%360,w=bx[2]-bx[0],h=bx[3]-bx[1],VW=rot%180?h:w,VH=rot%180?w:h;
      let sx=VW/B.vw,sy=VH/B.vh,tx=0,ty=0;if(bg.fit==='fit'||bg.fit==='fill'){const s=bg.fit==='fit'?Math.min(sx,sy):Math.max(sx,sy);sx=sy=s;tx=(VW-B.vw*s)/2;ty=(VH-B.vh*s)/2;}
      const M=mul(mul(B.M0,[sx,0,0,sy,tx,ty]),inv(upright(bx,rot)));
      const txt=`q ${gsn?'/RbBgA gs ':''}${M.map(f).join(' ')} cm /RbBg Do Q\n`;const d=new Map(pg.dict);
      const res0=R(pg.inh.Resources),res=new Map(res0 instanceof Map?res0:[]),xo=new Map(R(res.get('XObject'))instanceof Map?R(res.get('XObject')):[]);xo.set('RbBg',new NewRef(B.num));res.set('XObject',xo);
      if(gsn){const gs=new Map(R(res.get('ExtGState'))instanceof Map?R(res.get('ExtGState')):[]);gs.set('RbBgA',new NewRef(gsn));res.set('ExtGState',gs);}d.set('Resources',res);
      let cs=pg.dict.get('Contents');const arr=Array.isArray(R(cs))?R(cs).slice():cs?[cs]:[];const bn=W.stream('',enc(txt));
      if(bg.mode==='over'){const qa=W.stream('',enc('q\n')),qb=W.stream('',enc('\nQ\n'));d.set('Contents',[new NewRef(qa),...arr,new NewRef(qb),new NewRef(bn)]);}else d.set('Contents',[new NewRef(bn),...arr]);
      done.set(pg.num,d);cnt++;}
    for(const[n,e]of doc.x){if(e.t!==1&&e.t!==2)continue;let v=done.has(n)?done.get(n):doc.get(n);if(v==null)continue;if(v instanceof Stream&&/^(XRef|ObjStm)$/.test((R(v.dict.get('Type'))||{}).s||''))continue;const out=[];ser(v,out,r=>r.n+' 0 R');W.set(n,out);}
    const root=doc.trailer.get('Root'),inf=doc.trailer.get('Info');const info=inf instanceof Ref?inf.n:W.add(['<< /Producer (Raby PDF) >>']);const b2=W.build(root.n,info);b2.bgPages=cnt;return b2;}
  const _b=buildPDF;buildPDF=async function(items,opt){const blob=await _b.apply(this,arguments);const bg=A.bg;if(!opt||opt.pn!==A.pn||!bg||!bg.on||!bg.data)return blob;
    try{const nb=await addBg(blob,bg);for(const k of Object.keys(blob))if(!(k in nb))nb[k]=blob[k];return nb;}catch(e){console.warn('背景加不上去',e);setTimeout(()=>toast('背景／信紙加不上去：'+e.message),0);return blob;}};
  async function setFile(data,name){const isPdf=data[0]===0x25&&data[1]===0x50&&data[2]===0x44&&data[3]===0x46;let pages=1;
    if(isPdf){const G=await PDFDoc.load(data.slice().buffer,'bg');pages=G.pages.length;A.bg={...A.bg,on:true,kind:'pdf',data,name,page:1,_doc:G};}else{try{const bm=await createImageBitmap(new Blob([data]));bm.close();}catch(e){throw new Error('這個檔案不是 PDF 也不是圖片');}A.bg={...A.bg,on:true,kind:'img',data,name,page:1};}
    {const d=A.bg._doc;delete A.bg._doc;Object.defineProperty(A.bg,'_doc',{value:d,enumerable:false,writable:true,configurable:true});}return pages;}
  const WH={all:'每一頁',first:'只有第 1 頁',rest:'第 2 頁以後',odd:'單數頁',even:'雙數頁'},FIT={stretch:'拉滿整頁',fit:'整張放進（不變形）',fill:'填滿（多的切掉）'};
  async function set(a){a=a||{};if(a.off){A.bg={...A.bg,on:false};return{on:false};}if(a.remove){A.bg={on:false,mode:'under',which:'all',fit:'stretch',op:1,page:1};return{on:false};}
    if(a.url||a.file){let data,name;if(a.file){data=new Uint8Array(await a.file.arrayBuffer());name=a.file.name;}else{const r=await fetch(a.url);if(!r.ok)throw new Error('讀不到檔案');data=new Uint8Array(await r.arrayBuffer());name=decodeURIComponent(String(a.url).split('/').pop());}await setFile(data,name);}
    if(!A.bg.data)throw new Error('先選一個信紙 PDF 或圖片');const g={...A.bg};Object.defineProperty(g,'_doc',{value:A.bg._doc,enumerable:false,writable:true,configurable:true});
    if(a.mode!=null){if(!/^(under|over)$/.test(a.mode))throw new Error('mode 要是 under 或 over');g.mode=a.mode;}if(a.which!=null){if(!WH[a.which])throw new Error('which 要是 '+Object.keys(WH).join('、'));g.which=a.which;}
    if(a.fit!=null){if(!FIT[a.fit])throw new Error('fit 要是 stretch、fit、fill');g.fit=a.fit;}if(a.opacity!=null)g.op=Math.max(.02,Math.min(1,+a.opacity));if(a.page!=null)g.page=Math.max(1,Math.round(+a.page)||1);if(a.on!=null)g.on=!!a.on;else g.on=true;
    A.bg=g;return{on:g.on,name:g.name,kind:g.kind,mode:g.mode,which:g.which,fit:g.fit,opacity:g.op,page:g.page};}
  reg('background.set','背景／信紙：把一頁 PDF（例如公司信紙）或圖片疊在每一頁下面或上面','url 或 file（PDF 或圖片）, page（信紙 PDF 的第幾頁）, mode（under 下面／over 上面）, which（all／first／rest／odd／even）, fit（stretch／fit／fill）, opacity（0-1）, on, off, remove',async a=>{const r=await set(a);refresh();sync();return r;});
  reg('background.get','看目前的背景／信紙設定','',()=>({on:!!A.bg.on,name:A.bg.name||null,kind:A.bg.kind||null,mode:A.bg.mode,which:A.bg.which,fit:A.bg.fit,opacity:A.bg.op,page:A.bg.page}));
  // 介面：右邊「浮水印」下面
  let box=null;function sync(){if(!box)return;box.innerHTML='';const g=A.bg;
    const r1=document.createElement('div');r1.className='row';const pick=document.createElement('button');pick.id='bBgPick';pick.textContent=g.data?'換檔案…':'選信紙 PDF 或圖片…';pick.onclick=()=>fi.click();
    const fi=document.createElement('input');fi.type='file';fi.accept='application/pdf,.pdf,image/*';fi.style.display='none';fi.onchange=async()=>{const fl=fi.files[0];if(!fl)return;try{await set({file:fl});refresh();sync();toast('已加上背景，右邊預覽看得到');}catch(e){toast(e.message);}};
    r1.append(pick,fi);if(g.data){const nm=document.createElement('span');nm.className='hint';nm.style.cssText='flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';nm.textContent=(g.on?'':'（關閉中）')+g.name;nm.title=g.name;r1.append(nm);
      const off=document.createElement('button');off.textContent='拿掉';off.id='bBgDel';off.onclick=()=>{set({remove:true});refresh();sync();};r1.append(off);}box.append(r1);
    if(!g.data){const h=document.createElement('div');h.className='hint';h.textContent='例如公司信紙、表頭、底紋：放在每一頁的內容下面（或蓋在上面）。';box.append(h);return;}
    const sel=(id,lab,opts,val,k)=>{const r=document.createElement('div');r.className='row';const l=document.createElement('label');l.textContent=lab;const s=document.createElement('select');s.id=id;s.style.flex='1';Object.entries(opts).forEach(([v,t])=>s.append(new Option(t,v)));s.value=val;s.onchange=()=>{s.blur();set({[k]:s.value}).then(()=>{refresh();}).catch(e=>toast(e.message));};r.append(l,s);box.append(r);};
    sel('bgMode','位置',{under:'放在內容下面（信紙、底紋）',over:'蓋在內容上面（框線、印章）'},g.mode,'mode');sel('bgWhich','哪些頁',WH,g.which,'which');sel('bgFit','大小',FIT,g.fit,'fit');
    const r4=document.createElement('div');r4.className='row';const l4=document.createElement('label');l4.textContent='濃淡';const op=document.createElement('input');op.type='range';op.min=5;op.max=100;op.value=Math.round((g.op||1)*100);op.id='bgOp';op.onchange=()=>{op.blur();set({opacity:op.value/100}).then(()=>refresh());};r4.append(l4,op);box.append(r4);
    if(g.kind==='pdf'&&g._doc&&g._doc.pages.length>1){const r5=document.createElement('div');r5.className='row';const l5=document.createElement('label');l5.textContent='用第幾頁';const n=document.createElement('input');n.type='number';n.min=1;n.max=g._doc.pages.length;n.value=g.page||1;n.id='bgPage';n.style.width='60px';n.onchange=()=>{n.blur();set({page:+n.value}).then(()=>refresh());};r5.append(l5,n,document.createTextNode(' / '+g._doc.pages.length));box.append(r5);}}
  try{const h=[...document.querySelectorAll('h4')].find(x=>x.textContent.trim()==='頁碼');if(h){const t=document.createElement('h4');t.textContent='背景／信紙';box=document.createElement('div');box.id='bgBox';h.before(t,box);sync();}}catch(e){}
  window.pdfBg={set,addBg,sync};
})();

/* v262 目錄頁：照書籤自動做目錄（標題、點點引導線、頁碼、點一下跳過去），頁面順序、書籤改了會自動更新。 */
(function(){
  const DEF={title:'目錄',levels:2,dots:true,font:'sans'};
  function entries(items,levels){if(!window.pdfOutlineTree)return[];let top=[];try{top=pdfOutlineTree(items,{...A,files:A.files});}catch(e){return[];}const out=[];
    const walk=(l,d)=>l.forEach(b=>{if(d<=levels&&b.page!=null&&items[b.page]&&!items[b.page].toc)out.push({t:String(b.title||'').replace(/\s+/g,' ').trim()||'（沒有名字）',page:b.page,lv:d});if(b.kids&&b.kids.length)walk(b.kids,d+1);});walk(top,1);return out;}
  function shown(i){const pn=A.pn||{};if(pn.on){const sk=+pn.skip||0;if(i<sk)return'';return String(i-sk+(+pn.start||1));}return String(i+1);}
  const wOf=(t,size,o)=>{try{return layoutText(t,[],size,o).width;}catch(e){return t.length*size*.6;}};
  function layout(ents,w,h,cfg){const m=Math.min(72,w*.12),pages=[[]];let y=m;const serif=cfg.font==='serif';
    const tl=Math.min(26,w/22);pages[0].push({k:'text',x:m,y:h-(y+tl),size:tl,color:'#111111',text:cfg.title||'目錄',font:serif?'serif':'sans',bold:true,a:0});y+=tl*2.3;
    pages[0].push({k:'box',cx:w/2,cy:h-(y-tl*.8),w:w-2*m,h:.8,color:'#bbbbbb',a:0,line:1});
    for(const e of ents){const size=e.lv===1?12.5:e.lv===2?11.2:10.5,lh=size*(e.lv===1?2.15:1.85),ind=(e.lv-1)*20,bold=e.lv===1,col=e.lv===1?'#111111':'#333333';
      if(y+lh>h-m){pages.push([]);y=m;}const pg=pages[pages.length-1],base=y+lh*.68,num=shown(e.page),o={serif,bold};
      const nw=num?wOf(num,size,o):0,xr=w-m,maxT=xr-nw-(m+ind)-28;let t=e.t;if(wOf(t,size,o)>maxT){while(t.length>1&&wOf(t+'…',size,o)>maxT)t=t.slice(0,-1);t+='…';}
      const tw=wOf(t,size,o);pg.push({k:'text',x:m+ind,y:h-base,size,color:col,text:t,font:serif?'serif':'sans',bold,a:0,toc:1});
      if(num){pg.push({k:'text',x:xr-nw,y:h-base,size,color:col,text:num,font:serif?'serif':'sans',bold,a:0,toc:1});
        if(cfg.dots!==false){const dw=wOf('.',size*.9,{serif}),x0=m+ind+tw+8,x1=xr-nw-6,n=Math.floor((x1-x0)/(dw*1.9));if(n>2)pg.push({k:'text',x:x1-n*dw*1.9,y:h-base,size:size*.9,color:'#9a9a9a',text:Array(n).fill('.').join(''),font:serif?'serif':'sans',bold:false,a:0,tc:dw*.9,toc:1});}}
      pg.push({k:'lnk',cx:(m+ind+xr)/2,cy:h-(y+lh/2),w:xr-(m+ind),h:lh,a:0,page:e.page+1,toc:1});y+=lh;}
    return pages;}
  const sigOf=(ents,w,h,cfg)=>JSON.stringify([ents.map(e=>[e.t,e.page,e.lv,shown(e.page)]),Math.round(w),Math.round(h),cfg]);
  let busy=false;
  function sync(force){const tocs=A.items.filter(it=>it.toc);if(!tocs.length||busy)return false;busy=true;let changed=false;try{
      const cfg={...DEF,...(tocs[0].toc.cfg||{})},[w,h]=itemSize(tocs[0]);
      for(let pass=0;pass<4;pass++){const cur=A.items.filter(it=>it.toc),at=A.items.indexOf(cur[0]),ents=entries(A.items,cfg.levels),pages=layout(ents,w,h,cfg);
        if(pages.length!==cur.length){A.items=A.items.filter(it=>!it.toc);const add=pages.map(()=>{const b=blankItem(w,h);b.toc={cfg};return b;});A.items.splice(Math.min(at,A.items.length),0,...add);changed=true;continue;}
        const sig=sigOf(ents,w,h,cfg);if(!force&&cur[0].toc.sig===sig)break;cur.forEach((it,k)=>{it.marks=pages[k];it.toc={cfg,sig};it.bm=k===0?(cfg.title||'目錄'):undefined;});changed=true;break;}
    }finally{busy=false;}return changed;}
  function make(o){o=o||{};const cfg={title:o.title!=null?String(o.title).slice(0,40):DEF.title,levels:Math.max(1,Math.min(3,Math.round(+o.levels||DEF.levels))),dots:o.dots!==false,font:o.font==='serif'?'serif':'sans'};
    if(!A.items.length)throw new Error('還沒有加入檔案');const old=A.items.findIndex(it=>it.toc);let at=o.at!=null?Math.max(0,Math.min(A.items.length,Math.round(+o.at))):(old>=0?old:0);
    if(old>=0){const before=A.items.slice(0,at).filter(it=>it.toc).length;A.items=A.items.filter(it=>!it.toc);at-=before;}
    const ents=entries(A.items,cfg.levels);if(!ents.length)throw new Error('這份文件沒有書籤，目錄是照書籤做的：請先在右邊「書籤」加書籤（或合併多個檔案，每個檔案會自動一個書籤）');
    const[w,h]=itemSize(A.items[Math.min(at,A.items.length-1)]);const b=blankItem(w,h);b.toc={cfg};A.items.splice(at,0,b);sync(true);
    const n=A.items.filter(it=>it.toc).length;return{pages:n,at:at+1,entries:entries(A.items,cfg.levels).length};}
  function remove(){const n=A.items.filter(it=>it.toc).length;if(!n)throw new Error('沒有目錄頁');A.items=A.items.filter(it=>!it.toc);return{removed:n};}
  const _c=commit;commit=function(){try{sync();}catch(e){console.warn(e);}return _c.apply(this,arguments);};
  window.pdfToc={make,remove,sync,entries};
  reg('toc.make','照書籤做目錄頁（標題、點點、頁碼，點一下跳到那一頁），之後頁面順序或書籤改了會自動更新','title（標題，預設「目錄」）, levels（幾層，1-3，預設 2）, dots（點點引導線，預設 true）, font（"sans"／"serif"）, at（放在第幾頁前面，0＝最前面）',a=>make(a));
  reg('toc.remove','拿掉目錄頁','',()=>remove());
  reg('toc.list','列出目錄會有的項目（不改檔案）','levels',a=>({nocommit:true,result:entries(A.items,Math.max(1,Math.min(3,+a.levels||2))).map(e=>({title:e.t,level:e.lv,page:e.page+1,shown:shown(e.page)}))}));
  async function ui(){if(!A.items.length)return toast('還沒有加入任何檔案');const has=A.items.some(it=>it.toc);
    if(has){const c=await rabyChoose('已經有目錄頁了（頁面順序、書籤改了會自動更新）',[['redo','重新設定目錄…',''],['del','拿掉目錄頁','']]);if(!c)return;if(c==='del'){try{remove();commit();toast('已拿掉目錄頁');}catch(e){toast(e.message);}return;}}
    const lv=await rabyChoose('目錄要列到第幾層書籤？（目錄是照書籤做的）',[['1','只列第一層','例如每一章、每個合併進來的檔案'],['2','兩層','章＋節（建議）'],['3','三層','']]);if(!lv)return;
    const t=await rabyAsk('目錄頁標題','目錄');if(t==null)return;try{const r=make({title:t,levels:+lv,at:has?undefined:0});commit();toast('已加目錄頁（'+r.pages+' 頁，'+r.entries+' 個項目），放在第 '+r.at+' 頁。頁碼、點一下跳頁都在匯出的 PDF 裡；改頁面順序會自動更新，自己在目錄頁上加的東西會被蓋掉');}catch(e){toast(e.message);}}
  const ref=document.getElementById('bBmAdd');if(ref){const b=document.createElement('button');b.id='bToc';b.textContent='做目錄頁…';b.title='照書籤自動做一頁目錄：標題、點點、頁碼，點一下跳到那一頁';b.onclick=ui;ref.after(b);}
})();
/* v268 留言清單＋留言摘要（像閱讀器的「註解清單」和「摘要註解」）：一個面板列出整份文件的留言：自己加的（螢光筆、底線、刪除線、便利貼、圖形、審閱章、測量）
   和原本檔案裡就有的註解（讀 Annots：Text、FreeText、Highlight、Square… 的 Contents、T 作者、M 時間；IRT 回覆縮排在下面；原本的只能看）。
   點一下＝打開那頁並閃一下位置；點兩下自己的＝改留言；✕ 刪。可以照種類、作者、文字篩選。匯出摘要：CSV（Excel 打得開，UTF-8 BOM）或 PDF（每頁一段，頁碼＋種類＋作者＋內容）。 */
(function(){
  const KN={hl:'螢光筆',ul:'底線',so:'刪除線',note:'便利貼',shp:'圖形',rst:'審閱章',msr:'測量',ftx:'文字框'};
  const ON={Text:'便利貼',FreeText:'文字框',Highlight:'螢光筆',Underline:'底線',StrikeOut:'刪除線',Squiggly:'波浪底線',Square:'方框',Circle:'圓圈',Line:'線',Polygon:'多邊形',PolyLine:'折線',Ink:'手繪',Stamp:'印章',Caret:'插入記號',FileAttachment:'附件',Sound:'聲音'};
  const who=()=>localStorage.getItem('raby_pdf_stampname')||'';
  const boxOf=m=>{if(m.k==='hl'&&m.rs&&m.rs.length){const r=m.rs[0];return{cx:r.cx,cy:r.cy,w:r.w,h:r.h,a:r.a||0};}
    const pts=m.k==='shp'?[m.p0,m.p1]:m.k==='msr'?m.pts:null;if(pts&&pts.length){const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);return{cx:(x0+x1)/2,cy:(y0+y1)/2,w:Math.max(8,x1-x0),h:Math.max(8,y1-y0),a:0};}
    return{cx:m.cx||0,cy:m.cy||0,w:m.w||18,h:m.h||18,a:m.a||0};};
  const textOfMark=m=>m.k==='rst'?[m.t,m.sub,m.text].filter(Boolean).join('／'):m.k==='msr'?((window.pdfMsr&&pdfMsr.label)?pdfMsr.label(m):'')+(m.text?'／'+m.text:''):String(m.text||'');
  const dOf=s=>{const m=String(s||'').match(/D?:?(\d{4})(\d\d)?(\d\d)?(\d\d)?(\d\d)?/);return m?`${m[1]}/${m[2]||'01'}/${m[3]||'01'}${m[4]?' '+m[4]+':'+(m[5]||'00'):''}`:'';};
  function origOf(it){if(it.src.type!=='pdf')return[];const doc=it.src.page.doc,out=[];if(it.fit)return out;let an;try{an=doc.res(it.src.page.dict.get('Annots'));}catch(e){return out;}if(!Array.isArray(an))return out;
    const ref2i=new Map();an.forEach((r,i)=>{if(r&&r.n!=null)ref2i.set(r.n,i);});
    an.forEach((r,i)=>{const d=doc.res(r);if(!(d instanceof Map))return;const st=doc.res(d.get('Subtype'));const s=st&&st.s;if(!s||s==='Popup'||s==='Link'||s==='Widget')return;
      const rc=doc.res(d.get('Rect'));const R=Array.isArray(rc)?rc.map(v=>+doc.res(v)||0):[0,0,18,18];const irt=d.get('IRT');
      out.push({orig:true,i,kind:ON[s]||s,author:txtOf(doc.res(d.get('T'))),text:txtOf(doc.res(d.get('Contents'))),date:dOf(txtOf(doc.res(d.get('M')))),irt:irt&&irt.n!=null&&ref2i.has(irt.n)?ref2i.get(irt.n):null,
        box:{cx:(R[0]+R[2])/2,cy:(R[1]+R[3])/2,w:Math.max(8,Math.abs(R[2]-R[0])),h:Math.max(8,Math.abs(R[3]-R[1])),a:0}});});return out;}
  const STN={Accepted:'已接受',Rejected:'已拒絕',Cancelled:'已取消',Completed:'已完成',None:'無'};
  const dts=t=>t?new Date(t).toLocaleDateString('zh-TW'):'';
  function list(){const out=[];A.items.forEach((it,pi)=>{(it.marks||[]).forEach((m,mi)=>{if(!KN[m.k==='hl'?(m.type||'hl'):m.k])return;const b=boxOf(m);out.push({page:pi+1,id:it.id,mi,orig:false,kind:KN[m.k==='hl'?(m.type||'hl'):m.k],author:m.author||who(),text:textOfMark(m),date:m.ts?new Date(m.ts).toLocaleDateString('zh-TW'):'',box:b,status:m.st&&m.st.s!=='None'?STN[m.st.s]:''});
        (m.reps||[]).forEach((r,ri)=>out.push({page:pi+1,id:it.id,mi,rk:'rep',ri,orig:false,irt:-1,kind:'回覆',author:r.a||'',text:r.t||'',date:dts(r.ts),box:b}));});
      const org=origOf(it).map(o=>({...o,page:pi+1,id:it.id}));(it.orep||[]).forEach((r,ri)=>{const par=org.find(o=>o.i===r.i&&o.irt==null)||org.find(o=>o.i===r.i);if(!par)return;if(r.s){par.status=STN[r.s]||'';return;}
        let at=org.indexOf(par)+1;while(at<org.length&&org[at].irt===r.i)at++;org.splice(at,0,{page:pi+1,id:it.id,rk:'orep',ri,orig:false,irt:r.i,kind:'回覆',author:r.a||'',text:r.t||'',date:dts(r.ts),box:par.box});});
      org.forEach(o=>out.push(o));});return out;}
  /* 自己加的留言記下時間（第一次出現在清單時） */
  const _cm=commit;commit=function(){A.items.forEach(it=>{if((it.marks||[]).some(m=>KN[m.k==='hl'?(m.type||'hl'):m.k]&&!m.ts)){it.marks=it.marks.map(m=>KN[m.k==='hl'?(m.type||'hl'):m.k]&&!m.ts?{...m,ts:Date.now(),author:m.author||who()||undefined}:m);}});const r=_cm.apply(this,arguments);if(P)draw();return r;};
  function flash(b){const pg=$('#edPage');if(!pg||!E.on)return;pg.querySelectorAll('.cmFlash').forEach(x=>x.remove());const s=E.scale||1,M=E.cssBase||[s,0,0,-s,0,0],X=M[0]*b.cx+M[2]*b.cy+M[4],Y=M[1]*b.cx+M[3]*b.cy+M[5],d=document.createElement('div');d.className='cmFlash';
    d.style.cssText=`position:absolute;left:${X-b.w*s/2-4}px;top:${Y-b.h*s/2-4}px;width:${b.w*s+8}px;height:${b.h*s+8}px;border:2px solid #ff7a00;background:rgba(255,160,0,.2);border-radius:4px;pointer-events:none;z-index:9;transition:opacity 1.2s`;pg.append(d);
    const sc=$('#edScroll');if(sc){const r=d.getBoundingClientRect(),R=sc.getBoundingClientRect();if(r.top<R.top+40||r.bottom>R.bottom-40)sc.scrollTop+=r.top-R.top-R.height/3;}setTimeout(()=>{d.style.opacity='0';},1600);setTimeout(()=>d.remove(),3000);}
  async function go(c){const i=A.items.findIndex(x=>x.id===c.id);if(i<0)return;if(!E.on||E.i!==i){if(E.on){E.i=i;await drawEditor(true);}else{openEditor(i);await new Promise(r=>setTimeout(r,60));for(let t=0;t<60&&(!E.res||E.i!==i);t++)await new Promise(r=>setTimeout(r,50));}}
    if(!c.orig){E.sel=c.mi;try{renderMarksDom();}catch(e){}}await new Promise(r=>setTimeout(r,30));flash(c.box);}
  function edit(c,text){const it0=A.items.find(x=>x.id===c.id);if(it0&&c.rk==='rep'){it0.marks=it0.marks.map((x,j)=>j===c.mi?{...x,reps:x.reps.map((r,k)=>k===c.ri?{...r,t:String(text)}:r)}:x);commit();return;}
    if(it0&&c.rk==='orep'){it0.orep=it0.orep.map((r,k)=>k===c.ri?{...r,t:String(text)}:r);commit();return;}const it=it0;if(!it||c.orig)throw new Error('原本檔案裡的留言只能看，不能改');const m=it.marks[c.mi];if(!m)throw new Error('找不到這則留言');it.marks=it.marks.map((x,j)=>j===c.mi?{...x,text:String(text)}:x);commit();}
  function remove(c){const it0=A.items.find(x=>x.id===c.id);if(it0&&c.rk==='rep'){it0.marks=it0.marks.map((x,j)=>j===c.mi?{...x,reps:x.reps.filter((r,k)=>k!==c.ri)}:x);commit();return;}
    if(it0&&c.rk==='orep'){it0.orep=it0.orep.filter((r,k)=>k!==c.ri);commit();return;}const it=it0;if(!it||c.orig)throw new Error('原本檔案裡的留言只能看（要拿掉原本的留言，匯出時勾「移除隱藏資訊」＋「連留言也拿掉」）');it.marks=it.marks.filter((x,j)=>j!==c.mi);commit();}
  const csvQ=s=>'"'+String(s==null?'':s).replace(/"/g,'""')+'"';
  function csv(rows){return'\ufeff'+[['頁','種類','作者','時間','內容','來源'].map(csvQ).join(',')].concat(rows.map(c=>[c.page,c.kind,c.author,c.date,c.text,c.orig?'原本檔案':'自己加的'].map(csvQ).join(','))).join('\r\n');}
  async function summaryPdf(rows){const W=595.28,H=841.89,m=48,pages=[];let pg=null,y=0;const wOf=(t,s,o)=>{try{return layoutText(t,[],s,o||{}).width;}catch(e){return t.length*s*.6;}};
    const newPage=()=>{pg=[];pages.push(pg);y=m;};const put=(t,size,o)=>{if(!pg||y+size*1.5>H-m)newPage();pg.push({k:'text',x:m+(o.ind||0),y:H-(y+size),size,color:o.color||'#222222',text:t,font:'sans',bold:!!o.bold,a:0});y+=size*1.5;};
    const wrap=(t,size,maxW)=>{const out=[];let line='';for(const ch of String(t)){if(ch==='\n'){out.push(line);line='';continue;}if(wOf(line+ch,size)>maxW&&line){out.push(line);line=ch;}else line+=ch;}out.push(line);return out;};
    newPage();put('留言摘要',22,{bold:true});put(`${(A.files&&A.files[0]&&A.files[0].name)||''}　共 ${rows.length} 則　${new Date().toLocaleString('zh-TW')}`,10,{color:'#666666'});y+=8;
    let last=0;for(const c of rows){if(c.page!==last){y+=6;put('第 '+c.page+' 頁',14,{bold:true,color:'#0b57d0'});last=c.page;}
      put(`${c.irt!=null?'↳ 回覆　':''}${c.kind}${c.author?'　'+c.author:''}${c.date?'　'+c.date:''}`,10,{color:'#666666',ind:c.irt!=null?14:0});
      for(const ln of wrap(c.text||'（沒有文字）',11,W-m*2-(c.irt!=null?28:14)))put(ln,11,{ind:c.irt!=null?28:14});y+=4;}
    const items=pages.map(mk=>{const it=blankItem(W,H);it.marks=mk;return it;});return await buildPDF(items,{...A,cmp:null,wm:{...A.wm,text:'',img:''},pn:{...A.pn,on:false,hf:A.pn&&A.pn.hf?{...A.pn.hf,on:false}:undefined},atts:[],bm:false,keepOl:false,noForm:true});}
  async function exportSummary(o){o=o||{};const rows=filtered(o);if(!rows.length)throw new Error('沒有留言可以匯出');const nm=((A.files&&A.files[0]&&A.files[0].name)||'文件').replace(/\.pdf$/i,'')+'-留言摘要';
    if(o.format==='pdf'){const b=await summaryPdf(rows);if(!o.noDownload)download(b,nm+'.pdf');return{count:rows.length,format:'pdf',size:b.size,blob:o.noDownload?b:undefined};}
    const t=csv(rows),b=new Blob([t],{type:'text/csv'});if(!o.noDownload)download(b,nm+'.csv');return{count:rows.length,format:'csv',text:o.noDownload?t:undefined};}
  function filtered(f){f=f||{};let r=list();if(f.kind)r=r.filter(c=>c.kind===f.kind);if(f.author)r=r.filter(c=>(c.author||'')===f.author);if(f.q){const q=String(f.q).toLowerCase();r=r.filter(c=>(c.text+' '+c.author).toLowerCase().includes(q));}if(f.source==='mine')r=r.filter(c=>!c.orig);if(f.source==='orig')r=r.filter(c=>c.orig);return r;}
  let P=null,F={};
  function draw(){if(!P)return;const all=list(),rows=filtered(F),box=P.querySelector('.cmL');box.textContent='';const ks=P.querySelector('.cmK'),as=P.querySelector('.cmA');
    const fill=(s,vals,lab)=>{const v=s.value;s.textContent='';s.append(new Option(lab,''));[...new Set(vals.filter(Boolean))].forEach(x=>s.append(new Option(x,x)));s.value=v;};fill(ks,all.map(c=>c.kind),'所有種類');fill(as,all.map(c=>c.author),'所有作者');
    P.querySelector('.cmN').textContent=`${rows.length} 則`+(rows.length!==all.length?`（共 ${all.length}）`:'');let last=0;
    if(!rows.length){const e=document.createElement('div');e.style.cssText='color:var(--mut,#999);padding:16px 4px;font-size:12px';e.textContent=all.length?'沒有符合的留言':'這份文件還沒有留言。在編輯畫面用螢光筆、便利貼、圖形、審閱章加留言。';box.append(e);}
    rows.forEach(c=>{if(c.page!==last){const h=document.createElement('div');h.textContent='第 '+c.page+' 頁';h.style.cssText='font-weight:600;font-size:12px;margin:8px 0 2px;color:var(--mut,#aaa)';box.append(h);last=c.page;}
      const d=document.createElement('div');d.className='cmI';d.style.cssText=`padding:6px 8px;margin:2px 0 2px ${c.irt!=null?16:0}px;border-radius:8px;background:var(--panel2,#2a2a2e);cursor:pointer;position:relative;font-size:12px`;
      const t=document.createElement('div');t.style.cssText='color:var(--mut,#999);font-size:11px;display:flex;gap:6px';t.textContent=`${c.irt!=null?'↳ ':''}${c.kind}${c.author?'・'+c.author:''}${c.date?'・'+c.date:''}${c.orig?'・原本的':''}`;if(c.status){const sb=document.createElement('b');sb.textContent=c.status;sb.style.cssText='color:'+(c.status==='已拒絕'||c.status==='已取消'?'#ff8a80':'#7ee2a8');t.append(sb);}
      const x=document.createElement('div');x.style.cssText='white-space:pre-wrap;word-break:break-word;margin-top:2px';x.textContent=c.text||'（沒有文字）';d.append(t,x);
      if(!c.orig){const del=document.createElement('button');del.textContent='✕';del.title='刪掉這則';del.style.cssText='position:absolute;right:4px;top:4px;font-size:10px;padding:0 5px';del.onclick=e=>{e.stopPropagation();remove(c);};d.append(del);d.title='點一下跳過去，點兩下改留言';
        d.ondblclick=async()=>{const v=await rabyAsk(c.rk?'改回覆':'改留言',c.rk?c.text:c.k==='rst'?'':(A.items.find(q=>q.id===c.id).marks[c.mi].text||''));if(v!=null){try{edit(c,v);}catch(e){toast(e.message);}}};}else d.title='原本檔案裡的留言（只能看）';
      if(c.irt==null&&window.pdfReply){const bar=document.createElement('div');bar.style.cssText='display:flex;gap:4px;margin-top:4px';const rb=document.createElement('button');rb.textContent='↩ 回覆';rb.style.cssText='font-size:11px;padding:1px 8px';
        rb.onclick=async e=>{e.stopPropagation();const v=await rabyAsk('回覆這則留言','');if(v){try{pdfReply.reply(c,v);}catch(er){toast(er.message);}}};const sb=document.createElement('button');sb.textContent='狀態…';sb.style.cssText='font-size:11px;padding:1px 8px';
        sb.onclick=async e=>{e.stopPropagation();const v=await rabyChoose('設定審閱狀態',[['Accepted','已接受'],['Rejected','已拒絕'],['Completed','已完成'],['Cancelled','已取消'],['None','清掉狀態']]);if(v){try{pdfReply.status(c,v);}catch(er){toast(er.message);}}};bar.append(rb,sb);d.append(bar);}
      d.onclick=()=>go(c);box.append(d);});}
  function ui(){if(P){P.remove();P=null;return;}P=document.createElement('div');P.className='cmPan';P.style.cssText='position:fixed;right:16px;top:96px;bottom:16px;width:320px;z-index:60;background:var(--panel,#222);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:14px;box-shadow:0 10px 40px rgba(0,0,0,.45);display:flex;flex-direction:column;padding:10px;font-size:12px';
    P.innerHTML='<div style="display:flex;align-items:center;gap:6px"><b style="font-size:14px;flex:1">留言清單</b><span class="cmN" style="color:var(--mut,#999)"></span><button class="cmX">✕</button></div><input class="cmQ" placeholder="找留言文字、作者" style="margin:6px 0"><div style="display:flex;gap:4px"><select class="cmK" style="flex:1;min-width:0"></select><select class="cmA" style="flex:1;min-width:0"></select><select class="cmS" style="flex:1;min-width:0"><option value="">全部</option><option value="mine">自己加的</option><option value="orig">原本的</option></select></div><div class="cmL" style="flex:1;overflow:auto;margin:6px 0"></div><div style="display:flex;gap:6px"><button class="cmCsv" style="flex:1">匯出 Excel（CSV）</button><button class="cmPdf" style="flex:1">匯出摘要 PDF</button></div>';
    document.body.append(P);const q=s=>P.querySelector(s);q('.cmX').onclick=ui;q('.cmQ').oninput=()=>{F.q=q('.cmQ').value;draw();};q('.cmK').onchange=()=>{F.kind=q('.cmK').value;draw();};q('.cmA').onchange=()=>{F.author=q('.cmA').value;draw();};q('.cmS').onchange=()=>{F.source=q('.cmS').value;draw();};
    const ex=f=>async()=>{try{const r=await exportSummary({...F,format:f});toast(`已匯出 ${r.count} 則留言`);}catch(e){toast(e.message);}};q('.cmCsv').onclick=ex('csv');q('.cmPdf').onclick=ex('pdf');draw();}
  const _rs=restore;restore=function(){const r=_rs.apply(this,arguments);if(P)draw();return r;};
  window.pdfComments={list,filtered,go,edit,remove,exportSummary,ui};
  const host=$('#bar2');if(host){const b=document.createElement('button');b.id='bComments';b.textContent='留言清單';b.title='列出整份文件的留言（自己加的和原本檔案裡的），點一下跳過去，可以匯出摘要';b.onclick=ui;const f=$('#bFind');if(f&&f.parentNode===host)f.after(b);else host.prepend(b);}
  reg('comments.list','列出整份文件的留言（自己加的和原本檔案裡的）','kind（中文種類名）, author, q（找文字）, source（mine／orig）',a=>({nocommit:true,result:filtered(a).map(c=>({page:c.page,kind:c.kind,author:c.author,date:c.date,text:c.text,source:c.orig?'orig':'mine',reply:c.irt!=null}))}));
  reg('comments.go','跳到第幾則留言（從 1 算，照清單順序）','index, 篩選同 comments.list',async a=>{const r=filtered(a),c=r[(+a.index||1)-1];if(!c)throw new Error('沒有這則留言');await go(c);return{nocommit:true,result:{page:c.page,kind:c.kind}};});
  reg('comments.export','匯出留言摘要','format（csv／pdf）, kind, author, q, source, noDownload',async a=>({nocommit:true,result:await exportSummary(a)}));
})();
/* v274 掃描整理（給用送紙器只能單面掃的人）：
   1. 正反面交錯：前半是正面（1→N）、後半是反面（通常倒著 N→1）→ 排成 正1 反1 正2 反2…；兩個檔案（一個正面、一個反面）也可以。
   2. 找出空白頁：每頁畫成小圖（長邊約 600），去掉四邊 3%（掃描器的黑邊），亮度 <200 的點佔比低於門檻（預設 0.15%）而且沒有自己加的東西＝空白。先列出來、勾選，再刪。 */
(function(){
  function interleave(o){o=o||{};const n=A.items.length;if(n<2)throw new Error('至少要 2 頁');const rev=o.reverse!==false;let F,B;
    const fis=[...new Set(A.items.map(it=>it.fi))];
    if((o.mode==='files'||(o.mode==null&&fis.length===2))&&fis.length===2){F=A.items.filter(it=>it.fi===fis[0]);B=A.items.filter(it=>it.fi===fis[1]);}
    else{const h=Math.ceil(n/2);F=A.items.slice(0,h);B=A.items.slice(h);}
    if(Math.abs(F.length-B.length)>1)throw new Error(`正面 ${F.length} 頁、反面 ${B.length} 頁，數量差太多，沒辦法交錯`);if(rev)B=B.slice().reverse();
    const out=[];for(let i=0;i<Math.max(F.length,B.length);i++){if(F[i])out.push(F[i]);if(B[i])out.push(B[i]);}A.items=out;A.sel.clear();return{pages:out.length,fronts:F.length,backs:B.length,reversed:rev};}
  async function pageCanvas(it){if(it.src.type==='pdf'){const v=viewSize(it),k=Math.min(2,600/Math.max(v.w,v.h));return(await renderItem(it,k,true)).canvas;}
    if(it.src.jpeg){const bm=await createImageBitmap(new Blob([it.src.jpeg],{type:'image/jpeg'}));const k=Math.min(1,600/Math.max(bm.width,bm.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(bm.width*k));c.height=Math.max(1,Math.round(bm.height*k));c.getContext('2d').drawImage(bm,0,0,c.width,c.height);bm.close&&bm.close();return c;}
    return null;}
  function ink(c){const W=c.width,H=c.height,d=c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,W,H).data,mx=Math.round(W*.03),my=Math.round(H*.03);let n=0,k=0;
    for(let y=my;y<H-my;y++)for(let x=mx;x<W-mx;x++){const i=(y*W+x)*4,a=d[i+3]/255,l=(d[i]*.299+d[i+1]*.587+d[i+2]*.114)*a+255*(1-a);n++;if(l<200)k++;}return n?k/n:0;}
  async function findBlank(o){o=o||{};const idx=pagesOf(o.pages),tol=(o.tolerance!=null?+o.tolerance:0.15)/100,res=[];
    for(const i of idx){const it=A.items[i];o.onProgress&&o.onProgress(i,idx.length);if((it.marks||[]).length){res.push({page:i+1,ink:null,blank:false});continue;}
      let r=null;if(it.src.blank)r=0;else{try{const c=await pageCanvas(it);if(c)r=ink(c);}catch(e){}}res.push({page:i+1,ink:r==null?null:+(r*100).toFixed(3),blank:r!=null&&r<tol});}
    return res;}
  async function removeBlank(o){o=o||{};const r=await findBlank(o),bl=r.filter(x=>x.blank).map(x=>x.page-1);if(!bl.length)return{removed:0,pages:[]};
    if(o.dry||o.select){A.sel=new Set(bl.map(i=>A.items[i].id));return{removed:0,pages:bl.map(i=>i+1),selected:!!o.select};}
    if(bl.length>=A.items.length)throw new Error('全部都是空白頁，沒有刪');const s=new Set(bl);A.items=A.items.filter((_,i)=>!s.has(i));A.sel.clear();return{removed:bl.length,pages:bl.map(i=>i+1)};}
  window.pdfScanTidy={interleave,findBlank,removeBlank};
  reg('pages.interleave','正反面交錯：前半正面、後半反面（或兩個檔案）排成 正1 反1 正2 反2…','mode（half 前後半／files 兩個檔案，不給＝剛好兩個檔案就用檔案）, reverse（反面是倒著掃的，預設 true）',a=>interleave(a));
  reg('pages.findBlank','找出空白頁（不刪）','pages, tolerance（墨水佔比門檻 %，預設 0.15）',async a=>{const r=await findBlank(a);return{nocommit:true,result:r};});
  reg('pages.removeBlank','刪除空白頁','pages, tolerance（%，預設 0.15）, dry（只列出）, select（只勾選）',async a=>{const r=await removeBlank(a);refresh();return r;});
  async function ui(){if(!A.items.length)return toast('先加入 PDF 或掃描的圖片');const fis=[...new Set(A.items.map(it=>it.fi))];
    const v=await rabyChoose('掃描整理',[['half','正反面交錯（同一個檔案）','前半是正面、後半是反面 → 排成 正1 反1 正2 反2'],...(fis.length===2?[['files','正反面交錯（兩個檔案）','第一個檔案是正面、第二個是反面']]:[]),['blank','找出空白頁並刪除','先列出來讓你確認']],{check:['反面是倒著掃的（最後一頁先出來）',true],hint:'用只能單面掃的送紙器時：先掃一疊正面，翻過來再掃一次反面。'});if(!v)return;
    try{if(v.value==='blank'){toast('正在找空白頁…');const r=await findBlank({});const bl=r.filter(x=>x.blank);if(!bl.length)return toast('沒有找到空白頁');
        A.sel=new Set(bl.map(x=>A.items[x.page-1].id));refresh();const ok=await rabyConfirm(`找到 ${bl.length} 頁空白：第 ${bl.map(x=>x.page).join('、')} 頁（已勾選）。要刪掉嗎？`,{ok:'刪除'});
        if(ok){const s=new Set(bl.map(x=>x.page-1));A.items=A.items.filter((_,i)=>!s.has(i));A.sel.clear();commit();refresh();toast(`已刪除 ${bl.length} 頁空白頁（Ctrl+Z 可以復原）`);}return;}
      const r=interleave({mode:v.value,reverse:v.checked});commit();refresh();toast(`已排好：正面 ${r.fronts} 頁、反面 ${r.backs} 頁，共 ${r.pages} 頁`);}catch(e){toast(e.message);}}
  const ref=document.getElementById('bScan');if(ref){const b=document.createElement('button');b.id='bTidy';b.textContent='掃描整理';b.title='正反面交錯排序、找出並刪除空白頁';b.onclick=ui;ref.before(b);}
})();
/* v279 PDF 圖層（選用內容，像閱讀器的「圖層」面板）：讀 Catalog 的 OCProperties（OCGs、D 的 ON／OFF、Order 的順序），
   面板 `.ocPan`（上方第二列「圖層」`#bLayers`）每個檔案列出圖層、打勾＝看得到。使用者的選擇存在 doc._ocUser（Map 物件編號→true/false，這次編輯期間有效），
   ocOffOf() 照它重算（畫面、縮圖、改字畫面、轉圖片／Word 都照現在的顯示）。
   匯出：以前輸出的 Catalog 沒有 OCProperties，結果原本藏起來的圖層全部會出現；現在 makeCopier 包一層記住每個檔案的複製器，
   Catalog 加回 /OCProperties（OCGs 換成新的物件編號、D 的 OFF＝現在藏起來的、Order 照原本順序），所以別的閱讀器打開也是同樣的顯示，而且圖層還在可以再打開。 */
(function(){
  const CP=new WeakMap();const _mc=makeCopier;makeCopier=function(W,doc){const c=_mc.apply(this,arguments);let L=CP.get(W);if(!L){L=[];CP.set(W,L);}L.push([doc,c]);return c;};
  function ocgsOf(doc){if(doc._ocList)return doc._ocList;const out=[];try{const root=doc.res(doc.trailer.get('Root')),ocp=root instanceof Map?doc.res(root.get('OCProperties')):null;if(ocp instanceof Map){const arr=doc.res(ocp.get('OCGs')),d=doc.res(ocp.get('D')),off=new Set(),order=[];
      if(d instanceof Map){const o=doc.res(d.get('OFF'));if(Array.isArray(o))o.forEach(r=>r instanceof Ref&&off.add(r.n));if(nameIs(d.get('BaseState'),'OFF')){const on=doc.res(d.get('ON'));const onS=new Set();if(Array.isArray(on))on.forEach(r=>r instanceof Ref&&onS.add(r.n));(Array.isArray(arr)?arr:[]).forEach(r=>{if(r instanceof Ref&&!onS.has(r.n))off.add(r.n);});}
        const walk=a=>{if(!Array.isArray(a))return;a.forEach(x=>{if(x instanceof Ref){const v=doc.res(x);if(Array.isArray(v))walk(v);else order.push(x.n);}else if(Array.isArray(x))walk(x);});};walk(doc.res(d.get('Order')));}
      const seen=new Set(),add=r=>{if(!(r instanceof Ref)||seen.has(r.n))return;const g=doc.res(r);if(!(g instanceof Map))return;seen.add(r.n);const nm=txtOf(doc.res(g.get('Name')))||'圖層 '+(out.length+1);out.push({n:r.n,ref:r,name:String(nm),def:!off.has(r.n)});};
      order.forEach(n=>add(new Ref(n,0)));(Array.isArray(arr)?arr:[]).forEach(add);}}catch(e){}
    return doc._ocList=out;}
  const isOn=(doc,g)=>doc._ocUser&&doc._ocUser.has(g.n)?doc._ocUser.get(g.n):g.def;
  const _oo=ocOffOf;ocOffOf=function(doc){if(!doc._ocUser||!doc._ocUser.size)return _oo.apply(this,arguments);if(doc._oc)return doc._oc;const s=new Set();ocgsOf(doc).forEach(g=>{if(!isOn(doc,g))s.add(g.n);});return doc._oc=s;};
  function docs(){const m=new Map();A.items.forEach(it=>{if(it.src&&it.src.type==='pdf'){const d=it.src.page.doc;if(!m.has(d))m.set(d,it.src.name);}});return[...m].map(([doc,name])=>({doc,name,layers:ocgsOf(doc)})).filter(x=>x.layers.length);}
  function clearPages(doc){doc._oc=null;(doc.pages||[]).forEach(pg=>{});}
  function list(){return docs().map((d,fi)=>({file:d.name,layers:d.layers.map((g,i)=>({index:i+1,name:g.name,visible:isOn(d.doc,g),default:g.def}))}));}
  function set(a){const D=docs();if(!D.length)throw new Error('這份 PDF 沒有圖層');const d=a.file!=null?(D.find(x=>x.name===a.file)||D[(+a.file||1)-1]):D[0];if(!d)throw new Error('找不到檔案');
    if(a.reset){d.doc._ocUser=new Map();clearPages(d.doc);return list();}
    const tg=a.layer!=null?(d.layers.find(g=>g.name===a.layer)||d.layers[(+a.layer)-1]):null;if(a.layer!=null&&!tg)throw new Error('找不到圖層：'+a.layer);
    if(!d.doc._ocUser)d.doc._ocUser=new Map();const L=tg?[tg]:d.layers;const v=a.all!=null?!!a.all:a.visible!=null?!!a.visible:null;
    if(a.only){d.layers.forEach(g=>d.doc._ocUser.set(g.n,g===tg));}else L.forEach(g=>d.doc._ocUser.set(g.n,v==null?!isOn(d.doc,g):v));clearPages(d.doc);return list();}
  /* 匯出：Catalog 加回 OCProperties */
  const _ac=window.pdfAttachCat;window.pdfAttachCat=async function(W,items,opt,hasOl){const a=_ac?await _ac.apply(this,arguments):'';const L=CP.get(W)||[];const ocgs=[],off=[];
    for(const[doc,cp]of L){const G=ocgsOf(doc);if(!G.length)continue;for(const g of G){const r=cp.mapRef(g.ref);if(r==='null')continue;ocgs.push(r);if(!isOn(doc,g))off.push(r);}await cp.flush();}
    if(!ocgs.length)return a;return a+` /OCProperties << /OCGs [${ocgs.join(' ')}] /D << /Order [${ocgs.join(' ')}] /ON [${ocgs.filter(r=>!off.includes(r)).join(' ')}] /OFF [${off.join(' ')}] >> >>`;};
  reg('layers.list','列出 PDF 裡的圖層（選用內容）和現在看不看得到','',()=>({nocommit:true,result:list()}));
  reg('layers.set','打開／關掉 PDF 的圖層（畫面和匯出都照這個）','file（檔名或第幾個檔案，從 1）, layer（名稱或第幾個，從 1；不給＝全部）, visible（true／false，不給＝切換）, only（true＝只看這一層）, reset（回到檔案原本的設定）',a=>{const r=set(a||{});refresh();if(window.__ocUI)__ocUI();return{nocommit:true,result:r};});
  function ui(){let pan=document.querySelector('.ocPan');if(pan){pan.remove();window.__ocUI=null;return;}const D=docs();if(!D.length)return toast('這份 PDF 沒有圖層（只有 Illustrator、AutoCAD 等軟體存的 PDF 常會有圖層）');
    pan=document.createElement('div');pan.className='ocPan';pan.style.cssText='position:fixed;right:20px;top:110px;z-index:60;width:300px;max-height:70vh;overflow:auto;background:var(--panel,#1d1f24);border:1px solid var(--line,#333);border-radius:12px;padding:12px;box-shadow:0 10px 30px #0008;font-size:13px';
    const draw=()=>{pan.textContent='';const hd=document.createElement('div');hd.style.cssText='display:flex;justify-content:space-between;align-items:center;margin-bottom:6px';const t=document.createElement('b');t.textContent='圖層';const x=document.createElement('button');x.textContent='✕';x.onclick=()=>{pan.remove();window.__ocUI=null;};hd.append(t,x);pan.append(hd);
      docs().forEach((d,fi)=>{const h=document.createElement('div');h.style.cssText='opacity:.75;margin:8px 0 4px';h.textContent=d.name;pan.append(h);
        d.layers.forEach((g,i)=>{const r=document.createElement('label');r.style.cssText='display:flex;gap:8px;align-items:center;padding:3px 0;cursor:pointer';const c=document.createElement('input');c.type='checkbox';c.checked=isOn(d.doc,g);c.className='ocCb';c.onchange=()=>{set({file:fi+1,layer:i+1,visible:c.checked});refresh();};
          const s=document.createElement('span');s.textContent=g.name+(g.def?'':'（原本藏起來）');s.title='Alt 點＝只看這一層';r.addEventListener('click',e=>{if(e.altKey){e.preventDefault();set({file:fi+1,layer:i+1,only:true});refresh();draw();}});r.append(c,s);pan.append(r);});
        const rs=document.createElement('button');rs.textContent='回到原本的設定';rs.style.marginTop='4px';rs.onclick=()=>{set({file:fi+1,reset:true});refresh();draw();};pan.append(rs);});
      const tip=document.createElement('div');tip.style.cssText='font-size:11px;opacity:.65;margin-top:8px;line-height:1.5';tip.textContent='打勾＝看得到。匯出的 PDF 會記住現在的顯示，圖層還在，別人用閱讀器也能再打開（不是刪掉）。';pan.append(tip);};
    window.__ocUI=draw;draw();document.body.append(pan);}
  const host=$('#bar2');if(host){const b=document.createElement('button');b.id='bLayers';b.textContent='圖層';b.title='PDF 裡的圖層（Illustrator、CAD 存的 PDF 常有）：打開或關掉';b.onclick=ui;const c=$('#bComments');if(c&&c.parentNode)c.after(b);else host.append(b);}
  window.pdfLayers={list,set,ocgsOf};
})();
/* v285 數位簽章（憑證簽署＋驗證）：自己做的數位身分（RSA 2048，自簽憑證），匯出時把 PKCS#7 簽章寫進 PDF；打開別人簽過的 PDF 可以檢查「是誰簽的、簽完有沒有被改」 */
(()=>{
  const te=new TextEncoder(),u8=a=>a instanceof Uint8Array?a:new Uint8Array(a);
  const L=n=>{if(n<128)return[n];const b=[];while(n){b.unshift(n&255);n=Math.floor(n/256);}return[0x80|b.length,...b];};
  const tlv=(t,c)=>{c=u8(c);return cat(new Uint8Array([t,...L(c.length)]),c);};
  const SEQ=(...x)=>tlv(0x30,cat(...x.map(u8))),SET=(...x)=>tlv(0x31,cat(...x.map(u8))),CTX=(n,...x)=>tlv(0xA0+n,cat(...x.map(u8)));
  const INT=v=>{let b=typeof v==='number'?(()=>{const a=[];do{a.unshift(v&255);v=Math.floor(v/256);}while(v);return new Uint8Array(a);})():u8(v);let i=0;while(i<b.length-1&&b[i]===0)i++;b=b.subarray(i);if(b[0]&0x80)b=cat(new Uint8Array([0]),b);return tlv(2,b);};
  const OID=s=>{const p=s.split('.').map(Number),o=[40*p[0]+p[1]];for(const v of p.slice(2)){const t=[];let x=v;do{t.unshift(x&127);x=Math.floor(x/128);}while(x);for(let i=0;i<t.length-1;i++)t[i]|=128;o.push(...t);}return tlv(6,o);};
  const NUL=new Uint8Array([5,0]),UTF=s=>tlv(12,te.encode(s)),IA5=s=>tlv(22,enc(s)),OCT=b=>tlv(4,b),BIT=b=>tlv(3,cat(new Uint8Array([0]),u8(b)));
  const tstr=d=>{const z=n=>String(n).padStart(2,'0');const y=d.getUTCFullYear();return(y<2050?String(y).slice(2):String(y))+z(d.getUTCMonth()+1)+z(d.getUTCDate())+z(d.getUTCHours())+z(d.getUTCMinutes())+z(d.getUTCSeconds())+'Z';};
  const TIME=d=>d.getUTCFullYear()<2050?tlv(0x17,enc(tstr(d))):tlv(0x18,enc(tstr(d)));
  const O={sha1:'1.3.14.3.2.26',sha256:'2.16.840.1.101.3.4.2.1',sha384:'2.16.840.1.101.3.4.2.2',sha512:'2.16.840.1.101.3.4.2.3',rsa:'1.2.840.113549.1.1.1',sha256rsa:'1.2.840.113549.1.1.11',data:'1.2.840.113549.1.7.1',signed:'1.2.840.113549.1.7.2',ctype:'1.2.840.113549.1.9.3',md:'1.2.840.113549.1.9.4',stime:'1.2.840.113549.1.9.5',cn:'2.5.4.3',org:'2.5.4.10',email:'1.2.840.113549.1.9.1',ku:'2.5.29.15',eku:'2.5.29.37',docsign:'1.3.6.1.4.1.311.10.3.12',ec:'1.2.840.10045.2.1',p256:'1.2.840.10045.3.1.7',p384:'1.3.132.0.34',p521:'1.3.132.0.35'};
  const HASH={[O.sha1]:'SHA-1',[O.sha256]:'SHA-256',[O.sha384]:'SHA-384',[O.sha512]:'SHA-512'};
  const b64=a=>{let s='';const b=u8(a);for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode.apply(null,b.subarray(i,i+8192));return btoa(s);},ub64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const hex=a=>Array.from(u8(a),x=>x.toString(16).padStart(2,'0')).join('');
  /* ---- 讀 DER ---- */
  const rd=(b,p)=>{const t=b[p];let l=b[p+1],q=p+2;if(l&0x80){const n=l&127;l=0;for(let i=0;i<n;i++)l=l*256+b[q++];}return{t,hs:p,cs:q,e:q+l};};
  const kids=(b,n)=>{const o=[];let p=n.cs;while(p<n.e){const k=rd(b,p);o.push(k);p=k.e;}return o;};
  const oidStr=(b,n)=>{const v=b.subarray(n.cs,n.e),o=[Math.floor(v[0]/40),v[0]%40];let x=0;for(let i=1;i<v.length;i++){x=x*128+(v[i]&127);if(!(v[i]&128)){o.push(x);x=0;}}return o.join('.');};
  const nameCN=(b,n,want)=>{let r='';for(const rdn of kids(b,n))for(const av of kids(b,rdn)){const k=kids(b,av);if(k.length>1&&oidStr(b,k[0])===want)r=new TextDecoder().decode(b.subarray(k[1].cs,k[1].e));}return r;};
  /* ---- 數位身分（存在這台電腦的瀏覽器） ---- */
  const KEY='raby-pdf-ids';const ids=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'[]');}catch(e){return[];}},saveIds=a=>localStorage.setItem(KEY,JSON.stringify(a));
  const nameDER=o=>SEQ(SET(SEQ(OID(O.cn),UTF(o.name))),...(o.org?[SET(SEQ(OID(O.org),UTF(o.org)))]:[]),...(o.email?[SET(SEQ(OID(O.email),IA5(o.email)))]:[]));
  async function createId(o){o=o||{};const name=String(o.name||'').trim();if(!name)throw new Error('要有名字');
    const kp=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
    const spki=new Uint8Array(await crypto.subtle.exportKey('spki',kp.publicKey)),pk8=new Uint8Array(await crypto.subtle.exportKey('pkcs8',kp.privateKey));
    const serial=rnd(12);serial[0]&=0x7f;serial[0]|=1;const nm=nameDER({name,org:o.org,email:o.email}),now=new Date(Date.now()-6e4),to=new Date(now.getTime()+10*365.25*864e5);const alg=SEQ(OID(O.sha256rsa),NUL);
    const ext=CTX(3,SEQ(SEQ(OID(O.ku),tlv(1,[255]),OCT(tlv(3,[6,0xC0]))),SEQ(OID(O.eku),OCT(SEQ(OID('1.3.6.1.5.5.7.3.4'),OID(O.docsign),OID('1.2.840.113583.1.1.5'))))));
    const tbs=SEQ(CTX(0,INT(2)),INT(serial),alg,nm,SEQ(TIME(now),TIME(to)),nm,spki,ext);
    const sig=new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',kp.privateKey,tbs)),cert=SEQ(tbs,alg,BIT(sig));
    const id={id:'d'+Date.now().toString(36)+hex(rnd(3)),name,org:o.org||'',email:o.email||'',created:Date.now(),cert:b64(cert),key:b64(pk8)};const a=ids();a.push(id);saveIds(a);return id;}
  const findId=v=>{const a=ids();if(v==null||v===true)return a[a.length-1]||null;return a.find(x=>x.id===v||x.name===v)||null;};
  function certInfo(der){const b=u8(der),c=kids(b,rd(b,0)),t=kids(b,c[0]);const o=t[0].t===0xA0?1:0;const v=kids(b,t[o+3]);const ts=n=>{const s=latin.decode(b.subarray(n.cs,n.e)),y=n.t===0x17?(+s.slice(0,2)<50?2000:1900)+ +s.slice(0,2):+s.slice(0,4),r=n.t===0x17?s.slice(2):s.slice(4);return new Date(Date.UTC(y,+r.slice(0,2)-1,+r.slice(2,4),+r.slice(4,6),+r.slice(6,8),+r.slice(8,10)||0));};
    return{serial:b.subarray(t[o].cs,t[o].e),issuerN:t[o+2],issuer:b.subarray(t[o+2].hs,t[o+2].e),subject:nameCN(b,t[o+4],O.cn),org:nameCN(b,t[o+4],O.org),email:nameCN(b,t[o+4],O.email),issuerCN:nameCN(b,t[o+2],O.cn),from:ts(v[0]),to:ts(v[1]),spki:b.subarray(t[o+5].hs,t[o+5].e),self:hex(b.subarray(t[o+2].hs,t[o+2].e))===hex(b.subarray(t[o+4].hs,t[o+4].e)),b};}
  /* ---- 做 PKCS#7（CMS）分離式簽章 ---- */
  async function cms(id,data){const cert=ub64(id.cert),ci=certInfo(cert),key=await crypto.subtle.importKey('pkcs8',ub64(id.key),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
    const dg=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
    const at=[SEQ(OID(O.ctype),SET(OID(O.data))),SEQ(OID(O.stime),SET(TIME(new Date()))),SEQ(OID(O.md),SET(OCT(dg)))].sort((a,b)=>{for(let i=0;i<Math.min(a.length,b.length);i++)if(a[i]!==b[i])return a[i]-b[i];return a.length-b.length;});
    const sa=SET(...at),sig=new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,sa)),saI=cat(new Uint8Array([0xA0]),sa.subarray(1));
    const si=SEQ(INT(1),SEQ(ci.issuer,INT(ci.serial)),SEQ(OID(O.sha256),NUL),saI,SEQ(OID(O.rsa),NUL),OCT(sig));
    return SEQ(OID(O.signed),CTX(0,SEQ(INT(1),SET(SEQ(OID(O.sha256),NUL)),SEQ(OID(O.data)),CTX(0,cert),SET(si))));}
  /* ---- 簽章外觀（看得到的簽章方塊） ---- */
  function apImage(id,o,w,h){const k=4,c=document.createElement('canvas');c.width=Math.round(w*k);c.height=Math.round(h*k);const x=c.getContext('2d'),F='"Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif';
    x.fillStyle='rgba(235,242,255,.85)';x.fillRect(0,0,c.width,c.height);x.strokeStyle='#2f5fb3';x.lineWidth=k*1.2;x.strokeRect(k,k,c.width-2*k,c.height-2*k);
    const pad=k*6,lines=['數位簽署 '+o.when.toLocaleString('zh-TW',{hour12:false}).replace(/:\d\d$/,'')];if(o.reason)lines.push('原因：'+o.reason);if(o.location)lines.push('地點：'+o.location);
    const nh=c.height*.42;let fs=nh*.8;x.font=`700 ${fs}px ${F}`;while(x.measureText(id.name).width>c.width-2*pad&&fs>6){fs*=.92;x.font=`700 ${fs}px ${F}`;}
    x.fillStyle='#10306e';x.textBaseline='alphabetic';x.fillText(id.name,pad,pad+fs*.9);let s=Math.min((c.height-nh-pad)/lines.length*.8,fs*.55);x.font=`${s}px ${F}`;x.fillStyle='#33415c';
    lines.forEach((l,i)=>{let t=l;while(x.measureText(t).width>c.width-2*pad&&t.length>2)t=t.slice(0,-2)+'…';x.fillText(t,pad,nh+pad*.6+s*(i+1)*1.15);});
    const d=x.getImageData(0,0,c.width,c.height).data,n=c.width*c.height,rgb=new Uint8Array(n*3),al=new Uint8Array(n);for(let i=0;i<n;i++){rgb[i*3]=d[i*4];rgb[i*3+1]=d[i*4+1];rgb[i*3+2]=d[i*4+2];al[i]=d[i*4+3];}return{rgb,al,W:c.width,H:c.height};}
  const pdfDate=d=>{const z=n=>String(Math.abs(n)).padStart(2,'0'),off=-d.getTimezoneOffset();return'(D:'+d.getFullYear()+z(d.getMonth()+1)+z(d.getDate())+z(d.getHours())+z(d.getMinutes())+z(d.getSeconds())+(off>=0?'+':'-')+z(Math.floor(Math.abs(off)/60))+"'"+z(Math.abs(off)%60)+"')";};
  const CL=8192;
  async function signPDF(blob,o){o=o||{};const id=o.idObj||findId(o.id);if(!id)throw new Error('還沒有數位身分，請先建立一個');
    const doc=await PDFDoc.load(await blob.arrayBuffer(),'sign');const W=new Writer();let max=0;for(const[n]of doc.x)max=Math.max(max,n);while(W.objs.length<=max)W.alloc();
    for(const[n,e]of doc.x){if(e.t!==1&&e.t!==2)continue;const v=doc.get(n);if(v==null)continue;if(v instanceof Stream&&(nameIs(v.dict.get('Type'),'XRef')||nameIs(v.dict.get('Type'),'ObjStm')))continue;const out=[];ser(v,out,r=>r.n+' 0 R');W.set(n,out);}
    const rootRef=doc.trailer.get('Root'),cat0=doc.res(rootRef);const when=new Date();const place=o.place||'none';
    const pi=place==='first'?0:place==='last'?doc.pages.length-1:o.page!=null?clamp((o.page|0)-1,0,doc.pages.length-1):null;
    const fld=W.alloc(),sg=W.alloc();let rect='[0 0 0 0]',apRef='',pgRef='';
    if(pi!=null&&place!=='none'){const pg=doc.pages[pi],bx=doc.box(pg),b=bx.cb||bx.mb;let w=o.w||200,h=o.h||64,x,y;
      if(o.rect){const[rx,ry,rw,rh]=o.rect;w=rw;h=rh;x=b[0]+rx;y=b[3]-ry-rh;}else{x=b[2]-36-w;y=b[1]+36;}
      const im=apImage(id,{when,reason:o.reason,location:o.location},w,h);const sm=W.stream(`/Type /XObject /Subtype /Image /Width ${im.W} /Height ${im.H} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode`,await deflate(im.al));
      const img=W.stream(`/Type /XObject /Subtype /Image /Width ${im.W} /Height ${im.H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /SMask ${sm} 0 R`,await deflate(im.rgb));
      const ap=W.stream(`/Type /XObject /Subtype /Form /BBox [0 0 ${fx(w)} ${fx(h)}] /Resources << /XObject << /Im0 ${img} 0 R >> >>`,enc(`q ${fx(w)} 0 0 ${fx(h)} 0 0 cm /Im0 Do Q`));
      rect=`[${fx(x)} ${fx(y)} ${fx(x+w)} ${fx(y+h)}]`;apRef=` /AP << /N ${ap} 0 R >>`;
      if(pg.num!=null){const pd=new Map(pg.dict),an=doc.res(pd.get('Annots'));pd.set('Annots',[...(Array.isArray(an)?an:[]),new NewRef(fld)]);const out=[];ser(pd,out,r=>r.n+' 0 R');W.set(pg.num,out);pgRef=` /P ${pg.num} 0 R`;}}
    else{const pg=doc.pages[0];if(pg.num!=null){const pd=new Map(pg.dict),an=doc.res(pd.get('Annots'));pd.set('Annots',[...(Array.isArray(an)?an:[]),new NewRef(fld)]);const out=[];ser(pd,out,r=>r.n+' 0 R');W.set(pg.num,out);pgRef=` /P ${pg.num} 0 R`;}}
    const af=new Map(doc.res(cat0.get('AcroForm'))||[]),fl=doc.res(af.get('Fields'));af.set('Fields',[...(Array.isArray(fl)?fl:[]),new NewRef(fld)]);af.set('SigFlags',3);af.delete('NeedAppearances');
    const afN=W.add((()=>{const o2=[];ser(af,o2,r=>r.n+' 0 R');return o2;})());const cd=new Map(cat0);cd.set('AcroForm',new NewRef(afN));{const out=[];ser(cd,out,r=>r.n+' 0 R');W.set(rootRef.n,out);}
    W.set(fld,[`<< /Type /Annot /Subtype /Widget /FT /Sig /T ${pdfText('數位簽章 '+id.name+' '+when.getTime().toString(36))} /V ${sg} 0 R /F 132 /Rect ${rect}${pgRef}${apRef} >>`]);
    const PH='/ByteRange [0 ********** ********** **********]';
    W.set(sg,[`<< /Type /Sig /Filter /Adobe.PPKLite /SubFilter /adbe.pkcs7.detached ${PH} /Contents <`,'0'.repeat(CL*2),`> /M ${pdfDate(when)} /Name ${pdfText(id.name)}`+(o.reason?` /Reason ${pdfText(o.reason)}`:'')+(o.location?` /Location ${pdfText(o.location)}`:'')+(id.email?` /ContactInfo ${pdfText(id.email)}`:'')+` /Prop_Build << /App << /Name /Raby_PDF >> >> >>`]);
    const info=doc.trailer.get('Info');const idh=hexOf(rnd(16));const out=W.build(rootRef.n,info instanceof Ref?info.n:W.add(['<< >>']),`/ID [${idh} ${idh}] `);
    const b=new Uint8Array(await out.arrayBuffer()),s=latin.decode(b),p=s.lastIndexOf(PH);if(p<0)throw new Error('簽章位置找不到');const c0=s.indexOf('<',p+PH.length),c1=c0+CL*2+2;
    const br=`/ByteRange [0 ${c0} ${c1} ${b.length-c1}]`;if(br.length>PH.length)throw new Error('檔案太大');b.set(enc(br.padEnd(PH.length,' ')),p);
    const der=await cms(id,cat(b.subarray(0,c0),b.subarray(c1)));if(der.length>CL)throw new Error('簽章太長');b.set(enc(hex(der).padEnd(CL*2,'0')),c0+1);
    const r=new Blob([b],{type:'application/pdf'});r.signed={name:id.name,visible:place!=='none',page:pi!=null?pi+1:null,when};return r;}
  /* ---- 驗證 ---- */
  async function verifySigs(bytes){const b=u8(bytes),doc=await PDFDoc.load(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'v'),res=[];
    for(const[n]of doc.x){let v;try{v=doc.get(n);}catch(e){continue;}if(!(v instanceof Map))continue;const brA=doc.res(v.get('ByteRange'));if(!Array.isArray(brA)||brA.length!==4||!v.has('Contents'))continue;
      const br=brA.map(x=>doc.res(x)),r={n,name:'',time:'',reason:'',location:'',sub:(doc.res(v.get('SubFilter'))||{}).s||'',ok:false,intact:false,whole:false,notes:[]};
      const txt=k=>{const x=doc.res(v.get(k));return x instanceof Str?txtOf(x):'';};r.name=txt('Name');r.reason=txt('Reason');r.location=txt('Location');const m=txt('M'),mm=/^D:(\d{4})(\d\d)(\d\d)(\d\d)?(\d\d)?/.exec(m);r.time=mm?`${mm[1]}/${mm[2]}/${mm[3]} ${mm[4]||'00'}:${mm[5]||'00'}`:m;
      try{r.whole=br[0]===0&&br[2]+br[3]===b.length;if(br[2]+br[3]<b.length)r.notes.push('簽完以後檔案又被加了東西（可能是之後的註解、填表或另一個簽章）');
        const hs=latin.decode(b.subarray(br[1],br[2])).replace(/[<>\s]/g,'');const der=new Uint8Array(hs.length>>1);for(let i=0;i<der.length;i++)der[i]=parseInt(hs.substr(i*2,2),16);
        const data=cat(b.subarray(br[0],br[0]+br[1]),b.subarray(br[2],br[2]+br[3]));
        if(r.sub==='adbe.x509.rsa_sha1'){r.notes.push('這是很舊的簽章格式，只能看名字，無法檢查');res.push(r);continue;}
        const ci=kids(der,rd(der,0)),sd=kids(der,kids(der,ci[1])[0]);const certs=[];let k=3;while(k<sd.length&&(sd[k].t===0xA0||sd[k].t===0xA1)){if(sd[k].t===0xA0)for(const c of kids(der,sd[k]))if(c.t===0x30)certs.push(der.subarray(c.hs,c.e));k++;}
        const sis=kids(der,sd[sd.length-1]),si=kids(der,sis[0]);let j=1;const sid=si[j++];const dgO=oidStr(der,kids(der,si[j++])[0]),hash=HASH[dgO];let sat=null;if(si[j].t===0xA0)sat=si[j++];const salg=oidStr(der,kids(der,si[j++])[0]),sig=der.subarray(si[j].cs,si[j].e);
        let cert=null;if(sid.t===0x30){const ser=hex((()=>{const q=kids(der,sid)[1];return der.subarray(q.cs,q.e);})()).replace(/^(00)+/,'');cert=certs.map(certInfo).find(c=>hex(c.serial).replace(/^(00)+/,'')===ser)||null;}if(!cert&&certs.length)cert=certInfo(certs[0]);
        if(cert){r.signer=cert.subject;r.org=cert.org;r.email=cert.email;r.issuer=cert.issuerCN;r.selfSigned=cert.self;r.validFrom=cert.from.toISOString().slice(0,10);r.validTo=cert.to.toISOString().slice(0,10);if(!r.name)r.name=cert.subject;}
        if(r.sub==='adbe.pkcs7.sha1')r.notes.push('舊格式（SHA-1）');
        if(!hash)throw new Error('不支援的雜湊方式 '+dgO);const dg=new Uint8Array(await crypto.subtle.digest(hash,data));
        let signed=data;if(sat){const at=kids(der,sat);let md=null;for(const a of at){const q=kids(der,a);if(oidStr(der,q[0])===O.md){const o=kids(der,q[1])[0];md=der.subarray(o.cs,o.e);}if(oidStr(der,q[0])===O.stime&&!r.time){const o=kids(der,q[1])[0];r.time=latin.decode(der.subarray(o.cs,o.e));}}
          r.intact=!!md&&hex(md)===hex(dg);const sa=der.slice(sat.hs,sat.e);sa[0]=0x31;signed=sa;}else r.intact=true;
        if(!cert)throw new Error('簽章裡沒有憑證');const sp=kids(cert.b,rd(cert.b,cert.spki.byteOffset-cert.b.byteOffset)),ka=kids(cert.b,sp[0]),kO=oidStr(cert.b,ka[0]);
        if(kO===O.rsa){const key=await crypto.subtle.importKey('spki',cert.spki,{name:'RSASSA-PKCS1-v1_5',hash},false,['verify']);r.ok=await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,sig,signed);}
        else if(kO===O.ec){const cv=oidStr(cert.b,ka[1]),crv={[O.p256]:'P-256',[O.p384]:'P-384',[O.p521]:'P-521'}[cv];if(!crv)throw new Error('不支援的橢圓曲線');const nb=crv==='P-256'?32:crv==='P-384'?48:66;
          const q=kids(sig,rd(sig,0)),pad=n=>{let x=sig.subarray(n.cs,n.e);while(x.length>nb&&x[0]===0)x=x.subarray(1);const o=new Uint8Array(nb);o.set(x,nb-x.length);return o;};
          const key=await crypto.subtle.importKey('spki',cert.spki,{name:'ECDSA',namedCurve:crv},false,['verify']);r.ok=await crypto.subtle.verify({name:'ECDSA',hash},key,cat(pad(q[0]),pad(q[1])),signed);}
        else r.notes.push('不支援的金鑰種類（'+salg+'）');
      }catch(e){r.notes.push('讀不懂這個簽章：'+e.message);}
      r.status=r.ok&&r.intact?(r.whole?'有效，簽完沒有被改過':'簽的那個版本有效，但之後又被加了東西'):r.intact===false&&r.ok===false&&!r.notes.length?'無效：簽完以後內容被改過':r.ok?'無效：內容跟簽的時候不一樣':'無法確認';
      if(r.selfSigned)r.notes.push('憑證是簽署人自己做的（不是受信任的憑證機構發的），只能證明「簽完沒被改」，要確認是不是本人，請跟對方核對憑證');res.push(r);}
    return res;}
  /* ---- 介面 ---- */
  async function pickId(){let a=ids();if(!a.length){const ok=await rabyConfirm('這台電腦還沒有數位身分。要現在建立一個嗎？（只要一次，之後簽署都用它）',{ok:'建立'});if(!ok)return null;return await createUI();}
    if(a.length===1)return a[0];const v=await rabyChoose('用哪個數位身分簽？',a.map(x=>[x.id,x.name,(x.org||'')+(x.email?' '+x.email:'')]));return v?findId(v):null;}
  async function createUI(){const name=await rabyAsk('你的名字（會顯示在簽章上）','');if(!name||!name.trim())return null;const org=await rabyAsk('公司或單位（可空白）','');if(org===null)return null;const email=await rabyAsk('Email（可空白）','');if(email===null)return null;
    const id=await createId({name:name.trim(),org:(org||'').trim(),email:(email||'').trim()});toast('已建立數位身分：'+id.name+'（存在這台電腦的瀏覽器）');return id;}
  async function manageUI(){for(;;){const a=ids();const items=[['new','＋ 建立新的數位身分','名字、公司、Email，自己做的憑證（有效 10 年）']];a.forEach(x=>items.push(['x:'+x.id,x.name,(x.org||'')+(x.email?' '+x.email:'')+'　→ 匯出憑證／刪除']));
      const v=await rabyChoose('數位身分（存在這台電腦）',items,{hint:'簽署時用的私密金鑰只存在這台電腦的瀏覽器，不會上傳。換電腦或清掉瀏覽器資料就沒了。要讓收件人在 Acrobat 裡顯示「受信任」，把「憑證檔 .cer」傳給對方加入信任清單。'});if(!v)return;
      if(v==='new'){await createUI();continue;}const id=findId(v.slice(2));if(!id)continue;const w=await rabyChoose(id.name,[['cer','匯出憑證檔（.cer，給收件人）'],['del','刪除這個數位身分','刪了之後不能再用它簽，已經簽好的檔案不受影響']]);
      if(w==='cer')download(new Blob([ub64(id.cert)],{type:'application/pkix-cert'}),id.name+'.cer');
      if(w==='del'&&await rabyConfirm('確定刪除「'+id.name+'」？刪掉的私密金鑰救不回來',{danger:true,ok:'刪除'}))saveIds(ids().filter(x=>x.id!==id.id));}}
  async function signDlg(){const id=await pickId();if(!id)return null;const pl=await rabyChoose('簽章要不要顯示在頁面上？',[['last','顯示在最後一頁右下角','一個藍框：名字、時間、原因'],['first','顯示在第一頁右下角'],['none','看不見','只在閱讀器的簽章面板看得到']]);if(!pl)return null;
    const reason=await rabyAsk('簽署原因（可空白）',localStorage.getItem('raby_pdf_sigreason')||'我同意這份文件的內容');if(reason===null)return null;localStorage.setItem('raby_pdf_sigreason',reason);return{idObj:id,place:pl,reason:reason.trim()};}
  let NEXT=null;
  /* 原本檔案裡的簽章：新檔內容已重寫，留著會在閱讀器顯示「簽章無效」，所以整個簽章欄位拿掉 */
  const srcSigned=()=>docsOf().some(d=>{if(d._hasSig==null){try{d._hasSig=latin.decode(d.b).includes('/ByteRange');}catch(e){d._hasSig=false;}}return d._hasSig;});
  async function stripSigs(blob){const doc=await PDFDoc.load(await blob.arrayBuffer(),'strip'),S=new Set(),isSig=(v,n)=>{for(let i=0;i<8&&v instanceof Map;i++){if(nameIs(doc.res(v.get('FT')),'Sig'))return true;v=doc.res(v.get('Parent'));}return false;};
    for(const[n,e]of doc.x){if(e.t!==1&&e.t!==2)continue;let v;try{v=doc.get(n);}catch(x){continue;}if(v instanceof Map&&(isSig(v)||nameIs(doc.res(v.get('Type')),'Sig')||(v.has('ByteRange')&&v.has('Contents'))))S.add(n);}
    if(!S.size)return{blob,n:0};const fix=v=>Array.isArray(v)?v.filter(x=>!(x instanceof Ref&&S.has(x.n))).map(fix):v instanceof Map?new Map([...v].map(([k,x])=>[k,fix(x)])):v instanceof Stream?new Stream(fix(v.dict),v.data):v;
    const W=new Writer();let max=0;for(const[n]of doc.x)max=Math.max(max,n);while(W.objs.length<=max)W.alloc();
    for(const[n,e]of doc.x){if(e.t!==1&&e.t!==2||S.has(n))continue;const v=doc.get(n);if(v==null)continue;if(v instanceof Stream&&(nameIs(v.dict.get('Type'),'XRef')||nameIs(v.dict.get('Type'),'ObjStm')))continue;let w=fix(v);if(w instanceof Map&&w.has('SigFlags'))w.delete('SigFlags');const out=[];ser(w,out,r=>S.has(r.n)?'null':r.n+' 0 R');W.set(n,out);}
    const info=doc.trailer.get('Info');const nSig=[...S].filter(n=>{const v=doc.get(n);return v instanceof Map&&doc.res(v.get('V'))instanceof Map;}).length;
    return{blob:W.build(doc.trailer.get('Root').n,info instanceof Ref?info.n:W.add(['<< >>'])),n:nSig||1};}
  const _m=makeOutPDF;makeOutPDF=async function(o){const sg=(o&&o.sign)||NEXT,strip=srcSigned();if(!sg&&!strip)return _m.apply(this,arguments);if(sg&&o.password)throw new Error('數位簽章跟密碼不能一起用（加密會讓簽章失效），請把密碼拿掉');if(o.pdfa&&o.password)throw new Error('PDF/A 不能加密碼（長期保存的檔案規定不能加密），請把密碼拿掉');
    let r=await _m.call(this,{...o,sign:null,password:'',lock:false});if(strip){const z=await stripSigs(r.blob);if(z.n){r={...r,blob:z.blob,msg:r.msg+'。原本檔案的數位簽章已拿掉（內容重新匯出後簽章本來就會失效）'};}}
    if(!sg){if(o.password){r={...r,blob:await encryptPDF(r.blob,o.password,!!o.lock),msg:r.msg+'，打開要輸入密碼'+(o.lock?'，而且只能看和列印':'')};}return r;}const conf=typeof sg==='object'?sg:{};const blob=await signPDF(r.blob,conf);const s=blob.signed;return{blob,msg:r.msg+'，已用「'+s.name+'」數位簽署'+(s.visible?'（簽章在第 '+s.page+' 頁）':'（看不見的簽章）')+'；之後如果有人改內容，閱讀器會顯示簽章無效'};};
  const _e=exportPDF;exportPDF=async function(){if(!$('#digiOut')||!$('#digiOut').checked)return _e.apply(this,arguments);if(!A.items.length)return toast('還沒有加入任何檔案');if($('#pwOpen')&&$('#pwOpen').value)return toast('數位簽章跟密碼不能一起用，請把密碼拿掉');
    const c=await signDlg();if(!c)return;NEXT=c;try{await _e.apply(this,arguments);}finally{NEXT=null;}};
  $('#bExport').onclick=exportPDF;
  const ex=$('#pdfaOut')||$('#cmykOut'),row=ex&&ex.closest('.row');if(row){const r=el('div','row');r.innerHTML='<label class="chk" title="用你的數位身分（憑證）簽署：證明是誰簽的，簽完內容有沒有被改。Acrobat、macOS 預覽程式、手機都看得到簽章"><input type="checkbox" id="digiOut"> 加上數位簽章（憑證）</label> <button id="bDigiId" type="button" title="建立、匯出、刪除數位身分">數位身分…</button>';row.after(r);r.querySelector('#bDigiId').onclick=()=>manageUI();}
  /* 檢查打開的檔案有沒有簽章 */
  const docsOf=()=>{const s=new Set();for(const it of A.items)if(it.src&&it.src.page&&it.src.page.doc)s.add(it.src.page.doc);return[...s];};
  async function verifyAll(){const out=[];for(const d of docsOf()){let r=d._sigs;if(!r){try{r=await verifySigs(d.b);}catch(e){r=[];}d._sigs=r;}r.forEach(x=>out.push({file:d.name,...x}));}return out;}
  async function panel(){const all=await verifyAll();const d=el('dialog','sigDlg');d.style.cssText='max-width:560px;width:92vw';const h=el('h3','','數位簽章');d.append(h);
    if(!all.length)d.append(el('p','hint','打開的檔案裡沒有數位簽章。要簽自己的檔案：匯出區勾「加上數位簽章（憑證）」。'));
    all.forEach(s=>{const c=el('div','');c.style.cssText='border:1px solid var(--line,#333);border-radius:10px;padding:10px 12px;margin:8px 0';const good=s.ok&&s.intact;
      const t=el('div','',(good?(s.whole?'✅ ':'⚠️ '):'❌ ')+(s.signer||s.name||'（沒有名字）'));t.style.cssText='font-weight:700';c.append(t);
      [['狀態',s.status],['檔案',s.file],['時間',s.time],['原因',s.reason],['地點',s.location],['單位',s.org],['發證',s.issuer&&(s.issuer+(s.selfSigned?'（自己做的）':''))],['憑證期限',s.validFrom&&s.validFrom+' ～ '+s.validTo]].forEach(([k,v])=>{if(v){const p=el('div','',k+'：'+v);p.style.cssText='font-size:13px;opacity:.85;margin-top:2px';c.append(p);}});
      s.notes.forEach(n=>{const p=el('div','','・'+n);p.style.cssText='font-size:12px;color:#d9a441;margin-top:4px';c.append(p);});d.append(c);});
    if(all.length)d.append(el('p','hint','注意：在這裡改過、重新匯出的檔案，原本的簽章不會保留（內容變了，簽章本來就會失效）。要保留請另外保存原檔。'));
    const f=el('div','');f.style.cssText='display:flex;justify-content:flex-end;gap:8px;margin-top:10px';const m=el('button','','數位身分…');m.onclick=()=>{d.close();d.remove();manageUI();};const x=el('button','pri','關閉');x.onclick=()=>{d.close();d.remove();};f.append(m,x);d.append(f);document.body.append(d);d.showModal();}
  const host=$('#bar2');if(host){const b=el('button','','簽章');b.id='bSigs';b.title='看打開的 PDF 裡的數位簽章：誰簽的、簽完有沒有被改';b.onclick=panel;const after=$('#bLayers')||$('#bComments');if(after)after.after(b);else host.append(b);}
  /* 加入有簽章的檔案時提醒 */
  const _af=addFiles;addFiles=async function(){const r=await _af.apply(this,arguments);setTimeout(async()=>{const n=(await verifyAll()).length;if(n)toast('這份 PDF 有 '+n+' 個數位簽章，用選單「簽署 → 看檔案裡的簽章」看結果。改過重新匯出的新檔不會保留原本的簽章');},3800);return r;};
  reg('sign.createId','建立數位身分（自己做的憑證，存在這台電腦）','name, org（公司）, email',async a=>{const id=await createId(a||{});return{nocommit:true,result:{id:id.id,name:id.name}};});
  reg('sign.ids','列出這台電腦的數位身分','無',()=>({nocommit:true,result:ids().map(x=>{const c=certInfo(ub64(x.cert));return{id:x.id,name:x.name,org:x.org,email:x.email,validTo:c.to.toISOString().slice(0,10)};})}));
  reg('sign.deleteId','刪除數位身分','id 或 name',a=>{const id=findId(a&&(a.id||a.name));if(!id)throw new Error('找不到這個數位身分');saveIds(ids().filter(x=>x.id!==id.id));return{nocommit:true,result:true};});
  reg('sign.exportCert','匯出數位身分的憑證檔（.cer，給收件人加入信任）','id 或 name, noDownload',a=>{const id=findId(a&&(a.id||a.name));if(!id)throw new Error('找不到這個數位身分');const b=ub64(id.cert);if(!a||!a.noDownload)download(new Blob([b],{type:'application/pkix-cert'}),id.name+'.cer');return{nocommit:true,result:{bytes:b.length,base64:id.cert}};});
  reg('signatures.verify','檢查打開的 PDF（或網址）裡的數位簽章','url（可省略＝目前打開的檔案）',async a=>{if(a&&a.url){const b=new Uint8Array(await(await fetch(a.url)).arrayBuffer());return{nocommit:true,result:await verifySigs(b)};}docsOf().forEach(d=>d._sigs=null);return{nocommit:true,result:await verifyAll()};});
  const C0=CMDS['export.pdf'];if(C0){const run0=C0.run;C0.params+='、sign（數位簽章：true 或 {id 或 name, reason, location, place:"none" 看不見／"last" 最後一頁右下／"first", page, rect:[x,y,w,h] pt 從左上}）、noDownload';C0.run=async a=>{if(!a||!a.sign)return run0(a);if(!A.items.length)throw new Error('還沒有加入任何檔案');
    const sg=a.sign===true?{}:{...a.sign};const{blob,msg}=await makeOutPDF({...a,sign:sg});if(!a.noDownload)download(blob,(a.name||$('#outName').value.trim()||'raby-pdf')+'-signed-'+stamp()+'.pdf');toast(msg);window.raby.lastResult={size:blob.size,signed:blob.signed};window.__pdfSigned=blob;return'nocommit';};}
  window.pdfDigiSign={createId,ids,signPDF,verifySigs,verifyAll,certInfo,panel,manageUI};
})();
/* v291 回覆留言＋審閱狀態（像閱讀器的「回覆」和「設定狀態：已接受／已拒絕／已完成／已取消」）：
   自己加的留言：m.reps=[{a 作者,ts,t 文字}]、m.st={s,a,ts}（換新物件）。原本檔案裡的留言：item.orep=[{i（頁面 Annots 第幾個）,a,ts,t}] 或 {i,a,ts,s}（換新陣列，跟著復原、自動存檔）。
   匯出：回覆＝/Text 註解 /IRT 指到那則留言、/RT /R，/F 28；狀態＝/Text /IRT /State /StateModel (Review)，/F 30（隱藏，閱讀器在留言旁邊顯示狀態）。
   原本的留言用同一個檔案的複製器 mapRef 拿到它在新檔的編號（跟頁面 Annots 寫的是同一個）。 */
(function(){
  const who=()=>localStorage.getItem('raby_pdf_stampname')||'';
  const ST=['Accepted','Rejected','Cancelled','Completed','None'],STN={Accepted:'已接受',Rejected:'已拒絕',Cancelled:'已取消',Completed:'已完成',None:'清掉狀態'};
  const stOf=x=>{if(ST.includes(x))return x;const k=Object.keys(STN).find(k=>STN[k]===x||STN[k].includes(x)||(x&&STN[k].replace('已','')===x));if(k)return k;throw new Error('狀態要是：已接受、已拒絕、已完成、已取消、清掉狀態');};
  let reply=function(c,text,o){o=o||{};if(c.irt!=null)throw new Error('請回覆原本那則留言（不是回覆的回覆）');const it=A.items.find(x=>x.id===c.id);if(!it)throw new Error('找不到這一頁');const r={a:o.author!=null?o.author:who(),ts:Date.now(),t:String(text||'')};if(!r.t.trim())throw new Error('回覆不能是空的');
    if(c.orig){if(it.fit)throw new Error('這頁改了紙張大小，原本的留言匯出時會拿掉，不能回覆');it.orep=[...(it.orep||[]),{i:c.i,...r}];}else it.marks=it.marks.map((m,j)=>j===c.mi?{...m,reps:[...(m.reps||[]),r]}:m);commit();}
  let status=function(c,s,o){o=o||{};s=stOf(s);if(c.irt!=null)throw new Error('請設定原本那則留言的狀態');const it=A.items.find(x=>x.id===c.id);if(!it)throw new Error('找不到這一頁');const v={a:o.author!=null?o.author:who(),ts:Date.now(),s};
    if(c.orig){it.orep=[...(it.orep||[]).filter(r=>!(r.i===c.i&&r.s)),...(s==='None'?[]:[{i:c.i,...v}])];}else it.marks=it.marks.map((m,j)=>{if(j!==c.mi)return m;const n={...m};if(s==='None')delete n.st;else n.st=v;return n;});commit();}
  const _rp=reply,_st=status,lab=t=>{try{const H=RABY_HIST.list(),h=H[RABY_HIST.cur()];if(h)h.label=t;window.rabyHist&&rabyHist.refresh();}catch(e){}};
  reply=function(){_rp.apply(this,arguments);lab('回覆留言');};status=function(c,s){_st.apply(this,arguments);lab('留言狀態：'+(STN[stOf(s)]||''));};
  window.pdfReply={reply:(...x)=>reply(...x),status:(...x)=>status(...x)};
  /* 匯出 */
  const CPS=new WeakMap();const _mc=makeCopier;makeCopier=function(W,doc){const c=_mc.apply(this,arguments);let m=CPS.get(W);if(!m){m=new Map();CPS.set(W,m);}m.set(doc,c);return c;};
  const pad=n=>String(n).padStart(2,'0'),dt=t=>{const d=new Date(t||Date.now());return`(D:${d.getFullYear()}${pad(d.getMonth()+1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())})`;};
  function rectOf(m){let x0,y0,x1,y1;if(m.k==='hl'&&m.rs&&m.rs.length){const r=m.rs[0];x0=r.cx-r.w/2;x1=r.cx+r.w/2;y0=r.cy-r.h/2;y1=r.cy+r.h/2;}
    else if(m.k==='shp'||m.k==='msr'){const P=m.k==='shp'?[m.p0,m.p1]:m.pts;const xs=P.map(p=>p[0]),ys=P.map(p=>p[1]);x0=Math.min(...xs);x1=Math.max(...xs);y0=Math.min(...ys);y1=Math.max(...ys);}
    else{x0=(m.cx||0)-(m.w||18)/2;x1=x0+(m.w||18);y0=(m.cy||0)-(m.h||18)/2;y1=y0+(m.h||18);}return[x0,y0,x1,y1].map(fx).join(' ');}
  function subs(W,parent,rect,pageNum,reps,st){const out=[];for(const r of reps||[])out.push(W.add([`<< /Type /Annot /Subtype /Text /Rect [${rect}] /IRT ${parent} /RT /R /Name /Comment /F 28 /Open false /P ${pageNum} 0 R /M ${dt(r.ts)} /CreationDate ${dt(r.ts)}${r.a?' /T '+pdfText(r.a):''} /Contents ${pdfText(r.t||'')} >>`]));
    if(st&&st.s&&st.s!=='None')out.push(W.add([`<< /Type /Annot /Subtype /Text /Rect [${rect}] /IRT ${parent} /State ${pdfText(st.s)} /StateModel (Review) /F 30 /P ${pageNum} 0 R /M ${dt(st.ts)}${st.a?' /T '+pdfText(st.a):''} /Contents ${pdfText((st.a||'')+' 設定狀態：'+(STN[st.s]||st.s))} >>`]));return out;}
  const _ao=annotObjs;annotObjs=async function(W,it,pageNum){const mk=it.marks||[],sp=mk.filter(m=>(m.reps&&m.reps.length)||m.st);const hasO=it.orep&&it.orep.length;
    if(!sp.length&&!hasO)return _ao.apply(this,arguments);
    const rest=mk.filter(m=>!sp.includes(m)),out=rest.some(m=>['hl','note','fld','lnk','msr','shp','rst','ftx'].includes(m.k))?await _ao.call(this,W,{...it,marks:rest},pageNum):[];
    for(const m of sp){const o=await _ao.call(this,W,{...it,marks:[m]},pageNum);out.push(...o);if(o.length)out.push(...subs(W,o[0]+' 0 R',rectOf(m),pageNum,m.reps,m.st));}
    if(hasO&&it.src&&it.src.type==='pdf'&&!it.fit&&!(A.clean&&A.clean.on&&A.clean.comments)){const doc=it.src.page.doc,cp=(CPS.get(W)||new Map()).get(doc);let an=null;try{an=doc.res(it.src.page.dict.get('Annots'));}catch(e){}
      if(cp&&Array.isArray(an)){const by=new Map();for(const r of it.orep){if(!by.has(r.i))by.set(r.i,[]);by.get(r.i).push(r);}
        for(const[i,rs]of by){const ref=an[i];if(!(ref instanceof Ref))continue;const d=doc.res(ref);if(!(d instanceof Map))continue;const pr=cp.mapRef(ref);if(pr==='null')continue;const rc=doc.res(d.get('Rect'));const R=Array.isArray(rc)?rc.map(v=>fx(+doc.res(v)||0)).join(' '):'0 0 18 18';
          out.push(...subs(W,pr,R,pageNum,rs.filter(r=>!r.s),rs.find(r=>r.s)));}}}
    return out;};
  /* 指令 */
  const pick=a=>{const r=pdfComments.filtered(a),c=r[(+a.index||1)-1];if(!c)throw new Error('沒有這則留言（照 comments.list 的順序，從 1 算）');return c;};
  reg('comments.reply','回覆一則留言（自己加的或原本檔案裡的都可以，匯出後閱讀器的留言清單看得到）','index（照 comments.list 順序，從 1 算；篩選參數同 comments.list）, text, author（不給＝審閱章名字）',a=>{const c=pick(a);reply(c,a.text,a);return{nocommit:true,result:{page:c.page,to:c.kind}};});
  reg('comments.status','設定一則留言的審閱狀態','index, status（已接受／已拒絕／已完成／已取消／清掉狀態，或 Accepted、Rejected、Completed、Cancelled、None）, author',a=>{const c=pick(a);status(c,a.status,a);return{nocommit:true,result:{page:c.page,status:STN[stOf(a.status)]}};});
})();

/* v297 輸出預覽（分色）：把頁面換成印刷四色（跟匯出 CMYK 同一套換算 cmyk1），
   可以只看某幾個色版、標出總油墨量超過門檻的地方、滑鼠指到哪裡顯示那點的 C M Y K。 */
(function(){
  const CACHE=new Map();
  async function pageCanvas(it,long){const v=itemSize(it),k=Math.min(4,long/Math.max(v[0],v[1]));
    if(it.src.type==='pdf')return(await renderItem(it,k,true)).canvas;
    if(it.src.blank){const c=document.createElement('canvas');c.width=Math.round(v[0]*k);c.height=Math.round(v[1]*k);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);return c;}
    if(it.src.jpeg){const bm=await createImageBitmap(new Blob([it.src.jpeg],{type:'image/jpeg'}));const r=((it.rot%360)+360)%360,c=document.createElement('canvas'),s=Math.min(1,long/Math.max(bm.width,bm.height)),w=bm.width*s,h=bm.height*s;c.width=Math.round(r%180?h:w);c.height=Math.round(r%180?w:h);const x=c.getContext('2d');x.translate(c.width/2,c.height/2);x.rotate(r*Math.PI/180);x.drawImage(bm,-w/2,-h/2,w,h);return c;}
    throw new Error('這一頁的種類不能預覽分色');}
  async function sep(i,long){const it=A.items[i];if(!it)throw new Error('沒有第 '+(i+1)+' 頁');long=long||1000;const key=it.id+'|'+long+'|'+JSON.stringify(it.marks||[]).length+'|'+(it.rot||0);const h=CACHE.get(i);if(h&&h.key===key)return h;
    const c=await pageCanvas(it,long),W=c.width,H=c.height,d=c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,W,H).data,n=W*H,P=new Uint8Array(n*4);
    const S=[0,0,0,0];let mx=0;for(let p=0,q=0;p<n;p++,q+=4){const a=d[q+3]/255,r=(d[q]*a+255*(1-a))/255,g=(d[q+1]*a+255*(1-a))/255,b=(d[q+2]*a+255*(1-a))/255,v=cmyk1(r,g,b);let t=0;for(let j=0;j<4;j++){const u=Math.round(Math.max(0,Math.min(1,v[j]))*255);P[q+j]=u;S[j]+=u;t+=u;}if(t>mx)mx=t;}
    const o={key,W,H,P,max:mx/2.55,cov:S.map(s=>s/n/2.55)};CACHE.clear();CACHE.set(i,o);return o;}
  function stats(o,limit){const L=limit*2.55,P=o.P;let over=0;for(let q=0;q<P.length;q+=4)if(P[q]+P[q+1]+P[q+2]+P[q+3]>L)over++;return{maxInk:Math.round(o.max),overPct:+(over/(o.W*o.H)*100).toFixed(2),coverage:{c:+o.cov[0].toFixed(1),m:+o.cov[1].toFixed(1),y:+o.cov[2].toFixed(1),k:+o.cov[3].toFixed(1)}};}
  function paint(o,cv,plates,limit,mark){cv.width=o.W;cv.height=o.H;const x=cv.getContext('2d'),im=x.createImageData(o.W,o.H),d=im.data,P=o.P,u=[0,1,2,3].map(j=>plates.includes('cmyk'[j])?1:0),L=limit*2.55;
    for(let q=0;q<P.length;q+=4){const C=P[q]*u[0]/255,M=P[q+1]*u[1]/255,Y=P[q+2]*u[2]/255,K=P[q+3]*u[3]/255;if(mark&&P[q]+P[q+1]+P[q+2]+P[q+3]>L){d[q]=0;d[q+1]=255;d[q+2]=110;d[q+3]=255;continue;}
      d[q]=255*(1-C)*(1-K);d[q+1]=255*(1-M)*(1-K);d[q+2]=255*(1-Y)*(1-K);d[q+3]=255;}x.putImageData(im,0,0);}
  function at(o,u,v){const X=Math.max(0,Math.min(o.W-1,Math.floor(u*o.W))),Y=Math.max(0,Math.min(o.H-1,Math.floor(v*o.H))),q=(Y*o.W+X)*4,r=[0,1,2,3].map(j=>Math.round(o.P[q+j]/2.55));return{c:r[0],m:r[1],y:r[2],k:r[3],total:r[0]+r[1]+r[2]+r[3]};}
  const pct=s=>`${s}%`;
  async function ui(page){page=page||(A.sel&&A.sel.size?A.items.findIndex(i=>A.sel.has(i.id))+1:1)||1;let d=document.getElementById('opDlg');if(d)d.remove();d=document.createElement('dialog');d.id='opDlg';d.className='opDlg';
    d.style.cssText='background:var(--panel,#1e1e24);color:var(--tx,#eee);border:1px solid var(--line,#333);border-radius:14px;padding:14px;max-width:96vw;max-height:94vh';
    const lim=+(localStorage.getItem('raby_pdf_inklim')||260);
    d.innerHTML=`<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><b>輸出預覽（分色）</b><label>第 <input id="opPg" type="number" min="1" max="${A.items.length}" value="${page}" style="width:56px"> 頁／${A.items.length}</label>
      ${['青 C','洋紅 M','黃 Y','黑 K'].map((t,j)=>`<label><input type="checkbox" class="opPl" value="${'cmyk'[j]}" checked> ${t}</label>`).join('')}
      <label><input type="checkbox" id="opMark"> 標出總油墨超過</label><input id="opLim" type="number" min="100" max="400" step="10" value="${lim}" style="width:58px">%<button id="opClose" style="margin-left:auto">關閉</button></div>
      <div style="position:relative;display:flex;justify-content:center;background:#555;border-radius:8px;padding:8px"><canvas id="opCv" style="max-width:min(80vw,900px);max-height:68vh;cursor:crosshair;box-shadow:0 2px 12px #0006"></canvas></div>
      <div id="opRead" style="margin-top:6px;font:12px ui-monospace,monospace;min-height:16px"></div><div id="opStat" class="hint" style="opacity:.8;font-size:12px"></div>
      <div class="hint" style="opacity:.6;font-size:11px;margin-top:4px">顏色是照一般銅版紙從畫面顏色換算的（不是印刷廠自己的描述檔），原本就是 CMYK 的檔案也會先變成螢幕顏色再換回來，數字是參考值，正式以印刷廠打樣為準。這裡用的是「黑色盡量用 K」的配方（跟匯出 CMYK 一樣），所以總油墨最多不會超過 300%；印刷廠如果要求 260% 或 240% 以下（模造紙、報紙），把門檻改成那個數字就看得到哪裡超過。</div>`;
    document.body.append(d);d.showModal();const cv=d.querySelector('#opCv'),$q=s=>d.querySelector(s);let o=null;
    const plates=()=>[...d.querySelectorAll('.opPl:checked')].map(c=>c.value).join(''),limit=()=>Math.max(100,Math.min(400,+$q('#opLim').value||260));
    const redraw=()=>{if(!o)return;paint(o,cv,plates(),limit(),$q('#opMark').checked);const s=stats(o,limit());$q('#opStat').textContent=`最高總油墨 ${s.maxInk}%，超過 ${limit()}% 的面積 ${s.overPct}%｜平均用量 C ${s.coverage.c}% M ${s.coverage.m}% Y ${s.coverage.y}% K ${s.coverage.k}%`+(s.maxInk>limit()?'（太多油墨可能不乾、背面沾到，深色可改成 K 多一點的配方）':'');};
    const load=async()=>{const i=Math.max(1,Math.min(A.items.length,+$q('#opPg').value||1))-1;$q('#opStat').textContent='換算中…';try{o=await sep(i,1000);redraw();}catch(e){$q('#opStat').textContent=e.message;}};
    $q('#opPg').onchange=load;d.querySelectorAll('.opPl').forEach(c=>c.onchange=redraw);$q('#opMark').onchange=redraw;$q('#opLim').onchange=()=>{try{localStorage.setItem('raby_pdf_inklim',limit());}catch(e){}redraw();};
    cv.onmousemove=e=>{if(!o)return;const r=cv.getBoundingClientRect(),v=at(o,(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);$q('#opRead').textContent=`C ${pct(v.c)}  M ${pct(v.m)}  Y ${pct(v.y)}  K ${pct(v.k)}  總計 ${v.total}%`;};
    $q('#opClose').onclick=()=>d.close();d.addEventListener('close',()=>d.remove());await load();return d;}
  window.pdfInk={sep,stats,at,ui,paint};
  const ref=document.getElementById('bPreflight');if(ref){const b=document.createElement('button');b.id='bInk';b.textContent='輸出預覽';b.title='送印前看分色：只看青、洋紅、黃、黑某幾版，標出油墨太多的地方';b.onclick=()=>ui();ref.after(b);}
  reg('output.preview','輸出預覽（分色）：某一頁換成印刷四色的用量、最高總油墨、超過門檻的面積；給 x、y 讀那一點','page（第幾頁，預設 1）, limit（總油墨門檻 %，預設 260）, x, y（0-1，頁面上的位置，左上是 0,0）, show（true＝打開預覽視窗）, plates（例如 "ck"，只在 show 時有用）',async a=>{a=a||{};const i=Math.max(1,+a.page||1)-1;
    if(a.show){const d=await ui(i+1);if(a.plates){d.querySelectorAll('.opPl').forEach(c=>c.checked=String(a.plates).includes(c.value));}if(a.limit)d.querySelector('#opLim').value=a.limit;if(a.mark!=null)d.querySelector('#opMark').checked=!!a.mark;d.querySelector('#opMark').dispatchEvent(new Event('change'));}
    const o=await sep(i,1000),r={page:i+1,width:o.W,height:o.H,...stats(o,+a.limit||260)};if(a.x!=null&&a.y!=null)r.at=at(o,+a.x,+a.y);return{nocommit:true,result:r};});
})();

/* v303 印刷標記（像印前軟體的「加印表機標記」：裁切線、對位標記、色彩導表、頁面資訊、出血），做法自己寫：
   先照常做好整份（表單壓平），重讀後每一頁變成表單物件（向量不變），放到比原本大的紙上：
   紙＝成品尺寸＋四邊（出血＋標記區），寫 TrimBox（成品）、BleedBox（出血），MediaBox＝整張。
   出血內容：none＝原本頁面外面沒東西就是白的（照實講）；scale＝內容稍微放大蓋滿出血（邊緣會被裁掉出血那幾公釐）。
   標記用套印色（CMYK 四色 100%，1 1 1 1 K），印刷廠每一個色版都會印到。 */
(function(){
  const MM=72/25.4,f=v=>String(+(+v).toFixed(3));
  async function marks(o){o=o||{};const items=o.pages&&window.pdfImpose?pagesArg(o.pages):A.items;if(!items.length)throw new Error('沒有頁面');
    const bleed=Math.max(0,Math.min(10,o.bleed==null?3:+o.bleed))*MM,crop=o.crop!==false,reg=o.reg!==false,bars=o.bars!==false,info=o.info!==false,fill=o.fill==='scale'?'scale':'none';
    const space=(crop||reg||bars||info)?Math.max(10*MM,bleed+9*MM):bleed;
    const blob=await buildPDF(items,{...A,formFlat:true,pn:items===A.items?A.pn:{...A.pn}});const doc=await PDFDoc.load(await blob.arrayBuffer(),'marks');const R=v=>doc.res(v);
    const W=new Writer(),pagesNum=W.alloc(),cp=makeCopier(W,doc,new Map(),null),pn=[];const font=W.add(['<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>']);
    const date=new Date().toISOString().slice(0,16).replace('T',' ');let idx=0;
    for(const pg of doc.pages){idx++;const b=doc.box(pg),bx=b.cb||b.mb,res=R(pg.inh.Resources);let cs=R(pg.dict.get('Contents'));cs=Array.isArray(cs)?cs:cs?[cs]:[];const parts=[];
      for(const r of cs){const s=R(r);if(s instanceof Stream){try{parts.push(await decodeStream(s));}catch(e){}}}let n=0;for(const p of parts)n+=p.length+1;const body=new Uint8Array(n);let q=0;for(const p of parts){body.set(p,q);q+=p.length;body[q++]=10;}
      const rn=W.alloc(),ro=[];ser(res instanceof Map?res:new Map(),ro,cp.mapRef);W.set(rn,ro);
      const fx=W.stream(`/Type /XObject /Subtype /Form /BBox [${bx.map(f).join(' ')}] /Resources ${rn} 0 R /Filter /FlateDecode`,await deflate(body));
      const w0=bx[2]-bx[0],h0=bx[3]-bx[1],rot=b.rot,vw=rot%180?h0:w0,vh=rot%180?w0:h0,PW=vw+2*space,PH=vh+2*space,tx=space,ty=space;
      const [x0,y0,x1,y1]=bx;let M=rot===90?[0,-1,1,0,-y0,x1]:rot===180?[-1,0,0,-1,x1,y1]:rot===270?[0,1,-1,0,y1,-x0]:[1,0,0,1,-x0,-y0];
      let sc=1,ox=tx,oy=ty;if(fill==='scale'&&bleed>0){sc=Math.max((vw+2*bleed)/vw,(vh+2*bleed)/vh);ox=tx-(vw*sc-vw)/2;oy=ty-(vh*sc-vh)/2;}
      M=[M[0]*sc,M[1]*sc,M[2]*sc,M[3]*sc,M[4]*sc+ox,M[5]*sc+oy];
      let t=`q ${f(tx-bleed)} ${f(ty-bleed)} ${f(vw+2*bleed)} ${f(vh+2*bleed)} re W n q ${M.map(f).join(' ')} cm /P Do Q Q\n`;
      t+='q 0.25 w 1 1 1 1 K 1 1 1 1 k\n';const L=5*MM,gap=bleed+2*MM;
      if(crop){for(const [cx,cy,sx,sy] of [[tx,ty,-1,-1],[tx+vw,ty,1,-1],[tx,ty+vh,-1,1],[tx+vw,ty+vh,1,1]]){t+=`${f(cx+sx*gap)} ${f(cy)} m ${f(cx+sx*(gap+L))} ${f(cy)} l S ${f(cx)} ${f(cy+sy*gap)} m ${f(cx)} ${f(cy+sy*(gap+L))} l S\n`;}}
      if(reg){const r=2.2*MM,dd=gap+L/2+.6*MM;for(const [cx,cy] of [[tx+vw/2,ty-dd],[tx+vw/2,ty+vh+dd],[tx-dd,ty+vh/2],[tx+vw+dd,ty+vh/2]]){const k=.5523*r;
        t+=`${f(cx+r)} ${f(cy)} m ${f(cx+r)} ${f(cy+k)} ${f(cx+k)} ${f(cy+r)} ${f(cx)} ${f(cy+r)} c ${f(cx-k)} ${f(cy+r)} ${f(cx-r)} ${f(cy+k)} ${f(cx-r)} ${f(cy)} c ${f(cx-r)} ${f(cy-k)} ${f(cx-k)} ${f(cy-r)} ${f(cx)} ${f(cy-r)} c ${f(cx+k)} ${f(cy-r)} ${f(cx+r)} ${f(cy-k)} ${f(cx+r)} ${f(cy)} c S ${f(cx-r*1.5)} ${f(cy)} m ${f(cx+r*1.5)} ${f(cy)} l S ${f(cx)} ${f(cy-r*1.5)} m ${f(cx)} ${f(cy+r*1.5)} l S\n`;}}
      t+='Q\n';
      if(bars){const s=Math.min(4.5*MM,(vw*.6)/12),y=ty+vh+gap+.5*MM,x=tx+vw/2-s*6-s*4;const C=[[1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1],[1,1,0,0],[0,1,1,0],[1,0,1,0],[0,0,0,.75],[0,0,0,.5],[0,0,0,.25]];
        if(x>tx+5*MM||vw>=60*MM){C.forEach((c,i)=>{t+=`${c.map(f).join(' ')} k ${f(tx+vw*.18+i*s)} ${f(y)} ${f(s)} ${f(s)} re f\n`;});}}
      if(info){const txt=`Raby PDF  page ${idx}/${doc.pages.length}  ${date}  trim ${Math.round(vw/MM)}x${Math.round(vh/MM)} mm  bleed ${+(bleed/MM).toFixed(1)} mm`;t+=`BT /F1 6 Tf 1 1 1 1 k ${f(tx)} ${f(Math.max(2,ty-gap-L-3*MM))} Td (${txt}) Tj ET\n`;}
      const cn=await zStream(W,t);
      pn.push(W.add([`<< /Type /Page /Parent ${pagesNum} 0 R /MediaBox [0 0 ${f(PW)} ${f(PH)}] /TrimBox [${f(tx)} ${f(ty)} ${f(tx+vw)} ${f(ty+vh)}] /BleedBox [${f(tx-bleed)} ${f(ty-bleed)} ${f(tx+vw+bleed)} ${f(ty+vh+bleed)}] /Resources << /XObject << /P ${fx} 0 R >> /Font << /F1 ${font} 0 R >> >> /Contents ${cn} 0 R >>`]));}
    await cp.flush();W.set(pagesNum,[`<< /Type /Pages /Kids [${pn.map(n=>n+' 0 R').join(' ')}] /Count ${pn.length} >>`]);
    const cat=W.add([`<< /Type /Catalog /Pages ${pagesNum} 0 R >>`]),inf=W.add(['<< /Producer (Raby PDF) >>']);const out=W.build(cat,inf);out.pages=pn.length;out.bleed=+(bleed/MM).toFixed(2);out.fill=fill;return out;}
  function pagesArg(v){if(v==null||v==='all')return A.items;if(v==='selected')return A.items.filter(it=>A.sel.has(it.id));const n=A.items.length,ids=new Set();String(v).split(/[,，]/).forEach(p=>{const q=p.trim().split('-').map(x=>x==='end'?n:+x);if(q.length>1){for(let i=q[0];i<=q[1];i++)ids.add(i-1);}else if(q[0])ids.add(q[0]-1);});return [...ids].filter(i=>i>=0&&i<n).sort((a,b)=>a-b).map(i=>A.items[i]);}
  window.pdfPrintMarks=marks;
  reg('export.printMarks','加印刷標記：裁切線、對位標記、色彩導表、頁面資訊、出血（做一份新的 PDF 給印刷廠，原本的不改）','bleed（公釐，預設 3）, fill（none＝出血區照原本、scale＝內容放大蓋滿出血）, crop, reg, bars, info（true／false）, pages, name, noDownload',async a=>{a=a||{};const b=await marks(a);if(!a.noDownload)download(b,(a.name||((A.files&&A.files[0]&&A.files[0].name||'raby').replace(/\.pdf$/i,'')+'-印刷標記'))+'.pdf');return{nocommit:true,result:{pages:b.pages,bleed:b.bleed,fill:b.fill,bytes:b.size}};});
  const KEY='raby_pdf_marks';const cfg=()=>{try{return Object.assign({bleed:3,fill:'none',crop:true,reg:true,bars:true,info:true},JSON.parse(localStorage.getItem(KEY)||'{}'));}catch(e){return{bleed:3,fill:'none',crop:true,reg:true,bars:true,info:true};}};
  function dlg(){if(!A.items.length)return toast('請先加入 PDF');const c=cfg(),d=document.createElement('dialog');d.className='pmDlg';d.style.cssText='background:var(--panel,#222);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:16px;padding:16px 18px;min-width:360px';
    d.innerHTML=`<h3 style="margin:0 0 8px">印刷標記</h3><div style="font-size:12px;color:var(--mut,#999);margin-bottom:8px">做一份新的 PDF 給印刷廠（原本的不會改）：紙張會變大，四邊多出裁切線和標記，成品尺寸寫在 TrimBox。</div>
    <div class="row"><label>出血 <input data-k="bleed" type="number" min="0" max="10" step="0.5" style="width:56px"> 公釐</label> <label>出血區 <select data-k="fill"><option value="none">照原本（頁面外沒東西就是白的）</option><option value="scale">內容稍微放大蓋滿</option></select></label></div>
    <div class="row" style="display:flex;flex-wrap:wrap;gap:10px"><label class="chk"><input data-k="crop" type="checkbox"> 裁切線</label><label class="chk"><input data-k="reg" type="checkbox"> 對位標記</label><label class="chk"><input data-k="bars" type="checkbox"> 色彩導表</label><label class="chk"><input data-k="info" type="checkbox"> 頁面資訊</label></div>
    <div style="font-size:12px;color:var(--mut,#999);margin:6px 0">「放大蓋滿」會把每頁邊緣裁掉出血那幾公釐，靠邊的字要留好安全距離。原本的連結、留言不會帶過去。</div><div style="display:flex;gap:8px;justify-content:flex-end"><button data-x>取消</button><button data-ok class="pri">做成 PDF</button></div>`;
    d.querySelectorAll('[data-k]').forEach(e=>{const k=e.dataset.k;if(e.type==='checkbox')e.checked=!!c[k];else e.value=c[k];});
    d.querySelector('[data-x]').onclick=()=>d.close();d.addEventListener('close',()=>d.remove());
    d.querySelector('[data-ok]').onclick=async()=>{const o={};d.querySelectorAll('[data-k]').forEach(e=>{const k=e.dataset.k;o[k]=e.type==='checkbox'?e.checked:e.type==='number'?+e.value:e.value;});try{localStorage.setItem(KEY,JSON.stringify(o));}catch(e){}
      const ok=d.querySelector('[data-ok]');ok.disabled=true;ok.textContent='製作中…';try{const r=await CMDS['export.printMarks'].run(o);toast(`已做好 ${r.result.pages} 頁，出血 ${r.result.bleed} 公釐`);d.close();}catch(e){toast(e.message);ok.disabled=false;ok.textContent='做成 PDF';}};
    document.body.append(d);d.showModal();}
  window.pdfPrintMarks.ui=dlg;
  const ref=document.getElementById('bImpose')||document.getElementById('bPreflight');if(ref){const b=document.createElement('button');b.id='bMarks';b.textContent='印刷標記';b.title='加裁切線、對位標記、色彩導表、出血，給印刷廠用';b.className=ref.className;b.onclick=dlg;ref.after(b);}
})();
/* v309 無障礙檢查＋朗讀（像 Acrobat 的「輔助工具檢查」和「朗讀」，做法自己寫）。
   檢查：文件標題、語言、結構標籤（我們匯出的檔沒有標籤，照實講）、每頁有沒有可讀的字（掃描檔）、書籤（20 頁以上）、Tab 順序、表單欄位說明、字能不能正確複製、圖片替代文字。
   能修的：標題（猜第一頁最大的字）、語言（看字裡中文多不多）、Tab 順序＝照結構（每頁 /Tabs /S），匯出時寫進去（A.a11y）。密碼「只能看和列印」也一律允許輔助工具讀字（P 加 bit 10）。 */
window.pdfA11y=(function(){
  if(!A.a11y)A.a11y={lang:'',tabs:false};
  const _ac=window.pdfAttachCat;window.pdfAttachCat=async function(W,items,opt,hasOl){const a=_ac?await _ac.apply(this,arguments):'';const L=(opt&&opt.a11y&&opt.a11y.lang)||(opt&&opt.a11y?srcLang(items):'');return a+(L&&/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(L)?` /Lang (${L})`:'');};
  const _ph=window.pdfPageHook;window.pdfPageHook=function(dict,opt,it){if(_ph)_ph.apply(this,arguments);if(opt&&opt.a11y&&opt.a11y.tabs)dict.set('Tabs',new Name('S'));};
  const pdfItems=()=>A.items.filter(it=>it.src&&it.src.type==='pdf');
  function srcLang(items){for(const it of items||[]){if(!it.src||it.src.type!=='pdf')continue;const d=it.src.page.doc;try{const root=d.res(d.trailer.get('Root')),l=root instanceof Map?root.get('Lang'):null;const t=l?txtOf(d.res(l)):'';if(t)return t;}catch(e){}}return'';}
  async function linesOf(it){try{return(await pageLines(it)).lines;}catch(e){return[];}}
  function guessLang(txt){const t=txt.replace(/\s/g,'');if(!t)return'';const cjk=(t.match(/[\u3400-\u9fff]/g)||[]).length,kana=(t.match(/[\u3040-\u30ff]/g)||[]).length,hang=(t.match(/[\uac00-\ud7af]/g)||[]).length,lat=(t.match(/[A-Za-z]/g)||[]).length;
    if(kana>t.length*.05)return'ja';if(hang>t.length*.1)return'ko';if(cjk>lat*.3){const simp=(t.match(/[这们来时说个为国会对学发现动经过开进还没样东车长门见问间实头题机关点体电话]/g)||[]).length,trad=(t.match(/[這們來時說個為國會對學發現動經過開進還沒樣東車長門見問間實頭題機關點體電話]/g)||[]).length;return simp>trad?'zh-CN':'zh-TW';}return lat?'en':'';}
  function guessTitle(L){let best=null;for(const l of L){if(l.inv||l.vert||Math.abs(l.sin)>.05)continue;const t=l.text.trim();if(t.length<2||t.length>80)continue;if(!best||l.size>best.size+.5)best=l;}return best?best.text.trim():'';}
  async function check(o){o=o||{};const R=[],add=(id,lv,t,fix)=>R.push({id,lv,t,fix:fix||null});const items=A.items;if(!items.length)throw new Error('請先加入檔案');
    const first=items[0]&&items[0].src&&items[0].src.type==='pdf'?await linesOf(items[0]):[];
    const T=String(A.meta&&A.meta.title||'').trim();if(T)add('title','ok',`文件標題：「${T}」（閱讀器和瀏覽器分頁會顯示它，不是檔名）`);else add('title','fail','沒有文件標題：螢幕閱讀器會念檔名',{title:guessTitle(first)||(A.files&&A.files[0]&&String(A.files[0].name||'').replace(/\.[^.]+$/,''))||'文件'});
    /* 每頁可讀的字 */let all='',noText=[],bad=0,imgs=0,pagesDone=0;const lim=Math.min(items.length,+o.maxPages||200);
    for(let i=0;i<lim;i++){const it=items[i];if(!it.src||it.src.type!=='pdf'){if(!it.src||!it.src.blank)noText.push(i+1);continue;}const L=await linesOf(it);const vis=L.filter(l=>!l.inv);const txt=L.map(l=>l.text).join(' ');all+=txt+' ';if(!txt.trim())noText.push(i+1);
      bad+=(txt.match(/\uFFFD/g)||[]).length;try{const r=await renderPage(it.src.page,.12,{rot:it.rot,annots:false,collect:true});imgs+=(r.imgs||[]).length;}catch(e){}pagesDone++;if(!vis.length&&L.length)all+='';}
    const lang=A.a11y.lang||srcLang(items);if(lang)add('lang','ok',`文件語言：${lang}${A.a11y.lang?'':'（沿用原檔）'}（螢幕閱讀器照這個語言發音）`);else add('lang','fail','沒有設定文件語言：螢幕閱讀器可能用錯的語言念',{lang:guessLang(all)||'zh-TW'});
    if(noText.length)add('text','fail',`${noText.length} 頁沒有可以讀的字（第 ${noText.slice(0,12).join('、')}${noText.length>12?'…':''} 頁），可能是掃描檔或圖片：要先文字辨識，螢幕閱讀器才念得出來`);else add('text','ok','每一頁都有可以讀的字');
    if(bad)add('uni','warn',`有 ${bad} 個字對不到正確的文字（複製出來或念出來會是亂碼），通常是原檔字型沒有對照表`);else add('uni','ok','字都能正確對到文字（可以複製、念）');
    const tagged=new Set();for(const it of pdfItems()){const d=it.src.page.doc;if(tagged.has(d))continue;try{const root=d.res(d.trailer.get('Root'));if(root instanceof Map&&root.get('StructTreeRoot'))tagged.add(d);}catch(e){}}
    add('tags','warn',tagged.size?'原本的檔案有結構標籤（標題、段落、表格、閱讀順序），匯出後標籤會不見：要完整無障礙請保留原檔，或在 Word 用「另存 PDF（含標籤）」重新產生':'沒有結構標籤：螢幕閱讀器照內容順序念，標題、表格、清單分不出來（這裡還不能加標籤，要從 Word 原檔匯出有標籤的 PDF）');
    if(imgs)add('alt','warn',`有 ${imgs} 張圖片沒有替代文字（替代文字要放在結構標籤裡，這裡還做不到）`);
    const ol=window.pdfOutlineTree?(()=>{try{return pdfOutlineTree(items,{...A}).length;}catch(e){return 0;}})():0;if(items.length>20&&!ol)add('bm','warn',`有 ${items.length} 頁但沒有書籤：長文件要有書籤才好跳（右邊「書籤」區加，或做目錄頁）`);else add('bm','ok',items.length>20?'有書籤':'頁數不多，不一定要書籤');
    let nf=0,noTU=0;for(const d of new Set(pdfItems().map(it=>it.src.page.doc))){const f=formOf(d);if(!f)continue;for(const x of f.fields){if(x.ft==='push')continue;nf++;let tu=null;try{const fd=x.ref?d.res(x.ref):null;tu=fd instanceof Map?fd.get('TU'):null;}catch(e){}if(!tu)noTU++;}}
    for(const it of items)for(const m of it.marks||[])if(m.k==='fld'){nf++;noTU++;}
    if(nf){if(noTU)add('tu','warn',`${noTU} 個表單欄位沒有說明文字（螢幕閱讀器只會念欄位名稱）`);else add('tu','ok','表單欄位都有說明');}
    const srcTabs=pdfItems().length&&pdfItems().every(it=>{const t=it.src.page.dict.get('Tabs');return t instanceof Name&&t.s==='S';});if(A.a11y.tabs||srcTabs)add('tabs','ok','Tab 順序：照文件結構'+(A.a11y.tabs?'':'（沿用原檔）'));else add('tabs','warn','沒有設定 Tab 順序（按 Tab 在連結、表單欄位之間跳的順序可能亂跳）',{tabs:true});
    add('sec','ok','密碼保護不會擋螢幕閱讀器（「只能看和列印」也允許輔助工具讀字）');
    const sc={fail:0,warn:0,ok:0};R.forEach(x=>{if(sc[x.lv]!=null)sc[x.lv]++;});return{items:R,score:sc,pages:pagesDone,fixable:R.filter(x=>x.fix).length};}
  function fix(r,which){const done=[];for(const x of r.items){if(!x.fix)continue;if(which&&!which.includes(x.id))continue;if(x.fix.title!=null&&!String(A.meta.title||'').trim()){A.meta={...A.meta,title:x.fix.title};done.push('標題');}if(x.fix.lang){A.a11y={...A.a11y,lang:x.fix.lang};done.push('語言');}if(x.fix.tabs){A.a11y={...A.a11y,tabs:true};done.push('Tab 順序');}}return done;}
  reg('a11y.check','無障礙檢查：標題、語言、標籤、掃描頁、書籤、Tab 順序、表單說明、亂碼字','maxPages（最多檢查幾頁，預設 200）、show（true＝跳出報告）',async a=>{const r=await check(a||{});if(a&&a.show)show(r);return{nocommit:true,result:r};});
  reg('a11y.fix','無障礙：把能修的修好（標題、語言、Tab 順序），匯出時寫進檔案','which（["title","lang","tabs"]，不給＝全部）、title、lang（例如 zh-TW、en）',async a=>{a=a||{};const r=await check({});if(a.title)r.items.find(x=>x.id==='title').fix={title:String(a.title)};if(a.lang){const l=r.items.find(x=>x.id==='lang');l.fix={lang:String(a.lang)};if(A.a11y.lang)A.a11y={...A.a11y,lang:String(a.lang)};}
    const done=fix(r,a.which);return{nocommit:true,result:{fixed:done,title:A.meta.title,lang:A.a11y.lang,tabs:A.a11y.tabs}};});
  /* 朗讀：照內容順序念（看不見的辨識字也念），用瀏覽器內建的語音 */
  const RD={on:false,q:[],page:0};
  async function textOfPage(i){const it=A.items[i];if(!it||!it.src||it.src.type!=='pdf')return'';const L=await linesOf(it);return L.map(l=>l.text.trim()).filter(Boolean).join('\n');}
  function voices(){try{return speechSynthesis.getVoices().map(v=>({name:v.name,lang:v.lang}));}catch(e){return[];}}
  async function read(o){o=o||{};stop();const from=Math.max(0,(+o.page||1)-1),to=o.toEnd?A.items.length:from+1;const chunks=[];for(let i=from;i<to;i++){const t=await textOfPage(i);if(t)chunks.push({page:i+1,t});}
    if(!chunks.length)throw new Error('這幾頁沒有可以念的字（掃描檔要先文字辨识）'.replace('识','識'));RD.on=true;RD.q=chunks;
    const lang=A.a11y.lang||guessLang(chunks.map(c=>c.t).join(' '))||'zh-TW';if(typeof speechSynthesis==='undefined')return{pages:chunks.map(c=>c.page),chars:chunks.reduce((s,c)=>s+c.t.length,0),spoken:false};
    const vs=speechSynthesis.getVoices(),v=(o.voice&&vs.find(x=>x.name===o.voice))||vs.find(x=>x.lang&&x.lang.replace('_','-').toLowerCase()===lang.toLowerCase())||vs.find(x=>x.lang&&x.lang.toLowerCase().startsWith(lang.slice(0,2).toLowerCase()));
    for(const c of chunks)for(const part of c.t.split(/(?<=[。！？.!?\n])/)){const s=part.trim();if(!s)continue;const u=new SpeechSynthesisUtterance(s);u.lang=lang;if(v)u.voice=v;u.rate=Math.max(.5,Math.min(2,+o.rate||1));u.onstart=()=>{RD.page=c.page;const e=document.getElementById('rdNow');if(e)e.textContent=`正在念第 ${c.page} 頁`;};speechSynthesis.speak(u);}
    return{pages:chunks.map(c=>c.page),chars:chunks.reduce((s,c)=>s+c.t.length,0),lang,voice:v?v.name:'',spoken:true};}
  function stop(){RD.on=false;try{speechSynthesis.cancel();}catch(e){}const e=document.getElementById('rdNow');if(e)e.textContent='';}
  reg('read.aloud','朗讀：用電腦的語音念出頁面上的字','page（從第幾頁，預設 1）、toEnd（true＝一直念到最後）、rate（速度 0.5-2）、voice（語音名稱）',async a=>({nocommit:true,result:await read(a||{})}));
  reg('read.stop','停止朗讀','',()=>{stop();return{nocommit:true,result:true};});
  reg('read.voices','電腦裡可以用的語音','',()=>({nocommit:true,result:voices()}));
  reg('read.text','取出某一頁要念的字（照內容順序）','page',async a=>({nocommit:true,result:await textOfPage(Math.max(0,(+(a&&a.page)||1)-1))}));
  /* 報告視窗 */
  function show(r){document.querySelectorAll('dialog.a11yDlg').forEach(d=>d.remove());const dl=document.createElement('dialog');dl.className='a11yDlg';dl.style.cssText='max-width:640px;width:92vw;background:var(--panel,#222);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:14px;padding:16px';
    const h=document.createElement('h3');h.textContent=`無障礙檢查：${r.score.fail} 個要修、${r.score.warn} 個提醒、${r.score.ok} 個通過`;h.style.margin='0 0 10px';dl.append(h);
    const ul=document.createElement('div');const IC={ok:'✅',warn:'⚠️',fail:'❌'};for(const x of r.items){const row=document.createElement('div');row.style.cssText='display:flex;gap:8px;align-items:flex-start;margin:6px 0;font-size:13px;line-height:1.5';const ic=document.createElement('span');ic.textContent=IC[x.lv]||'•';const t=document.createElement('span');t.textContent=x.t+(x.fix?(x.fix.title!=null?`（建議：「${x.fix.title}」）`:x.fix.lang?`（建議：${x.fix.lang}）`:''):'');row.append(ic,t);ul.append(row);}dl.append(ul);
    const bar=document.createElement('div');bar.style.cssText='display:flex;gap:8px;justify-content:flex-end;margin-top:12px;flex-wrap:wrap';
    if(r.fixable){const b=document.createElement('button');b.id='a11yFix';b.className='pri';b.textContent=`修好能修的（${r.fixable} 項）`;b.onclick=async()=>{const done=fix(r);toast(done.length?`已設定：${done.join('、')}，匯出時會寫進檔案`:'沒有要修的');dl.close();dl.remove();try{show(await check({}));}catch(e){}};bar.append(b);}
    const rd=document.createElement('button');rd.id='a11yRead';rd.textContent='朗讀這份文件…';rd.onclick=()=>{dl.close();dl.remove();readUI();};bar.append(rd);
    const c=document.createElement('button');c.textContent='關閉';c.onclick=()=>{dl.close();dl.remove();};bar.append(c);dl.append(bar);document.body.append(dl);dl.showModal();}
  function readUI(){document.querySelectorAll('.rdPan').forEach(d=>d.remove());const p=document.createElement('div');p.className='rdPan';p.style.cssText='position:fixed;right:16px;bottom:16px;z-index:60;background:var(--panel,#222);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:14px;padding:12px;box-shadow:0 8px 30px #0008;font-size:13px;width:280px';
    const t=document.createElement('div');t.textContent='朗讀';t.style.cssText='font-weight:600;margin-bottom:8px';p.append(t);
    const row=(lab,elx)=>{const r=document.createElement('div');r.style.cssText='display:flex;gap:6px;align-items:center;margin:5px 0';const s=document.createElement('span');s.textContent=lab;s.style.minWidth='52px';r.append(s,elx);p.append(r);};
    const pg=document.createElement('input');pg.type='number';pg.min=1;pg.max=A.items.length;pg.value=Math.max(1,(A.items.findIndex(it=>A.sel.has(it.id))+1)||1);pg.id='rdPage';pg.style.width='64px';row('從第幾頁',pg);
    const rt=document.createElement('select');rt.id='rdRate';[['.8','慢'],['1','一般'],['1.3','快'],['1.6','很快']].forEach(([v,l])=>{const o=document.createElement('option');o.value=v;o.textContent=l;rt.append(o);});rt.value=localStorage.getItem('raby_pdf_rdrate')||'1';rt.onchange=()=>{localStorage.setItem('raby_pdf_rdrate',rt.value);rt.blur();};row('速度',rt);
    const vs=document.createElement('select');vs.id='rdVoice';const fillV=()=>{vs.textContent='';const o0=document.createElement('option');o0.value='';o0.textContent='自動（照文件語言）';vs.append(o0);voices().forEach(v=>{const o=document.createElement('option');o.value=v.name;o.textContent=`${v.name}（${v.lang}）`;vs.append(o);});};fillV();try{speechSynthesis.onvoiceschanged=fillV;}catch(e){}vs.style.maxWidth='190px';row('語音',vs);
    const now=document.createElement('div');now.id='rdNow';now.style.cssText='min-height:18px;opacity:.75;margin:4px 0';p.append(now);
    const bar=document.createElement('div');bar.style.cssText='display:flex;gap:6px;flex-wrap:wrap';const mk=(id,l,f)=>{const b=document.createElement('button');b.id=id;b.textContent=l;b.onclick=f;bar.append(b);return b;};
    mk('rdThis','念這一頁',async()=>{try{await read({page:+pg.value,rate:+rt.value,voice:vs.value});}catch(e){toast(e.message);}});mk('rdAll','念到最後',async()=>{try{await read({page:+pg.value,toEnd:true,rate:+rt.value,voice:vs.value});}catch(e){toast(e.message);}});
    mk('rdStop','停止',()=>stop());mk('rdClose','關閉',()=>{stop();p.remove();});p.append(bar);
    const hint=document.createElement('div');hint.style.cssText='font-size:11px;opacity:.6;margin-top:6px';hint.textContent='用電腦內建的語音，照字在檔案裡的順序念（多欄排版可能跳著念）。';p.append(hint);document.body.append(p);}
  const ref=document.getElementById('bPreflight');if(ref){const b=document.createElement('button');b.id='bA11y';b.textContent='無障礙檢查';b.title='檢查螢幕閱讀器能不能正確念這份文件，能修的一鍵修好，也可以朗讀';b.onclick=async()=>{try{toast('檢查中…');show(await check({}));}catch(e){toast(e.message);}};ref.after(b);}
  return{check,fix,read,stop,readUI,guessLang};
})();

/* ===== v315 權限設定（不用密碼也能打開，限制列印／修改／複製，用權限密碼解開） ===== */
function pdfPermP(o){let P=(0xFFFFF0C0|0)|0x200;/* 7、8、13-32 位一定是 1；第 10 位＝螢幕閱讀器可以讀字 */
  const pr=o.print||'high';if(pr==='low'||pr==='high')P|=0x4;if(pr==='high')P|=0x800;
  const ch=o.change||'none';if(ch==='pages')P|=0x400;else if(ch==='forms')P|=0x100;else if(ch==='comments')P|=0x100|0x20;else if(ch==='any')P|=0x8|0x20|0x100|0x400;
  if(o.copy)P|=0x10;return P|0;}
(function(){
  const PR={high:'可以列印',low:'只能低解析列印',none:'不准列印'},CH={none:'不准修改',pages:'只能插入、刪除、旋轉頁面',forms:'只能填表單和簽名',comments:'可以填表單、加註解',any:'可以修改（不能取出頁面）'};
  function norm(p){if(!p)return null;const o={owner:String(p.owner||p.ownerPassword||''),print:p.print||'high',change:p.change||'none',copy:!!p.copy};
    if(!PR[o.print])throw new Error('print 要 high／low／none');if(!CH[o.change])throw new Error('change 要 none／pages／forms／comments／any');if(!o.owner)throw new Error('要設一個權限密碼（之後用它解開限制）');return o;}
  function ui(){if(!$('#permOn'))return null;if(!$('#permOn').checked)return null;return{owner:$('#permPw').value,print:$('#permPrint').value,change:$('#permChg').value,copy:$('#permCopy').checked};}
  const _m=makeOutPDF;
  makeOutPDF=async function(o){o=o||{};let perm=o.perm||o.permissions||ui();if(!perm)return _m.apply(this,arguments);perm=norm(perm);
    if(o.pdfa)throw new Error('長期保存格式（PDF/A）不能加密，請取消權限設定或 PDF/A 其中一個');
    const pw=o.password||'';if(pw&&pw===perm.owner)throw new Error('權限密碼要跟打開密碼不一樣，不然打開的人就有全部權限');
    const r=await _m.call(this,{...o,password:'',lock:false,perm:null,permissions:null});const blob=await encryptPDF(r.blob,pw,perm);
    const msg=r.msg.replace(/，打開要輸入密碼.*$/,'')+(pw?'，打開要輸入密碼':'，不用密碼就能打開')+`；限制：${PR[perm.print]}、${CH[perm.change]}、${perm.copy?'可以複製文字':'不准複製文字'}（用權限密碼可以解開）`;
    blob.perm={...perm,owner:undefined,P:pdfPermP(perm)};return{blob,msg};};
  /* 介面：放在「只能看和列印」那列下面 */
  function addUI(){const lk=$('#pwLock');if(!lk||$('#permOn'))return;const row=lk.closest('.row'),box=el('div','permBox');
    box.innerHTML=`<div class="row"><label class="chk" title="像 Acrobat 的「權限」：別人不用密碼就能打開看，但不能照你的設定列印、修改、複製"><input type="checkbox" id="permOn"> 設定權限（限制列印、修改、複製）…</label></div>
    <div id="permOpts" hidden style="padding-left:18px">
      <div class="row"><label>權限密碼</label><input id="permPw" type="password" autocomplete="new-password" placeholder="解開限制用，跟打開密碼要不一樣" style="flex:1;user-select:text"></div>
      <div class="row"><label>列印</label><select id="permPrint" style="flex:1">${Object.entries(PR).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></div>
      <div class="row"><label>修改</label><select id="permChg" style="flex:1">${Object.entries(CH).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></div>
      <div class="row"><label class="chk"><input type="checkbox" id="permCopy"> 可以複製文字和圖片</label></div>
      <div class="hint">打開密碼可以不填（不填＝誰都能打開看）。限制是 PDF 標準的權限，Acrobat、Chrome 等大部分閱讀器會照做，但有些軟體會不理它，不能當成真正的保密；要保密請設打開密碼。</div></div>`;
    row.after(box);$('#permOn').onchange=()=>{$('#permOpts').hidden=!$('#permOn').checked;if($('#permOn').checked&&lk.checked){lk.checked=false;}};lk.addEventListener('change',()=>{if(lk.checked&&$('#permOn').checked){$('#permOn').checked=false;$('#permOpts').hidden=true;}});}
  addUI();
  window.pdfPerm={norm,P:o=>pdfPermP(norm(o))};
  reg('export.permissions','匯出有權限限制的 PDF（不用密碼也能打開，但限制列印／修改／複製）','owner（權限密碼）, print（high／low／none）, change（none／pages／forms／comments／any）, copy（true／false）, password（打開密碼，可省略）, compress, name, noDownload',async a=>{a=a||{};if(!A.items.length)throw new Error('還沒有加入任何檔案');
    const perm=norm({owner:a.owner,print:a.print,change:a.change,copy:a.copy});const{blob,msg}=await makeOutPDF({compress:a.compress||'none',password:a.password||'',perm,formFlat:!!a.formFlat});
    if(!a.noDownload)download(blob,(a.name||'raby-pdf')+'-'+stamp()+'.pdf');window.__pdfLast={blob,msg};toast(msg);return{nocommit:true,result:{bytes:blob.size,P:blob.perm.P,msg}};});
})();
/* v321 表單欄位的格式、計算（像 Acrobat 準備表單裡文字欄位的「格式」「計算」「驗證」，做法自己寫）：
   自己做的文字欄位記號（k:'fld'）多 fmt＝{t:'num'|'cur'|'pct'|'date',dec,sep,sym,date,min,max}、calc＝{op:'sum'|'prod'|'avg'|'min'|'max',of:[欄位名稱]} 或 {expr:'數量*單價'}。
   匯出時寫成標準的表單動作（/AA 的 /F 格式、/K 打字檢查、/V 範圍、/C 計算，用 Acrobat 內建的 AFNumber_Format、AFSimple_Calculate…），
   AcroForm /CO＝計算順序（照相依關係排，被用到的先算）。有計算的欄位設成唯讀（/Ff 1）。 */
(function(){
  const js=s=>`<< /S /JavaScript /JS ${pdfText(s)} >>`,q=s=>JSON.stringify(String(s));
  const OPS={sum:'SUM',prod:'PRD',avg:'AVG',min:'MIN',max:'MAX'},ON={sum:'加總',prod:'相乘',avg:'平均',min:'最小',max:'最大'};
  function tokens(expr){const out=[];const re=/\s*([+\-*/()])\s*|\s*(\d+(?:\.\d+)?)\s*|\s*([^+\-*/()]+?)\s*(?=[+\-*/()]|$)/gy;let m,last=0;expr=String(expr).trim();
    while(last<expr.length&&(m=re.exec(expr))){if(m[0]==='')break;last=re.lastIndex;out.push(m[1]?{op:m[1]}:m[2]?{num:m[2]}:{name:m[3].trim()});}if(last<expr.length)throw new Error('看不懂的公式：'+expr);return out;}
  const depsOf=c=>!c?[]:c.of?c.of.slice():tokens(c.expr).filter(t=>t.name).map(t=>t.name);
  function calcJS(c){if(c.of)return`AFSimple_Calculate(${q(OPS[c.op])}, new Array(${c.of.map(q).join(', ')}));`;
    return'event.value = '+tokens(c.expr).map(t=>t.op?t.op:t.num?t.num:`AFMakeNumber(this.getField(${q(t.name)}).value)`).join(' ')+';';}
  window.pdfFldAA=m=>{if(m.k!=='fld'||(m.ft&&m.ft!=='text'&&m.ft!=='multi'))return'';const f=m.fmt,c=m.calc,a=[];if(!f&&!c)return'';
    if(f){const d=Math.max(0,Math.min(6,f.dec==null?(f.t==='pct'?0:2):+f.dec|0)),sp=f.sep===false?1:0;
      if(f.t==='num'||f.t==='cur'){const cur=f.t==='cur'?(f.sym||'NT$'):'';a.push('/F '+js(`AFNumber_Format(${d}, ${sp}, 0, 0, ${q(cur)}, true);`),'/K '+js(`AFNumber_Keystroke(${d}, ${sp}, 0, 0, ${q(cur)}, true);`));}
      else if(f.t==='pct')a.push('/F '+js(`AFPercent_Format(${d}, ${sp});`),'/K '+js(`AFPercent_Keystroke(${d}, ${sp});`));
      else if(f.t==='date'){const p=f.date||'yyyy/mm/dd';a.push('/F '+js(`AFDate_FormatEx(${q(p)});`),'/K '+js(`AFDate_KeystrokeEx(${q(p)});`));}
      if(f.min!=null||f.max!=null)a.push('/V '+js(`AFRange_Validate(${f.min!=null}, ${f.min!=null?+f.min:0}, ${f.max!=null}, ${f.max!=null?+f.max:0});`));}
    if(c)a.push('/C '+js(calcJS(c)));return' /AA << '+a.join(' ')+' >>';};
  function fields(){const o=[];A.items.forEach((it,pi)=>(it.marks||[]).forEach((m,mi)=>{if(m.k==='fld')o.push({it,pi,mi,m});}));return o;}
  function order(list){const by=new Map(list.map(x=>[x.name,x])),done=new Set(),out=[],vis=new Set();const all=fields();
    const go=(nm,stack)=>{if(done.has(nm))return;if(stack.has(nm))throw new Error('計算繞圈了：'+[...stack,nm].join(' → '));const f=all.find(x=>x.m.name===nm);stack.add(nm);for(const d of depsOf(f&&f.m.calc))go(d,stack);stack.delete(nm);done.add(nm);if(by.has(nm))out.push(by.get(nm));};
    list.forEach(x=>go(x.name,new Set()));return out;}
  window.pdfFldCO=list=>{try{return' /CO ['+order(list).map(x=>x.n+' 0 R').join(' ')+']';}catch(e){return' /CO ['+list.map(x=>x.n+' 0 R').join(' ')+']';}};
  function find(name){const f=fields().filter(x=>x.m.name===name);if(!f.length)throw new Error('找不到叫「'+name+'」的欄位（只有自己做的表單欄位可以設格式和計算）');const t=f.find(x=>x.m.ft==='text'||x.m.ft==='multi'||!x.m.ft);if(!t)throw new Error('「'+name+'」不是文字欄位');return t;}
  function put(t,patch){const list=t.it.marks.slice(),m={...list[t.mi]};for(const[k,v]of Object.entries(patch)){if(v==null)delete m[k];else m[k]=v;}list[t.mi]=m;t.it.marks=list;return m;}
  function setFormat(a){const t=find(a.name);const tt={number:'num',num:'num',數字:'num',currency:'cur',cur:'cur',金額:'cur',percent:'pct',pct:'pct',百分比:'pct',date:'date',日期:'date',none:null,'':null}[a.format==null?'':a.format];
    if(tt===undefined)throw new Error('格式要是 number／currency／percent／date／none');if(!tt){put(t,{fmt:null});return{name:a.name,format:'none'};}
    const f={t:tt};if(a.decimals!=null)f.dec=Math.max(0,Math.min(6,+a.decimals|0));if(a.sep===false)f.sep=false;if(tt==='cur')f.sym=a.currency!=null?String(a.currency).slice(0,6):'NT$';if(tt==='date')f.date=a.pattern||'yyyy/mm/dd';
    if(a.min!=null&&a.min!=='')f.min=+a.min;if(a.max!=null&&a.max!=='')f.max=+a.max;put(t,{fmt:f});return{name:a.name,format:f};}
  function setCalc(a){const t=find(a.name);const op=a.op||(a.expr?'expr':null);if(!op||op==='none'){put(t,{calc:null});return{name:a.name,calc:'none'};}
    let c;if(op==='expr'||a.expr){c={expr:String(a.expr)};tokens(c.expr);}else{if(!OPS[op])throw new Error('op 要是 sum／prod／avg／min／max 或給 expr');let of=a.of;if(typeof of==='string')of=of.split(/[,，、]/).map(s=>s.trim()).filter(Boolean);if(!of||!of.length)throw new Error('要給 of（用哪些欄位）');c={op,of};}
    const names=new Set(fields().map(x=>x.m.name));for(const d of depsOf(c)){if(!names.has(d))throw new Error('沒有叫「'+d+'」的欄位');if(d===a.name)throw new Error('不能用自己算自己');}
    const old=t.m.calc;put(t,{calc:c});try{order(fields().filter(x=>x.m.calc).map(x=>({name:x.m.name})));}catch(e){put(t,{calc:old||null});throw e;}return{name:a.name,calc:c};}
  function preview(values){const F=fields().filter(x=>x.m.ft!=='check'&&x.m.ft!=='radio'&&x.m.ft!=='combo'),v={...values};const num=x=>{const n=parseFloat(String(x==null?'':x).replace(/[^\d.\-]/g,''));return isFinite(n)?n:0;};
    const calcs=order(F.filter(x=>x.m.calc).map(x=>({name:x.m.name,m:x.m})));for(const c of calcs){const k=c.m.calc;let r;
      if(k.of){const a=k.of.map(n=>num(v[n]));r=k.op==='sum'?a.reduce((s,x)=>s+x,0):k.op==='prod'?a.reduce((s,x)=>s*x,1):k.op==='avg'?a.reduce((s,x)=>s+x,0)/(a.length||1):k.op==='min'?Math.min(...a):Math.max(...a);}
      else{const ex=tokens(k.expr).map(t=>t.op||t.num||String(num(v[t.name]))).join('');r=Function('"use strict";return ('+ex.replace(/[^\d.+\-*/() ]/g,'')+')')();}
      v[c.name]=Math.round(r*1e6)/1e6;}const fmt=(m,x)=>{const f=m.fmt;if(!f||x===''||x==null)return x;const n=num(x),d=f.dec==null?(f.t==='pct'?0:2):f.dec;
      const s=f.t==='pct'?(n*100).toFixed(d):n.toFixed(d);const p=s.split('.');if(f.sep!==false)p[0]=p[0].replace(/\B(?=(\d{3})+(?!\d))/g,',');const t=p.join('.');return f.t==='cur'?(f.sym||'NT$')+t:f.t==='pct'?t+'%':f.t==='date'?x:t;};
    const out={};F.forEach(x=>{if(v[x.m.name]!==undefined)out[x.m.name]=fmt(x.m,v[x.m.name]);});return out;}
  window.pdfFldCalc={setFormat,setCalc,preview,fields:()=>fields().map(x=>({name:x.m.name,type:x.m.ft||'text',page:x.pi+1,format:x.m.fmt||null,calc:x.m.calc||null}))};
  reg('form.fieldFormat','表單欄位格式：數字、金額、百分比、日期（自己做的文字欄位）','name, format（number／currency／percent／date／none）, decimals, sep（false＝不加千分位）, currency（預設 NT$）, pattern（日期，預設 yyyy/mm/dd）, min, max（數字範圍檢查）',a=>{const r=setFormat(a||{});A._lbl='欄位格式';return r;});
  reg('form.fieldCalc','表單欄位自動計算（加總、相乘、平均、最小、最大，或公式）','name, op（sum／prod／avg／min／max／none）, of（欄位名稱陣列或用逗號隔開）, expr（例如 數量*單價，可用 + - * / 括號和數字）',a=>{const r=setCalc(a||{});A._lbl='欄位計算';return r;});
  reg('form.calcPreview','試算：給一些欄位的值，看計算欄位會變多少（照匯出後的格式顯示）','values（{欄位名稱:值}）',a=>({nocommit:true,result:preview(a&&a.values||{})}));
  reg('form.fieldList','列出自己做的表單欄位（含格式和計算）','',()=>({nocommit:true,result:window.pdfFldCalc.fields()}));
  // 介面：做表單欄位時點兩下文字欄位＝選要改名字、格式或計算
  {const _c=commit;commit=function(){const r=_c.apply(this,arguments);if(A._lbl){try{const H=RABY_HIST.list(),h=H[RABY_HIST.cur()];if(h)h.label=A._lbl;window.rabyHist&&rabyHist.refresh();}catch(e){}A._lbl=null;}return r;};}
  let _frT=0;document.addEventListener('dblclick',e=>{if(!E.on||Date.now()-_frT<700)return;const mk=[...document.querySelectorAll('#edOv .mk.mk-fld')].find(d=>{const r=d.getBoundingClientRect();return e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;});if(!mk)return;e.preventDefault();fldRename(+mk.dataset.i);},true);
  const _fr=fldRename;fldRename=async function(idx){_frT=Date.now();const it=A.items[E.i],m=it&&it.marks[idx];if(!m||!(m.ft==='text'||m.ft==='multi'||!m.ft))return _fr.apply(this,arguments);
    const fd=m.fmt?({num:'數字',cur:'金額',pct:'百分比',date:'日期'})[m.fmt.t]:'沒有',cd=m.calc?(m.calc.expr||ON[m.calc.op]+' '+m.calc.of.join('、')):'沒有';
    const w=await rabyChoose('「'+m.name+'」要改什麼？',[['name','名字',''],['fmt','格式（數字、金額、百分比、日期）','目前：'+fd],['calc','自動計算（加總、公式）','目前：'+cd],['try','試算看看','']]);if(!w)return;
    try{if(w==='name')return _fr.apply(this,arguments);
      if(w==='fmt'){const t=await rabyChoose('格式',[['number','數字（1,234.00）'],['currency','金額（NT$1,234）'],['percent','百分比（12%）'],['date','日期（2026/12/22）'],['none','不設格式']]);if(!t)return;const a={name:m.name,format:t};
        if(t==='number'||t==='currency'||t==='percent'){const d=await rabyAsk('小數幾位？',t==='currency'?'0':t==='percent'?'0':'2');if(d==null)return;a.decimals=+d;if(t==='currency'){const c=await rabyAsk('貨幣符號','NT$');if(c==null)return;a.currency=c;}
          const rg=await rabyAsk('限制範圍（例如 0-100，空白＝不限制）','');if(rg){const mm=String(rg).match(/^\s*(-?[\d.]+)?\s*[-~～]\s*(-?[\d.]+)?\s*$/);if(mm){if(mm[1]!=null)a.min=+mm[1];if(mm[2]!=null)a.max=+mm[2];}}}
        else if(t==='date'){const p=await rabyChoose('日期樣子',[['yyyy/mm/dd','2026/12/22'],['yyyy-mm-dd','2026-12-22'],['mm/dd/yyyy','12/22/2026'],['dd/mm/yyyy','22/12/2026']]);if(!p)return;a.pattern=p;}
        setFormat(a);A._lbl='欄位格式';commit();renderMarksDom();toast('已設定格式（在 Acrobat、瀏覽器等支援表單的閱讀器裡打字會自動變成這個樣子）');}
      if(w==='calc'){const names=fields().map(x=>x.m.name).filter(n=>n!==m.name);const op=await rabyChoose('怎麼算？',[['sum','加總（幾個欄位相加）'],['prod','相乘'],['avg','平均'],['min','最小'],['max','最大'],['expr','自己打公式（例如 數量*單價）'],['none','不計算']]);if(!op)return;
        if(op==='none'){setCalc({name:m.name,op:'none'});}else if(op==='expr'){const e=await rabyAsk('公式（欄位名稱、+ - * /、括號、數字）。可以用的欄位：'+names.join('、'),m.calc&&m.calc.expr||'');if(!e)return;setCalc({name:m.name,expr:e});}
        else{const e=await rabyAsk('用哪些欄位（用逗號隔開）。可以用的欄位：'+names.join('、'),m.calc&&m.calc.of?m.calc.of.join(','):'');if(!e)return;setCalc({name:m.name,op,of:e});}A._lbl='欄位計算';commit();renderMarksDom();toast('已設定計算：別的欄位填好，這格會自動算（這格變成唯讀）');}
      if(w==='try'){const F=fields().filter(x=>!x.m.calc&&(x.m.ft==='text'||x.m.ft==='multi'||!x.m.ft)).map(x=>x.m.name);const s=await rabyAsk('給幾個欄位的值試算（例如 '+F.slice(0,3).map((n,i)=>n+'='+(i+2)).join(', ')+'）','');if(!s)return;
        const v={};String(s).split(/[,，]/).forEach(p=>{const k=p.split(/[=＝:：]/);if(k.length===2)v[k[0].trim()]=k[1].trim();});const r=preview(v);toast(Object.entries(r).map(([k,x])=>k+'＝'+x).join('、'));}}
    catch(e){toast(e.message);}};
  // 畫面：有格式或計算的欄位標小字
  const _rd=renderMarksDom;renderMarksDom=function(){const r=_rd.apply(this,arguments);try{if(!E.on)return r;const it=A.items[E.i];document.querySelectorAll('#edOv [data-i]').forEach(d=>{const i=+d.dataset.i,m=it&&it.marks[i];if(!m||m.k!=='fld'||!(m.fmt||m.calc))return;if(d.querySelector('.fcTag'))return;const t=el('span','fcTag',(m.calc?'Σ ':'')+(m.fmt?({num:'123',cur:'$',pct:'%',date:'日期'})[m.fmt.t]:''));t.style.cssText='position:absolute;right:2px;top:1px;font-size:9px;color:#1c7ed6;pointer-events:none';d.append(t);});}catch(e){}return r;};
})();
/* v327 文字框留言（像 Acrobat 留言工具的「文字方塊」「說明框」，做法自己寫）：編輯畫面「文字框」模式，在頁面上拖一個框（點一下＝預設大小）就打字；選「有箭頭的說明框」時，按下的地方＝箭頭尖，放開的地方＝框。
   記號 {k:'ftx',cx,cy,w,h（頁面 pt，PDF 座標 y 往上）,text,fs（字級 pt）,tc（字色）,bc（框線色，''＝沒框）,bg（底色，''＝透明）,cl:[x,y]（箭頭尖，可沒有）}。
   框是一般記號的 div，所以拖曳移動、拉右下角改大小、Delete 都照原本；點兩下改字（多行），選取時上面有小工具列（字大小、顏色、底色、箭頭）。字太多時框自動長高。
   匯出成真的 /FreeText 註解（說明框用 /IT /FreeTextCallout /CL，箭頭 /LE /OpenArrow），/Contents＝文字（Acrobat 留言清單看得到、可回覆），外觀是 4 倍解析的圖片（中文才顯示得出來）＋向量箭頭線。 */
(function(){
  const PAD=4,LH=1.3;const FONT='"Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif';
  const COLS=[['#111111','黑'],['#e11d48','紅'],['#2563eb','藍'],['#16a34a','綠'],['#f59e0b','橘']],BGS=[['#fffbe6','淡黃'],['#ffffff','白'],['#e0f2fe','淡藍'],['','透明']];
  const mc=document.createElement('canvas').getContext('2d');
  function wrap(g,text,maxW){const out=[];for(const para of String(text||'').split('\n')){let line='';const toks=para.match(/[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF\u3000-\u303F]|[^\s\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF\u3000-\u303F]+|\s+/g)||[''];
      for(const t of toks){const tryL=line+t;if(line&&g.measureText(tryL).width>maxW&&!/^\s+$/.test(t)){if(/^[，。、；：！？）」』,.;:!?)]$/.test(t)){line=tryL;continue;}out.push(line.replace(/\s+$/,''));line=t.replace(/^\s+/,'');}
        else line=tryL;if(g.measureText(line).width>maxW&&[...line].length>1){/* 很長的英文字：一個字一個字切 */let cur='';for(const ch of line){if(cur&&g.measureText(cur+ch).width>maxW){out.push(cur);cur=ch;}else cur+=ch;}line=cur;}}
      out.push(line.replace(/\s+$/,''));}return out;}
  function needH(m){const fs=+m.fs||12;mc.font=`${fs}px ${FONT}`;return wrap(mc,m.text,Math.max(10,m.w-PAD*2)).length*fs*LH+PAD*2;}
  function grow(m){const h=Math.ceil(needH(m));if(h>m.h){const top=m.cy+m.h/2;m.h=h;m.cy=top-h/2;}return m;}
  const cvC=new Map();
  function boxCv(m,K){const key=JSON.stringify([m.text,m.w,m.h,m.fs,m.tc,m.bc,m.bg,K]);let c=cvC.get(key);if(c)return c;if(cvC.size>60)cvC.clear();
    c=document.createElement('canvas');c.width=Math.max(2,Math.round(m.w*K));c.height=Math.max(2,Math.round(m.h*K));const g=c.getContext('2d');g.scale(K,K);
    if(m.bg){g.fillStyle=m.bg;g.fillRect(0,0,m.w,m.h);}if(m.bc){g.strokeStyle=m.bc;g.lineWidth=1;g.strokeRect(.5,.5,m.w-1,m.h-1);}
    const fs=+m.fs||12;g.font=`${fs}px ${FONT}`;g.fillStyle=m.tc||'#111';g.textBaseline='alphabetic';const L=wrap(g,m.text,Math.max(10,m.w-PAD*2));
    g.save();g.beginPath();g.rect(0,0,m.w,m.h);g.clip();L.forEach((t,i)=>g.fillText(t,PAD,PAD+fs*(i*LH+1.0)));g.restore();cvC.set(key,c);return c;}
  /* 箭頭線：從框邊最靠近箭頭尖的點到尖 */
  function knee(m){const x0=m.cx-m.w/2,x1=m.cx+m.w/2,y0=m.cy-m.h/2,y1=m.cy+m.h/2,[tx,ty]=m.cl;const px=Math.max(x0,Math.min(x1,tx)),py=Math.max(y0,Math.min(y1,ty));
    if(px>x0&&px<x1&&py>y0&&py<y1)return[m.cx,y0];/* 尖在框裡：從下緣中間 */
    const dx=tx<x0?x0:tx>x1?x1:m.cx,dy=ty<y0?y0:ty>y1?y1:m.cy;return(tx<x0||tx>x1)?[dx,m.cy]:[m.cx,dy];}
  function headPts(a,b,L){const ang=Math.atan2(b[1]-a[1],b[0]-a[0]),s=.45;return[[b[0]-L*Math.cos(ang-s),b[1]-L*Math.sin(ang-s)],[b[0]-L*Math.cos(ang+s),b[1]-L*Math.sin(ang+s)]];}
  /* 畫面：一般記號的 div 裡放圖；箭頭用 SVG */
  function decorate(){const it=A.items[E.i],ov=$('#edOv');if(!it||!ov||!E.cssBase)return;let svg=ov.querySelector('svg.ftxSvg');
    (it.marks||[]).forEach((m,i)=>{if(m.k!=='ftx')return;const d=ov.querySelector(`.mk-ftx[data-i="${i}"]`);if(!d)return;const c=boxCv(m,Math.max(1,E.scale)*(devicePixelRatio||1));const im=document.createElement('img');im.src=c.toDataURL();im.draggable=false;im.style.cssText='width:100%;height:100%;display:block;pointer-events:none';d.prepend(im);
      d.title='文字框留言：點兩下改字，拖曳移動，拉右下角改寬度';if(i===E.sel)bar(d,i);});
    const ms=(it.marks||[]).map((m,i)=>[m,i]).filter(([m])=>m.k==='ftx'&&m.cl);if(!ms.length){if(svg)svg.remove();return;}
    if(!svg){svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('class','ftxSvg');svg.style.cssText='position:absolute;left:0;top:0;overflow:visible;pointer-events:none;z-index:2';ov.prepend(svg);}
    const pg=$('#edPage');svg.setAttribute('width',pg.clientWidth);svg.setAttribute('height',pg.clientHeight);const k=Math.hypot(E.cssBase[0],E.cssBase[1]);let h='';
    for(const[m]of ms){const a=toView(...knee(m)),b=toView(m.cl[0],m.cl[1]),c=m.bc||m.tc||'#e11d48',w=Math.max(1,1.2*k),hp=headPts(a,b,Math.max(8,7*k));
      h+=`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${c}" stroke-width="${w}"/><polyline points="${hp[0].join(',')} ${b.join(',')} ${hp[1].join(',')}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round"/>`;}svg.innerHTML=h;}
  function bar(d,i){const b=document.createElement('div');b.className='ftxBar';b.style.cssText='position:absolute;left:0;bottom:100%;margin-bottom:6px;display:flex;gap:3px;background:var(--panel,#222);border:1px solid var(--line,#444);border-radius:8px;padding:3px;z-index:9;white-space:nowrap;transform:none';
    const B=(t,ti,f)=>{const x=document.createElement('button');x.textContent=t;x.title=ti;x.style.cssText='font-size:11px;padding:2px 6px;min-width:0';x.addEventListener('pointerdown',e=>{e.stopPropagation();e.preventDefault();});x.addEventListener('click',e=>{e.stopPropagation();f();});b.append(x);};
    B('字−','字小一點',()=>set(i,{fs:Math.max(6,(+cur(i).fs||12)-1)}));B('字＋','字大一點',()=>set(i,{fs:Math.min(72,(+cur(i).fs||12)+1)}));
    B('顏色','字和框線的顏色',async()=>{const v=await rabyChoose('字的顏色',COLS.map(([c,n])=>[c,n]));if(v)set(i,{tc:v,bc:cur(i).bc?v:''});});
    B('底色','框的底色',async()=>{const v=await rabyChoose('底色',BGS.map(([c,n])=>[c||'none',n]));if(v)set(i,{bg:v==='none'?'':v});});
    B(cur(i).bc?'無框':'加框','框線開關',()=>{const m=cur(i);set(i,{bc:m.bc?'':(m.tc&&m.tc!=='#111111'?m.tc:'#e11d48')});});
    B(cur(i).cl?'拿掉箭頭':'加箭頭','說明框的箭頭（加了之後拖紅點改位置）',()=>{const m=cur(i);set(i,{cl:m.cl?null:[m.cx-m.w/2-40,m.cy-m.h/2-30]});});d.append(b);
    if(cur(i).cl){/* 箭頭尖拖曳點 */const m=cur(i),v=toView(m.cl[0],m.cl[1]);const dot=document.createElement('i');dot.className='ftxTip';dot.title='拖這裡改箭頭指的地方';
      dot.style.cssText=`position:absolute;width:12px;height:12px;border-radius:50%;background:#e11d48;border:2px solid #fff;z-index:10;cursor:move;left:${v[0]-6}px;top:${v[1]-6}px;pointer-events:auto`;$('#edOv').append(dot);
      dot.addEventListener('pointerdown',e=>{e.stopPropagation();e.preventDefault();const mv=ev=>{const p=toPage(ev);const it=A.items[E.i];it.marks=it.marks.map((x,j)=>j===i?{...x,cl:[+p[0].toFixed(2),+p[1].toFixed(2)]}:x);const vv=toView(p[0],p[1]);dot.style.left=vv[0]-6+'px';dot.style.top=vv[1]-6+'px';decorateSvgOnly();};
        const up=()=>{removeEventListener('pointermove',mv,true);removeEventListener('pointerup',up,true);commit();renderMarksDom();};addEventListener('pointermove',mv,true);addEventListener('pointerup',up,true);});}}
  function decorateSvgOnly(){const s=$('#edOv')&&$('#edOv').querySelector('svg.ftxSvg');if(s)s.remove();decorateArrowsOnly();}
  function decorateArrowsOnly(){const it=A.items[E.i],ov=$('#edOv');const ms=(it.marks||[]).filter(m=>m.k==='ftx'&&m.cl);if(!ms.length)return;const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('class','ftxSvg');svg.style.cssText='position:absolute;left:0;top:0;overflow:visible;pointer-events:none;z-index:2';ov.prepend(svg);
    const k=Math.hypot(E.cssBase[0],E.cssBase[1]);let h='';for(const m of ms){const a=toView(...knee(m)),b=toView(m.cl[0],m.cl[1]),c=m.bc||m.tc||'#e11d48',w=Math.max(1,1.2*k),hp=headPts(a,b,Math.max(8,7*k));h+=`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${c}" stroke-width="${w}"/><polyline points="${hp[0].join(',')} ${b.join(',')} ${hp[1].join(',')}" fill="none" stroke="${c}" stroke-width="${w}"/>`;}svg.innerHTML=h;}
  const cur=i=>A.items[E.i].marks[i];
  function set(i,o,pi){const it=A.items[pi==null?E.i:pi];it.marks=it.marks.map((x,j)=>{if(j!==i)return x;const n={...x,...o};if(n.cl===null)delete n.cl;return grow(n);});A._lbl='文字框留言';commit();if(E.on&&(pi==null||pi===E.i))renderMarksDom();}
  async function editText(i){const m=cur(i);if(!m)return;const v=await rabyAsk('文字框的字',m.text||'',{multi:true});if(v==null)return;if(!String(v).trim()){removeMark(i);return;}set(i,{text:String(v)});}
  /* 點兩下：框在第一次按下時會重畫，所以自己算時間 */
  let last=null;window.addEventListener('pointerdown',e=>{const d=e.target instanceof Element&&e.target.closest('.mk-ftx');if(!d||!E.on||e.button!==0||e.target.closest('.ftxBar,.mkdel,.mkrz'))return;const i=+d.dataset.i,now=performance.now();
    if(last&&last.i===i&&now-last.t<450){last=null;e.preventDefault();e.stopImmediatePropagation();editText(i);return;}last={i,t:now};},true);
  const _rm=renderMarksDom;renderMarksDom=function(){_rm.apply(this,arguments);try{decorate();}catch(e){console.warn(e);}};
  /* 縮放邊框時重新長高 */
  const _cm=commit;commit=function(){(A.items||[]).forEach(it=>{if((it.marks||[]).some(m=>m.k==='ftx'&&needH(m)>m.h+.5))it.marks=it.marks.map(m=>m.k==='ftx'?grow({...m}):m);});return _cm.apply(this,arguments);};
  function make(o){const m={k:'ftx',cx:+o.cx,cy:+o.cy,w:Math.max(30,+o.w||180),h:+o.h>0?Math.max(14,+o.h):0,text:String(o.text||''),fs:+o.fs||12,tc:o.tc||'#111111',bc:o.bc==null?'#e11d48':o.bc,bg:o.bg==null?'#fffbe6':o.bg};if(o.cl)m.cl=o.cl.map(Number);
    if(!m.h){m.h=0;const top=m.cy;m.h=Math.ceil(needH(m));m.cy=top-m.h/2;}else grow(m);return m;}
  function add(i,m){const it=A.items[i];it.marks=[...(it.marks||[]),m];if(E.on&&i===E.i)E.sel=it.marks.length-1;A._lbl='文字框留言';commit();if(E.on&&E.i===i)renderMarksDom();return it.marks.length-1;}
  const inPage=e=>{const pg=$('#edPage');return pg&&e.target instanceof Node&&pg.contains(e.target)&&E.on;};
  window.addEventListener('pointerdown',e=>{if(E.mode!=='ftx'||e.button!==0||!inPage(e)||!E.cssBase)return;if(e.target.closest('.mk,.mkm,#edPop,.ftxBar,.ftxTip,[data-si],[data-ri]'))return;e.preventDefault();e.stopImmediatePropagation();
    const p0=toPage(e),call=E.ftxCall;let p1=p0;const ghost=document.createElement('div');ghost.style.cssText='position:absolute;border:1.5px dashed #e11d48;pointer-events:none;z-index:5';$('#edOv').append(ghost);
    const show=()=>{const a=toView(p0[0],p0[1]),b=toView(p1[0],p1[1]);if(call){ghost.style.cssText+=`;left:${b[0]}px;top:${b[1]}px;width:${180*E.scale}px;height:${22*E.scale}px`;}else{ghost.style.left=Math.min(a[0],b[0])+'px';ghost.style.top=Math.min(a[1],b[1])+'px';ghost.style.width=Math.abs(b[0]-a[0])+'px';ghost.style.height=Math.abs(b[1]-a[1])+'px';}};
    const mv=ev=>{p1=toPage(ev);show();};
    const up=async()=>{removeEventListener('pointermove',mv,true);removeEventListener('pointerup',up,true);ghost.remove();const a=toView(p0[0],p0[1]),b=toView(p1[0],p1[1]),drag=Math.hypot(b[0]-a[0],b[1]-a[1])>=8;
      const v=await rabyAsk(call?'說明框要寫什麼？':'文字框要寫什麼？','',{multi:true});if(v==null||!String(v).trim())return;let o;
      if(call){const bx=drag?p1:[p0[0]+50,p0[1]+40];o={cx:bx[0]+90,cy:bx[1],w:180,text:v,cl:[p0[0],p0[1]]};}
      else if(drag){const x0=Math.min(p0[0],p1[0]),x1=Math.max(p0[0],p1[0]),y1=Math.max(p0[1],p1[1]),y0=Math.min(p0[1],p1[1]);o={cx:(x0+x1)/2,cy:(y0+y1)/2,w:x1-x0,h:y1-y0,text:v};}
      else o={cx:p0[0]+90,cy:p0[1],w:180,text:v};
      add(E.i,make({...o,fs:E.ftxFs,tc:E.ftxTc,bc:E.ftxBc,bg:E.ftxBg}));};
    addEventListener('pointermove',mv,true);addEventListener('pointerup',up,true);},true);
  async function pick(){const v=await rabyChoose('要加哪一種？（拖一個框或點一下，再打字；點兩下框可以改字）',[['box','文字框','一塊可以打字的框（像便條）'],['call','有箭頭的說明框','按下的地方＝箭頭指的位置，放開的地方＝框'],['plain','只有字（沒框沒底色）','像打字機直接寫在頁面上']],{def:E.ftxCall?1:0});
    if(!v)return false;E.ftxCall=v==='call';if(v==='plain'){E.ftxBc='';E.ftxBg='';}else{E.ftxBc=undefined;E.ftxBg=undefined;}setMode('ftx');return true;}
  const tools=$('#edTools'),ref=tools&&(tools.querySelector('[data-mode="rst"]')||tools.querySelector('[data-mode="shp"]'));if(tools){const b=document.createElement('button');b.dataset.mode='ftx';b.id='edFtx';b.title='文字框、說明框（會變成 PDF 的文字方塊留言）';b.textContent='文字框';b.onclick=()=>pick();if(ref)ref.after(b);else tools.append(b);}
  const _sm=setMode;setMode=async function(m){const r=await _sm.apply(this,arguments);if(m==='ftx'&&$('#edHint'))$('#edHint').textContent=E.ftxCall?'說明框：在要指的地方按下，拖到放框的地方放開，再打字。':'文字框：在頁面上拖一個框（或點一下），再打字。點兩下框改字，Delete 刪除。';return r;};
  /* 匯出 */
  const _ao=annotObjs;annotObjs=async function(W,it,pageNum){const out=await _ao.apply(this,arguments);
    for(const m of it.marks||[]){if(m.k!=='ftx')continue;const K=4,c=boxCv(m,K),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,n=c.width*c.height,rgb=new Uint8Array(n*3),al=new Uint8Array(n);
      for(let i=0,j=0;i<n;i++,j+=4){al[i]=d[j+3];rgb[i*3]=d[j];rgb[i*3+1]=d[j+1];rgb[i*3+2]=d[j+2];}
      const sm=W.stream(`/Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode`,await deflate(al));
      const im=W.stream(`/Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Interpolate true /SMask ${sm} 0 R /Filter /FlateDecode`,await deflate(rgb));
      const bx0=m.cx-m.w/2,by0=m.cy-m.h/2,bx1=m.cx+m.w/2,by1=m.cy+m.h/2;let x0=bx0,y0=by0,x1=bx1,y1=by1,line='',extra='';const lc=cssRgb(m.bc||m.tc||'#e11d48').map(fx).join(' ');
      if(m.cl){const a=knee(m),b=m.cl,hp=headPts(a,b,7);x0=Math.min(x0,b[0]-8);y0=Math.min(y0,b[1]-8);x1=Math.max(x1,b[0]+8);y1=Math.max(y1,b[1]+8);
        line=`q ${lc} RG 1.2 w 1 J 1 j ${fx(a[0])} ${fx(a[1])} m ${fx(b[0])} ${fx(b[1])} l S ${fx(hp[0][0])} ${fx(hp[0][1])} m ${fx(b[0])} ${fx(b[1])} l ${fx(hp[1][0])} ${fx(hp[1][1])} l S Q\n`;
        extra=` /IT /FreeTextCallout /CL [${fx(b[0])} ${fx(b[1])} ${fx(a[0])} ${fx(a[1])}] /LE /OpenArrow /RD [${fx(bx0-x0)} ${fx(by0-y0)} ${fx(x1-bx1)} ${fx(y1-by1)}]`;}
      else extra=' /IT /FreeText';
      const ap=W.stream(`/Type /XObject /Subtype /Form /BBox [${fx(x0)} ${fx(y0)} ${fx(x1)} ${fx(y1)}] /Resources << /XObject << /F0 ${im} 0 R >> >>`,enc(line+`q ${fx(m.w)} 0 0 ${fx(m.h)} ${fx(bx0)} ${fx(by0)} cm /F0 Do Q`));
      const tc=cssRgb(m.tc||'#111').map(fx).join(' ');const fs=+m.fs||12;
      out.push(W.add([`<< /Type /Annot /Subtype /FreeText /Rect [${fx(x0)} ${fx(y0)} ${fx(x1)} ${fx(y1)}]${extra} /DA (/Helv ${fx(fs)} Tf ${tc} rg) /DS (font: ${fs}pt sans-serif; color: ${m.tc||'#111111'}) /Q 0${m.bg?' /C ['+cssRgb(m.bg).map(fx).join(' ')+']':''} /BS << /W ${m.bc?1:0} >> /F 4 /P ${pageNum} 0 R /M ${pdfDate()}${m.author?' /T '+pdfText(m.author):''} /Contents ${pdfText(m.text||'')} /AP << /N ${ap} 0 R >> >>`]));}
    return out;};
  if(typeof fitMarks==='function'){const _fm=fitMarks;fitMarks=function(marks,M){const r=_fm.apply(this,arguments),[s,,,,ox,oy]=M;return r.map(o=>o.k==='ftx'?{...o,cx:o.cx*s+ox,cy:o.cy*s+oy,w:o.w*s,h:o.h*s,fs:(+o.fs||12)*s,cl:o.cl?[o.cl[0]*s+ox,o.cl[1]*s+oy]:undefined}:o);};}
  window.pdfTextBox={make,add,wrap,needH};
  const pageOf=a=>{const i=a.page?(+a.page-1):(E.i||0);if(!A.items[i])throw new Error('沒有第 '+(i+1)+' 頁');return i;};
  reg('textbox.add','加文字框留言（可以有箭頭＝說明框），會變成 PDF 的文字方塊註解','page, text, x, y（框的左上角，pt，從頁面左上角）, width（pt，預設 180）, size（字級）, color（字色）, border（框線色，none＝沒框）, bg（底色，none＝透明）, callout（[x,y] 箭頭指的地方，pt）',a=>{const i=pageOf(a);if(!String(a.text||'').trim())throw new Error('text 不能是空的');
    const[,PH]=itemSize(A.items[i]);const x=+(a.x??72),y=+(a.y??72),w=+(a.width||180);if(![x,y,w].every(isFinite))throw new Error('x、y、width 要是數字');
    const nz=v=>v==null?undefined:(v==='none'||v===''||v===false)?'':String(v);
    const m=make({cx:x+w/2,cy:PH-y,w,text:String(a.text),fs:a.size,tc:a.color,bc:nz(a.border),bg:nz(a.bg),cl:a.callout?[+a.callout[0],PH-(+a.callout[1])]:null});const idx=add(i,m);return{nocommit:true,result:{page:i+1,index:idx,height:+m.h.toFixed(1)}};});
  reg('textbox.set','改文字框留言','page, index（textbox.list 的 index）, text, width, size, color, border, bg, callout（[x,y] 或 null＝拿掉箭頭）',a=>{const i=pageOf(a),it=A.items[i],m=it.marks[+a.index];if(!m||m.k!=='ftx')throw new Error('找不到這個文字框（用 textbox.list 看 index）');const[,PH]=itemSize(it);const o={};
    if(a.text!=null)o.text=String(a.text);if(a.size!=null)o.fs=+a.size;if(a.color)o.tc=a.color;if(a.border!=null)o.bc=a.border==='none'?'':a.border;if(a.bg!=null)o.bg=a.bg==='none'?'':a.bg;
    if(a.width!=null){const L=m.cx-m.w/2;o.w=+a.width;o.cx=L+o.w/2;}if(a.callout!==undefined)o.cl=a.callout?[+a.callout[0],PH-(+a.callout[1])]:null;set(+a.index,o,i);const n=it.marks[+a.index];return{nocommit:true,result:{page:i+1,index:+a.index,height:+n.h.toFixed(1)}};});
  reg('textbox.list','列出文字框留言','',()=>{const out=[];A.items.forEach((it,i)=>{const[,PH]=itemSize(it);(it.marks||[]).forEach((m,j)=>{if(m.k==='ftx')out.push({page:i+1,index:j,text:m.text,x:+(m.cx-m.w/2).toFixed(1),y:+(PH-m.cy-m.h/2).toFixed(1),w:m.w,h:+m.h.toFixed(1),size:m.fs,callout:m.cl?[m.cl[0],PH-m.cl[1]]:null});});});return{nocommit:true,result:out};});
})();
/* v333 編輯畫面「放圖片」＋「畫筆」（像 Acrobat 編輯 PDF 的加入影像、註解的手繪工具）：
   放圖片：選一張圖（Logo、照片、商品圖），放在這一頁中間，或每一頁同一個角落（像 Logo），是一般的 img 記號（可拖、拉右下角改大小、Delete），新欄位 m.op＝不透明度（匯出用 ExtGState ca）。
   畫筆：在頁面上按住拖曳寫字畫圈（ink 記號，跟手寫簽名同一種，匯出是向量線），2 秒內同顏色的下一筆併成同一個（寫一個字不會變很多塊）。 */
(function(){
  const POS={c:'中間',tl:'左上角',tr:'右上角',bl:'左下角',br:'右下角',t:'上面中間',b:'下面中間'};
  const readUrl=f=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(f);});
  const loadIm=u=>new Promise((ok,no)=>{const im=new Image();im.onload=()=>ok(im);im.onerror=()=>no(new Error('讀不到這張圖片'));im.src=u;});
  async function asset(u){const im=await loadIm(u);let url=u;const mx=2400,k=Math.min(1,mx/Math.max(im.naturalWidth,im.naturalHeight));
    if(k<1||!/^data:image\/(png|jpeg)/.test(u)){const c=mkCanvas(Math.round(im.naturalWidth*k),Math.round(im.naturalHeight*k)),x=c.getContext('2d');x.drawImage(im,0,0,c.width,c.height);
      let alpha=false;try{const d=x.getImageData(0,0,c.width,c.height).data;for(let i=3;i<d.length;i+=16)if(d[i]<250){alpha=true;break;}}catch(e){}url=c.toDataURL(alpha?'image/png':'image/jpeg',.92);}
    const id='addimg:'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);A.assets.set(id,{url,w:Math.round(im.naturalWidth*k),h:Math.round(im.naturalHeight*k),kind:'img'});return{id,w:im.naturalWidth,h:im.naturalHeight};}
  /* 照「看得到的頁面」（含旋轉、裁切）的左上角 pt 換成頁面座標 */
  async function frame(it){const pg=await itemPage(it),pb=pageBase(pg,1,it.rot);return{W:pb.W,H:pb.H,inv:minv(pb.base),a:(-totalRot(it)+360)%360};}
  async function addImage(a){const n=A.items.length;if(!n)throw new Error('先加入 PDF 或圖片');let u=a.url||'';if(a.file)u=await readUrl(a.file);if(!u)throw new Error('要給 url 或 file');
    const as=await asset(u);let pages;if(a.pages==='all'||a.all)pages=A.items.map((_,i)=>i);else if(Array.isArray(a.pages))pages=a.pages.map(p=>(+p|0)-1);else pages=[a.page?(+a.page|0)-1:(E.on?E.i:0)];
    pages=pages.filter(i=>i>=0&&i<n);if(!pages.length)throw new Error('頁碼不對（1-'+n+'）');const pos=a.pos||(a.x!=null?'xy':pages.length>1?'tr':'c');if(pos!=='xy'&&!POS[pos])throw new Error('pos 只能是 '+Object.keys(POS).join('、'));
    const op=a.opacity!=null?Math.max(.05,Math.min(1,+a.opacity)):null;let added=0;
    for(const i of pages){const it=A.items[i],F=await frame(it);let w=a.width?+a.width:pos==='c'?Math.min(F.W*.5,as.w*.75):Math.min(F.W*.18,as.w*.75);const h=w*as.h/as.w,mg=a.margin!=null?+a.margin*72/25.4:Math.min(F.W,F.H)*.045;
      let vx,vy;if(pos==='xy'){vx=+a.x;vy=+a.y;}else{vx=pos.includes('l')?mg+w/2:pos.includes('r')?F.W-mg-w/2:F.W/2;vy=pos.startsWith('t')?mg+h/2:pos.startsWith('b')?F.H-mg-h/2:F.H/2;}
      const c=mapp(F.inv,vx,vy),m={k:'img',asset:as.id,cx:c[0],cy:c[1],w,h,a:F.a,blend:'normal'};if(op!=null&&op<1)m.op=op;it.marks=[...(it.marks||[]),m];added++;}
    A._lbl=pages.length>1?'放圖片（'+pages.length+' 頁）':'放圖片';commit();if(E.on){if(pages.includes(E.i)){E.sel=A.items[E.i].marks.length-1;setMode('move');}renderMarksDom();}
    return{pages:pages.map(i=>i+1),added,asset:as.id};}
  async function pickImg(){const i=document.createElement('input');i.type='file';i.accept='image/*';const f=await new Promise(ok=>{i.onchange=()=>ok(i.files[0]);i.click();});if(!f)return;
    const v=await rabyChoose('圖片要放在哪裡？',[['c','這一頁中間','放好後可以拖曳、拉右下角改大小'],['all-tr','每一頁右上角','像 Logo'],['all-tl','每一頁左上角'],['all-br','每一頁右下角'],['all-bl','每一頁左下角'],['all-b','每一頁下面中間']]);if(!v)return;
    let op=null;if(v.startsWith('all')){const o=await rabyChoose('濃淡',[['1','原本的樣子'],['.6','淡一點（60%）'],['.3','很淡（30%，像浮水印）']]);if(o==null)return;op=+o;}
    try{const r=await addImage(v==='c'?{file:f}:{file:f,pages:'all',pos:v.slice(4),opacity:op});toast(r.pages.length>1?`已放到 ${r.pages.length} 頁（每頁都可以單獨拖曳、刪除）`:'已放上去：可以拖曳、拉右下角改大小，Delete 刪除');}catch(e){toast(e.message);}}
  /* 畫筆 */
  const PEN={c:'#e11d48',w:2};try{Object.assign(PEN,JSON.parse(localStorage.getItem('raby_pdf_pen')||'{}'));}catch(e){}
  let last=null,live=null;
  function liveSvg(){let s=$('#edPage')&&$('#edPage').querySelector('svg.penLive');if(!s&&$('#edPage')){s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('class','penLive');s.style.cssText='position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:9;overflow:visible';$('#edPage').append(s);}return s;}
  function strokeMark(i,strokes,color,lw){/* strokes＝頁面 pt 的點陣列 */const it=A.items[i],a=(-totalRot(it)+360)%360,M=markM({a,cx:0,cy:0}),Mi=minv(M);
    const loc=strokes.map(st=>st.map(p=>mapp(Mi,p[0],p[1])));let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const st of loc)for(const [x,y] of st){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
    const w=Math.max(x1-x0,1),h=Math.max(y1-y0,1),c=mapp(M,(x0+x1)/2,(y0+y1)/2);
    return{k:'ink',cx:c[0],cy:c[1],w,h,a,lw,color,pen:1,pts:strokes.map(st=>st.map(p=>[+p[0].toFixed(2),+p[1].toFixed(2)])),strokes:loc.map(st=>{const o=[];for(const [x,y] of st)o.push(+((x-x0)/w).toFixed(4),+((y1-y)/h).toFixed(4));return o;})};}
  function addStroke(i,pts,o={}){const it=A.items[i];if(!it)throw new Error('頁碼不對');const col=o.color||PEN.c,lw=+o.width||PEN.w;const list=(it.marks||[]).slice();const L=list[list.length-1];
    let merge=o.merge!==false&&last&&last.i===i&&performance.now()-last.t<2000&&L&&L.k==='ink'&&L.pen&&L.color===col&&L.pts&&Math.abs(L.lw-lw)<.01&&L.w===last.w&&L.h===last.h;
    const strokes=merge?[...L.pts,pts]:[pts],m=strokeMark(i,strokes,col,lw);if(merge)list[list.length-1]=m;else list.push(m);it.marks=list;last={i,t:performance.now(),w:m.w,h:m.h};
    A._lbl='畫筆';commit();if(E.on&&E.i===i)renderMarksDom();return{merged:!!merge,strokes:m.strokes.length,index:list.length};}
  const inPage=e=>{const pg=$('#edPage');return pg&&e.target instanceof Node&&pg.contains(e.target)&&E.on;};
  window.addEventListener('pointerdown',e=>{if(E.mode!=='pen'||e.button!==0||!inPage(e)||!E.cssBase)return;if(e.target.closest('.mkm,#edPop,.ftxBar'))return;e.preventDefault();e.stopImmediatePropagation();
    const pts=[toPage(e)],s=liveSvg(),pa=document.createElementNS('http://www.w3.org/2000/svg','path'),k=E.scale||1;pa.setAttribute('fill','none');pa.setAttribute('stroke',PEN.c);pa.setAttribute('stroke-width',PEN.w*k);pa.setAttribute('stroke-linecap','round');pa.setAttribute('stroke-linejoin','round');s.append(pa);
    const upd=()=>pa.setAttribute('d',pts.map((p,j)=>{const v=toView(p[0],p[1]);return(j?'L':'M')+v[0].toFixed(1)+' '+v[1].toFixed(1);}).join('')+(pts.length===1?'l.1 0':''));upd();
    const mv=ev=>{const p=toPage(ev),q=pts[pts.length-1];if(Math.hypot(p[0]-q[0],p[1]-q[1])*k<1.5)return;pts.push(p);upd();};
    const up=()=>{removeEventListener('pointermove',mv,true);removeEventListener('pointerup',up,true);pa.remove();addStroke(E.i,pts.length>2?simp(pts,.35):pts);};
    addEventListener('pointermove',mv,true);addEventListener('pointerup',up,true);},true);
  function simp(P,eps){if(P.length<3)return P;const keep=new Uint8Array(P.length);keep[0]=keep[P.length-1]=1;const st=[[0,P.length-1]];while(st.length){const [a,b]=st.pop();let md=0,mi=-1;const [ax,ay]=P[a],[bx,by]=P[b],dx=bx-ax,dy=by-ay,L=Math.hypot(dx,dy)||1;
    for(let i=a+1;i<b;i++){const d=Math.abs((P[i][0]-ax)*dy-(P[i][1]-ay)*dx)/L;if(d>md){md=d;mi=i;}}if(md>eps){keep[mi]=1;st.push([a,mi],[mi,b]);}}return P.filter((_,i)=>keep[i]);}
  async function pickPen(){const v=await rabyChoose('畫筆：在頁面上按住拖曳寫字、畫圈（匯出是向量線，Acrobat、Chrome 都看得到）',[['go','開始畫',`目前 ${PEN.c}、${PEN.w} pt`],['#e11d48','紅'],['#2563eb','藍'],['#111111','黑'],['#16a34a','綠'],['w','粗細…']]);if(!v)return;
    if(v==='w'){const w=await rabyChoose('粗細',[['1','細 1 pt'],['2','一般 2 pt'],['3.5','粗 3.5 pt'],['6','很粗 6 pt']]);if(w)PEN.w=+w;}else if(v!=='go')PEN.c=v;try{localStorage.setItem('raby_pdf_pen',JSON.stringify(PEN));}catch(e){}setMode('pen');}
  const tools=$('#edTools');if(tools){const ref=tools.querySelector('[data-mode="shp"]')||tools.lastElementChild;const b=document.createElement('button');b.dataset.mode='pen';b.title='在頁面上手寫、畫圈（像筆在紙上）';b.textContent='畫筆';b.onclick=()=>pickPen();ref.after(b);}
  const st=$('#edStamp');if(st&&!$('#edAddImg')){const b=document.createElement('button');b.id='edAddImg';b.className='pri2';b.textContent='放圖片';b.title='放一張圖片（Logo、照片），可以放在每一頁同一個角落';b.onclick=()=>pickImg();st.after(b);}
  const _sm=setMode;setMode=async function(m){const r=await _sm.apply(this,arguments);if(m==='pen'){if($('#edHint'))$('#edHint').textContent='畫筆：按住拖曳寫字、畫圈。2 秒內同顏色的下一筆會併在一起。要移動、改大小、刪除：切到「選取」。';if($('#edPage'))$('#edPage').style.cursor='crosshair';}else if($('#edPage')&&E.mode!=='msr')$('#edPage').style.cursor='';return r;};
  reg('image.add','放圖片到頁面上（Logo、照片）','url 或 file, page（第幾頁）或 pages（"all" 或陣列）, pos（c、tl、tr、bl、br、t、b）或 x、y（圖片中心，從左上角 pt）, width（pt）, margin（公釐）, opacity（0.05-1）',async a=>({nocommit:true,result:await addImage(a||{})}));
  reg('pen.stroke','畫筆畫一筆（手寫、畫圈）','page, points [[x,y]…]（從左上角 pt）, color, width（pt）, merge（false＝不要跟上一筆併）',async a=>{const i=(a.page?(+a.page|0):(E.on?E.i+1:1))-1,it=A.items[i];if(!it)throw new Error('頁碼不對');if(!Array.isArray(a.points)||a.points.length<1)throw new Error('要給 points');
    const F=await frame(it);return{nocommit:true,result:addStroke(i,a.points.map(p=>mapp(F.inv,+p[0],+p[1])),{color:a.color,width:a.width,merge:a.merge})};});
  window.pdfAddImage=addImage;window.pdfPen={addStroke,PEN};
})();
/* v339 留言壓平（像 Acrobat「壓平」／列印時「文件和標記」：把螢光筆、便利貼、圖形、審閱章、文字框、測量等留言的外觀直接畫進頁面內容，
   別人就不能再改、刪，印出來和每種閱讀器看起來都一樣）。做法：做好的 PDF 重讀，每頁原本的內容不動（Contents 參照照抄、包 q Q），
   每個有外觀（AP N，有狀態時照 AS）的留言註解另外做成表單物件（原本的 BBox、Matrix、Resources），照 Rect 換算位置畫上去（跟 v27 表單壓平同一套算法），
   註解拿掉；連結、表單欄位留著；隱藏的不畫；沒有外觀的留言（有些舊檔的便利貼）沒辦法畫，照實算在 skipped。
   Catalog（書籤、頁碼標籤、附件、圖層、語言、表單…）和文件資訊照抄（頁面參照用 pageMap 對到新頁）。
   匯出區「留言印在頁面上（壓平）」`#flatAnnOut` → `A.flatAnn`，buildPDF 包一層（opt.flatAnn 時做），所以密碼、CMYK 等匯出也吃得到。 */
(function(){
  const KEEP=new Set(['Link','Widget','Popup']);
  async function flatten(blob,o){o=o||{};const notes=o.notes||'flatten';const doc=await PDFDoc.load(await blob.arrayBuffer(),'flat');const R=v=>doc.res(v);
    const W=new Writer(),pageMap=new Map(),pagesNum=W.alloc();doc.pages.forEach(pg=>{if(pg.num!=null)pageMap.set(pg.num,W.alloc());});
    const cp=makeCopier(W,doc,pageMap,null),kids=[];let done=0,skipped=0,removed=0,synthN=0;const kinds={};
    for(const pg of doc.pages){const nn=pg.num!=null?pageMap.get(pg.num):W.alloc();kids.push(nn);const d=new Map(pg.dict);d.delete('Parent');d.set('Parent',new NewRef(pagesNum));
      for(const k of['Resources','MediaBox','CropBox','Rotate'])if(!d.has(k)&&pg.inh&&pg.inh[k]!=null)d.set(k,pg.inh[k]);
      const an=R(d.get('Annots'));const keep=[],gone=new Set(),xo=[];let draw='';
      if(Array.isArray(an)){for(const ar of an){const a=R(ar);if(!(a instanceof Map)){continue;}const st=R(a.get('Subtype')),t=st instanceof Name?st.s:'';
          if(KEEP.has(t)){keep.push(ar);continue;}
          const fl=nnum(R(a.get('F')),0);if(fl&2||fl&32){gone.add(ar instanceof Ref?ar.n:-1);removed++;continue;}
          if(t==='Text'&&notes==='keep'){keep.push(ar);continue;}if(t==='Text'&&notes==='remove'){gone.add(ar instanceof Ref?ar.n:-1);removed++;continue;}
          let ap=R(a.get('AP')),n=ap instanceof Map?R(ap.get('N')):null;if(n instanceof Map&&!(n instanceof Stream)){const as=R(a.get('AS'));n=as instanceof Name?R(n.get(as.s)):null;}
          const rect=narr(doc,a.get('Rect'));if(!rect){skipped++;keep.push(ar);continue;}
          if(!(n instanceof Stream)){const sy=synth(doc,a,t,rect);if(!sy){skipped++;keep.push(ar);continue;}
            const xn=W.stream(`/Type /XObject /Subtype /Form /BBox [${rect.map(fx).join(' ')}] /Resources << /ExtGState << /G0 << /BM /Multiply >> /G1 << /ca ${fx(sy.op)} /CA ${fx(sy.op)} >> >> >> /Filter /FlateDecode`,await deflate(enc(sy.ops)));
            const nm='RabyFA'+(xo.length+1);xo.push([nm,xn]);draw+=`/${nm} Do\n`;done++;synthN++;kinds[t]=(kinds[t]||0)+1;gone.add(ar instanceof Ref?ar.n:-1);continue;}
          let body;try{body=await decodeStream(n);}catch(e){skipped++;keep.push(ar);continue;}
          const bb=narr(doc,n.dict.get('BBox'))||[0,0,1,1],fm=narr(doc,n.dict.get('Matrix'))||MID;
          const pts=[[bb[0],bb[1]],[bb[2],bb[1]],[bb[0],bb[3]],[bb[2],bb[3]]].map(p=>mapp(fm,p[0],p[1])),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),bx0=Math.min(...xs),by0=Math.min(...ys),bw=Math.max(...xs)-bx0||1,bh=Math.max(...ys)-by0||1;
          const rx0=Math.min(rect[0],rect[2]),ry0=Math.min(rect[1],rect[3]),sx=Math.abs(rect[2]-rect[0])/bw,sy=Math.abs(rect[3]-rect[1])/bh;
          const dd=['/Type /XObject /Subtype /Form','/BBox ['+bb.map(fx).join(' ')+']'];if(fm!==MID)dd.push('/Matrix ['+fm.map(fx).join(' ')+']');
          const rs=R(n.dict.get('Resources'));if(rs instanceof Map){const out=[];ser(rs,out,cp.mapRef);dd.push('/Resources '+out.join(''));}
          const grp=R(n.dict.get('Group'));if(grp instanceof Map){const out=[];ser(grp,out,cp.mapRef);dd.push('/Group '+out.join(''));}
          dd.push('/Filter /FlateDecode');const xn=W.stream(dd.join(' '),await deflate(body));const nm='RabyFA'+(xo.length+1);xo.push([nm,xn]);
          draw+=`q ${[sx,0,0,sy,rx0-bx0*sx,ry0-by0*sy].map(fx).join(' ')} cm /${nm} Do Q\n`;done++;kinds[t]=(kinds[t]||0)+1;gone.add(ar instanceof Ref?ar.n:-1);}
        const k2=keep.filter(ar=>{if(!(ar instanceof Ref))return true;const a=R(ar);if(a instanceof Map&&nameIs(R(a.get('Subtype')),'Popup')){const p=a.get('Parent');if(p instanceof Ref&&gone.has(p.n))return false;}return true;});
        if(k2.length){/* 留下的註解：拿掉 Popup 的 Parent 指向已壓平的、/P 指回頁面用 pageMap */d.set('Annots',k2);}else d.delete('Annots');}
      if(xo.length){let res=R(d.get('Resources'));res=res instanceof Map?new Map(res):new Map();let X=R(res.get('XObject'));X=X instanceof Map?new Map(X):new Map();xo.forEach(([nm,xn])=>X.set(nm,new NewRef(xn)));res.set('XObject',X);d.set('Resources',res);
        let cs=d.get('Contents');const arr=Array.isArray(R(cs))?R(cs):cs?[cs]:[];const q0=W.stream('',enc('q\n')),q1=await zStream(W,'Q\n'+draw);d.set('Contents',[new NewRef(q0),...arr,new NewRef(q1)]);}
      const out=[];ser(d,out,cp.mapRef);W.set(nn,out);}
    W.set(pagesNum,[`<< /Type /Pages /Kids [${kids.map(n=>n+' 0 R').join(' ')}] /Count ${kids.length} >>`]);
    const root=R(doc.trailer.get('Root'));const cat=new Map();if(root instanceof Map)for(const [k,v] of root)if(k!=='Pages')cat.set(k,v);cat.set('Type',new Name('Catalog'));cat.set('Pages',new NewRef(pagesNum));
    const co=[];ser(cat,co,cp.mapRef);const cn=W.add(co);const info=R(doc.trailer.get('Info'));let inN;if(info instanceof Map){const io=[];ser(info,io,cp.mapRef);inN=W.add(io);}else inN=W.add(['<< /Producer (Raby PDF) >>']);
    await cp.flush();const b=W.build(cn,inN);for(const k of Object.keys(blob))if(!(k in b))b[k]=blob[k];b.flatAnn={done,skipped,removed,kinds,drawnByUs:synthN};window.__pdfFlatLast=b.flatAnn;return b;}
  /* 沒有外觀的留言（例如別的程式加的）自己照標準欄位畫：螢光筆／底線／刪除線（QuadPoints）、便利貼圖示、方框、圓圈、線、折線、手寫 */
  function synth(doc,a,t,rect){const R=v=>doc.res(v),col=narr(doc,a.get('C')),ic=narr(doc,a.get('IC'));const cs=v=>!v||!v.length?null:v.length===1?fx(v[0])+' g':v.length===4?v.map(fx).join(' ')+' k':v.slice(0,3).map(fx).join(' ')+' rg';
    const CS=v=>{const x=cs(v);return x?x.replace(/ g$/,' G').replace(/ k$/,' K').replace(/ rg$/,' RG'):null;};const op=nnum(R(a.get('CA')),1);
    const bs=R(a.get('BS'));let w=bs instanceof Map?nnum(R(bs.get('W')),1):1;const bd=narr(doc,a.get('Border'));if(bd&&bd.length>2&&!(bs instanceof Map))w=bd[2];
    const [x0,y0,x1,y1]=[Math.min(rect[0],rect[2]),Math.min(rect[1],rect[3]),Math.max(rect[0],rect[2]),Math.max(rect[1],rect[3])];let o='';
    if(/^(Highlight|Underline|StrikeOut|Squiggly)$/.test(t)){const q=narr(doc,a.get('QuadPoints'));const c=col||[1,1,0];if(!q||q.length<8)return null;
      for(let i=0;i+7<q.length;i+=8){const P=[[q[i],q[i+1]],[q[i+2],q[i+3]],[q[i+4],q[i+5]],[q[i+6],q[i+7]]];
        if(t==='Highlight')o+=`/G0 gs ${cs(c)} ${P[0].map(fx).join(' ')} m ${P[1].map(fx).join(' ')} l ${P[3].map(fx).join(' ')} l ${P[2].map(fx).join(' ')} l h f\n`;
        else{const k=t==='StrikeOut'?.45:.1,h=Math.hypot(P[0][0]-P[2][0],P[0][1]-P[2][1]),A2=[P[2][0]+(P[0][0]-P[2][0])*k,P[2][1]+(P[0][1]-P[2][1])*k],B2=[P[3][0]+(P[1][0]-P[3][0])*k,P[3][1]+(P[1][1]-P[3][1])*k];o+=`${CS(c)} ${fx(Math.max(.6,h/14))} w ${A2.map(fx).join(' ')} m ${B2.map(fx).join(' ')} l S\n`;}}
      return{ops:o,op};}
    if(t==='Text'){const c=col||[1,.85,.2];return{ops:`q 1 0 0 1 ${fx(x0)} ${fx(y1-18)} cm ${cs(c)} 0.25 0.22 0.1 RG 0.8 w\n${NOTE_OPS}\nQ\n`,op};}
    const st=c=>(CS(c||[0,0,0]))+' '+fx(w)+' w ';
    if(t==='Square'||t==='Circle'){if(!col&&!ic)return null;const h=w/2,X0=x0+h,Y0=y0+h,X1=x1-h,Y1=y1-h,fill=ic?cs(ic)+' ':'',paint=ic&&col&&w>0?'B':ic?'f':'S';
      if(t==='Square')return{ops:`/G1 gs ${fill}${col?st(col):''}${fx(X0)} ${fx(Y0)} ${fx(X1-X0)} ${fx(Y1-Y0)} re ${paint}\n`,op};
      const cx=(X0+X1)/2,cy=(Y0+Y1)/2,rx=(X1-X0)/2,ry=(Y1-Y0)/2,k=.5523;o=`${fx(cx+rx)} ${fx(cy)} m ${fx(cx+rx)} ${fx(cy+ry*k)} ${fx(cx+rx*k)} ${fx(cy+ry)} ${fx(cx)} ${fx(cy+ry)} c ${fx(cx-rx*k)} ${fx(cy+ry)} ${fx(cx-rx)} ${fx(cy+ry*k)} ${fx(cx-rx)} ${fx(cy)} c ${fx(cx-rx)} ${fx(cy-ry*k)} ${fx(cx-rx*k)} ${fx(cy-ry)} ${fx(cx)} ${fx(cy-ry)} c ${fx(cx+rx*k)} ${fx(cy-ry)} ${fx(cx+rx)} ${fx(cy-ry*k)} ${fx(cx+rx)} ${fx(cy)} c h ${paint}\n`;
      return{ops:`/G1 gs ${fill}${col?st(col):''}`+o,op};}
    const line=pts=>pts.length<4?'':`${fx(pts[0])} ${fx(pts[1])} m `+(()=>{let s='';for(let i=2;i+1<pts.length;i+=2)s+=`${fx(pts[i])} ${fx(pts[i+1])} l `;return s;})();
    if(t==='Line'){const L=narr(doc,a.get('L'));if(!L)return null;return{ops:`/G1 gs 1 J ${st(col)}${line(L)}S\n`,op};}
    if(t==='PolyLine'||t==='Polygon'){const V=narr(doc,a.get('Vertices'));if(!V)return null;return{ops:`/G1 gs 1 j ${st(col)}${ic&&t==='Polygon'?cs(ic)+' ':''}${line(V)}${t==='Polygon'?(ic?'h B':'h S'):'S'}\n`,op};}
    if(t==='Ink'){const IL=R(a.get('InkList'));if(!Array.isArray(IL))return null;IL.forEach(s=>{const v=narr(doc,s);if(v)o+=line(v)+'S\n';});return o?{ops:`/G1 gs 1 J 1 j ${st(col)}\n`+o,op}:null;}
    return null;}
  window.pdfFlattenAnnots=flatten;
  const _b=buildPDF;buildPDF=async function(items,opt){window.__pdfFlatLast=null;const r=await _b.apply(this,arguments);if(!opt||!opt.flatAnn)return r;return flatten(r,{notes:opt.flatNotes});};
  const KN={Highlight:'螢光筆',Underline:'底線',StrikeOut:'刪除線',Text:'便利貼',Square:'方框',Circle:'圓圈',Line:'線',PolyLine:'折線',Polygon:'多邊形',Stamp:'章',FreeText:'文字框',Ink:'手寫'};
  const say=f=>{if(!f)return'';const p=Object.entries(f.kinds).map(([k,n])=>(KN[k]||k)+' '+n).join('、');return '已把 '+f.done+' 個留言印在頁面上'+(p?'（'+p+'）':'')+(f.skipped?'；'+f.skipped+' 個沒有外觀，照原本留著':'');};
  reg('export.flattenComments','匯出時把留言、螢光筆、圖形、章、文字框壓平印在頁面上（別人不能再改、刪）','notes（flatten 便利貼圖示也印上去／remove 便利貼拿掉／keep 便利貼留著當留言）, compress, password, name, noDownload',async a=>{a=a||{};if(!A.items.length)throw new Error('還沒有加入任何檔案');
    const k0=A.flatAnn,n0=A.flatNotes;A.flatAnn=true;A.flatNotes=a.notes||'flatten';try{const{blob}=await makeOutPDF({compress:a.compress||'none',password:a.password||'',lock:!!a.lock,formFlat:!!a.formFlat});
      if(!a.noDownload)download(blob,(a.name||($('#outName')&&$('#outName').value.trim())||'raby-pdf')+'-壓平-'+stamp()+'.pdf');toast(say(blob.flatAnn||window.__pdfFlatLast)||'已匯出');
      const fa=blob.flatAnn||window.__pdfFlatLast||{};return{nocommit:true,result:{bytes:blob.size,...fa}};}finally{A.flatAnn=k0;A.flatNotes=n0;}});
  const C0=CMDS['export.pdf'];if(C0){const run0=C0.run;C0.params+='、flatComments（true＝留言壓平印在頁面上）';C0.run=async a=>{if(!a||!a.flatComments)return run0(a);const k0=A.flatAnn;A.flatAnn=true;try{return await run0({...a,flatComments:undefined});}finally{A.flatAnn=k0;}};}
  const ex=$('#formFlat'),rowF=ex&&ex.closest('.row');if(rowF){const r=el('div','row');r.innerHTML='<label class="chk" title="螢光筆、便利貼、圖形、審閱章、文字框、測量這些留言直接畫進頁面，收到的人不能再改、刪（連結和表單欄位不會動）"><input type="checkbox" id="flatAnnOut"> 留言印在頁面上（壓平，不能再改）</label>';rowF.after(r);
    const cb=r.querySelector('input');cb.onchange=()=>{A.flatAnn=cb.checked;A.flatNotes='flatten';};}
  const _mk=makeOutPDF;makeOutPDF=async function(o){const r=await _mk.apply(this,arguments);if(A.flatAnn&&r&&r.blob&&(r.blob.flatAnn||window.__pdfFlatLast)){const m=say(r.blob.flatAnn||window.__pdfFlatLast);if(m)setTimeout(()=>toast(m),2400);}return r;};
})();

/* v345 塗黑設定（像 Acrobat 塗黑的「內容」：填色、疊加文字、自動大小、重複；還有「整頁塗黑」）：
   塗黑框（box 記號 redact:true）多 rtx 疊加文字、rtc 字色、rfs 字級（0＝自動塞進框）、rrep 重複排滿、rp:1＝已套過預設。
   新加的塗黑框在 commit 時套上目前的預設 A.redProps（舊的框不動），匯出時字畫成透明背景的圖片疊在框上（不能被搜尋、複製，跟塗黑的目的一致）。 */
(function(){
  const KEY='raby_pdf_redprops';const DEF={color:'#000000',text:'',tc:'#ffffff',size:0,repeat:false};
  const load=()=>{try{return Object.assign({},DEF,JSON.parse(localStorage.getItem(KEY)||'{}'));}catch(e){return Object.assign({},DEF);}};
  A.redProps=load();const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(A.redProps));}catch(e){}};
  const PRE=['已遮蔽','依個資法遮蔽','機密','個資','REDACTED','CONFIDENTIAL','(b)(6)'];
  const isRed=m=>m&&m.k==='box'&&m.redact;
  /* 新的塗黑框套預設：前一步記錄裡沒有的框才算新的 */
  const _c=commit;commit=function(){try{const prev=new Set();const h=hist[hi];if(!h)throw 0;for(const it of h.items)for(const m of it.marks||[])prev.add(m);
      const P=A.redProps;for(const it of A.items){const ms=it.marks||[];if(!ms.some(m=>isRed(m)&&!m.rp&&!prev.has(m)))continue;
        it.marks=ms.map(m=>isRed(m)&&!m.rp&&!prev.has(m)?{...m,rp:1,color:P.color,rtx:P.text||undefined,rtc:P.tc,rfs:+P.size||0,rrep:!!P.repeat}:m);}}catch(e){if(e!==0)console.warn(e);}
    return _c.apply(this,arguments);};
  /* 疊加文字畫成圖（pt→像素 4 倍，長邊上限 2400） */
  const CV=new Map();
  function txtCv(m){const key=[m.w|0,m.h|0,m.rtx,m.rtc,m.rfs,m.rrep,m.rrot|0].join('|');if(CV.has(key))return CV.get(key);
    const k=Math.max(1,Math.min(4,2400/Math.max(m.w,m.h))),W=Math.max(2,Math.round(m.w*k)),H=Math.max(2,Math.round(m.h*k)),c=mkCanvas(W,H),x=c.getContext('2d');
    const rr=((m.rrot|0)%360+360)%360,sw=rr===90||rr===270;let W0=W,H0=H;if(rr){x.translate(W/2,H/2);x.rotate(-rr*Math.PI/180);if(sw){W0=H;H0=W;}x.translate(-W0/2,-H0/2);}{const W=W0,H=H0;
    const t=String(m.rtx),fam='"Noto Sans TC","Microsoft JhengHei","PingFang TC",system-ui,sans-serif';let fs=(+m.rfs||0)*k;
    if(!fs){fs=H*.62;x.font=`600 ${fs}px ${fam}`;const tw=x.measureText(t).width;if(tw>W*.9)fs*=W*.9/tw;fs=Math.max(4*k,Math.min(fs,40*k));}
    x.font=`600 ${fs}px ${fam}`;x.fillStyle=m.rtc||'#fff';x.textAlign='center';x.textBaseline='middle';const tw=x.measureText(t).width;
    if(m.rrep){const sx=tw+fs*1.2,sy=fs*1.5;let row=0;for(let y=sy/2;y<H+sy;y+=sy,row++)for(let X=(row%2?sx/2:0)+sx/2-sx;X<W+sx;X+=sx)x.fillText(t,X,y);}
    else x.fillText(t,W/2,H/2);
    }
    if(CV.size>60)CV.clear();CV.set(key,c);return c;}
  const _mo=marksOps;marksOps=async function(W,it,res,S,doc){let s=await _mo.apply(this,arguments);const X=res.get('XObject');
    for(const m of it.marks||[]){if(!isRed(m)||!m.rtx)continue;const c=txtCv(m),url=c.toDataURL('image/png');if(!S.rtx)S.rtx=new Map();let a=S.rtx.get(url);if(!a){a={url};S.rtx.set(url,a);}
      const num=await assetObj(W,a,S),nm='RabyRt'+num;X.set(nm,new NewRef(num));s+=`q ${mtx(mmul([m.w,0,0,m.h,-m.w/2,-m.h/2],markM(m)))} cm /${nm} Do Q\n`;}
    return s;};
  const _dm=drawMarkCanvas;drawMarkCanvas=function(ctx,base,m){_dm.apply(this,arguments);if(!isRed(m)||!m.rtx)return;const M=mmul(markM(m),base);ctx.save();ctx.setTransform(M[0],M[1],M[2],M[3],M[4],M[5]);ctx.scale(1,-1);ctx.drawImage(txtCv(m),-m.w/2,-m.h/2,m.w,m.h);ctx.restore();};
  /* 編輯畫面：塗黑框裡顯示疊加文字 */
  function decorate(){const ov=document.getElementById('edOv');if(!ov||!E.on)return;const it=A.items[E.i];if(!it)return;
    ov.querySelectorAll('.mk.red').forEach(d=>{const m=(it.marks||[])[+d.dataset.i];if(!isRed(m))return;d.style.background=m.color||'#000';let sp=d.querySelector('.rtx');
      if(!m.rtx){if(sp)sp.remove();return;}if(!sp){sp=document.createElement('i');sp.className='rtx';sp.style.cssText='position:absolute;inset:0;background-size:100% 100%;pointer-events:none';d.prepend(sp);}
      const c=txtCv(m),u=c.toDataURL();if(sp.dataset.u!==u.slice(-40)){sp.style.backgroundImage=`url(${u})`;sp.dataset.u=u.slice(-40);}});}
  {const _rm=renderMarksDom;renderMarksDom=function(){const r=_rm.apply(this,arguments);try{decorate();}catch(e){}return r;};}
  /* 套到已經有的框 */
  function setProps(a){const P=A.redProps;if(a.color!=null){if(!/^#[0-9a-f]{6}$/i.test(a.color))throw new Error('顏色要像 #000000');P.color=a.color;}
    if(a.text!=null)P.text=String(a.text).slice(0,80);if(a.textColor!=null){if(!/^#[0-9a-f]{6}$/i.test(a.textColor))throw new Error('字色要像 #ffffff');P.tc=a.textColor;}
    if(a.size!=null){const v=+a.size;if(!(v>=0&&v<=200))throw new Error('字級 0-200（0＝自動）');P.size=v;}if(a.repeat!=null)P.repeat=!!a.repeat;save();
    let n=0;if(a.apply==='all'||a.apply==='selected'){const idx=a.apply==='selected'?[E.i]:A.items.map((_,i)=>i);
      for(const i of idx){const it=A.items[i];if(!it)continue;const ms=it.marks||[];if(!ms.some(isRed))continue;
        it.marks=ms.map(m=>{if(!isRed(m))return m;if(a.apply==='selected'&&ms.indexOf(m)!==E.sel)return m;n++;return{...m,rp:1,color:P.color,rtx:P.text||undefined,rtc:P.tc,rfs:+P.size||0,rrep:!!P.repeat};});}
      if(n){A._lbl='塗黑設定（'+n+' 個框）';commit();try{drawEditor();}catch(e){}}}
    return{props:{...P},changed:n};}
  /* 整頁塗黑 */
  async function redactPages(pages){const idx=pagesOf(pages);if(!idx.length)throw new Error('沒有這些頁');const P=A.redProps;let n=0;
    for(const i of idx){const it=A.items[i],pg=await itemPage(it),pb=pageBase(pg,1,it.rot),p0=mapp(minv(pb.base),0,0),p1=mapp(minv(pb.base),pb.W,pb.H);
      const rrot=Math.round(Math.atan2(pb.base[1],pb.base[0])*180/Math.PI/90)*90;it.marks=[...(it.marks||[]),{k:'box',redact:true,rp:1,rrot,color:P.color,rtx:P.text||undefined,rtc:P.tc,rfs:+P.size||0,rrep:!!P.repeat,cx:(p0[0]+p1[0])/2,cy:(p0[1]+p1[1])/2,w:Math.abs(p1[0]-p0[0]),h:Math.abs(p1[1]-p0[1]),a:0}];n++;}
    A._lbl='整頁塗黑（'+n+' 頁）';commit();try{if(E.on)drawEditor();}catch(e){}return{pages:n};}
  function parsePages(s){s=String(s||'').trim();if(!s)return null;if(s==='all'||s==='全部')return'all';const out=[];for(const p of s.split(/[,，\s]+/)){if(!p)continue;const q=p.split('-').map(x=>x==='end'?A.items.length:+x);
      if(q.some(v=>!(v>=1)))throw new Error('頁碼看不懂：'+p);if(q.length>1)for(let i=q[0];i<=q[1];i++)out.push(i);else out.push(q[0]);}return out.filter(v=>v<=A.items.length);}
  async function ui(){const P=A.redProps;const dl=document.createElement('dialog');dl.className='rpDlg';dl.style.cssText='background:var(--panel,#222);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:14px;padding:16px;min-width:360px';
    const nBox=A.items.reduce((a,it)=>a+(it.marks||[]).filter(isRed).length,0);
    dl.innerHTML=`<h3 style="margin:0 0 10px">塗黑設定</h3><div style="display:grid;grid-template-columns:auto 1fr;gap:8px 10px;align-items:center">
      <span>框的顏色</span><span><input type="color" id="rpColor" value="${P.color}"> <button data-c="#000000">黑</button> <button data-c="#ffffff">白</button> <button data-c="#7f7f7f">灰</button></span>
      <span>疊加文字</span><span><input id="rpText" list="rpPre" value="${String(P.text).replace(/"/g,'&quot;')}" placeholder="不打＝只有色塊" style="width:180px"><datalist id="rpPre">${PRE.map(t=>`<option value="${t}">`).join('')}</datalist></span>
      <span>文字顏色</span><span><input type="color" id="rpTc" value="${P.tc}"> 字級 <input type="number" id="rpSize" min="0" max="200" value="${P.size}" style="width:56px"> pt（0＝自動）</span>
      <span></span><label><input type="checkbox" id="rpRep"${P.repeat?' checked':''}> 文字重複排滿整個框</label></div>
      <canvas id="rpPrev" width="300" height="60" style="display:block;margin:10px 0;border-radius:6px;background:#fff"></canvas>
      <p style="opacity:.75;font-size:12px;margin:6px 0">之後新加的塗黑框會用這個設定。疊加文字是圖片（不能搜尋、複製），底下原本的字匯出時一樣會刪掉。</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end"><button id="rpAll"${nBox?'':' disabled'}>套到所有塗黑框（${nBox}）</button><button id="rpPages">整頁塗黑…</button><button data-x>關閉</button><button id="rpOk" class="pri">好</button></div>`;
    document.body.append(dl);const rd=()=>({color:dl.querySelector('#rpColor').value,text:dl.querySelector('#rpText').value,textColor:dl.querySelector('#rpTc').value,size:+dl.querySelector('#rpSize').value||0,repeat:dl.querySelector('#rpRep').checked});
    const prev=()=>{const r=rd(),c=dl.querySelector('#rpPrev'),x=c.getContext('2d');x.clearRect(0,0,300,60);x.fillStyle='#ddd';x.fillRect(0,0,300,60);x.fillStyle=r.color;x.fillRect(20,10,260,40);
      if(r.text){const t=txtCv({w:130,h:20,rtx:r.text,rtc:r.textColor,rfs:r.size,rrep:r.repeat});x.drawImage(t,20,10,260,40);}};
    dl.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{dl.querySelector('#rpColor').value=b.dataset.c;if(b.dataset.c==='#ffffff')dl.querySelector('#rpTc').value='#000000';else if(b.dataset.c==='#000000')dl.querySelector('#rpTc').value='#ffffff';prev();});
    dl.addEventListener('input',prev);dl.addEventListener('change',prev);prev();const close=()=>{dl.close();dl.remove();};dl.querySelector('[data-x]').onclick=close;
    dl.querySelector('#rpOk').onclick=()=>{try{setProps(rd());toast('之後的塗黑框會用這個設定');}catch(e){toast(e.message);}close();};
    dl.querySelector('#rpAll').onclick=()=>{try{const r=setProps({...rd(),apply:'all'});toast(`已套到 ${r.changed} 個塗黑框`);}catch(e){toast(e.message);}close();};
    dl.querySelector('#rpPages').onclick=async()=>{try{setProps(rd());}catch(e){return toast(e.message);}close();const s=await rabyAsk('要整頁塗黑的頁（例如 3, 5-7；整份打 all）',E.on?String(E.i+1):'');if(s==null)return;
      try{const pp=parsePages(s);if(!pp||(Array.isArray(pp)&&!pp.length))return toast('沒有這些頁');if(!await rabyConfirm(`把 ${pp==='all'?'全部':pp.length} 頁整頁塗黑？匯出時那幾頁的內容會全部刪掉（變成一整頁色塊）。`))return;
        const r=await redactPages(pp==='all'?'all':pp);toast(`已整頁塗黑 ${r.pages} 頁`);}catch(e){toast(e.message);}};
    dl.addEventListener('keydown',e=>e.stopPropagation());dl.showModal();}
  const go=document.getElementById('edRedPII')||document.getElementById('edRedGo');if(go){const b=document.createElement('button');b.id='edRedProps';b.textContent='塗黑設定…';b.title='塗黑框的顏色、疊加文字（例如「已遮蔽」），整頁塗黑';b.onclick=ui;go.after(b);}
  reg('redact.props','塗黑框的設定：顏色、疊加文字、字色、字級、重複（之後新加的框用這個；apply all＝套到所有塗黑框）','color、text、textColor、size（0＝自動）、repeat、apply（all／selected）',a=>{const r=setProps(a||{});return{nocommit:true,result:r};});
  reg('redact.pages','整頁塗黑（匯出時那幾頁的內容全部刪掉）','pages（例如 "3, 5-7" 或 all 或陣列）',async a=>{const v=a&&a.pages;const pp=Array.isArray(v)?v:parsePages(v);if(!pp||(Array.isArray(pp)&&!pp.length))throw new Error('要給 pages');return{nocommit:true,result:await redactPages(pp)};});
  window.pdfRedactProps={setProps,redactPages,ui,txtCv};
})();
/* v351 尋找與取代（像 Acrobat 編輯 PDF 的「尋找與取代」）：搜尋面板多一列「換成」＋「全部取代」「只換這一頁」。
   每一行（pageLines，直排跳過）照目前的字（已經改過的用 edit 記號的字）套規則取代，有變才建立／更新 edit 記號，所以新字用原本的字型、放在原本的位置（缺的字匯出時補字）。
   規則和搜尋一樣：分大小寫、整個字、用規則（可以用 $1）；一般搜尋時查詢裡的空白對到「有或沒有空白」。只能換同一行裡的字（跨行的詞找不到）。 */
(function(){
  const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  function makeRe(q,o){q=String(q||'');if(!q.trim())throw new Error('請打要找的字');let src=o.regex?q:q.trim().split(/\s+/).map(esc).join('\\s?');if(o.whole)src='(?<![A-Za-z0-9_])(?:'+src+')(?![A-Za-z0-9_])';
    try{return new RegExp(src,'g'+(o.matchCase?'':'i'));}catch(e){throw new Error('找字的規則寫錯了');}}
  async function replaceAll(q,rep,o={}){const re=makeRe(q,o);rep=String(rep??'');if(!o.regex)rep=rep.replace(/\$/g,'$$$$');let n=0,lines=0,skipV=0;const pages=new Set();
    const idx=o.pages?pagesOf(o.pages):A.items.map((_,i)=>i);
    for(const i of idx){const it=A.items[i];if(!it||it.src.type!=='pdf')continue;const{r,lines:LL}=await pageLines(it);let marks=it.marks||[],ch=false;
      for(const l of LL){const key=lineKey(l),ex=marks.find(m=>m.k==='edit'&&m.key===key),cur=ex?ex.text:l.text;re.lastIndex=0;const c=(cur.match(re)||[]).length;if(!c)continue;
        if(l.vert){skipV+=c;continue;}const nt=cur.replace(re,rep);if(nt===cur)continue;n+=c;lines++;pages.add(i);ch=true;
        if(ex)marks=marks.map(m=>m===ex?Object.assign({},m,{text:nt}):m);else{const m=makeEditMark(l,r.canvas,r.base);m.text=nt;marks=[...marks,m];}}
      if(ch)it.marks=marks;}
    return{count:n,lines,pages:[...pages].map(i=>i+1),vertical:skipV};}
  async function count(q,o={}){const re=makeRe(q,o);let n=0;const idx=o.pages?pagesOf(o.pages):A.items.map((_,i)=>i);
    for(const i of idx){const it=A.items[i];if(!it||it.src.type!=='pdf')continue;const{lines}=await pageLines(it);for(const l of lines){if(l.vert)continue;const ex=(it.marks||[]).find(m=>m.k==='edit'&&m.key===lineKey(l));n+=((ex?ex.text:l.text).match(re)||[]).length;}}return n;}
  function hook(pan){if(pan.querySelector('.frRow'))return;const opts=()=>({matchCase:pan.querySelector('.fdCase').checked,whole:pan.querySelector('.fdWhole').checked,regex:pan.querySelector('.fdRe').checked});
    const row=document.createElement('div');row.className='frRow';row.style.cssText='display:flex;flex-direction:column;gap:4px;margin:2px 0 6px;font-size:12px';
    row.innerHTML='<div style="display:flex;gap:4px"><input class="frTo" placeholder="換成（空白＝刪掉這些字）" style="flex:1;min-width:0"></div><div style="display:flex;gap:4px"><button class="frAll" style="flex:1">全部取代</button><button class="frPage" style="flex:1" title="編輯畫面打開的那一頁">只換這一頁</button></div>';
    const info=pan.querySelector('.fdInfo');pan.insertBefore(row,info);const to=row.querySelector('.frTo');to.addEventListener('keydown',e=>e.stopPropagation());
    const run=async(onlyPage)=>{const q=pan.querySelector('.fdQ').value;try{const o=opts();if(onlyPage){if(!E.on)throw new Error('先打開一頁（點搜尋結果或點兩下頁面）');o.pages=String(E.i+1);}
        const c=await count(q,o);if(!c)throw new Error('找不到「'+q+'」');if(!await rabyConfirm(`把 ${c} 處「${q}」換成「${to.value}」？新字用原本的字型、放在原本的位置，可以 Ctrl+Z 復原。`))return;
        const r=await replaceAll(q,to.value,o);A._lbl=`取代文字（${r.count} 處）`;commit();if(E.on)await drawEditor(true);toast(`換掉 ${r.count} 處（${r.pages.length} 頁）`+(r.vertical?`，直排的 ${r.vertical} 處不能改`:''));
        if(window.pdfFind)pdfFind.search(q,opts()).catch(()=>{});}catch(e){toast(e.message);}};
    row.querySelector('.frAll').onclick=()=>run(false);row.querySelector('.frPage').onclick=()=>run(true);
    const t=pan.querySelector('div');if(t&&t.firstChild&&t.firstChild.nodeType===3)t.firstChild.textContent='搜尋與取代';}
  new MutationObserver(()=>{const p=document.querySelector('.fdPan2');if(p)hook(p);}).observe(document.body,{childList:true});
  const b=document.getElementById('bFind');if(b){b.textContent='搜尋／取代';b.title='搜尋整份文件（Ctrl+F），也可以把找到的字全部換掉（Ctrl+H）';}
  addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&(e.key==='h'||e.key==='H')){if(document.querySelector('dialog[open]'))return;e.preventDefault();e.stopImmediatePropagation();if(window.pdfFind){pdfFind.ui();setTimeout(()=>{const t=document.querySelector('.fdPan2 .frTo');t&&t.focus();},50);}}},true);
  reg('text.findReplace','把整份文件找到的字全部換掉（新字用原本的字型、放在原本的位置）','find、replace、matchCase、whole、regex（可用 $1）、pages（可省略＝全部）、dry（只算幾處）',async a=>{const o={matchCase:!!a.matchCase,whole:!!a.whole,regex:!!a.regex,pages:a.pages};
    if(a.dry)return{nocommit:true,result:{count:await count(a.find,o)}};const r=await replaceAll(a.find,a.replace,o);if(!r.count)throw new Error('找不到「'+a.find+'」'+(r.vertical?'（只有直排的字，不能改）':''));A._lbl=`取代文字（${r.count} 處）`;if(E.on)setTimeout(()=>drawEditor(true),0);return r;});
  window.pdfReplace={replaceAll,count};
})();
/* v357 表單資料匯出／匯入＋一次產生很多份（像「匯出／匯入表單資料」和合併列印，做法自己寫）：
   填好的值存成 CSV／JSON／XFDF（Acrobat 也讀得懂）；把 XFDF／JSON／CSV 的資料填回來；
   貼一張表（第一列＝欄位名稱，一列一份），每列填好匯出一份 PDF（可以固定成文字），打包 ZIP。 */
(function(){
  const formDocs=()=>[...new Set(A.items.filter(i=>i.src.type==='pdf').map(i=>i.src.page.doc))].filter(d=>formOf(d));
  const docOf=file=>{const ds=formDocs().filter(d=>!file||d.name===file);if(!ds.length)throw new Error('沒有可以填的表單（要原本就有表單欄位的 PDF；自己做的表單欄位請先匯出再打開）');return ds[0];};
  const fillable=d=>formOf(d).fields.filter(f=>f.kind!=='push'&&f.kind!=='sig');
  function values(file){const d=docOf(file),o={};for(const f of fillable(d)){const v=fieldVal(d,f);o[f.name]=f.kind==='check'?!!v:(v==null?'':v);}return{doc:d,values:o};}
  const csvCell=v=>{v=v===true?'是':v===false?'':String(v??'');return /[",\n\r]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;};
  const xesc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  function toXfdf(d,o){/* 欄位名稱有 . 的照階層寫 */const root={};for(const[k,v]of Object.entries(o)){let n=root;const ps=k.split('.');ps.forEach((p,i)=>{n.k=n.k||{};n.k[p]=n.k[p]||{};n=n.k[p];if(i===ps.length-1)n.v=v;});}
    const f=d.fields?'':'',w=(n,name,ind)=>{let s=ind+'<field name="'+xesc(name)+'">';if(n.v!==undefined){const fl=fillable(d).find(x=>x.name&&x.name.endsWith(name));let v=n.v;if(v===true)v=(fl&&fl.widgets&&fl.widgets[0]&&fl.widgets[0].on)||'Yes';if(v===false)v='Off';s+='<value>'+xesc(v)+'</value>';}
      if(n.k)s+='\n'+Object.entries(n.k).map(([k,c])=>w(c,k,ind+'  ')).join('\n')+'\n'+ind;return s+'</field>';};
    return'<?xml version="1.0" encoding="UTF-8"?>\n<xfdf xmlns="http://ns.adobe.com/xfdf/" xml:space="preserve">\n <f href="'+xesc(d.name||'form.pdf')+'"/>\n <fields>\n'+Object.entries(root.k||{}).map(([k,c])=>w(c,k,'  ')).join('\n')+'\n </fields>\n</xfdf>\n';}
  function parseCsv(t){t=String(t||'').replace(/^\uFEFF/,'');const line=t.split(/\r?\n/)[0]||'',sep=[',','\t',';'].map(s=>[s,line.split(s).length]).sort((a,b)=>b[1]-a[1])[0][0];
    const rows=[];let row=[],cur='',q=false;for(let i=0;i<t.length;i++){const c=t[i];if(q){if(c==='"'){if(t[i+1]==='"'){cur+='"';i++;}else q=false;}else cur+=c;continue;}
      if(c==='"')q=true;else if(c===sep){row.push(cur);cur='';}else if(c==='\n'||c==='\r'){if(c==='\r'&&t[i+1]==='\n')i++;row.push(cur);cur='';if(row.some(x=>x!==''))rows.push(row);row=[];}else cur+=c;}
    row.push(cur);if(row.some(x=>x!==''))rows.push(row);if(rows.length<2)throw new Error('資料至少要兩列：第一列是欄位名稱，下面一列一份');
    const head=rows[0].map(h=>h.trim());return{head,rows:rows.slice(1).map(r=>{const o={};head.forEach((h,i)=>{if(h)o[h]=(r[i]??'').trim();});return o;})};}
  function parseXfdf(t){const x=new DOMParser().parseFromString(t,'application/xml');if(x.querySelector('parsererror'))throw new Error('XFDF 格式不對');const o={};
    const walk=(el,pre)=>{for(const f of el.children){if(f.localName!=='field')continue;const n=(pre?pre+'.':'')+f.getAttribute('name');const v=[...f.children].find(c=>c.localName==='value');if(v)o[n]=v.textContent;walk(f,n);}};
    const fs=[...x.getElementsByTagName('*')].find(e=>e.localName==='fields');if(!fs)throw new Error('XFDF 裡沒有欄位');walk(fs,'');return o;}
  /* 把一組值套到表單（寬鬆：勾選認「是／Yes／true／1／打勾」，單選、下拉不分大小寫；找不到的欄位、不合的選項回報不中斷） */
  function apply(d,vals,o={}){const F=formOf(d),f0=fillsOf(d),miss=[],bad=[];let n=0;
    for(const[k0,v0]of Object.entries(vals)){const k=String(k0).trim();if(!k||k==='檔名')continue;const f=F.fields.find(x=>x.name===k);if(!f||f.kind==='push'||f.kind==='sig'){miss.push(k);continue;}if(f.ro)continue;
      const v=v0==null?'':v0;
      if(f.kind==='check'){f0[k]=v===true||/^(是|yes|true|1|on|y|v|✓|✔|x|打勾|勾)$/i.test(String(v).trim())||(f.widgets[0]&&String(v)===f.widgets[0].on);}
      else if(f.kind==='radio'){const s=String(v).trim();if(!s){f0[k]='';}else{const w=f.widgets.find(w=>w.on===s)||f.widgets.find(w=>w.on.toLowerCase()===s.toLowerCase());if(!w){bad.push(k+'＝'+s);continue;}f0[k]=w.on;}}
      else if(f.kind==='combo'||f.kind==='list'){const s=String(v).trim();const p=f.opt.find(p=>p[0]===s||p[1]===s)||f.opt.find(p=>String(p[0]).toLowerCase()===s.toLowerCase()||String(p[1]).toLowerCase()===s.toLowerCase());if(!p&&s&&f.kind==='list'){bad.push(k+'＝'+s);continue;}f0[k]=p?p[0]:s;}
      else f0[k]=String(v);n++;}
    if(E.on)renderFormDom(true);return{filled:n,missing:miss,invalid:bad};}
  function exportData(o={}){const{doc,values:v}=values(o.file),fmt=(o.format||'csv').toLowerCase(),base=(o.name||(doc.name||'表單').replace(/\.pdf$/i,'')+'-資料');let blob,ext;
    if(fmt==='json'){blob=new Blob([JSON.stringify(v,null,2)],{type:'application/json'});ext='json';}
    else if(fmt==='xfdf'){blob=new Blob([toXfdf(doc,v)],{type:'application/vnd.adobe.xfdf'});ext='xfdf';}
    else{const ks=Object.keys(v);blob=new Blob(['\uFEFF'+ks.map(csvCell).join(',')+'\r\n'+ks.map(k=>csvCell(v[k])).join(',')+'\r\n'],{type:'text/csv'});ext='csv';}
    if(!o.noDownload)download(blob,base+'.'+ext);return{blob,name:base+'.'+ext,fields:Object.keys(v).length,values:v};}
  async function textOf(a){if(a.text!=null)return String(a.text);if(a.file)return await a.file.text();if(a.url){const r=await fetch(a.url);if(!r.ok)throw new Error('讀不到 '+a.url);return await r.text();}throw new Error('沒有資料');}
  async function importData(a={}){const t=await textOf(a),s=t.trim();let vals;
    if(s.startsWith('<'))vals=parseXfdf(s);else if(s.startsWith('{'))vals=JSON.parse(s);else{const c=parseCsv(s),i=Math.max(1,+a.row||1);if(i>c.rows.length)throw new Error('資料只有 '+c.rows.length+' 列');vals=c.rows[i-1];}
    const d=docOf(a.file);A._lbl='匯入表單資料';const r=apply(d,vals);return r;}
  function rowsSel(spec,n){if(!spec)return[...Array(n).keys()];const out=new Set();for(const p of String(spec).split(/[,，、\s]+/)){if(!p)continue;const m=p.match(/^(\d+)\s*[-~－]\s*(\d+|end)?$/);if(m){const a=+m[1],b=m[2]&&m[2]!=='end'?+m[2]:n;for(let i=a;i<=b;i++)if(i>=1&&i<=n)out.add(i-1);}else if(+p>=1&&+p<=n)out.add(+p-1);}return[...out].sort((a,b)=>a-b);}
  const safe=s=>String(s).replace(/[\\/:*?"<>|\r\n]+/g,'_').trim().slice(0,80);
  async function mailMerge(a={}){const c=parseCsv(await textOf({text:a.csv,url:a.url,file:a.file})),d=docOf(a.fileName),F=formOf(d);
    const known=new Set(F.fields.map(f=>f.name)),unknown=c.head.filter(h=>h&&h!=='檔名'&&!known.has(h));if(!c.head.some(h=>known.has(h)))throw new Error('資料第一列的名稱跟表單欄位都對不上。表單欄位：'+fillable(d).map(f=>f.name).join('、'));
    const idx=rowsSel(a.rows,c.rows.length);if(!idx.length)throw new Error('沒有要做的列');if(idx.length>500)throw new Error('一次最多 500 份');
    const keep=new Map([...A.fills].map(([k,v])=>[k,{...v}])),out=[],used=new Set(),bad=[],prog=a.onProgress||(()=>{});const base=a.name||(d.name||'表單').replace(/\.pdf$/i,'');
    try{for(let n=0;n<idx.length;n++){const r=c.rows[idx[n]];A.fills=new Map([...keep].map(([k,v])=>[k,{...v}]));const res=apply(d,r);if(res.invalid.length)bad.push('第 '+(idx[n]+1)+' 列：'+res.invalid.join('、'));
        const{blob}=await makeOutPDF({compress:a.compress||'normal',formFlat:!!a.flatten,password:a.password,lock:a.lock});
        let nm=safe(r['檔名']||'')||(base+'-'+String(idx[n]+1).padStart(String(c.rows.length).length,'0'));let k=nm,j=2;while(used.has(k))k=nm+'-'+(j++);used.add(k);out.push({name:k+'.pdf',blob});prog((n+1)+'/'+idx.length);await new Promise(r=>setTimeout(r));}}
    finally{A.fills=keep;if(E.on)renderFormDom(true);}
    let file;if(out.length===1&&a.zip===false)file=out[0];else if(a.zip===false){if(!a.noDownload)for(const f of out)download(f.blob,f.name);}else{file={name:base+'-'+out.length+'份.zip',blob:await rabyZip(out)};}
    if(file&&!a.noDownload)download(file.blob,file.name);return{count:out.length,unknown,invalid:bad,files:out.map(f=>f.name),zip:file&&file.name,size:file&&file.blob.size};}
  /* 介面 */
  function dlg(){const old=document.querySelector('dialog.fdDlg');if(old)old.remove();let d;try{d=docOf();}catch(e){return toast(e.message);}
    const D=document.createElement('dialog');D.className='fdDlg';D.style.cssText='width:min(640px,94vw);border:1px solid var(--line);border-radius:16px;background:var(--panel);color:var(--tx);padding:16px';
    const names=fillable(d).map(f=>f.name);
    D.innerHTML=`<h3 style="margin:0 0 8px">表單資料</h3><div style="color:var(--mut);font-size:13px">「${xesc(d.name||'')}」有 ${names.length} 個欄位：${xesc(names.join('、'))}</div>
      <h4 style="margin:12px 0 4px">存出填好的資料</h4><div><button data-x="csv">CSV（Excel 打得開）</button> <button data-x="json">JSON</button> <button data-x="xfdf">XFDF（Acrobat 匯入用）</button></div>
      <h4 style="margin:12px 0 4px">填回來</h4><div><button class="fdImp">選 CSV／JSON／XFDF 檔…</button> <span style="color:var(--mut);font-size:12px">CSV 用第一列名稱、第二列的值</span></div>
      <h4 style="margin:12px 0 4px">一次產生很多份（合併列印）</h4><div style="color:var(--mut);font-size:12px">從 Excel／Google 試算表複製貼上：第一列＝欄位名稱，一列一份；可加一欄「檔名」。勾選框填「是」。</div>
      <textarea class="fdCsv" rows="6" style="width:100%;box-sizing:border-box;margin-top:4px;font-family:monospace"></textarea>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px"><button class="fdHead">填入標題列</button><button class="fdPick">選 CSV 檔…</button><label><input type="checkbox" class="fdFlat" checked> 固定成文字（別人不能再改）</label><span class="fdInfo" style="color:var(--mut);font-size:12px"></span></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px"><button class="fdClose">關閉</button><button class="fdGo primary">產生 PDF（ZIP）</button></div>`;
    document.body.append(D);D.showModal();const ta=D.querySelector('.fdCsv'),info=D.querySelector('.fdInfo');ta.value=localStorage.getItem('raby_pdf_merge')||'';
    const chk=()=>{localStorage.setItem('raby_pdf_merge',ta.value);if(!ta.value.trim()){info.textContent='';return;}try{const c=parseCsv(ta.value),un=c.head.filter(h=>h&&h!=='檔名'&&!names.includes(h));info.textContent=c.rows.length+' 份'+(un.length?'，對不上的欄位：'+un.join('、'):'，欄位都對得上');info.style.color=un.length?'#e5484d':'var(--mut)';}catch(e){info.textContent=e.message;}};ta.oninput=chk;chk();
    D.querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{try{const r=exportData({format:b.dataset.x});toast('已存出 '+r.name);}catch(e){toast(e.message);}});
    const pick=(acc,cb)=>{const i=document.createElement('input');i.type='file';i.accept=acc;i.onchange=()=>i.files[0]&&cb(i.files[0]);i.click();};
    D.querySelector('.fdImp').onclick=()=>pick('.csv,.json,.xfdf,.xml,.txt',async f=>{try{const r=await importData({file:f});commit();toast('填了 '+r.filled+' 個欄位'+(r.missing.length?'，表單裡沒有：'+r.missing.join('、'):'')+(r.invalid.length?'，選項不對：'+r.invalid.join('、'):''));}catch(e){toast(e.message);}});
    D.querySelector('.fdPick').onclick=()=>pick('.csv,.txt,.tsv',async f=>{ta.value=await f.text();chk();});
    D.querySelector('.fdHead').onclick=()=>{ta.value=names.concat(['檔名']).join(',')+'\n'+(ta.value.split(/\r?\n/).slice(1).join('\n'));chk();};
    D.querySelector('.fdClose').onclick=()=>D.close();
    D.querySelector('.fdGo').onclick=async()=>{const b=D.querySelector('.fdGo');b.disabled=true;try{const r=await mailMerge({csv:ta.value,flatten:D.querySelector('.fdFlat').checked,onProgress:m=>b.textContent='產生中 '+m});toast('做好 '+r.count+' 份'+(r.unknown.length?'；對不上的欄位沒填：'+r.unknown.join('、'):'')+(r.invalid.length?'；'+r.invalid.slice(0,3).join('；'):''));D.close();}catch(e){toast(e.message);}finally{b.disabled=false;b.textContent='產生 PDF（ZIP）';}};}
  window.pdfFormData={values,exportData,importData,mailMerge,parseCsv,parseXfdf,ui:dlg};
  reg('form.exportData','把填好的表單值存出來（CSV／JSON／XFDF）','format（csv／json／xfdf）, file（檔名，可省略）, name, noDownload',a=>{const r=exportData(a);window.raby.lastResult={name:r.name,fields:r.fields,values:r.values};return'nocommit';});
  reg('form.importData','把 CSV／JSON／XFDF 的資料填回表單','text 或 url 或 file, row（CSV 第幾份，預設 1）, file（PDF 檔名，可省略）',async a=>{const r=await importData(a);window.raby.lastResult=r;});
  reg('form.mailMerge','用一張表一次產生很多份填好的 PDF（一列一份）','csv（或 url／file；第一列＝欄位名稱，可加「檔名」欄）, rows（"1-3, 5"）, flatten（true＝固定成文字）, compress, password, lock, name, zip（false＝分開下載）, noDownload',async a=>{const r=await mailMerge(a);window.raby.lastResult=r;return'nocommit';});
  reg('form.dataPanel','打開表單資料視窗','',()=>{dlg();return'nocommit';});
  const ref=document.getElementById('bA11y')||document.getElementById('bPreflight');if(ref){const b=document.createElement('button');b.id='bFormData';b.textContent='表單資料';b.title='把填好的表單存成 CSV／XFDF、匯入資料，或用一張表一次產生很多份填好的 PDF';b.onclick=dlg;ref.after(b);}
})();
/* v362 轉成純文字／Markdown／網頁（像 Acrobat 匯出的「文字」「HTML」）：照每頁的字（pageLines，橫排的）重新接成段落：
   同一條基準線的併成一行（字距大用空白隔開），下一行字級差不多、行距不到 1.8 倍字級、左邊對齊差不多、上一行有寫滿（不是短短一行就結束）、
   下一行不是項目符號開頭，就接在同一段（中文直接接，英文補空白，行尾連字號拿掉）。整份字數最多的字級＝內文，大 1.6 倍＝大標、1.25 倍＝中標、
   1.1 倍或粗體的短句＝小標。項目符號、編號開頭的變成清單。直排、斜的字、看不見的字（除非整頁只有辨識出來的字）跳過，寫進 notes。 */
(function(){
  const CJK=/[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/;
  const LIST=/^\s*(\d{1,3}[.)、．]|[(（]\d{1,3}[)）]|[•●○▪■◆◇・※\-–—*]|[一二三四五六七八九十]{1,3}[、．.])\s*/;
  const bold=l=>/bold|black|heavy|semibold|demi|W[6-9]|粗/i.test((l.fname||'')+' '+((l.F&&l.F.name)||''));
  const joinTxt=(a,b)=>{if(!a)return b;if(/[A-Za-z]-$/.test(a)&&/^[a-z]/.test(b))return a.slice(0,-1)+b;const x=a.slice(-1),y=b[0];return CJK.test(x)||CJK.test(y)?a+b:a+' '+b;};
  async function pageParas(it,notes){if(!it.src||!it.src.page)return{paras:[],empty:true};const{r,lines}=await pageLines(it);let L=lines.filter(l=>!l.vert&&Math.abs(l.sin)<.05&&l.cos>0);
    const vis=L.filter(l=>!l.inv);if(vis.length)L=vis;else if(L.length)notes.add('掃描頁用的是文字辨識的字');
    if(lines.length>L.length&&lines.some(l=>l.vert||Math.abs(l.sin)>=.05))notes.add('直排或斜的字沒有轉');
    L.sort((a,b)=>b.y-a.y||a.x-b.x);
    const rows=[];for(const l of L){const last=rows[rows.length-1];if(last&&Math.abs(-l.y-last.y)<.4*Math.max(l.size,last.size)){const gap=l.x-(last.x1);last.text+=(gap>1.2*l.size?'\t':gap>.2*l.size&&!CJK.test(last.text.slice(-1))?' ':'')+l.text;last.x1=Math.max(last.x1,l.x+l.len);last.size=Math.max(last.size,l.size);last.bold=last.bold&&bold(l);continue;}
      rows.push({x:l.x,x1:l.x+l.len,y:-l.y,size:l.size,text:l.text,bold:bold(l)});}
    const W=Math.max(1,...rows.map(r=>r.x1-r.x)),right=Math.max(0,...rows.map(r=>r.x1));const paras=[];
    for(const rw of rows){const p=paras[paras.length-1],pr=p&&p.lastRow;
      const tb=rw.text.includes('\t');const ok=p&&!tb&&!p.tab&&!LIST.test(rw.text)&&Math.abs(rw.size-p.size)<.15*p.size&&rw.y-pr.y<1.8*p.size&&rw.y>pr.y&&Math.abs(rw.x-p.x)<2*p.size&&pr.x1>right-Math.max(3*p.size,W*.12)&&!/[。！？.!?:：]$/.test(pr.text.trim())||(p&&p.list&&!LIST.test(rw.text)&&Math.abs(rw.size-p.size)<.15*p.size&&rw.y-pr.y<1.6*p.size&&rw.x>p.x+.5*p.size);
      if(ok){p.text=joinTxt(p.text,rw.text.trim());p.lastRow=rw;p.chars+=rw.text.length;p.bold=p.bold&&rw.bold;continue;}
      paras.push({tab:tb,x:rw.x,size:rw.size,text:rw.text.trim(),lastRow:rw,chars:rw.text.length,bold:rw.bold,list:LIST.test(rw.text)});}
    return{paras,empty:!L.length};}
  function level(p,body){if(p.tab)return 0;const k=p.size/body,short=p.text.length<=80&&!/[。．.]$/.test(p.text);if(!short||p.list)return 0;if(k>=1.6)return 1;if(k>=1.25)return 2;if(k>=1.1||(p.bold&&p.text.length<=40&&k>.95))return 3;return 0;}
  const H=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const mdEsc=s=>s.replace(/([\\`*_\[\]#])/g,'\\$1').replace(/^(\d+)\. /,'$1\\. ');
  async function pdfToText(o){o=o||{};const fmt=(o.format||'txt').toLowerCase();if(!['txt','md','html'].includes(fmt))throw new Error('format 要是 txt、md、html');
    const idx=pagesOf(o.pages||'all');if(!idx.length)throw new Error('沒有頁面');const notes=new Set(),pages=[];let img=0;
    for(let k=0;k<idx.length;k++){const it=A.items[idx[k]];o.onProgress&&o.onProgress(k,idx.length);const r=await pageParas(it,notes);if(r.empty)img++;pages.push({n:idx[k]+1,paras:r.paras});}
    if(img)notes.add(img+' 頁是圖片（沒有字），請先用「文字辨識」');
    const cnt=new Map();pages.forEach(p=>p.paras.forEach(q=>{const s=Math.round(q.size*2)/2;cnt.set(s,(cnt.get(s)||0)+q.chars);}));const body=[...cnt].sort((a,b)=>b[1]-a[1])[0]?.[0]||10;
    const brk=o.pageBreaks!==false&&pages.length>1,nm=(o.name||$('#outName').value.trim()||'raby-pdf').replace(/[\\/:*?"<>|]/g,'_');let out='',tables=0,heads=0,lists=0,paraN=0;
    const listItem=t=>t.replace(LIST,'');
    if(fmt==='html'){const b=[];for(const pg of pages){if(brk)b.push(`<section class="pg" id="p${pg.n}"><div class="pn">第 ${pg.n} 頁</div>`);let inL=false;
        let inT=false;for(const p of pg.paras){const lv=level(p,body);if(p.tab){if(inL){b.push('</ul>');inL=false;}if(!inT){b.push('<table>');inT=true;tables++;}b.push('<tr>'+p.text.split('\t').map(c=>`<td>${H(c.trim())}</td>`).join('')+'</tr>');continue;}if(inT){b.push('</table>');inT=false;}if(p.list){if(!inL){b.push('<ul>');inL=true;}b.push(`<li>${H(listItem(p.text))}</li>`);lists++;continue;}if(inL){b.push('</ul>');inL=false;}
          if(lv){b.push(`<h${lv}>${H(p.text)}</h${lv}>`);heads++;}else{b.push(`<p>${H(p.text).replace(/\t/g,' &nbsp; ')}</p>`);paraN++;}}
        if(inL)b.push('</ul>');if(inT)b.push('</table>');if(brk)b.push('</section>');}
      out=`<!DOCTYPE html>\n<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${H(nm)}</title>\n<style>body{max-width:760px;margin:40px auto;padding:0 20px;font:17px/1.75 system-ui,"PingFang TC","Microsoft JhengHei",sans-serif;color:#222}h1{font-size:1.9em;line-height:1.3}h2{font-size:1.45em}h3{font-size:1.15em}.pg{border-top:1px solid #ddd;padding-top:8px;margin-top:24px}.pg:first-child{border:0}.pn{font-size:12px;color:#999}table{border-collapse:collapse;margin:12px 0}td{border:1px solid #ccc;padding:4px 10px}</style></head><body>\n${b.join('\n')}\n</body></html>\n`;}
    else{const b=[];for(const pg of pages){if(brk)b.push(fmt==='md'?`<!-- 第 ${pg.n} 頁 -->`:`——— 第 ${pg.n} 頁 ———`);
        let prevT=0;for(const p of pg.paras){const lv=level(p,body);if(p.tab){const c=p.text.split('\t').map(x=>x.trim());if(fmt==='md'){const row='| '+c.map(x=>x.replace(/\|/g,'\\|')).join(' | ')+' |';if(prevT&&b.length){b[b.length-1]+='\n'+row;}else{b.push(row+'\n|'+c.map(()=>' --- |').join(''));tables++;}}else{if(prevT&&b.length)b[b.length-1]+='\n'+c.join('\t');else{b.push(c.join('\t'));tables++;}}prevT=1;continue;}prevT=0;if(p.list){b.push(fmt==='md'?'- '+mdEsc(listItem(p.text)):p.text);lists++;continue;}
          if(lv){b.push(fmt==='md'?'#'.repeat(lv)+' '+p.text.replace(/\t/g,' '):p.text);heads++;}else{b.push(fmt==='md'?mdEsc(p.text).replace(/\t/g,'  '):p.text);paraN++;}}}
      out=b.join('\n\n')+'\n';if(fmt==='md')out=out.replace(/^(- .*)\n\n(?=- )/gm,'$1\n');}
    const type={txt:'text/plain',md:'text/markdown',html:'text/html'}[fmt],blob=new Blob([fmt==='txt'?'\ufeff'+out:out],{type:type+';charset=utf-8'});window.__pdfTextOut=out;
    if(!o.noDownload)download(blob,nm+'-'+stamp()+'.'+fmt);
    return{format:fmt,pages:pages.length,tables,paragraphs:paraN,headings:heads,listItems:lists,chars:out.length,bodySize:body,notes:[...notes],text:o.noDownload?out:undefined};}
  async function go(){if(!A.items.length)return toast('還沒有加入任何檔案');const f=await rabyChoose('轉成哪一種文字檔？',[['txt','純文字（.txt）'],['md','Markdown（.md，標題、清單會保留）'],['html','網頁（.html，可以直接用瀏覽器打開）']]);if(!f)return;
    const b=$('#bText'),t0=b.textContent;b.disabled=true;
    try{const r=await pdfToText({format:f,pages:A.sel.size?'selected':'all',onProgress:(k,n)=>{b.textContent=`轉換中 ${k+1}/${n}`;}});toast(`已轉好（${r.pages} 頁、${r.headings} 個標題、${r.paragraphs} 段）。`+(r.notes.length?'注意：'+r.notes.join('；'):''));}
    catch(e){toast('轉換失敗：'+e.message);}finally{b.disabled=false;b.textContent=t0;}}
  const w=$('#bPpt')||$('#bExcel')||$('#bWord');if(w&&!$('#bText')){const b=document.createElement('button');b.id='bText';b.textContent='轉成文字／網頁';b.title='轉成純文字、Markdown 或網頁：照字的大小猜標題，項目符號變清單。有勾選頁面就只轉勾選的';b.onclick=go;w.after(b);}
  reg('export.text','轉成純文字、Markdown 或網頁（照字級猜標題、清單）','format（txt／md／html）, pages（可省略＝全部）, pageBreaks（false＝不標頁）, name, noDownload（回傳 text）',async a=>({nocommit:true,result:await pdfToText(a||{})}));
  window.pdfToText=pdfToText;
})();

/* v368 填寫與簽署的快速符號（像填寫與簽署工具列的 ✓ ✗ ● ─ ◯ 和日期、縮寫）：給沒有表單欄位的 PDF（掃描的申請表、合約）直接在格子上打勾、畫圈、寫日期。
   記號 {k:'fsym',t:'check'|'cross'|'dot'|'line'|'ring',cx,cy,w,h,a,color,lr（線粗＝短邊×lr）}，匯出成頁面裡的向量（不是留言，印出來、每種閱讀器都一樣）；
   日期、縮寫用一般文字記號（缺的字照原本補字）。點一下放、拖動、拉右下角改大小、Delete 刪，跟其他記號一樣。 */
(function(){
  const KEY='raby_pdf_fsym';const D={t:'check',color:'#000000',fmt:'ymd',ini:''};
  const cfg=()=>{try{return Object.assign({},D,JSON.parse(localStorage.getItem(KEY)||'{}'));}catch(e){return Object.assign({},D);}};let C=cfg();const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(C));}catch(e){}};
  const TYPES={check:'✓ 打勾',cross:'✗ 打叉',dot:'● 圓點',line:'─ 橫線',ring:'◯ 圈起來'};
  /* 符號的形狀：單位框 [-.5,.5]，y 往上（PDF 方向） */
  function geo(m){const w=m.w,h=m.h,lw=Math.max(.4,Math.min(w,h)*(m.lr||.14));
    if(m.t==='check')return{lw,lines:[[[-.40*w,.02*h],[-.12*w,-.30*h],[.42*w,.38*h]]]};
    if(m.t==='cross')return{lw,lines:[[[-.36*w,-.36*h],[.36*w,.36*h]],[[-.36*w,.36*h],[.36*w,-.36*h]]]};
    if(m.t==='line')return{lw,lines:[[[-.5*w+lw/2,0],[.5*w-lw/2,0]]]};
    if(m.t==='dot')return{lw,dot:Math.min(w,h)*.32};
    return{lw,ring:{rx:w/2-lw/2,ry:h/2-lw/2}};}
  /* 橢圓用四段貝茲 */
  const K=.5523;function ellOps(rx,ry,f){return`${f(rx)} 0 m ${f(rx)} ${f(ry*K)} ${f(rx*K)} ${f(ry)} 0 ${f(ry)} c ${f(-rx*K)} ${f(ry)} ${f(-rx)} ${f(ry*K)} ${f(-rx)} 0 c ${f(-rx)} ${f(-ry*K)} ${f(-rx*K)} ${f(-ry)} 0 ${f(-ry)} c ${f(rx*K)} ${f(-ry)} ${f(rx)} ${f(-ry*K)} ${f(rx)} 0 c h`;}
  function pdfOps(m){const g=geo(m),col=cssRgb(m.color||'#000').map(fx).join(' ');let s=`q ${mtx(markM(m))} cm ${col} RG ${col} rg ${fx(g.lw)} w 1 J 1 j\n`;
    if(g.lines)for(const l of g.lines)s+=l.map((p,i)=>`${fx(p[0])} ${fx(p[1])} ${i?'l':'m'}`).join(' ')+' S\n';
    if(g.dot)s+=ellOps(g.dot,g.dot,fx)+' f\n';if(g.ring)s+=ellOps(g.ring.rx,g.ring.ry,fx)+' S\n';return s+'Q\n';}
  function cvDraw(x,m){const g=geo(m);x.strokeStyle=x.fillStyle=m.color||'#000';x.lineWidth=g.lw;x.lineCap='round';x.lineJoin='round';
    if(g.lines)for(const l of g.lines){x.beginPath();l.forEach((p,i)=>i?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1]));x.stroke();}
    if(g.dot){x.beginPath();x.ellipse(0,0,g.dot,g.dot,0,0,Math.PI*2);x.fill();}if(g.ring){x.beginPath();x.ellipse(0,0,Math.max(.1,g.ring.rx),Math.max(.1,g.ring.ry),0,0,Math.PI*2);x.stroke();}}
  const _mo=marksOps;marksOps=async function(W,it){let s=await _mo.apply(this,arguments);for(const m of it.marks||[])if(m.k==='fsym')s+=pdfOps(m);return s;};
  const _dm=drawMarkCanvas;drawMarkCanvas=function(ctx,base,m){if(m.k!=='fsym')return _dm.apply(this,arguments);const M=mmul(markM(m),base);ctx.save();ctx.setTransform(M[0],M[1],M[2],M[3],M[4],M[5]);cvDraw(ctx,m);ctx.restore();};
  /* 編輯畫面：記號框裡放畫好的符號 */
  const _rm=renderMarksDom;renderMarksDom=function(){const r=_rm.apply(this,arguments);try{const ov=document.getElementById('edOv'),it=A.items[E.i];if(ov&&it)ov.querySelectorAll('.mk-fsym').forEach(d=>{const m=(it.marks||[])[+d.dataset.i];if(!m||m.k!=='fsym')return;
      const s=E.scale,c=mkCanvas(Math.max(4,Math.round(m.w*s*2)),Math.max(4,Math.round(m.h*s*2))),x=c.getContext('2d');x.setTransform(c.width/m.w,0,0,-c.height/m.h,c.width/2,c.height/2);cvDraw(x,m);
      c.style.cssText='width:100%;height:100%;display:block;pointer-events:none';d.prepend(c);d.title=TYPES[m.t]+'（拖曳移動、拉右下角改大小、Delete 刪）';});}catch(e){}return r;};
  /* 新增 */
  function add(i,m,lbl){const it=A.items[i];if(!it)throw new Error('沒有第 '+(i+1)+' 頁');if(E.on&&i===E.i){setMarks([...(it.marks||[]),m]);E.sel=it.marks.length-1;}else it.marks=[...(it.marks||[]),m];A._lbl=lbl;commit();if(E.on&&E.i===i){compose();renderMarksDom();}return m;}
  function symMark(t,p,size,color,a){if(!TYPES[t])throw new Error('沒有這種符號（check／cross／dot／line／ring）');const s=Math.max(3,Math.min(200,+size||12));
    const wh=t==='line'?[s*5,s*.5]:t==='ring'?[s*4,s*1.6]:t==='dot'?[s*.6,s*.6]:[s,s];return{k:'fsym',t,cx:p[0],cy:p[1],w:wh[0],h:wh[1],a:a||0,color:color||'#000000',lr:t==='line'?.26:t==='ring'?.07:.14};}
  const pad=n=>String(n).padStart(2,'0');
  function dateStr(fmt,d){d=d||new Date();const y=d.getFullYear(),M=d.getMonth()+1,dd=d.getDate();
    return({ymd:`${y}/${pad(M)}/${pad(dd)}`,dash:`${y}-${pad(M)}-${pad(dd)}`,zh:`${y}年${M}月${dd}日`,roc:`民國${y-1911}年${M}月${dd}日`,rocs:`${y-1911}/${pad(M)}/${pad(dd)}`,us:`${pad(M)}/${pad(dd)}/${y}`})[fmt]||`${y}/${pad(M)}/${pad(dd)}`;}
  function textMark(p,text,size,color,a){const fz=Math.max(4,Math.min(144,+size||11));return{k:'text',x:p[0],y:p[1]-fz*.35,size:fz,color:color||'#000000',text:String(text),font:'sans',bold:false,a:a||0};}
  /* 編輯畫面：模式 fsym，點頁面放符號 */
  const inPage=e=>{const pg=$('#edPage');return pg&&e.target instanceof Node&&pg.contains(e.target)&&E.on;};
  window.addEventListener('pointerdown',e=>{if(E.mode!=='fsym'||e.button!==0||!inPage(e)||!E.cssBase)return;if(e.target.closest('.mk,#edPop,.mkm,[data-si],[data-ri]'))return;e.preventDefault();e.stopImmediatePropagation();
    const p=toPage(e),nb=window.pdfNearStyle?pdfNearStyle(p):null,sz=nb?Math.max(8,Math.min(20,nb.size)):12,a=(-(E.rot||0))%360;
    if(C.t==='date'){add(E.i,textMark(p,dateStr(C.fmt),nb?nb.size:11,C.color,a),'填日期');return;}
    if(C.t==='ini'){if(!C.ini){toast('先設定縮寫');return;}add(E.i,textMark(p,C.ini,nb?nb.size:11,C.color,a),'填縮寫');return;}
    add(E.i,symMark(C.t,p,sz,C.color,a),'填寫符號');},true);
  async function pick(){const opts=Object.keys(TYPES).map(k=>[k,TYPES[k],'']).concat([['date','📅 今天日期',dateStr(C.fmt)],['ini','縮寫',C.ini?'目前：'+C.ini:'例如 RA、王'],['color','顏色…',C.color==='#000000'?'黑':C.color],['fmt','日期格式…','']]);
    const v=await rabyChoose('要放哪個符號？（點頁面放上去，可以一直點；拖動、拉右下角改大小、Delete 刪）',opts);if(!v)return false;
    if(v==='color'){const c=await rabyChoose('顏色',[['#000000','黑'],['#1d4ed8','藍'],['#dc2626','紅'],['#15803d','綠']]);if(c){C.color=c;save();}return pick();}
    if(v==='fmt'){const f=await rabyChoose('日期格式',['ymd','dash','zh','roc','rocs','us'].map(k=>[k,dateStr(k)]));if(f){C.fmt=f;save();}return pick();}
    if(v==='ini'){const n=await rabyAsk('縮寫（只存在這台電腦）',C.ini||'');if(n==null)return false;C.ini=String(n).trim().slice(0,12);if(!C.ini)return false;}
    C.t=v;save();setMode('fsym');return true;}
  const tools=$('#edTools');if(tools){const ref=tools.querySelector('[data-mode="pen"]')||tools.querySelector('[data-mode="shp"]')||tools.lastElementChild;const b=document.createElement('button');b.dataset.mode='fsym';b.id='edFsym';b.title='在格子上打勾、打叉、畫圈、寫今天日期、縮寫（填沒有欄位的表格）';b.textContent='填寫符號';b.onclick=()=>pick();ref.after(b);}
  const _sm=setMode;setMode=async function(m){const r=await _sm.apply(this,arguments);if(m==='fsym'&&$('#edHint'))$('#edHint').textContent='點頁面放「'+(TYPES[C.t]||(C.t==='date'?'日期':'縮寫'))+'」，可以一直點。放好的可以拖動、拉右下角改大小、Delete 刪除。';return r;};
  /* 指令 */
  const posOf=(it,a)=>{const[PW,PH]=itemSize(it);const x=+a.x,y=+a.y;if(!isFinite(x)||!isFinite(y))throw new Error('要給 x、y（pt，從左上角算，符號的中心）');return[x,PH-y];};
  reg('fill.symbol','在頁面上放填寫符號（打勾、打叉、圓點、橫線、圈起來），變成頁面內容','page, type（check／cross／dot／line／ring）, x, y（pt 從左上角，中心）, size（pt，預設 12）, color, width、height（可直接給大小）',a=>{
    const i=a.page?(+a.page-1):(E.i||0),it=A.items[i];if(!it)throw new Error('沒有第 '+(i+1)+' 頁');const m=symMark(a.type||'check',posOf(it,a),a.size,a.color);if(a.width)m.w=+a.width;if(a.height)m.h=+a.height;add(i,m,'填寫符號');return{nocommit:true,result:{page:i+1,type:m.t,w:m.w,h:m.h}};});
  reg('fill.date','在頁面上寫今天（或指定）的日期','page, x, y（pt 從左上角，字的左邊中間）, format（ymd／dash／zh／roc／rocs／us）, date（YYYY-MM-DD，不給＝今天）, size, color',a=>{
    const i=a.page?(+a.page-1):(E.i||0),it=A.items[i];if(!it)throw new Error('沒有第 '+(i+1)+' 頁');let d=new Date();if(a.date){const q=String(a.date).match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);if(!q)throw new Error('date 要像 2026-12-22');d=new Date(+q[1],+q[2]-1,+q[3]);}
    const fmt=a.format||C.fmt;if(!['ymd','dash','zh','roc','rocs','us'].includes(fmt))throw new Error('沒有這種日期格式');const t=dateStr(fmt,d);add(i,textMark(posOf(it,a),t,a.size,a.color),'填日期');return{nocommit:true,result:{page:i+1,text:t}};});
  reg('fill.initials','在頁面上寫縮寫（名字開頭）','page, x, y, text（不給＝上次存的）, size, color',a=>{const i=a.page?(+a.page-1):(E.i||0),it=A.items[i];if(!it)throw new Error('沒有第 '+(i+1)+' 頁');
    const t=String(a.text||C.ini||'').trim().slice(0,12);if(!t)throw new Error('要給縮寫 text');if(a.text){C.ini=t;save();}add(i,textMark(posOf(it,a),t,a.size,a.color),'填縮寫');return{nocommit:true,result:{page:i+1,text:t}};});
  reg('fill.list','列出頁面上的填寫符號','',()=>{const out=[];A.items.forEach((it,i)=>{const[,PH]=itemSize(it);(it.marks||[]).forEach(m=>{if(m.k==='fsym')out.push({page:i+1,type:m.t,x:+m.cx.toFixed(1),y:+(PH-m.cy).toFixed(1),w:+m.w.toFixed(1),h:+m.h.toFixed(1),color:m.color});});});return{nocommit:true,result:out};});
  window.pdfFillSign={geo,dateStr,symMark,pick};
})();
/* v374 開啟方式（文件屬性的「初始檢視」：打開時跳到第幾頁、單頁／雙頁、縮放、全螢幕、顯示書籤或縮圖、藏工具列）＋修正細線（印前：太細的線印不出來，加粗到最小粗細）。
   A.view＝{page,layout,zoom,mode,hideTb,hideMenu,hideUI,fit,center}，正式匯出時寫進 Catalog（OpenAction、PageLayout、PageMode、ViewerPreferences）。
   A.hair＝{on,min,to}（pt），buildPDF 最外層包一層：做好後重讀，每個內容（頁面、表單）照 q/Q/cm 追蹤座標縮放和線寬，畫線時實際粗細小於 min 就在那條路徑前面改成 to、畫完改回原本的。 */
(function(){
  if(typeof reg!=='function')return;
  const LAYOUTS={SinglePage:'單頁',OneColumn:'單頁連續捲動',TwoColumnLeft:'雙頁連續（左邊起）',TwoColumnRight:'雙頁連續（封面單獨）',TwoPageLeft:'雙頁',TwoPageRight:'雙頁（封面單獨）'};
  const MODES={UseNone:'只有頁面',UseOutlines:'書籤面板',UseThumbs:'頁面縮圖',FullScreen:'全螢幕（簡報）',UseAttachments:'附件面板'};
  const ZOOMS={Fit:'整頁',FitH:'符合寬度',FitV:'符合高度',100:'100%',75:'75%',50:'50%',125:'125%',150:'150%',200:'200%'};
  const vw=()=>A.view||null,active=opt=>opt&&opt.pn===A.pn&&A.view;
  /* 拿到頁面物件編號＋拿掉書籤／附件自己加的 PageMode（換成我們的） */
  const _ol=outlineObjs;outlineObjs=function(W,items,nums,opt){W._vnums=nums;let r=_ol.apply(this,arguments);if(active(opt)&&A.view.mode&&typeof r==='string')r=r.replace(/\s*\/PageMode \/\w+/,'');return r;};
  const _mc=window.pdfMetaCat;window.pdfMetaCat=function(opt){let r=_mc?_mc(opt):'';if(!active(opt))return r;const v=A.view,vp=[];
    if(/DisplayDocTitle/.test(r)){vp.push('/DisplayDocTitle true');r=r.replace(/\s*\/ViewerPreferences << \/DisplayDocTitle true >>/,'');}
    if(v.hideTb)vp.push('/HideToolbar true');if(v.hideMenu)vp.push('/HideMenubar true');if(v.hideUI)vp.push('/HideWindowUI true');if(v.fit)vp.push('/FitWindow true');if(v.center)vp.push('/CenterWindow true');
    if(v.mode==='FullScreen')vp.push('/NonFullScreenPageMode /UseNone');
    if(vp.length)r+=' /ViewerPreferences << '+vp.join(' ')+' >>';if(v.layout&&LAYOUTS[v.layout])r+=' /PageLayout /'+v.layout;return r;};
  const _ac=window.pdfAttachCat;window.pdfAttachCat=async function(W,items,opt,hasOl){let a=_ac?await _ac.apply(this,arguments):'';if(!active(opt))return a;const v=A.view;
    if(v.mode){a=a.replace(/\s*\/PageMode \/\w+/,'');if(MODES[v.mode])a+=' /PageMode /'+v.mode;}
    const nums=W._vnums||W._nums||[];const pi=Math.max(0,Math.min(nums.length-1,(+v.page||1)-1));const n=nums[pi];
    if(n!=null&&(v.page>1||v.zoom)){const z=v.zoom||'Fit';const d=z==='Fit'?'/Fit':z==='FitH'?'/FitH null':z==='FitV'?'/FitV null':`/XYZ null null ${(+z/100).toFixed(2)}`;a+=` /OpenAction [${n} 0 R ${d}]`;}return a;};
  function setView(o){o=o||{};if(o.reset){A.view=null;return{reset:true};}const v=Object.assign({},A.view||{});
    if(o.page!=null){const p=Math.round(+o.page);if(!(p>=1))throw new Error('頁碼要是 1 以上');v.page=p;}
    const pick=(val,map,nm)=>{if(val==null)return undefined;if(val===''||val==='default')return '';const k=Object.keys(map).find(k=>k===String(val)||map[k]===val);if(k==null)throw new Error(nm+'要是 '+Object.keys(map).join('、'));return k;};
    for(const[key,map,nm]of[['layout',LAYOUTS,'版面'],['zoom',ZOOMS,'縮放'],['mode',MODES,'顯示']]){const r=pick(o[key],map,nm);if(r!==undefined)v[key]=r;}
    for(const[k,ok]of[['hideToolbar','hideTb'],['hideMenubar','hideMenu'],['hideWindowUI','hideUI'],['fitWindow','fit'],['centerWindow','center']])if(o[k]!=null)v[ok]=!!o[k];
    A.view=v;return{...v};}
  /* 修正細線 */
  async function fixHair(blob,min,to){const doc=await PDFDoc.load(await blob.arrayBuffer(),'hair'),R=x=>doc.res(x),done=new Map(),st={fixed:0,streams:0};
    const mul=(m,n)=>[m[0]*n[0]+m[1]*n[2],m[0]*n[1]+m[1]*n[3],m[2]*n[0]+m[3]*n[2],m[2]*n[1]+m[3]*n[3],m[4]*n[0]+m[5]*n[2]+n[4],m[4]*n[1]+m[5]*n[3]+n[5]];
    const f4=v=>String(+(+v).toFixed(4));
    async function proc(ref,ctm0,res){if(!(ref instanceof Ref)||done.has(ref.n))return;done.set(ref.n,null);const s=doc.get(ref.n);if(!(s instanceof Stream))return;
      const own=R(s.dict.get('Resources')),rs=own instanceof Map?own:res;let bytes=null;try{bytes=await sBytes(doc,s);}catch(e){}if(!bytes)return;
      const ops=parseContent(bytes),parts=[];let pos=0,ch=false,ctm=ctm0,w=1,stack=[],pathS=-1,inText=0;const forms=[];
      const gsLW=nm=>{try{const eg=R(rs&&rs.get('ExtGState'));const g=eg instanceof Map?R(eg.get(nm)):null;const lw=g instanceof Map?R(g.get('LW')):null;return typeof lw==='number'?lw:null;}catch(e){return null;}};
      for(const o of ops){const op=o.op,a=o.a;
        if(op==='BT')inText++;else if(op==='ET')inText=Math.max(0,inText-1);
        else if(op==='q')stack.push([ctm,w]);else if(op==='Q'){const t=stack.pop();if(t){ctm=t[0];w=t[1];}}
        else if(op==='cm'&&a.length===6&&a.every(x=>typeof x==='number'))ctm=mul(a,ctm);
        else if(op==='w'&&typeof a[0]==='number')w=a[0];
        else if(op==='gs'&&a[0]instanceof Name){const lw=gsLW(a[0].s);if(lw!=null)w=lw;}
        else if(op==='Do'&&a[0]instanceof Name){const xo=R(rs&&rs.get('XObject'));const r=xo instanceof Map?xo.get(a[0].s):null;const x=R(r);if(x instanceof Stream&&nameIs(R(x.dict.get('Subtype')),'Form')){const mt=R(x.dict.get('Matrix'));const M=Array.isArray(mt)&&mt.length===6?mt.map(v=>+R(v)||0):[1,0,0,1,0,0];forms.push([r,mul(M,ctm)]);}}
        else if(/^(m|re)$/.test(op)){if(pathS<0)pathS=o.s;}
        else if(/^(S|s|B|B\*|b|b\*)$/.test(op)&&pathS>=0&&!inText){const sc=Math.sqrt(Math.abs(ctm[0]*ctm[3]-ctm[1]*ctm[2]))||1,eff=w*sc;
          if(eff<min-1e-6){parts.push(bytes.subarray(pos,pathS),enc(f4(to/sc)+' w\n'),bytes.subarray(pathS,o.e),enc('\n'+f4(w)+' w'));pos=o.e;ch=true;st.fixed++;}pathS=-1;}
        else if(/^(f|F|f\*|n)$/.test(op))pathS=-1;}
      if(ch){parts.push(bytes.subarray(pos));let n=0;for(const p of parts)n+=p.length;const out=new Uint8Array(n);let q=0;for(const p of parts){out.set(p,q);q+=p.length;}
        const d=new Map(s.dict);for(const k of['Filter','DecodeParms','DP','Length'])d.delete(k);d.set('Filter',new Name('FlateDecode'));done.set(ref.n,new Stream(d,await deflate(out)));st.streams++;}
      for(const[r,m]of forms)await proc(r,m,rs);}
    for(const pg of doc.pages){const res=R(pg.inh.Resources);let c=pg.dict.get('Contents');c=Array.isArray(R(c))?R(c):[c];
      for(const r of c)await proc(r,[1,0,0,1,0,0],res);}
    if(!st.fixed)return Object.assign(blob,{hair:st});
    const W=new Writer();let max=0;for(const[n]of doc.x)max=Math.max(max,n);while(W.objs.length<=max)W.alloc();
    for(const[n,e]of doc.x){if(e.t!==1&&e.t!==2)continue;let v=done.has(n)&&done.get(n)?done.get(n):doc.get(n);if(v==null)continue;if(v instanceof Stream&&/^(XRef|ObjStm)$/.test((R(v.dict.get('Type'))||{}).s||''))continue;const out=[];ser(v,out,r=>r.n+' 0 R');W.set(n,out);}
    const root=doc.trailer.get('Root'),inf=doc.trailer.get('Info');const info=inf instanceof Ref?inf.n:W.add(['<< /Producer (Raby PDF) >>']);const b2=W.build(root.n,info);for(const k of Object.keys(blob))if(!(k in b2))b2[k]=blob[k];b2.hair=st;return b2;}
  const _b=buildPDF;buildPDF=async function(items,opt){const r=await _b.apply(this,arguments);if(!opt||!opt.hair||!opt.hair.on||opt.pn!==A.pn)return r;window.__pdfHairLast=null;const b=await fixHair(r,+opt.hair.min||.25,+opt.hair.to||.25);window.__pdfHairLast=b.hair;return b;};
  function setHair(o){o=o||{};if(o.on===false){A.hair=null;return{on:false};}const min=o.min==null?.25:+o.min,to=o.to==null?Math.max(min,.25):+o.to;if(!(min>0&&min<=5))throw new Error('最小粗細要在 0 到 5 pt 之間');if(!(to>=min&&to<=5))throw new Error('改成的粗細要大於等於最小粗細、5 pt 以內');A.hair={on:true,min,to};return{...A.hair};}
  reg('doc.initialView','開啟方式：別人打開這份 PDF 時跳到第幾頁、單頁或雙頁、縮放、全螢幕、顯示書籤或縮圖、藏工具列','page、layout（'+Object.keys(LAYOUTS).join('/')+'）、zoom（Fit/FitH/FitV/百分比）、mode（'+Object.keys(MODES).join('/')+'）、hideToolbar、hideMenubar、hideWindowUI、fitWindow、centerWindow、reset',a=>({nocommit:true,result:setView(a||{})}));
  reg('print.fixHairlines','修正細線：匯出時把比最小粗細還細的線加粗（印刷時太細的線會印不出來）','min（pt，預設 0.25）、to（加粗成，pt）、on（false＝關掉）',a=>({nocommit:true,result:setHair(a||{})}));
  /* 介面：文件資訊旁「開啟方式…」，印刷區「修正細線」勾選 */
  function viewUI(){const v=A.view||{};const d=document.createElement('dialog');d.className='ivDlg';d.style.cssText='background:var(--panel,#24262b);color:var(--tx,#eee);border:1px solid var(--line,#3a3d44);border-radius:14px;padding:16px;min-width:360px';
    const sel=(id,map,val,def)=>`<select id="${id}"><option value="">${def}</option>${Object.entries(map).map(([k,t])=>`<option value="${k}"${String(val)===k?' selected':''}>${t}</option>`).join('')}</select>`;
    d.innerHTML=`<b style="font-size:15px">開啟方式</b><div style="color:var(--mut,#999);font-size:12px;margin:4px 0 10px">別人用 Acrobat、瀏覽器打開這份 PDF 時看到的樣子（有些手機 App 會不理）</div>
      <div class="row">打開時到第 <input id="ivPage" type="number" min="1" value="${v.page||1}" style="width:60px"> 頁（共 ${A.items.length} 頁）</div>
      <div class="row">版面 ${sel('ivLay',LAYOUTS,v.layout,'照閱讀器的設定')}</div><div class="row">縮放 ${sel('ivZoom',ZOOMS,v.zoom,'照閱讀器的設定')}</div><div class="row">旁邊顯示 ${sel('ivMode',MODES,v.mode,'照閱讀器的設定')}</div>
      <label class="chk"><input type="checkbox" id="ivTb"${v.hideTb?' checked':''}> 藏起工具列</label><label class="chk"><input type="checkbox" id="ivMb"${v.hideMenu?' checked':''}> 藏起選單列</label><label class="chk"><input type="checkbox" id="ivUI"${v.hideUI?' checked':''}> 藏起視窗控制項</label><label class="chk"><input type="checkbox" id="ivFit"${v.fit?' checked':''}> 視窗大小配合第一頁</label><label class="chk"><input type="checkbox" id="ivCen"${v.center?' checked':''}> 視窗置中</label>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button id="ivReset">回到預設</button><button id="ivCancel">取消</button><button id="ivOk" class="pri">好</button></div>`;
    document.body.append(d);d.showModal();const q=s=>d.querySelector(s);const close=()=>{d.close();d.remove();};
    q('#ivCancel').onclick=close;q('#ivReset').onclick=()=>{A.view=null;close();toast('開啟方式回到預設');};
    q('#ivOk').onclick=()=>{try{A.view=null;const r=setView({page:+q('#ivPage').value||1,layout:q('#ivLay').value,zoom:q('#ivZoom').value,mode:q('#ivMode').value,hideToolbar:q('#ivTb').checked,hideMenubar:q('#ivMb').checked,hideWindowUI:q('#ivUI').checked,fitWindow:q('#ivFit').checked,centerWindow:q('#ivCen').checked});close();toast('已設定開啟方式，匯出時會寫進 PDF'+(r.mode==='FullScreen'?'（全螢幕：Acrobat 會先問對方要不要切換）':''));}catch(er){toast(er.message);}};return d;}
  const mb=document.getElementById('bMeta');if(mb){const b=document.createElement('button');b.id='bView';b.textContent='開啟方式…';b.title='別人打開時跳到第幾頁、單頁或雙頁、縮放、全螢幕簡報、顯示書籤';b.onclick=viewUI;mb.after(b);}
  const cm=document.getElementById('cmykOut'),rowC=cm&&cm.closest('.row');if(rowC){const r=el('div','row');r.innerHTML='<label class="chk" title="印刷時比 0.25pt 還細的線（例如 0 粗細的「最細線」）可能印不出來或斷掉，匯出時自動加粗到 0.25pt"><input type="checkbox" id="hairOut"> 修正太細的線（加粗到 0.25pt）</label>';rowC.after(r);
    const cb=r.querySelector('input');cb.onchange=()=>{if(cb.checked)setHair({});else A.hair=null;};}
  const _mk=makeOutPDF;makeOutPDF=async function(o){const r=await _mk.apply(this,arguments);if(A.hair&&A.hair.on&&window.__pdfHairLast){const h=window.__pdfHairLast;setTimeout(()=>toast(h.fixed?`已把 ${h.fixed} 條太細的線加粗到 ${A.hair.to}pt`:'沒有找到太細的線'),2600);}return r;};
  window.pdfView={setView,setHair,fixHair,LAYOUTS,MODES,ZOOMS};
})();

/* v380 表單：簽名欄位（空白的 /FT /Sig，給別人在 Acrobat 等閱讀器簽）＋日期欄位（文字欄位＋日期格式）。
   簽名欄位外觀＝淡黃底＋框＋左下 × 和簽名線（向量，不用字型）。 */
(function(){
  const _fw=fldWidget;fldWidget=function(W,m,pageNum){if(m.ft!=='sig')return _fw.apply(this,arguments);
    const x0=m.cx-m.w/2,y0=m.cy-m.h/2,R=`[${fx(x0)} ${fx(y0)} ${fx(x0+m.w)} ${fx(y0+m.h)}]`,w=fx(m.w),h=fx(m.h),k=Math.min(m.h,40),bx=fx(m.h*.18),by=fx(m.h*.22),s=k*.16;
    const ap=W.stream(`/Type /XObject /Subtype /Form /BBox [0 0 ${w} ${h}]`,enc(`q 1 0.98 0.86 rg 0 0 ${w} ${h} re f 0.55 0.55 0.55 RG 0.75 w 0.375 0.375 ${fx(m.w-.75)} ${fx(m.h-.75)} re S Q\nq 0.35 G ${fx(Math.max(.8,k*.03))} w 1 J ${bx} ${by} m ${fx(m.h*.18+s)} ${fx(m.h*.22+s)} l ${bx} ${fx(m.h*.22+s)} m ${fx(m.h*.18+s)} ${by} l S 0.6 G 0.6 w ${fx(m.h*.18+s*1.6)} ${by} m ${fx(m.w-m.h*.18)} ${by} l S Q\n`));
    const n=W.add([`<< /Type /Annot /Subtype /Widget /FT /Sig /T ${pdfText(m.name)} /Rect ${R} /F 4 /P ${pageNum} 0 R /MK << /BC [0.55 0.55 0.55] /BG [1 0.98 0.86] >> /AP << /N ${ap} 0 R >> >>`]);
    W._hasSig=true;return n;};
  const _fn=fldName;fldName=function(ft){if(ft==='sig'||ft==='date'){const base=ft==='sig'?'簽名':'日期',used=allFldNames();let i=1;while(used.has(base+i))i++;return base+i;}return _fn.apply(this,arguments);};
  const DEFP='yyyy/mm/dd';
  function addField(a){const i=a.page?(+a.page-1):(E.i||0),it=A.items[i];if(!it)throw new Error('沒有第 '+(i+1)+' 頁');const ft=a.type,[PW,PH]=itemSize(it);
    const w=+a.w||(ft==='sig'?200:110),h=+a.h||(ft==='sig'?44:20),x=a.x!=null?+a.x:72,y=a.y!=null?+a.y:72;const name=a.name?String(a.name):fldName(ft);if(allFldNames().has(name))throw new Error('已經有叫「'+name+'」的欄位');
    const m={k:'fld',ft:ft==='date'?'text':'sig',name,cx:x+w/2,cy:PH-y-h/2,w,h,a:0};if(ft==='date')m.fmt={t:'date',date:String(a.pattern||DEFP)};
    it.marks=[...(it.marks||[]),m];A._lbl=ft==='sig'?'簽名欄位':'日期欄位';commit();if(typeof renderMarksDom==='function'&&E.i===i&&E.on)renderMarksDom();return {nocommit:true,result:name};}
  const C=CMDS['form.addField'];if(C){const run0=C.run;C.params=C.params.replace('combo）','combo／sig 簽名欄位／date 日期欄位）')+', pattern（日期格式，預設 yyyy/mm/dd）';C.run=a=>a&&(a.type==='sig'||a.type==='date')?addField(a):run0(a);}
  /* 拖框做出來的：E.fldType 是 sig／date */
  const _sm=setMode;setMode=async function(md){if(md!=='fld')return _sm.apply(this,arguments);const rc=window.rabyChoose;
    window.rabyChoose=async function(q,list,o){if(q==='要做哪一種欄位？'&&Array.isArray(list)){window.rabyChoose=rc;const L2=list.slice();const ci=L2.findIndex(x=>x[0]==='combo');L2.splice(ci<0?L2.length:ci+1,0,['date','日期','點下去會照日期格式（例如 2026/12/22）'],['sig','簽名欄位','空白的簽名格，對方用 Acrobat、Foxit 等簽']);
      const r=await rc.call(this,q,L2,{...(o||{}),def:Math.max(0,L2.findIndex(x=>x[0]===(E.fldType||'text')))});return r;}return rc.apply(this,arguments);};
    try{return await _sm.apply(this,arguments);}finally{window.rabyChoose=rc;}};
  /* 拖完框補日期格式；E.fldType=date 時記號的 ft 改成 text */
  const _cm=commit;commit=function(){if(E&&E.on&&(E.fldType==='date')){A.items.forEach(it=>{const mk=it.marks||[];if(mk.some(m=>m.k==='fld'&&m.ft==='date')){it.marks=mk.map(m=>m.k==='fld'&&m.ft==='date'?{...m,ft:'text',fmt:{t:'date',date:DEFP},name:/^文字\d+$/.test(m.name||'')?fldName('date'):m.name}:m);}});}return _cm.apply(this,arguments);};
  /* 編輯畫面顯示 */
  const _rd=renderMarksDom;renderMarksDom=function(){const r=_rd.apply(this,arguments);try{const it=A.items[E.i];document.querySelectorAll('#edOv .mk.fld').forEach(d=>{const m=it&&it.marks&&it.marks[+d.dataset.i];if(!m)return;const tn=[...d.childNodes].find(x=>x.nodeType===3);const setT=t=>{if(tn)tn.nodeValue=t;else d.prepend(t);};if(m.ft==='sig'){setT('✍ '+m.name);d.style.background='#fde68a66';d.style.borderColor='#d97706';d.style.color='#92400e';d.title='簽名欄位「'+m.name+'」：匯出後別人可以在 Acrobat 等閱讀器點這格簽名';}else if(m.fmt&&m.fmt.t==='date'&&tn&&!tn.nodeValue.startsWith('📅'))setT('📅 '+tn.nodeValue);});}catch(e){}return r;};
  reg('form.sigFields','列出自己做的簽名欄位','',()=>({nocommit:true,result:A.items.flatMap((it,i)=>(it.marks||[]).filter(m=>m.k==='fld'&&m.ft==='sig').map(m=>({page:i+1,name:m.name,w:m.w,h:m.h})))}));
  window.pdfSigField={add:a=>addField({...a,type:'sig'}).result};
})();
/* v386 書籤編輯器：A.olTree=[{t 名字,id 頁面 item id,k 子書籤}]（null＝自動：原檔書籤＋合併每檔一層＋自己加的）。
   第一次編輯時把目前自動的書籤樹複製成 olTree，之後拖曳排順序、升降層級、改名、改頁、刪除、加。頁被刪掉時：有子書籤就跳到第一個還在的子書籤，沒有就不匯出。
   跟著復原（hist 項目 .ol）、自動存檔（olt＝用頁序存）。 */
(function(){
  if(A.olTree===undefined)A.olTree=null;
  const cp=l=>l.map(n=>({t:n.t,id:n.id,k:cp(n.k||[]),...(n.u?{u:1}:{})}));
  function fromAuto(){const top=window.pdfOutlineAuto?pdfOutlineAuto(A.items,{...A,files:A.files}):[];const f=l=>l.filter(b=>A.items[b.page]).map(b=>({t:String(b.title).slice(0,200),id:A.items[b.page].id,k:f(b.kids||[]),...(b.u?{u:1}:{})}));return f(top);}
  window.pdfOlOverride=function(items){if(!A.olTree)return null;const ix=new Map();items.forEach((it,i)=>{if(it&&it.id!=null&&!ix.has(it.id))ix.set(it.id,i);});
    const map=l=>{const o=[];for(const n of l){const kids=map(n.k||[]);let page=ix.get(n.id);if(page==null&&kids.length)page=kids[0].page;if(page==null)continue;o.push({title:n.t,page,kids});}return o;};return map(A.olTree);};
  window.pdfOlSave=()=>{if(!A.olTree)return undefined;const ix=new Map(A.items.map((it,i)=>[it.id,i]));const f=l=>l.map(n=>({t:n.t,p:ix.has(n.id)?ix.get(n.id):-1,k:f(n.k||[]),...(n.u?{u:1}:{})}));return f(A.olTree);};
  window.pdfOlLoad=t=>{const f=l=>l.map(n=>({t:n.t,id:n.p>=0&&A.items[n.p]?A.items[n.p].id:-1,k:f(n.k||[]),...(n.u?{u:1}:{})}));try{A.olTree=f(t);}catch(e){A.olTree=null;}};
  {const _c=commit;commit=function(){const r=_c.apply(this,arguments);if(hist[hi])hist[hi].ol=A.olTree;if(P)draw();return r;};
   const _r=restore;restore=function(i){const v=_r.apply(this,arguments);const h=hist[i];A.olTree=h&&h.ol!==undefined?h.ol:null;if(P)draw();return v;};
   if(hist[hi]&&hist[hi].ol===undefined)hist[hi].ol=A.olTree;}
  // 攤平：每個書籤的路徑（陣列索引）＋層級
  function flat(){const o=[];const w=(l,d,path)=>l.forEach((n,i)=>{o.push({n,level:d,path:path.concat(i)});w(n.k||[],d+1,path.concat(i));});w(A.olTree||[],0,[]);return o;}
  function listAt(path){let l=A.olTree;for(let j=0;j<path.length-1;j++)l=l[path[j]].k;return l;}
  function ensure(){if(!A.olTree)A.olTree=fromAuto();A.olTree=cp(A.olTree);}
  function get(ix){const f=flat();const e=f[ix-1];if(!e)throw new Error('沒有第 '+ix+' 個書籤（共 '+f.length+' 個）');return e;}
  const pageIx=id=>A.items.findIndex(it=>it.id===id);
  const info=()=>flat().map((e,i)=>({index:i+1,title:e.n.t,page:pageIx(e.n.id)+1||null,level:e.level}));
  function idxArg(a){const v=a.index!=null?a.index:a.bookmark;if(v==null)throw new Error('要指定第幾個書籤（index，從 1 開始，看 bookmarks.list）');if(typeof v==='string'&&isNaN(+v)){const f=flat(),k=f.findIndex(e=>e.n.t===v);if(k<0)throw new Error('找不到書籤「'+v+'」');return k+1;}return +v;}
  function pageId(p){const i=(+p)-1;if(!A.items[i])throw new Error('沒有第 '+p+' 頁');return A.items[i].id;}
  const ops={
    rename(a){const e=get(idxArg(a));const t=String(a.title??'').trim();if(!t)throw new Error('名字不能空白');e.n.t=t.slice(0,200);},
    setPage(a){const e=get(idxArg(a));e.n.id=pageId(a.page);},
    delete(a){const e=get(idxArg(a));const l=listAt(e.path),i=e.path[e.path.length-1];if(a.keepKids){l.splice(i,1,...(e.n.k||[]));}else l.splice(i,1);},
    indent(a){const e=get(idxArg(a));const l=listAt(e.path),i=e.path[e.path.length-1];if(i===0)throw new Error('第一個書籤（同一層最上面）不能再往內縮：上面要有一個書籤當它的上一層');const p=l[i-1];l.splice(i,1);p.k=(p.k||[]).concat([e.n]);},
    outdent(a){const e=get(idxArg(a));if(e.path.length<2)throw new Error('已經在最外層');const l=listAt(e.path),i=e.path[e.path.length-1];const pp=e.path.slice(0,-1),pl=listAt(pp),pi=pp[pp.length-1];const after=l.splice(i);const n=after.shift();n.k=(n.k||[]).concat(after);pl.splice(pi+1,0,n);},
    move(a){const from=idxArg(a);const f=flat();const e=f[from-1];if(!e)throw new Error('沒有第 '+from+' 個書籤');const pos=a.pos||'before';if(!['before','after','inside'].includes(pos))throw new Error('pos 要是 before、after 或 inside');
      if(a.to==null)throw new Error('要給 to（移到第幾個書籤的前面／後面／裡面）');const t=f[(+a.to)-1];if(!t)throw new Error('沒有第 '+a.to+' 個書籤');
      if(t.n===e.n)return;const inSelf=t.path.length>e.path.length&&e.path.every((v,j)=>t.path[j]===v);if(inSelf)throw new Error('不能放進自己裡面');
      const tn=t.n;listAt(e.path).splice(e.path[e.path.length-1],1);
      const loc=()=>{const g=flat().find(x=>x.n===tn);return g;};const g=loc();
      if(pos==='inside'){tn.k=(tn.k||[]).concat([e.n]);}else{const l=listAt(g.path),i=g.path[g.path.length-1];l.splice(pos==='after'?i+1:i,0,e.n);}},
    up(a){const e=get(idxArg(a));const l=listAt(e.path),i=e.path[e.path.length-1];if(i===0)throw new Error('已經在這一層最上面');[l[i-1],l[i]]=[l[i],l[i-1]];},
    down(a){const e=get(idxArg(a));const l=listAt(e.path),i=e.path[e.path.length-1];if(i>=l.length-1)throw new Error('已經在這一層最下面');[l[i+1],l[i]]=[l[i],l[i+1]];},
    add(a){const id=pageId(a.page);const n={t:String(a.title||('第 '+a.page+' 頁')).trim().slice(0,200)||'書籤',id,k:[]};
      if(a.after!=null||a.inside!=null){const f=flat(),t=f[(+(a.after??a.inside))-1];if(!t)throw new Error('沒有第 '+(a.after??a.inside)+' 個書籤');if(a.inside!=null)t.n.k=(t.n.k||[]).concat([n]);else{const l=listAt(t.path);l.splice(t.path[t.path.length-1]+1,0,n);}}
      else{const pg=(+a.page)-1;const l=A.olTree;let k=l.findIndex(x=>{const p=pageIx(x.id);return p>pg;});if(k<0)k=l.length;l.splice(k,0,n);}
      return flat().findIndex(e=>e.n===n)+1;}};
  const LBL={rename:'書籤改名',setPage:'書籤改頁',delete:'刪除書籤',indent:'書籤往內縮',outdent:'書籤往外移',move:'移動書籤',up:'移動書籤',down:'移動書籤',add:'加書籤'};
  function edit(act,a){if(!ops[act])throw new Error('action 要是 '+Object.keys(ops).join('、'));const old=A.olTree;ensure();try{const r=ops[act](a||{});A._lbl=LBL[act];return{index:typeof r==='number'?r:undefined,bookmarks:info()};}catch(e){A.olTree=old;throw e;}}
  reg('bookmarks.edit','編輯書籤（改名、改頁、刪除、往內縮、往外移、移動、上下、加）：第一次編輯會把目前自動的書籤變成可以自由改的書籤','action（rename、setPage、delete、indent、outdent、move、up、down、add）, index（第幾個，看 bookmarks.list；也可以打名字）, title, page, to＋pos（before、after、inside）, after／inside（加在第幾個後面／裡面）, keepKids（刪除時子書籤留著）',a=>edit(a.action,a));
  reg('bookmarks.reset','書籤回到自動（原檔書籤＋合併每檔一層＋自己加在頁上的書籤），自己排過的拿掉','',()=>{if(!A.olTree)return{nocommit:true,result:{custom:false}};A.olTree=null;A._lbl='書籤回到自動';return{custom:false,bookmarks:info()};});
  reg('bookmarks.custom','把目前自動的書籤變成可以自由編輯的（之後加頁、合併不會再自動加書籤）','',()=>{if(A.olTree)return{nocommit:true,result:{custom:true}};ensure();A._lbl='開始編輯書籤';return{custom:true,bookmarks:info()};});
  reg('bookmarks.tree','列出目前的書籤（含層級、第幾頁、是不是自己排過的）','',()=>({nocommit:true,result:{custom:!!A.olTree,bookmarks:A.olTree?info():(window.pdfOutlineTree?(()=>{const o=[];const w=(l,d)=>l.forEach(b=>{o.push({index:o.length+1,title:b.title,page:b.page+1,level:d});w(b.kids,d+1);});w(pdfOutlineTree(A.items,{...A,files:A.files}),0);return o;})():[])}}));
  // 舊指令：自己排過時，加／拿掉頁上的書籤也改到樹
  {const _a=CMDS['bookmark.add'].run;CMDS['bookmark.add'].run=a=>{const r=_a(a);if(A.olTree){const i=r.page-1,id=A.items[i].id,t=A.items[i].bm;const ex=flat().find(e=>e.n.id===id&&e.n.u);if(ex)ex.n.t=t;else{A.olTree=cp(A.olTree);const n={t,id,k:[],u:1};const l=A.olTree;let k=l.findIndex(x=>pageIx(x.id)>i);if(k<0)k=l.length;l.splice(k,0,n);}}return r;};
   const _d=CMDS['bookmark.remove'].run;CMDS['bookmark.remove'].run=a=>{const r=_d(a);if(A.olTree){const ids=new Set(A.items.filter(it=>!it.bm).map(it=>it.id));A.olTree=cp(A.olTree);const rm=l=>l.filter(n=>!(n.u&&ids.has(n.id))).map(n=>({...n,k:rm(n.k||[])}));A.olTree=rm(A.olTree);}return r;};}
  // 面板
  let P=null,drag=null;
  function draw(){if(!P)return;const box=P.querySelector('.beList');box.textContent='';const f=A.olTree?flat():[];P.querySelector('.beMode').textContent=A.olTree?'自己排的書籤（加頁、合併不會再自動加）':'目前是自動書籤：動任何一個就會變成自己排的';
    const rows=A.olTree?f.map((e,i)=>({t:e.n.t,page:pageIx(e.n.id)+1,level:e.level,i:i+1})):(()=>{const o=[];const w=(l,d)=>l.forEach(b=>{o.push({t:b.title,page:b.page+1,level:d,i:o.length+1});w(b.kids,d+1);});w(window.pdfOutlineTree?pdfOutlineTree(A.items,{...A,files:A.files}):[],0);return o;})();
    if(!rows.length)box.append(el('div','beEmpty','還沒有書籤：勾選一頁按「＋ 加書籤」'));
    rows.forEach(r=>{const d=el('div','beRow');d.dataset.i=r.i;d.style.paddingLeft=(6+r.level*18)+'px';const h=el('span','beGrip','⋮⋮');h.title='按住拖曳：放在別的書籤上半＝放前面、下半＝放後面、靠右＝放進去當子書籤';
      const t=el('span','beT',r.t);t.title='點一下跳到那一頁，點兩下改名';const pg=el('input','bePg');pg.type='number';pg.min=1;pg.max=A.items.length;pg.value=r.page>0?r.page:'';pg.title='跳到第幾頁';
      const bt=(x,tip,act)=>{const b=el('button','beB',x);b.title=tip;b.onclick=e=>{e.stopPropagation();go(act,{index:r.i});};return b;};
      d.append(h,t,pg,bt('↑','往上','up'),bt('↓','往下','down'),bt('←','往外移一層','outdent'),bt('→','往內縮（變成上一個的子書籤）','indent'),bt('✕','刪除（子書籤一起刪；按住 Shift＝子書籤留著）','delete'));
      d.querySelector('.beB:last-child').onclick=e=>{e.stopPropagation();go('delete',{index:r.i,keepKids:e.shiftKey});};
      pg.onchange=()=>go('setPage',{index:r.i,page:+pg.value});
      t.onclick=()=>{if(t._cl&&Date.now()-t._cl<450){t._cl=0;ren(r.i,r.t);return;}t._cl=Date.now();const tile=document.querySelectorAll('#grid .tile')[r.page-1];if(tile){tile.scrollIntoView({block:'center'});tile.animate([{outline:'3px solid #2fa36b'},{outline:'3px solid transparent'}],{duration:1000});}};
      h.onpointerdown=e=>{e.preventDefault();drag={from:r.i,el:d};d.classList.add('beDrag');};box.append(d);});}
  async function ren(i,t){const v=await rabyAsk('書籤名字',t);if(v==null||!String(v).trim())return;go('rename',{index:i,title:String(v).trim()});}
  async function go(act,a){try{await runCmd('bookmarks.edit',{action:act,...a});commit();draw();}catch(e){toast(e.message);}}
  window.addEventListener('pointermove',e=>{if(!drag||!P)return;P.querySelectorAll('.beRow').forEach(x=>x.classList.remove('beBefore','beAfter','beIn'));const r=document.elementFromPoint(e.clientX,e.clientY);const row=r&&r.closest&&r.closest('.beRow');if(!row||row===drag.el){drag.to=null;return;}
    const b=row.getBoundingClientRect(),y=(e.clientY-b.top)/b.height,x=e.clientX-b.left;const pos=x>b.width*.55&&y>.25&&y<.75?'inside':y<.5?'before':'after';drag.to=+row.dataset.i;drag.pos=pos;row.classList.add(pos==='inside'?'beIn':pos==='before'?'beBefore':'beAfter');});
  window.addEventListener('pointerup',()=>{if(!drag)return;const d=drag;drag=null;if(P)P.querySelectorAll('.beRow').forEach(x=>x.classList.remove('beBefore','beAfter','beIn','beDrag'));if(d.to)go('move',{index:d.from,to:d.to,pos:d.pos});});
  function open(){if(P){P.remove();P=null;return;}P=el('div','bePan');P.innerHTML='<div class="beHd"><b>編輯書籤</b><span class="beMode"></span><button class="beX" title="關閉">✕</button></div><div class="beList"></div><div class="beFt"><button class="beAdd">＋ 加書籤（勾選的頁）</button><button class="beReset">回到自動</button></div><div class="beTip">拖 ⋮⋮ 排順序（放在書籤右半邊＝變成它的子書籤），← → 改層級，點兩下名字改名，數字＝跳到第幾頁。可以 Ctrl+Z。</div>';
    document.body.append(P);P.querySelector('.beX').onclick=open;
    P.querySelector('.beAdd').onclick=async()=>{const ix=A.items.map((it,i)=>A.sel.has(it.id)?i:-1).filter(i=>i>=0);if(!ix.length)return toast('先勾選要加書籤的那一頁');const v=await rabyAsk('書籤名字',('第 '+(ix[0]+1)+' 頁'));if(v==null||!String(v).trim())return;go('add',{page:ix[0]+1,title:String(v).trim()});};
    P.querySelector('.beReset').onclick=async()=>{if(!A.olTree)return toast('已經是自動書籤');if(!await rabyConfirm('拿掉自己排的書籤，回到自動（原檔書籤＋合併每檔一層＋頁上的書籤）？可以 Ctrl+Z'))return;try{await runCmd('bookmarks.reset',{});commit();draw();}catch(e){toast(e.message);}};draw();}
  const st=document.createElement('style');st.textContent='.bePan{position:fixed;right:18px;top:80px;width:420px;max-height:70vh;display:flex;flex-direction:column;background:var(--panel,#222);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:12px;box-shadow:0 12px 40px #0008;z-index:60;font-size:13px}.beHd{display:flex;gap:8px;align-items:center;padding:10px 12px;border-bottom:1px solid var(--line,#444)}.beMode{flex:1;font-size:11px;color:var(--mut,#999)}.beX{background:none;border:0;color:inherit;cursor:pointer}.beList{overflow:auto;padding:6px 0;flex:1}.beRow{display:flex;align-items:center;gap:4px;padding:3px 6px;border-top:2px solid transparent;border-bottom:2px solid transparent}.beRow:hover{background:#ffffff0d}.beGrip{cursor:grab;color:var(--mut,#888);user-select:none;padding:0 3px}.beT{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer}.bePg{width:46px}.beB{padding:1px 5px;font-size:11px}.beBefore{border-top-color:#2fa36b}.beAfter{border-bottom-color:#2fa36b}.beIn{background:#2fa36b33}.beDrag{opacity:.5}.beFt{display:flex;gap:6px;padding:8px 12px;border-top:1px solid var(--line,#444)}.beTip{font-size:11px;color:var(--mut,#999);padding:0 12px 10px}.beEmpty{padding:14px;color:var(--mut,#999)}';document.head.append(st);
  const ref=document.getElementById('bBmView');if(ref){const b=el('button',null,'編輯書籤…');b.id='bBmEdit';b.title='拖曳排書籤順序、改層級、改名、刪除（像 Acrobat 的書籤面板）';b.onclick=open;ref.after(b);}
  reg('bookmarks.panel','打開／關掉書籤編輯面板','',()=>{open();return{nocommit:true,result:{open:!!P}};});
  window.pdfBookmarks={edit,flat:info,open};
})();

/* ============ v392 Logo 圖片浮水印 ============
   A.wm.img＝圖片（dataURL，長邊最多 1600）、A.wm.imgGray＝變黑白。有圖片時浮水印用圖片（有字的話字放在圖片下面），
   大小、角度、濃淡、鋪滿照原本浮水印設定。匯出時變成一張有透明度的圖片放在每一頁（跟文字浮水印同一條路）。 */
(function(){
  const loadImg=src=>new Promise((ok,no)=>{const im=new Image();im.onload=()=>ok(im);im.onerror=()=>no(new Error('圖片讀不進來'));im.src=src;});
  async function make(W,o){const im=await loadImg(o.img),font='900 120px "Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif',c=document.createElement('canvas'),x=c.getContext('2d');
    const lines=String(o.text||'').trim()?String(o.text).split('\n'):[],lh=150;x.font=font;let tw=0;lines.forEach(l=>tw=Math.max(tw,x.measureText(l).width));
    let L=Math.min(1600,Math.max(480,im.naturalWidth));if(tw)L=Math.max(L,Math.min(1600,tw));const LH=Math.round(L*im.naturalHeight/im.naturalWidth);
    c.width=Math.ceil(Math.max(L,tw))+40;c.height=LH+20+(lines.length?lines.length*lh+20:0);
    x.drawImage(im,(c.width-L)/2,10,L,LH);
    if(lines.length){x.font=font;x.textBaseline='middle';x.textAlign='center';x.fillStyle=o.color||'#888888';lines.forEach((l,i)=>x.fillText(l,c.width/2,LH+30+lh*(i+.5)));}
    const d=x.getImageData(0,0,c.width,c.height).data,n=c.width*c.height,rgb=new Uint8Array(n*3),al=new Uint8Array(n),k=clamp(o.opacity,0,1);
    for(let i=0;i<n;i++){let r=d[i*4],g=d[i*4+1],b=d[i*4+2];if(o.imgGray){const y=Math.round(.299*r+.587*g+.114*b);r=g=b=y;}rgb[i*3]=r;rgb[i*3+1]=g;rgb[i*3+2]=b;al[i]=Math.round(d[i*4+3]*k);}
    const sm=W.stream(`/Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode`,await deflate(al));
    const num=W.stream(`/Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /SMask ${sm} 0 R`,await deflate(rgb));return{num,asp:c.height/c.width};}
  async function toData(src){const im=await loadImg(src),s=Math.min(1,1600/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.naturalWidth*s));c.height=Math.max(1,Math.round(im.naturalHeight*s));c.getContext('2d').drawImage(im,0,0,c.width,c.height);return{url:c.toDataURL('image/png'),w:c.width,h:c.height};}
  const fileUrl=f=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(new Error('檔案讀不進來'));r.readAsDataURL(f);});
  async function set(a){a=a||{};let info=null;
    if(a.remove){A.wm.img='';}
    else if(a.url||a.file||a.dataUrl){const src=a.file?await fileUrl(a.file):a.dataUrl||a.url;let r;try{r=await toData(src);}catch(e){throw new Error('圖片讀不進來（請用 PNG、JPG、SVG）');}A.wm.img=r.url;info={w:r.w,h:r.h};}
    if(a.gray!=null)A.wm.imgGray=!!a.gray;
    if(a.size!=null)A.wm.size=clamp(+a.size||40,10,100);if(a.angle!=null)A.wm.angle=clamp(+a.angle||0,-180,180);if(a.opacity!=null)A.wm.opacity=clamp(+a.opacity||.18,.03,1);if(a.tile!=null)A.wm.tile=!!a.tile;
    if(a.keepText===false)A.wm.text='';
    A._lbl=A.wm.img?'Logo 浮水印':'拿掉 Logo 浮水印';sync();return{on:!!A.wm.img,size:A.wm.size,angle:A.wm.angle,opacity:A.wm.opacity,tile:A.wm.tile,gray:!!A.wm.imgGray,text:A.wm.text||'',image:info};}
  function sync(){const p=$('#wmImgPrev'),d=$('#wmImgDel'),g=$('#wmImgGray');if(!p)return;p.hidden=!A.wm.img;if(A.wm.img)p.src=A.wm.img;else p.removeAttribute('src');d.hidden=!A.wm.img;g.checked=!!A.wm.imgGray;}
  function ui(){const t=$('#wmTile');if(!t||$('#wmImgRow'))return;const row=t.closest('.row'),r=document.createElement('div');r.className='row';r.id='wmImgRow';r.title='公司 Logo 當浮水印（大小、角度、濃淡、鋪滿用上面的設定；有打字的話字放在 Logo 下面）';
    r.innerHTML='<label>Logo</label><button id="wmImgPick">選圖片…</button><img id="wmImgPrev" hidden alt="" style="height:26px;max-width:90px;object-fit:contain;background:repeating-conic-gradient(#555 0 25%,#777 0 50%) 0 0/8px 8px;border-radius:4px"><label class="chk"><input type="checkbox" id="wmImgGray"> 黑白</label><button id="wmImgDel" hidden>拿掉</button><input type="file" id="wmImgFile" accept="image/*" hidden>';
    row.after(r);
    $('#wmImgPick').onclick=()=>$('#wmImgFile').click();
    $('#wmImgFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{const first=!A.wm.img&&!A.wm.text;await set({file:f});if(first){A.wm.size=35;A.wm.angle=0;A.wm.opacity=.15;}syncForm();commit();toast('已放上 Logo 浮水印：每一頁正中間（大小、角度、濃淡可以用上面的滑桿調）');}catch(err){toast(err.message);}};
    $('#wmImgDel').onclick=()=>{set({remove:true});commit();toast('已拿掉 Logo 浮水印');};
    $('#wmImgGray').onchange=e=>{set({gray:e.target.checked});commit();};sync();}
  syncForm=(f=>function(){const r=f.apply(this,arguments);sync();return r;})(syncForm);
  ui();
  window.pdfWmImg={make,set,sync};
  reg('watermark.image','Logo 圖片浮水印（每一頁都有；大小、角度、濃淡、鋪滿跟文字浮水印共用）','url 或 dataUrl 或 file（圖片）, remove（true＝拿掉）, gray（變黑白）, size（寬度佔頁面 % 10-100）, angle, opacity（0.03-1）, tile（鋪滿）, keepText（false＝拿掉浮水印字）',async a=>set(a));
})();

/* v398 原本的圖片：旋轉、翻轉、回到原本位置（接在 v137「圖片」模式後面；畫質不變，只是在那個 Do 前面多套一層矩陣） */
(function(){
  const qbox=q=>{const xs=q.map(p=>p[0]),ys=q.map(p=>p[1]);return{x0:Math.min(...xs),y0:Math.min(...ys),x1:Math.max(...xs),y1:Math.max(...ys)};};
  const itemOf=a=>{const i=a.page!=null?+a.page-1:(E.on?E.i:0);const it=A.items[i];if(!it)throw new Error('沒有第 '+(i+1)+' 頁');if(it.src.type!=='pdf')throw new Error('這頁不是 PDF，沒有原本的圖片可以改');return it;};
  async function pageImgs(it){const pg=await itemPage(it);const r=await renderPage(pg,.25,{rot:it.rot,imgx:imgxOf(it),skip:editSkip(it)});return{imgs:r.imgs.filter(q=>q.oi>=0),base:pageBase(pg,1,it.rot).base};}
  function setX(it,oi,fn){const ms=(it.marks||[]).slice(),i=ms.findIndex(m=>m.k==='imgx'&&m.oi===oi);const old=i>=0?ms[i]:null;const nm=fn(old);if(i>=0)ms.splice(i,1);if(nm)ms.push(nm);it.marks=ms;}
  function apply(it,q,S){setX(it,q.oi,old=>{const c0=old?old.c0:q.ctm.slice(),C2=mmul(q.ctm,S);return{k:'imgx',oi:q.oi,c0,T:mmul(C2,minv(c0)),del:false};});}
  /* Sv＝在「看得到的頁面」（左上原點、往下為正）上，繞圖片中心做的變換 */
  function viewOp(base,q,Sv){const b=qbox(q),c=mapp(base,(b.x0+b.x1)/2,(b.y0+b.y1)/2),T=[1,0,0,1,-c[0],-c[1]],Tb=[1,0,0,1,c[0],c[1]];return mmul(mmul(base,mmul(mmul(T,Sv),Tb)),minv(base));}
  async function transform(a){const it=itemOf(a),{imgs,base}=await pageImgs(it),q=imgs[(+a.index||1)-1];if(!q)throw new Error('這頁沒有第 '+(a.index||1)+' 張圖片（共 '+imgs.length+' 張）');
    if(a.reset){const had=(it.marks||[]).some(m=>m.k==='imgx'&&m.oi===q.oi);if(!had)throw new Error('這張圖片沒有改過');setX(it,q.oi,()=>null);A._lbl='圖片回到原本的樣子';return'回到原本的樣子';}
    let Sv=[1,0,0,1,0,0],lbl=[];const deg=+(a.rotate||0);if(deg){const t=deg*Math.PI/180,c=Math.cos(t),s=Math.sin(t);Sv=mmul(Sv,[c,s,-s,c,0,0]);lbl.push('旋轉 '+deg+'°');}
    if(a.flipH){Sv=mmul(Sv,[-1,0,0,1,0,0]);lbl.push('左右翻轉');}if(a.flipV){Sv=mmul(Sv,[1,0,0,-1,0,0]);lbl.push('上下翻轉');}
    if(!lbl.length)throw new Error('要給 rotate（度數，正＝順時針）、flipH 或 flipV');
    apply(it,q,viewOp(base,q,Sv));A._lbl='圖片'+lbl.join('、');return lbl.join('、');}
  reg('image.transform','旋轉、翻轉頁面上原本的圖片（畫質不變），或回到原本的樣子','page, index（第幾張，見 images.list）, rotate（度數，正＝順時針）, flipH, flipV, reset（true＝拿掉所有移動縮放旋轉）',transform);
  /* 編輯畫面「圖片」模式的小工具列多四顆按鈕 */
  const lay=()=>document.getElementById('imgxLay');
  function idxOn(){const L=lay();if(!L)return -1;const bs=[...L.querySelectorAll('.ib')];return bs.findIndex(b=>b.classList.contains('on'));}
  async function act(o){const i=idxOn();if(i<0)return;try{await transform({page:E.i+1,index:i+1,...o});commit();await drawEditor(true);
      const L=lay(),b=L&&L.querySelectorAll('.ib')[i];if(b){b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,pointerId:1}));b.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:1}));}}catch(e){toast(e.message);}}
  const mo=new MutationObserver(()=>{const L=lay();if(!L)return;const bar=L.querySelector('.ibar');if(!bar||bar.querySelector('.ixT'))return;
    [['↻','順時針轉 90°',{rotate:90}],['↺','逆時針轉 90°',{rotate:-90}],['⇋','左右翻轉',{flipH:true}],['⇵','上下翻轉',{flipV:true}],['原樣','回到原本的位置、大小、方向',{reset:true}]].forEach(([t,tt,o])=>{const b=document.createElement('button');b.className='ixT';b.textContent=t;b.title=tt;b.onclick=e=>{e.stopPropagation();act(o);};bar.append(b);});});
  const start=()=>{const L=lay();if(L)mo.observe(L,{childList:true});else setTimeout(start,500);};start();
  window.pdfImgTransform={transform};
})();

/* v404 檢查空間使用（像 PDF 軟體「最佳化」裡的「檢查空間使用量」）：原本的檔案裡，照片、字型、頁面內容、表單物件、註解、附件、中繼資料、
   書籤標籤等各佔多少；哪幾頁最大、哪幾張圖最大（像素、放在頁面上的實際解析度），最後給建議（壓縮選哪個、要不要拿掉附件）。只看不改檔。
   算的是檔案裡壓縮後的大小（stream 的原始位元組）；同一張圖用在很多頁只算一次（算在第一次出現的那頁）。 */
(function(){
  const CAT={img:'照片、圖片',font:'字型',content:'頁面內容（文字、線條）',form:'表單物件（群組）',annot:'註解、表單外觀',att:'附件',meta:'中繼資料、縮圖',color:'色彩描述檔',other:'結構與其他（頁面設定、書籤、交叉表…）'};
  const sz=st=>st&&st.data?st.data.length:0,mb=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(n<10240?1:0)+' KB':(n/1048576).toFixed(n<10485760?2:1)+' MB';
  function audit(o={}){const docs=new Map(),seen=new Set(),pages=[],imgs=[],tot={};let bytesAll=0,extraImgPages=0;Object.keys(CAT).forEach(k=>tot[k]=0);
    const add=(k,st,pi)=>{if(!st||seen.has(st))return 0;seen.add(st);const n=sz(st);tot[k]+=n;if(pi!=null&&pages[pi])pages[pi].b+=n;return n;};
    A.items.forEach((it,i)=>{pages.push({p:i+1,b:0,img:0});
      if(!it||!it.src)return;if(it.src.type==='img'){if(it.src.jpeg&&!seen.has(it.src)){seen.add(it.src);const n=it.src.jpeg.length||it.src.jpeg.byteLength||0;tot.img+=n;pages[i].b+=n;pages[i].img+=n;extraImgPages++;imgs.push({page:i+1,bytes:n,w:it.src.w||0,h:it.src.h||0,filter:'JPG（圖片頁）'});}return;}
      if(it.src.type!=='pdf')return;const pg=it.src.page,doc=pg.doc;if(!docs.has(doc))docs.set(doc,[]);docs.get(doc).push(i);const R=x=>doc.res(x);
      const fontWalk=f=>{f=R(f);if(!(f instanceof Map))return;const fd=R(f.get('FontDescriptor'));if(fd instanceof Map)for(const k of['FontFile','FontFile2','FontFile3']){const s=R(fd.get(k));if(s instanceof Stream)add('font',s,i);}
        const df=R(f.get('DescendantFonts'));if(Array.isArray(df))df.forEach(fontWalk);const cp=R(f.get('CharProcs'));if(cp instanceof Map)for(const[,v]of cp){const s=R(v);if(s instanceof Stream)add('font',s,i);}
        const tu=R(f.get('ToUnicode'));if(tu instanceof Stream)add('font',tu,i);const res=R(f.get('Resources'));if(res)walk(res,0,i);};
      const walk=(res,depth,pi)=>{res=R(res);if(!(res instanceof Map)||depth>8)return;
        const xo=R(res.get('XObject'));if(xo instanceof Map)for(const[,ref]of xo){const st=R(ref);if(!(st instanceof Stream)||seen.has(st))continue;const sub=R(st.dict.get('Subtype'));
          if(nameIs(sub,'Image')){const n=add('img',st,pi);pages[pi].img+=n;let fl=R(st.dict.get('Filter'));fl=(Array.isArray(fl)?fl.map(R):[fl]).filter(Boolean).map(x=>x.s).join('+')||'沒壓縮';
            imgs.push({page:pi+1,bytes:n,w:nnum(R(st.dict.get('Width')),0),h:nnum(R(st.dict.get('Height')),0),filter:fl});const sm=R(st.dict.get('SMask'));if(sm instanceof Stream){const m=add('img',sm,pi);pages[pi].img+=m;}}
          else if(nameIs(sub,'Form')){add('form',st,pi);walk(st.dict.get('Resources'),depth+1,pi);}}
        const fo=R(res.get('Font'));if(fo instanceof Map)for(const[,f]of fo)fontWalk(f);
        const cs=R(res.get('ColorSpace'));if(cs instanceof Map)for(const[,c]of cs){const a=R(c);if(Array.isArray(a)&&nameIs(R(a[0]),'ICCBased')){const s=R(a[1]);if(s instanceof Stream)add('color',s,pi);}}
        for(const key of['Pattern','Shading']){const m=R(res.get(key));if(m instanceof Map)for(const[,v]of m){const s=R(v);if(s instanceof Stream){add('form',s,pi);walk(s.dict.get('Resources'),depth+1,pi);}}}};
      let ct=R(pg.dict.get('Contents'));(Array.isArray(ct)?ct.map(R):[ct]).forEach(s=>{if(s instanceof Stream)add('content',s,i);});
      walk(pg.inh.Resources,0,i);const th=R(pg.dict.get('Thumb'));if(th instanceof Stream)add('meta',th,i);const md=R(pg.dict.get('Metadata'));if(md instanceof Stream)add('meta',md,i);
      const an=R(pg.dict.get('Annots'));if(Array.isArray(an))for(const a of an){const d=R(a);if(!(d instanceof Map))continue;const ap=R(d.get('AP'));if(!(ap instanceof Map))continue;
        for(const[,v]of ap){const x=R(v);const list=x instanceof Stream?[x]:x instanceof Map?[...x.values()].map(R):[];list.forEach(s=>{if(s instanceof Stream){add('annot',s,i);walk(s.dict.get('Resources'),1,i);}});}
        const fs=R(d.get('FS'));if(fs instanceof Map){const ef=R(fs.get('EF'));if(ef instanceof Map)for(const[,v]of ef){const s=R(v);if(s instanceof Stream)add('att',s,i);}}}});
    let files=0;for(const[doc]of docs){files++;bytesAll+=doc.b.length;const root=doc.res(doc.trailer.get('Root'));if(!(root instanceof Map))continue;const R=x=>doc.res(x);
      const md=R(root.get('Metadata'));if(md instanceof Stream)add('meta',md,null);
      const nm=R(root.get('Names'));const ef=nm instanceof Map&&R(nm.get('EmbeddedFiles'));
      const tree=(n,d)=>{n=R(n);if(!(n instanceof Map)||d>20)return;const ns=R(n.get('Names'));if(Array.isArray(ns))for(let k=1;k<ns.length;k+=2){const f=R(ns[k]);const e=f instanceof Map&&R(f.get('EF'));if(e instanceof Map)for(const[,v]of e){const s=R(v);if(s instanceof Stream)add('att',s,null);}}
        const kids=R(n.get('Kids'));if(Array.isArray(kids))kids.forEach(k=>tree(k,d+1));};tree(ef,0);
      const oi=R(root.get('OutputIntents'));if(Array.isArray(oi))oi.forEach(x=>{const d=R(x);const s=d instanceof Map&&R(d.get('DestOutputProfile'));if(s instanceof Stream)add('color',s,null);});}
    bytesAll+=A.items.reduce((s,it)=>s+(it&&it.src&&it.src.type==='img'&&it.src.jpeg?(it.src.jpeg.length||it.src.jpeg.byteLength||0):0),0);
    if(!A.items.length)throw new Error('先加入 PDF 或圖片');
    const counted=Object.keys(CAT).filter(k=>k!=='other').reduce((s,k)=>s+tot[k],0);tot.other=Math.max(0,bytesAll-counted);
    /* 圖片放在頁面上的實際解析度：用頁面寬度估（只看最大的 8 張）*/
    imgs.sort((a,b)=>b.bytes-a.bytes);const top=imgs.slice(0,8);
    for(const im of top){const it=A.items[im.page-1];if(!it||it.src.type!=='pdf')continue;try{const s=itemSize(it),wIn=Math.max(s[0],s[1])/72;im.ppiMax=Math.round(Math.max(im.w,im.h)/wIn);}catch(_){}}
    const cats=Object.keys(CAT).map(k=>({key:k,name:CAT[k],bytes:tot[k],pct:bytesAll?Math.round(tot[k]/bytesAll*1000)/10:0})).sort((a,b)=>b.bytes-a.bytes);
    const tips=[];const pc=k=>bytesAll?tot[k]/bytesAll:0;
    if(pc('img')>.5&&tot.img>200000){const hi=top.filter(x=>x.ppiMax>300).length;tips.push('照片佔了 '+Math.round(pc('img')*100)+'%：匯出時「壓縮」選「一般」通常可以小很多'+(hi?'（有 '+hi+' 張照片解析度比列印需要的還高）':'')+'；要用 Email 寄選「最小」');}
    if(pc('font')>.3&&tot.font>300000)tips.push('字型佔了 '+Math.round(pc('font')*100)+'%：可能是整套中文字型都放進去了；匯出時我們只會帶用到的字（改過的字才補字），原本的字型照抄');
    if(tot.att>0)tips.push('附件有 '+mb(tot.att)+'：不需要的話在「附件…」拿掉，或勾「移除隱藏資訊」');
    if(pc('meta')>.05)tips.push('中繼資料、縮圖佔 '+Math.round(pc('meta')*100)+'%：勾「移除隱藏資訊」會拿掉');
    if(pc('content')>.4)tips.push('頁面內容佔 '+Math.round(pc('content')*100)+'%：可能是很複雜的向量圖（地圖、圖表）或沒壓縮的內容；選「壓縮：一般」會把沒壓縮的部分壓起來');
    if(!tips.length)tips.push('看起來沒有特別佔空間的東西');
    const pgs=pages.slice().sort((a,b)=>b.b-a.b).slice(0,8).filter(x=>x.b>0).map(x=>({page:x.p,bytes:x.b,images:x.img}));
    return{total:bytesAll,files,pages:A.items.length,categories:cats,topPages:pgs,topImages:top,tips};}
  function show(r){let d=document.querySelector('dialog.saDlg');if(!d){d=document.createElement('dialog');d.className='saDlg';d.style.cssText='width:min(620px,94vw);max-height:86vh;overflow:auto';document.body.append(d);}
    const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));const max=Math.max(1,...r.categories.map(c=>c.bytes));
    const COL={img:'#4dabf7',font:'#f59f00',content:'#51cf66',form:'#94d82d',annot:'#cc5de8',att:'#ff6b6b',meta:'#adb5bd',color:'#20c997',other:'#868e96'};
    d.innerHTML='<h3 style="margin:0 0 4px">檔案空間使用</h3><div style="font-size:12px;color:var(--mut,#999);margin-bottom:10px">原本的檔案共 '+mb(r.total)+'（'+r.files+' 個 PDF、'+r.pages+' 頁）。這是「放進來的原檔」裡各部分佔多少，只看不改。</div>'+
      r.categories.filter(c=>c.bytes>0).map(c=>'<div class="saRow" data-k="'+c.key+'" style="display:grid;grid-template-columns:150px 1fr 110px;gap:8px;align-items:center;margin:4px 0;font-size:13px"><span>'+esc(c.name)+'</span><span style="background:var(--field,#222);border-radius:4px;height:12px;overflow:hidden"><i style="display:block;height:100%;width:'+(c.bytes/max*100).toFixed(1)+'%;background:'+COL[c.key]+'"></i></span><span style="text-align:right">'+mb(c.bytes)+'　'+c.pct+'%</span></div>').join('')+
      (r.topPages.length?'<h4 style="margin:14px 0 4px">最大的幾頁</h4><div style="font-size:12px">'+r.topPages.map(p=>'<button class="saPg" data-p="'+p.page+'" style="margin:2px">第 '+p.page+' 頁　'+mb(p.bytes)+(p.images?'（圖 '+mb(p.images)+'）':'')+'</button>').join('')+'</div>':'')+
      (r.topImages.length?'<h4 style="margin:14px 0 4px">最大的圖片</h4><table style="font-size:12px;width:100%;border-collapse:collapse">'+r.topImages.map(m=>'<tr><td>第 '+m.page+' 頁</td><td>'+m.w+'×'+m.h+'</td><td>'+esc(m.filter)+'</td><td>'+(m.ppiMax>300?'至少 '+m.ppiMax+' ppi <b style="color:#f59f00">比列印需要的高</b>':'')+'</td><td style="text-align:right">'+mb(m.bytes)+'</td></tr>').join('')+'</table>':'')+
      '<h4 style="margin:14px 0 4px">建議</h4><ul style="margin:0;padding-left:18px;font-size:13px">'+r.tips.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul><div style="font-size:11px;color:var(--mut,#999);margin-top:8px">解析度是假設圖片放滿整頁算的最低值，只有確定比 300 ppi 高時才標出來。同一張圖用在很多頁只算一次。</div>'+
      '<div style="display:flex;justify-content:flex-end;gap:6px;margin-top:12px"><button class="saCmp">匯出時壓縮選「一般」</button><button class="saX pri">關閉</button></div>';
    d.querySelector('.saX').onclick=()=>d.close();d.querySelector('.saCmp').onclick=()=>{const s=$('#cmp');if(s){s.value='normal';s.dispatchEvent(new Event('change'));}d.close();toast('匯出時會用「一般」壓縮');};
    d.querySelectorAll('.saPg').forEach(b=>b.onclick=()=>{d.close();const i=+b.dataset.p-1,t=document.querySelectorAll('#pages .tile, .tile')[i];if(t)t.scrollIntoView({block:'center'});});
    if(!d.open)d.showModal();}
  window.pdfSpaceAudit={audit,show};
  reg('doc.spaceAudit','檢查檔案空間使用：照片、字型、頁面內容、附件…各佔多少，最大的頁和圖片，給壓縮建議（只看不改）','show（true＝打開視窗）',a=>{const r=audit(a||{});if(a&&a.show)show(r);return{nocommit:true,result:r};});
  const s=document.getElementById('cmp');if(s){const b=document.createElement('button');b.id='bSpace';b.textContent='看哪裡佔空間';b.title='照片、字型、附件…各佔多少，哪幾頁最大，壓縮要選哪個';b.style.marginLeft='6px';
    b.onclick=()=>{try{show(audit());}catch(e){toast(e.message);}};s.after(b);}
})();

/* v424 精簡介面（跟 PS v419–v421、AI v422、PR v423 同一套，共用做法在 shared/compact.js；對照桌面版 PDF 軟體的分法）：
   - 上方選單 pdfMenus()：檔案、編輯、頁面、留言、表單、簽署、保護、印刷、檢視、AI。功能只有一份：id() 按原本有 id 的按鈕（搬進看不見的 #menuBox，事件不變），tool() 切到頁面編輯的工具，cmd() 跑指令。
   - 左邊 #edTools > #tools：19 個工具疊成 11 格圖示；在「全部頁面」時按工具＝打開選到的那一頁再切過去。
   - 上面一列：全部頁面＝頁面動作的圖示；編輯頁面＝頁次、目前這個工具才用得到的選項、縮放。
   - 右邊：成品預覽＋可收合的段落（檔案、安全、固定內容、印刷…）。
   新功能：動作放進 pdfMenus()，設定放進對的段落；新工具加進 GROUPS 和 INFO；不要再往上方加文字按鈕。 */
function pdfMenus(C,before,X){
  const err=e=>toast((e&&e.message)||String(e)),byI=i=>document.getElementById(i),n=A.items;
  const no=(ok,why)=>ok?{}:{on:false,why},NP=()=>no(A.items.length,'先加入 PDF'),NS=()=>no(E.on||A.sel.size,'先點選頁面'),pages=all=>E.on?[E.i+1]:A.sel.size?'selected':all?'all':[];
  const id=(n,i,key,o)=>Object.assign({n,k:key,on:!!byI(i),f:()=>byI(i).click()},o||{});
  const cmd=(n,q,a,s,o)=>Object.assign({n,k:s,f:()=>{try{const r=raby.run(q,typeof a==='function'?a():a||{});if(r&&r.catch)r.catch(err);}catch(e){err(e);}}},o||{});
  const tool=(n,t,s,o)=>Object.assign({n,k:s,ck:E.on&&E.mode===t,f:()=>X.tool(t)},NP(),o||{});
  const red=(n,i)=>Object.assign({n,f:()=>{X.tool('redact');byI(i).focus&&byI(i).tagName==='INPUT'?byI(i).focus():byI(i).click();}},NP());
  const sec=(n,t,o)=>Object.assign({n,f:()=>X.show(t)},o||{}),chk=(n,i)=>({n,ck:byI(i).checked,f:()=>{byI(i).click();toast(n+'：'+(byI(i).checked?'匯出時會做':'不做了'));}});
  const defs={
    檔案:()=>[id('加入檔案…','bAdd','Ctrl+O'),id('插入到指定位置…','bInsFile','',NP()),'-',id('匯出 PDF','bExport','Ctrl+S',NP()),Object.assign({n:'轉成',sub:[id('Word','bWord'),id('Excel','bExcel'),{n:'Word，直接在這裡改',f:()=>__off.fromPdf('w')},{n:'Excel，直接在這裡改',f:()=>__off.fromPdf('x')},'-',id('PowerPoint','bPpt'),id('圖片…','bImg'),id('文字、網頁…','bText'),'-',cmd('只取出裡面的圖片','images.extract')]},NP()),id('拆分…','bSplit','Shift+S',NP()),'-',id('批次處理…','bBatch'),id('比對兩個檔案…','bCmp'),'-',id('標題、作者…','bMeta'),id('附件…','bAtt'),id('別人打開時的樣子…','bView'),id('哪裡佔空間…','bSpace','',NP()),'-',id('全部清空','bClear','',NP())],
    編輯:()=>[id('復原','bUndo','Ctrl+Z'),id('重做','bRedo','Ctrl+Shift+Z'),id('步驟記錄','bHist','F9'),'-',id('搜尋／取代…','bFind','Ctrl+F',NP()),'-',tool('改原本的字','edit','E'),tool('改原本的圖片','imgx','I'),tool('加文字','text','T'),tool('放圖片…','addimg'),tool('白色遮蓋','box','W'),Object.assign({n:'連結',sub:[tool('拖框加連結','lnk'),id('這一頁的網址變成連結','edLnkAuto','',{f:()=>{X.tool('lnk');byI('edLnkAuto').click();}})]},NP()),'-',{n:'全選頁面',k:'Ctrl+A',...NP(),f:()=>{if(E.on)closeEditor();A.items.forEach(i=>A.sel.add(i.id));refresh();}},{n:'取消選取',...no(A.sel.size,'沒有選到頁面'),f:()=>{A.sel.clear();refresh();}}],
    頁面:()=>[cmd('向右轉 90°','pages.rotate',()=>({pages:pages(1),deg:90}),'Ctrl+Shift+＋',NP()),cmd('向左轉 90°','pages.rotate',()=>({pages:pages(1),deg:270}),'',NP()),cmd('轉 180°','pages.rotate',()=>({pages:pages(1),deg:180}),'',NP()),'-',cmd('複製頁面','pages.duplicate',()=>({pages:pages()}),'',NS()),cmd('刪除頁面','pages.delete',()=>({pages:pages()}),'Delete',NS()),cmd('只保留選到的','pages.keep',()=>({pages:pages()}),'K',NS()),id('順序反過來','bRev','',NP()),'-',id('插入空白頁','bBlank','',NP()),id('裁切頁面…','bCrop','',NP()),id('頁面大小…','bResize','',NP()),'-',sec('頁碼','頁碼'),sec('頁首頁尾、流水號','頁首頁尾'),sec('浮水印','浮水印'),sec('背景、信紙','背景'),'-',{n:'書籤',sub:[id('在選到的頁加書籤','bBmAdd','',no(A.sel.size,'先點選頁面')),id('編輯書籤…','bBmEdit','',NP()),id('看書籤…','bBmView','',NP()),'-',id('做目錄頁…','bToc','',NP()),id('頁碼標籤（i、ii、1）…','bLabel','',NP())]},Object.assign({n:'掃描檔',sub:[id('拉正、去陰影…','bScan'),id('正反面排序、找空白頁…','bTidy'),id('文字辨識…','bOcr')]},NP())],
    留言:()=>[tool('螢光筆、底線','hl','H'),tool('便利貼','note','N'),tool('文字框…','ftx'),tool('圖形…','shp'),tool('畫筆…','pen'),tool('審閱章…','rst'),tool('測量…','msr'),'-',id('留言清單…','bComments','',NP()),'-',chk('留言印在頁面上（不能再改）','flatAnnOut')],
    表單:()=>[tool('填表單','form','F'),tool('填寫符號（打勾、日期）…','fsym'),'-',tool('做表單欄位…','fld'),cmd('自動找欄位','form.autoDetect',{},'',NP()),'-',id('表單資料、合併列印…','bFormData','',NP()),'-',chk('填完固定（不能再改欄位）','formFlat')],
    簽署:()=>[tool('簽名…','sig'),tool('蓋章…','stamp'),tool('填寫符號（打勾、日期）…','fsym'),'-',chk('加上數位簽章','digiOut'),id('數位身分…','bDigiId'),id('看檔案裡的簽章…','bSigs','',NP())],
    保護:()=>[sec('打開密碼…','安全'),sec('限制列印、修改、複製…','安全'),'-',tool('塗黑','redact','R'),red('找字塗黑…','edRedQ'),red('找個資…','edRedPII'),red('塗黑設定、整頁塗黑…','edRedProps'),'-',chk('移除隱藏資訊','cleanOn'),Object.assign(chk('原本的留言也拿掉','cleanCm'),no(byI('cleanOn').checked,'先勾「移除隱藏資訊」'))],
    印刷:()=>[id('印前檢查…','bPreflight','',NP()),id('輸出預覽（分色）…','bInk','',NP()),'-',id('多頁合一、小冊子…','bImpose','',NP()),id('印刷標記、出血…','bMarks','',NP()),'-',chk('轉成 CMYK 四色','cmykOut'),chk('加粗太細的線','hairOut'),chk('長期保存格式（PDF/A）','pdfaOut'),'-',id('無障礙檢查、朗讀…','bA11y','',NP())],
    檢視:()=>[...rabyDock.items(),'-',{n:'全部頁面',ck:!E.on,f:()=>{if(E.on)closeEditor();}},id('單頁編輯','bEdit','',Object.assign({ck:E.on,f:()=>{if(!E.on)byI('bEdit').click();}},NP())),id('上一頁','edPrev','PageUp',no(E.on&&E.i>0,E.on?'已經是第一頁':'先打開一頁')),id('下一頁','edNext','PageDown',no(E.on&&E.i<A.items.length-1,E.on?'已經是最後一頁':'先打開一頁')),'-',id('放大','edZi','Ctrl+滾輪',no(E.on,'先打開一頁')),id('縮小','edZo','',no(E.on,'先打開一頁')),id('符合寬度','edFit','',no(E.on,'先打開一頁')),'-',id('圖層…','bLayers','',NP()),id('留言清單…','bComments','',NP()),id('書籤…','bBmEdit','',NP()),'-',{n:'右邊的預覽和設定',k:'Tab',ck:!document.body.classList.contains('noPanels'),f:()=>X.panels()},{n:'成品預覽',ck:!document.body.classList.contains('noPrev'),f:()=>X.prev()},{n:'顯示文字說明',ck:C.text.get(),f:()=>{C.text.set(!C.text.get());if(window.rabyTopFit)rabyTopFit();if(E.on)drawEditor();}},'-',{n:'快捷鍵',k:'?',f:()=>rabyShowKeys()}],
    AI:()=>[{n:'打字叫 AI 整理',k:'/',ck:$('#top').classList.contains('aiOn'),f:X.ai},id('文字辨識…','bOcr','',NP()),id('連接 AI…','bAI')]};
  return C.bar(['檔案','編輯','頁面','留言','表單','簽署','保護','印刷','檢視','AI'].map(n=>[n,defs[n]]),{before});
}
(function(){const C=window.rabyCompact;if(!C)return;
  Object.assign(C.icons,{pSel:'M6 3.5l9 7-4.2.6 2.4 4.4-1.9 1-2.3-4.5L6 15z',pEdit:'M3.5 15l3.700-10h.8L10 10.500M4.900 11.500h4M11 15.800l.500-2.300 4.300-4.300 1.800 1.800-4.300 4.300z',pImg:'M3.500 4.500h13v5M3.500 4.500v10.500h6M3.500 12.500l3.500-3.500 3 3M12.800 7.300h.01M11.500 16l.500-2.200 3.600-3.600 1.700 1.700-3.600 3.600z',pText:'M3.500 6V4.500h9V6M8 4.500v10M6.300 14.500h3.400M14.500 10.500v6M11.500 13.500h6',pAddI:'M12 15H3.500V4.500h13V10M3.500 12.500L7 9l3.500 3.500M12.800 7.500h.01M15 11.500v5.500M12.300 14.300h5.500',pHl:'<path d="M7 11.500l6.500-7 3 2.800-6.700 7H7z"/><path d="M7 11.500L5.500 14.300H8"/><path d="M3.500 17h13" stroke-width="2.400"/>',pNote:'M3.500 4.500h13v9h-7L6 16.800v-3.300H3.500zM6.500 7.700h7M6.500 10.300h4.500',pFtx:'M3.500 4.500h13v11h-13zM7 8V7h6v1M10 7v6M8.800 13h2.400',pRst:'M4 5h12a1 1 0 011 1v8a1 1 0 01-1 1H4a1 1 0 01-1-1V6a1 1 0 011-1zM6.500 10l2.300 2.300 4.700-4.700',pPen:'M3.500 14.500c2-4.500 3.500-6.500 4.500-6 1.200.6-1.500 4.500-.3 5 1.300.5 2.300-3 3.600-2.600 1 .3-.2 2.300.9 2.700.9.300 1.700-1 4.300-1.600',pShp:'M3.500 9.500h7v7h-7zM12.500 3.500a4 4 0 110 8',pBox:'<path fill="currentColor" fill-opacity=".9" stroke="none" d="M5 7h10v6H5z"/><path stroke-dasharray="2 2" d="M3 5h14v10H3z"/>',pRed:'<path d="M3.500 5h13M3.500 15h8"/><path fill="currentColor" d="M3.500 8.200h13v3.600h-13z"/>',pForm:'M3.500 4.500h13v3.500h-13zM3.500 11.500h4v4h-4zM4.700 13.500l.9.900 1.300-1.800M10 13.500h6.500',pFsy:'M3 10l2.300 2.500L9.500 7M12 7.500l5 5M17 7.500l-5 5',pFld:'M3.500 12.500v-7h13V9M3.500 12.500H9M6.500 7.700v2.600M14 11v6M11 14h6',pSig:'M3 13.500c2.500-1 6-8 4.500-9.500S4.500 9 6 12s3.500-3 4.500-2.500-.5 2.500.7 2.700 1.500-1.200 2.300-1 .8 1 3.500.3M3 16.500h14',pStm:'M8 3.500h4c1 2-.5 3.500-.5 5.500h4.500v3.500H4V9h4.500C8.500 7 7 5.500 8 3.500zM4.500 15.500h11',pLnk:'M8.500 11.500a3 3 0 010-4.200l2.300-2.300a3 3 0 014.200 4.200l-1.300 1.300M11.500 8.500a3 3 0 010 4.200L9.200 15A3 3 0 015 10.800l1.300-1.300',pMsr:'M2.800 13.200L13.200 2.800l4 4L6.800 17.200zM6 10l1.500 1.500M8.500 7.500L11 10M11 5l1.500 1.500',
    rotR:'M15.800 10.500A5.800 5.800 0 1113.500 5.900M13.800 2.800v3.500h-3.500',keep:'M5 3.500h7l3 3v10H5zM7.500 11l1.900 1.900 3.300-3.700',ins:'M4.500 3.500h6.500l3 3V10M4.500 3.500v13H10M14 12v5M11.500 14.500h5',crop:'M6 2.500V14h11.500M2.500 6H14v11.500',psize:'M4 3.500h12v13H4zM7 13.500l6-7M10.300 6.500H13v2.700M9.700 13.500H7v-2.700',onep:'M5.500 3h9v14h-9zM8 7h4M8 10h4M8 13h2.500',grid:'M4 4h5v5H4zM11 4h5v5h-5zM4 11h5v5H4zM11 11h5v5h-5z',cmts:'M3.500 4.500h13v9h-7L6 16.800v-3.300H3.500z',minus:'M4.500 10h11',prevP:'M12 5l-5 5 5 5',nextP:'M8 5l5 5-5 5',fitW:'M3.500 4v12M16.500 4v12M6 10h8M8 8l-2 2 2 2M12 8l2 2-2 2'});
  const X0=document.getElementById.bind(document),G=(t,c,x)=>{const b=el(t,c||'',x);if(t==='button')b.type='button';return b;},top=$('#top'),bar2=$('#bar2'),edBar=$('#edBar'),opts=$('#opts');
  const box=G('div');box.id='menuBox';document.body.append(box);
  /* ---- 左邊工具 ---- */
  const INFO={move:['選取','pSel'],edit:['改字','pEdit'],imgx:['改圖片','pImg'],text:['加文字','pText'],addimg:['放圖片','pAddI'],hl:['螢光筆','pHl'],note:['便利貼','pNote'],ftx:['文字框','pFtx'],rst:['審閱章','pRst'],pen:['畫筆','pPen'],shp:['圖形','pShp'],box:['白色遮蓋','pBox'],redact:['塗黑','pRed'],form:['填表單','pForm'],fsym:['填寫符號','pFsy'],fld:['做表單欄位','pFld'],sig:['簽名','pSig'],stamp:['蓋章','pStm'],lnk:['連結','pLnk'],msr:['測量','pMsr']};
  const GROUPS=[['move'],['edit','imgx'],['text','addimg'],['hl'],['note','ftx','rst'],['pen','shp'],['box','redact'],['form','fsym','fld'],['sig','stamp'],['lnk'],['msr']];
  const wrap=$('#edTools'),T=G('div'),auto=[...wrap.querySelectorAll('button')].find(b=>!b.dataset.mode);T.id='tools';wrap.classList.remove('seg');if(auto)auto.id='edLnkAuto';
  const ACT={sig:$('#edSig'),stamp:$('#edStamp'),addimg:X0('edAddImg')};Object.entries(ACT).forEach(([k,b])=>{if(b){b.dataset.t=k;b.className='';T.append(b);}});
  [...wrap.querySelectorAll('[data-mode]')].forEach(b=>{b.dataset.t=b.dataset.mode;T.append(b);});wrap.append(T);$('#app').insertBefore(wrap,$('#main'));
  const by=t=>[...T.children].find(b=>b.dataset.t===t);
  [...T.children].forEach(b=>{const[n,ic]=INFO[b.dataset.t]||[b.textContent.trim(),'dots'],k=/（([A-Z])）$/.exec(b.title||''),d=(b.title||'').replace(/（[A-Z]）$/,'');b.title=n+(k?'（'+k[1]+'）':'')+(d?'：'+d:'');b.setAttribute('aria-label',n);b.innerHTML=C.svg(ic,19);b.append(G('span','',n));if(k)b.append(G('span','kb',k[1]));});
  let pend=null;const tl=C.tools({box:T,current:()=>pend||E.mode,set:t=>X.tool(t),groups:GROUPS});
  /* 在「全部頁面」按工具：先打開選到的那一頁（沒選＝第一頁） */
  T.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(!A.items.length){e.stopImmediatePropagation();e.preventDefault();toast('先加入 PDF、圖片或 Office 檔');return;}if(!E.on)$('#bEdit').click();if(ACT[b.dataset.t]){pend=b.dataset.t;tl.sync();pend=null;}},true);
  const X={
    tool:t=>{const b=by(t);if(b)b.click();},
    ai:()=>{const on=top.classList.toggle('aiOn');if(on)$('#aiCmd').focus();if(window.rabyTopFit)rabyTopFit();},
    panels:v=>{document.body.classList.toggle('noPanels',v);dispatchEvent(new Event('resize'));},
    prev:v=>{const on=document.body.classList.toggle('noPrev',v);try{localStorage.setItem('raby_pdf_noprev',on?'1':'0');}catch(e){}},
    show:t=>{if(document.body.classList.contains('noPanels'))X.panels(false);const h=C.open(opts,t);if(h){h.scrollIntoView({block:'start'});const i=h.classList.contains('open')&&[...opts.children].slice([...opts.children].indexOf(h)+1).map(r=>r.querySelector('input:not([type=checkbox]):not([type=range]):not([type=color]):not([type=file]),select')).find(Boolean);if(i&&i.offsetParent)i.focus();}}};
  if(localStorage.getItem('raby_pdf_noprev')==='1')document.body.classList.add('noPrev');
  /* ---- 上方：選單｜復原重做、加入、匯出 ---- */
  const mb=pdfMenus(C,$('#bAdd'),X);C.icon($('#bUndo'),'undo');C.icon($('#bRedo'),'redo');const g=G('span','grow');g.style.alignSelf='stretch';mb.buttons[mb.buttons.length-1].after(g);
  g.after($('#aiCmd'),$('#aiCmdGo'),$('#bUndo'),$('#bRedo'),$('#bAdd'),$('#bExport'));$('#bAdd').classList.remove('pri');$('#bExport').classList.add('pri');
  const nm=(i,t)=>{const b=X0(i);if(b)b.childNodes[0].textContent=t;return b;};$('#bAdd').title='加入 PDF、圖片、Word／Excel／PowerPoint（Ctrl+O）';nm('bAdd','加入檔案');nm('bExport','匯出');['bAdd','bExport','bUndo','bRedo'].forEach(i=>X0(i).dataset.keep='1');$('#aiCmd').placeholder='例如：刪掉第 2 頁，全部加上頁碼';nm('aiCmdGo','執行');
  top.querySelectorAll('.sep').forEach(s=>s.remove());
  const MB=['bSplit','bImg','bOcr','bWord','bExcel','bPpt','bText','bCmp','bHist','bAI','bLayers','bSigs','bRev','bInsFile','bBlank','bTidy','bScan','bClear','bMeta','bView','bAtt','bPreflight','bA11y','bFormData','bInk','bImpose','bMarks','bBatch','bSpace','bToc','bBmView','bLabel','bDigiId'];
  const stow=()=>MB.forEach(i=>{const e=X0(i);if(e&&e.parentNode!==box)box.append(e);});
  const metaRow=X0('bMeta')&&X0('bMeta').closest('.row');stow();if(metaRow&&!metaRow.querySelector('button,input'))metaRow.remove();
  let tk=0;new MutationObserver(()=>{if(!tk&&MB.some(i=>{const e=X0(i);return e&&e.parentNode===top;}))tk=setTimeout(()=>{tk=0;stow();},0);}).observe(top,{childList:true});
  /* ---- 全部頁面：頁面動作一列圖示 ---- */
  {const cnt=$('#count'),R=$('#range'),lab=R.closest('label');R.placeholder='選頁 1-3,5';R.title='打頁碼選頁面：1-3,5（Enter）';[...lab.childNodes].forEach(n=>{if(n.nodeType===3)n.remove();});
    const pick=()=>{const v=R.value.trim();if(!v)return;try{const ix=pagesOf(v);A.sel.clear();ix.forEach(i=>A.sel.add(A.items[i].id));R.value='';refresh();}catch(e){toast(e.message);}};R.addEventListener('change',pick);R.addEventListener('keydown',e=>{if(e.key==='Enter')R.blur();});
    const need=f=>()=>{if(R.value.trim())pick();if(!A.sel.size)return toast(A.items.length?'先點選頁面（Ctrl 點可以選很多頁）':'先加入 PDF');f();};
    const IC=(i,t,ic,tip)=>{const b=X0(i);if(!b)return b;b.classList.remove('pri');b.title=tip;b.textContent=t;C.icon(b,ic);b.title=tip;return b;};
    IC('bKeep','只保留','keep','只保留（K）：留下選到的頁，其他刪掉').onclick=need(()=>act('pages.keep',{pages:'selected'}));IC('bDel','刪除','trash','刪除頁面（Delete）').onclick=need(()=>act('pages.delete',{pages:'selected'}));
    const ins=G('button','','插入頁面');ins.title='插入頁面';C.icon(ins,'ins');const p=C.mkPop();C.opener(ins,p);[['插入檔案…','bInsFile'],['插入空白頁','bBlank']].forEach(([n,i])=>{const b=G('button','',n);b.onclick=()=>X0(i).click();p.append(b);});
    const sp=()=>G('span','sep'),gr=G('span','grow');bar2.querySelectorAll('.sep,.grow').forEach(s=>s.remove());
    bar2.append(...[IC('bRotAll','旋轉','rotR','旋轉（Ctrl+Shift+＋）：沒選頁面就全部轉'),X0('bDel'),X0('bKeep'),sp(),ins,IC('bCrop','裁切頁面','crop','裁切頁面：可以自動裁白邊'),IC('bResize','頁面大小','psize','頁面大小：統一成 A4 等紙張'),sp(),lab,cnt,gr,IC('bFind','搜尋','search','搜尋／取代（Ctrl+F）'),IC('bComments','留言清單','cmts','留言清單'),IC('bEdit','單頁編輯','onep','打開這一頁：改字、簽名、留言（在頁面上點兩下也可以）')].filter(Boolean));
    const upd=()=>{const n=A.items.length;cnt.textContent=n?`${n} 頁`+(A.sel.size?`，選了 ${A.sel.size} 頁`:''):'';document.body.classList.toggle('noDoc',!n);$('#grid').classList.toggle('oneF',(A.files||[]).length<2);};
    const _r=refresh;refresh=function(){const r=_r.apply(this,arguments);upd();return r;};$('#grid').addEventListener('click',()=>setTimeout(upd,0));upd();X.upd=upd;}
  /* ---- 編輯頁面：頁次、這個工具的選項、縮放 ---- */
  {const row=$('#edHintRow'),hint=$('#edHint'),back=$('#edBack'),opt=G('span');opt.id='edOpt';back.textContent='全部頁面';back.prepend(document.createRange().createContextualFragment(C.svg('grid',16)));
    [['edRedGo','塗黑'],['edRedPII','找個資'],['edRedProps','設定']].forEach(([i,t])=>{const b=X0(i);if(b){b.title=b.title||'把找到的字全部塗黑';b.textContent=t;}});$('#edRedQ').placeholder='找字塗黑';
    opt.append(hint,$('#edHlOpts'),$('#edRedFind'),X0('edLnkAuto'),$('#edBusy'));edBar.querySelectorAll('.sep').forEach(s=>s.remove());const zt=(b,ic,t)=>{b.title=t;b.textContent=t.split('（')[0];C.icon(b,ic);return b;};
    edBar.append(back,zt($('#edPrev'),'prevP','上一頁（PageUp）'),$('#edPno'),zt($('#edNext'),'nextP','下一頁（PageDown）'),opt,zt($('#edZo'),'minus','縮小（Ctrl+滾輪）'),$('#edZoom'),zt($('#edZi'),'add','放大（Ctrl+滾輪）'),zt($('#edFit'),'fitW','符合寬度'));C.hint(hint);
    const _s=setMode;setMode=function(m){const r=_s.apply(this,arguments);edBar.dataset.mode=E.mode;tl.sync();return r;};edBar.dataset.mode=E.mode;
    const vis=()=>{document.body.classList.toggle('edOn',!$('#editor').hidden);row.hidden=$('#edNote').hidden;};new MutationObserver(vis).observe($('#editor'),{attributes:true,attributeFilter:['hidden']});new MutationObserver(vis).observe($('#edNote'),{attributes:true,attributeFilter:['hidden']});vis();}
  /* ---- 右邊：段落 ---- */
  {const H=t=>[...opts.querySelectorAll('h4')].find(h=>h.textContent.trim().startsWith(t)),R=i=>{const e=X0(i);return e&&(e.closest('#opts>*')||e.closest('.row'));},add=(t,before,ids)=>{const h=el('h4','',t);before.before(h);let a=h;ids.map(R).filter((x,i,l)=>x&&l.indexOf(x)===i).forEach(r=>{a.after(r);a=r;});return h;};
    H('匯出').textContent='檔案';const wm=H('浮水印');X0('pwHint').className='pwH';
    add('安全（密碼、隱藏資訊、簽章）',wm,['pwOpen','pwHint','pwLock','permOn','cleanOn','cleanCm','digiOut']);add('固定內容（表單、留言）',wm,['formFlat','flatAnnOut']);add('印刷和保存格式',wm,['cmykOut','hairOut','pdfaOut']);
    const im=H('圖片變成頁面');im.textContent='放進圖片時的頁面大小';
    $('#pwOpen').placeholder='打開檔案要輸入的密碼';$('#wmText').placeholder='每一頁都會有';
    [['pwLock','只能看和列印'],['permOn','自己設定權限…'],['formFlat','表單固定，不能再填'],['flatAnnOut','留言印在頁面上'],['cleanOn','移除隱藏資訊'],['cleanCm','原本的留言也拿掉'],['cmykOut','轉成 CMYK 四色'],['hairOut','加粗太細的線'],['pdfaOut','長期保存（PDF/A）'],['digiOut','加上數位簽章']].forEach(([i,t])=>{const c=X0(i);if(!c)return;const l=c.closest('label'),x=[...l.childNodes].filter(n=>n.nodeType===3&&n.textContent.trim());if(!x.length)return;const old=x.map(n=>n.textContent.trim()).join('');if(!l.title)l.title=t+'：'+old;x[0].textContent=' '+t;x.slice(1).forEach(n=>n.remove());});
    $('#cmp').querySelectorAll('option').forEach(o=>{const[a,b]=o.textContent.split('（');o.textContent=a;if(b)o.title=b.replace('）','');});$('#cmp').title='一般：照片縮小，列印還是清楚。最小：適合用 Email 寄，照片會比較糊';
    C.sections(opts,{key:'raby_pdf_secs',kind:()=>'pdf',main:()=>['檔案'],more:['背景','放進圖片','固定內容']});}
  /* ---- 一開始的畫面：拖進來，或直接選要做的事 ---- */
  {const w=$('#welcome .wbox'),pk=$('#wOpen');let want=null;w.textContent='';const dz=G('div','dz');dz.innerHTML=C.svg('ins',40);dz.append(G('b','','把檔案拖進來'),G('span','','PDF、圖片、Word、Excel、PowerPoint'));pk.textContent='選擇檔案';dz.append(pk);
    const row=G('div','wq');[['合併','ins',null],['改字','pEdit',()=>X.tool('edit')],['簽名','pSig',()=>X.tool('sig')],['填表單','pForm',()=>X.tool('form')],['轉成 Word','type',()=>X0('bWord').click()],['壓縮','psize',()=>{$('#cmp').value='normal';$('#cmp').dispatchEvent(new Event('change'));X.show('檔案');toast('壓縮已設成「一般」，按匯出就好');}],['加密碼','lock',()=>X.show('安全')]].forEach(([n,ic,f])=>{const b=G('button');b.innerHTML=C.svg(ic,22);b.append(G('span','',n));b.onclick=()=>{want=f;$('#fIn').click();};row.append(b);});
    pk.addEventListener('click',()=>want=null);w.append(dz,row,G('p','wn','檔案只在你自己的裝置裡處理，不會上傳'));$('#fIn').addEventListener('cancel',()=>want=null);
    const _r=refresh;refresh=function(){const r=_r.apply(this,arguments);if(want&&A.items.length){const f=want;want=null;setTimeout(f,60);}return r;};}
  /* ---- 快捷鍵：/ 打字叫 AI、Tab 藏右邊、選頁面時也能用工具快捷鍵 ---- */
  addEventListener('keydown',e=>{const ae=document.activeElement;if(ae&&(ae.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)&&!/^(range|checkbox|color)$/.test(ae.type))||document.querySelector('dialog[open]')||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
    if(e.key==='Tab'){e.preventDefault();e.stopImmediatePropagation();X.panels();}else if(e.key==='/'){e.preventDefault();e.stopImmediatePropagation();if(!top.classList.contains('aiOn'))X.ai();else $('#aiCmd').focus();}},true);
  /* 在搜尋、留言清單裡打字時 Esc＝關掉那個小面板 */
  addEventListener('keydown',e=>{const a=document.activeElement,p=e.key==='Escape'&&a&&a.closest&&a.closest('.fdPan2,.cmPan');if(!p||document.querySelector('dialog[open]'))return;e.preventDefault();e.stopImmediatePropagation();a.blur();(p.classList.contains('fdPan2')?p.querySelector('.fdX'):$('#bComments')).click();},true);
  $('#aiCmd').addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();top.classList.remove('aiOn');$('#aiCmd').blur();}});
  (window.RABY_KEYS||[]).splice(-1,0,['Tab','藏起／打開右邊的預覽和設定']);{const k=(window.RABY_KEYS||[]).find(x=>/叫 AI/.test(x[1]));if(k)k[1]='打字叫 AI 整理';}
  document.body.classList.add('cmpUI');if(window.rabyTopFit)rabyTopFit();window.pdfCompact=X;
})();

/* v439 Word、Excel、PDF 放在同一個畫面（RA：大家都用 Word、Excel 做好再轉 PDF，很麻煩，想三個在同一個地方用）：
   - 上面的檔案分頁 #offTabs：第一個是 PDF，後面每份 Word／Excel 一個分頁。OF.list 每份＝{id,kind:'x'|'w',name,blob,ctl 編輯器（打開過才有）,fi 對應 A.files 第幾個,ver 改了幾次,pv PDF 頁面是第幾次的}。
   - 丟進來的 Word／Excel 照舊轉成 PDF 頁面，同時有自己的分頁可以改。改完回到 PDF（或匯出）時 sync() 重新轉那幾頁：頁面 item.of＝哪一份、pi＝第幾頁；使用者自己加的記號（沒有 m.g 的）、旋轉、裁切留著。
   - 編輯器在 shared/sheet.js（試算表，計算和讀寫檔在 shared/xlsx.js）、shared/doc.js（文件）。Google 試算表在 shared/office.js。 */
/* v455 獨立的 Word（word.html）、Excel（excel.html）：同一份程式，網頁最前面設 window.RABY_OFF='w' 或 'x'（SO）。
   只留文件編輯，PDF 那一整套藏起來；一開始的畫面是 #offHome（空白、範本、打開檔案、上次的檔案）；自動存檔各存各的（word、excel），打開時自動接回來。 */
const OF=window.__off={list:[],cur:null,n:1},SO=window.RABY_OFF||null;
(function(){
  const X0=i=>document.getElementById(i),mk=(t,c,x)=>{const e=el(t,c||'',x);if(t==='button')e.type='button';return e;},Z=window.rabyXlsx,C=window.rabyCompact,MT={x:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',w:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'};
  const app=X0('app'),tabs=mk('div'),host=mk('div');tabs.id='offTabs';host.id='offHost';X0('top').after(tabs);app.append(host);
  const err=e=>toast((e&&e.message)||String(e)),by=id=>OF.list.find(o=>o.id===id),ext=k=>k==='x'?'.xlsx':'.docx',inPdf=o=>A.items.some(i=>i.of===o.id);
  const uniq=(n,k)=>{n=n.replace(/\.(xlsx|xlsm|csv|tsv|docx)$/i,'');let v=n+ext(k),i=2;while(OF.list.some(o=>o.name===v))v=n+' ('+i++ +')'+ext(k);return v;};
  function draw(){if(SO){document.title=(OF.cur?OF.cur.name+'｜':'')+T0;if(!OF.cur)home();}document.body.classList.toggle('hasOff',OF.list.length>0);tabs.textContent='';const T=(o,n,k,col,on,ch,tip)=>{const t=mk('div','t'+(on?' on':'')+(ch?' ch':'')),b=mk('b','',k);t.style.setProperty('--k',col);t.append(b,mk('span','',n),mk('i'));t.title=tip;t.onpointerdown=e=>{if(e.target.closest('button'))return;if(e.button===1){e.preventDefault();if(o)close(o);return;}if(e.button)return;show(o).catch(err);};if(o){const x=mk('button','','✕');x.title='關掉這個分頁';x.onclick=e=>{e.stopPropagation();close(o);};t.append(x);t.dataset.id=o.id;}tabs.append(t);return t;};
    if(SO)T(null,'首頁','⌂','#5b5e6a',!OF.cur,false,'新的檔案、範本、打開檔案');else T(null,A.items.length?A.items.length+' 頁':'成品','PDF','#c0392b',!OF.cur,false,'所有頁面合成的 PDF');for(const o of OF.list)T(o,o.name.replace(/\.\w+$/,''),o.kind==='x'?'X':'W',o.kind==='x'?'#1d8a5b':'#2f6fd0',OF.cur===o,o.ver!==o.sv,o.name+(o.gs?'（Google 試算表）':'')+(o.ver!==o.sv?'：有還沒存成檔案的修改':''));const a=mk('button','add','＋');a.title='新的 Word、Excel，或打開檔案';tabs.append(a);a.onclick=()=>{const p=C.mkPop(),L=[SO!=='x'&&['新的 Word 文件',()=>neu('w')],SO!=='w'&&['新的 Excel 試算表',()=>neu('x')],['打開檔案…',()=>X0('fIn').click()],SO!=='w'&&['打開 Google 試算表…',gOpen]].filter(Boolean);L.forEach(([n,f])=>{const b=mk('button','',n);b.onclick=f;p.append(b);});C.opener(mk('button'),p);const r=a.getBoundingClientRect();p.classList.add('on');p.style.left=Math.min(r.left,innerWidth-200)+'px';p.style.top=r.bottom+4+'px';const off=e=>{if(!p.contains(e.target)||e.type==='click'){setTimeout(()=>p.remove(),0);removeEventListener('pointerdown',off,true);removeEventListener('click',off);}};setTimeout(()=>{addEventListener('pointerdown',off,true);addEventListener('click',off);},0);};}
  const _r=refresh;refresh=function(){const r=_r.apply(this,arguments);if(OF.list.length)draw();return r;};
  /* 目錄用：照 PDF 的排版，每個標題在第幾頁 */const headPg=async b=>(await docxPages(new File([b],'a.docx',{type:MT.w}),new Map())).heads;
  const opt=o=>({toast,heads:headPg,ask:rabyAsk,choose:rabyChoose,confirm:rabyConfirm,changed:view=>{if(!view){o.ver++;if(o.kind==='x'&&window.rabyTables){clearTimeout(o._pt);o._pt=setTimeout(()=>pub(o),1500);}/* 很大的檔案存一次要停一下，等使用者停手久一點再存 */clearTimeout(o._at);o._at=setTimeout(()=>auto.touch(),(o.ms||0)>120?7000:0);}if(!o._d){o._d=1;setTimeout(()=>{o._d=0;draw();},200);}},bar:b=>{b.append(mk('span','grow'));if(o.kind==='x'){const g=mk('button','txtB','Google');g.title='Google 試算表：複製過去，或直接存過去';g.onmousedown=e=>e.preventDefault();g.onclick=()=>gMenu(o);b.append(g);}}});
  async function open1(o){if(o.ctl)return;const h=mk('div');host.append(h);o.host=h;try{if(o.kind==='x'){const wb=o.wb||(o.blob?await Z.load(await o.blob.arrayBuffer(),o.name):Z.blank(o.name));o.wb=null;for(const n of wb.notes)o.notes=(o.notes||[]).concat(n);h.hidden=false;o.ctl=rabySheet.create(h,wb,opt(o));if(o.gs&&!wb.gs)wb.gs=o.gs;}else{const D=o.blob?await rabyDoc.load(await o.blob.arrayBuffer(),o.name):rabyDoc.blank(o.name);o.ctl=rabyDoc.create(h,D,opt(o));o.notes=[...D.notes];}if(o.notes&&o.notes.length&&!o.told){o.told=1;setTimeout(()=>toast(o.notes.join('；')),600);}}catch(e){h.remove();o.host=null;throw e;}}
  async function show(o){if(E.on)closeEditor();if(OF.cur&&OF.cur.ctl&&OF.cur!==o&&OF.cur.kind==='x'&&OF.cur.ctl.editing&&!OF.cur.ctl.commit())return;if(o)await open1(o);OF.cur=o||null;for(const q of OF.list)if(q.host)q.host.hidden=q!==o;const B=document.body.classList;B.toggle('offOn',!!o||!!SO);B.toggle('offNone',!o);B.toggle('offX',!!o&&o.kind==='x');B.toggle('offW',!!o&&o.kind==='w');draw();if(o){X0('offSave').textContent=o.kind==='x'?'存成 Excel':'存成 Word';o.ctl.resize();o.ctl.focus();if(window.rabyTopFit)rabyTopFit();}else{if(window.rabyTopFit)rabyTopFit();if(!SO)await sync();}if(window.rabyTables&&o&&o.kind==='x')pub(o);}
  const blobOf=async o=>{if(o.ctl){if(o.bv!==o.ver||!o.blob){const v=o.ver,t0=performance.now();o.blob=await o.ctl.save();o.ms=performance.now()-t0;o.bv=v;}}else if(!o.blob)o.blob=await(o.kind==='x'?Z.save(o.wb||Z.blank(o.name)):(async()=>{const h=mk('div'),t=rabyDoc.create(h,rabyDoc.blank(o.name),{});const b=await t.save();t.destroy();return b;})());return o.blob;};
  const file=async(o,forPdf)=>{const b=forPdf&&o.kind==='x'&&o.ctl?await o.ctl.pdfBlob():await blobOf(o),f=new File([b],o.name,{type:MT[o.kind]});if(b.bars)f.bars=b.bars;if(b.cpic)f.cpic=b.cpic;return f;};
  /* 轉成頁面 */const pagesOf1=async o=>{const f=await file(o,true);return o.kind==='x'?xlsxPages(f,A.assets):docxPages(f,A.assets);};let TH=null;const thumb=()=>{if(!TH){const c=mkCanvas(2,2),x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,2,2);TH=c.toDataURL();}return TH;};
  const item=(o,pg,i)=>({id:uid++,src:{type:'img',blank:true,w:pg.w,h:pg.h,name:o.name,thumb:thumb()},rot:0,fi:o.fi,pi:i,of:o.id,marks:pg.marks.map(m=>({...m,g:1}))});
  async function setFile(o){const f=await file(o);A.files=A.files||[];if(o.fi==null){o.fi=A.files.length;A.files.push(f);}else A.files[o.fi]=f;o.fv=o.ver;return f;}
  /* 有改過的：重新轉那幾頁，放回原來的位置 */let busy=null;function sync(quiet){if(busy)return busy;const L=OF.list.filter(o=>inPdf(o)&&(o.pv!==o.ver||A.items.some(i=>i.of===o.id&&i.ov!=null&&i.ov!==o.ver)));if(!L.length)return Promise.resolve(false);return busy=(async()=>{try{if(!quiet)toast('正在更新 PDF 頁面…');for(const o of L){let r;try{r=await pagesOf1(o);}catch(e){if(/沒有資料/.test(e.message))r={pages:[],notes:[]};else throw e;}const v=o.ver,old=new Map(A.items.filter(i=>i.of===o.id).map(i=>[i.pi,i])),n0=o.np??(Math.max(-1,...old.keys())+1),out=[];let last=-1;A.items.forEach((it)=>{if(it.of!==o.id){out.push(it);return;}if(it.pi>=r.pages.length)return;const n=item(o,r.pages[it.pi],it.pi);n.id=it.id;n.ov=v;n.marks=[...n.marks,...(it.marks||[]).filter(m=>!m.g)];for(const k of['rot','crop','fit','bm','lab','orep'])if(it[k]!=null)n[k]=it[k];out.push(n);last=out.length;});const add=r.pages.map((p,i)=>[p,i]).filter(([,i])=>i>=n0&&!old.has(i)).map(([p,i])=>Object.assign(item(o,p,i),{ov:v}));if(add.length)out.splice(last<0?out.length:last,0,...add);A.items=out;o.np=r.pages.length;o.pv=v;o.nt=r.notes;await setFile(o);}A._lbl='更新 Word／Excel 頁面';commit();if(!quiet){const n=[...new Set(L.flatMap(o=>o.nt||[]))];toast('PDF 頁面更新好了'+(n.length?'。注意：'+n.join('；'):''));}return true;}finally{busy=null;}})();}
  async function toPdf(o){if(inPdf(o))return sync();const r=await pagesOf1(o);await setFile(o);o.np=r.pages.length;o.pv=o.ver;A.items=[...A.items,...r.pages.map((p,i)=>Object.assign(item(o,p,i),{ov:o.ver}))];A.noWelcome=true;A._lbl='放進 PDF';commit();toast(`「${o.name}」放進 PDF 了（${r.pages.length} 頁）`+(r.notes.length?'。注意：'+r.notes.join('；'):''));return true;}
  const add=o=>{Object.assign(o,{id:'o'+OF.n++,ver:o.ver||0,sv:0,pv:0});if(o.blob&&o.blob._pw)o.pw=o.blob._pw;OF.list.push(o);return o;};
  async function neu(kind,name,quiet){let i=1;const b=kind==='x'?'活頁簿':'文件';while(OF.list.some(o=>o.name===b+i+ext(kind)))i++;const o=add({kind,name:name?uniq(name,kind):b+i+ext(kind)});A.noWelcome=true;await show(o);return o;}
  /* 加檔案：Word／Excel 多一個分頁；頁面照舊轉 */const _af=addFiles;addFiles=async function(files,q){files=await rabyOld.files([...files],toast);if(OF.restoring)return _af.call(this,files,q);if(SO)return soloAdd(files);const csvs=files.filter(f=>/\.(csv|tsv)$/i.test(f.name));for(const f of csvs){const u=new Uint8Array(await f.arrayBuffer());let t=new TextDecoder().decode(u);if(t.includes('\ufffd'))t=new TextDecoder('big5').decode(u);const wb=Z.csv(t,f.name),b=await Z.save(wb);files[files.indexOf(f)]=new File([b],wb.name,{type:MT.x});}
    const n0=(A.files||[]).length,only=files.length===1&&!A.items.length&&!OF.list.length&&/\.(docx|xlsx)$/i.test(files[0].name);const r=await _af.call(this,files,q);let last=null;(A.files||[]).slice(n0).forEach((f,k)=>{const fi=n0+k,kind=/\.docx$/i.test(f.name)?'w':/\.xlsx$/i.test(f.name)?'x':null;if(!kind)return;const its=A.items.filter(i=>i.fi===fi);if(!its.length&&!(kind==='x'))return;const o=add({kind,name:uniq(f.name,kind),blob:f,fi,bv:0});o.np=its.length;its.forEach(i=>{i.of=o.id;i.ov=0;i.marks=(i.marks||[]).map(m=>({...m,g:1}));});last=o;});if(last){if(hist[hi])hist[hi]=snap();draw();if(only)await show(last).catch(err);}return r;};
  async function close(o){if(o.ver!==o.sv&&!await rabyConfirm('「'+o.name+'」改過還沒存成檔案。關掉以後就不能再改這份'+(inPdf(o)?'，PDF 裡的頁面會留著':'')+'。',{ok:'關掉',title:'要關掉嗎？'}))return;if(inPdf(o)&&o.pv!==o.ver)await sync(true).catch(()=>{});for(const i of A.items)if(i.of===o.id)delete i.of;const cur=OF.cur===o;OF.list=OF.list.filter(q=>q!==o);if(cur)await show(null);if(o.ctl)o.ctl.destroy();if(o.host)o.host.remove();draw();document.body.classList.toggle('hasOff',OF.list.length>0);auto.touch();}
  /* 試算表用到舊版 Excel 沒有的函數時先問：換成算好的數字，還是留著公式。old：指令用，true／false 就不問 */async function download1(o,old){if(o.kind==='w'&&o.ctl&&o.ctl.tocSync)await o.ctl.tocSync();let b=null;if(o.kind==='x'&&(o.ctl||o.wb)){const N=Z.newFns(o.ctl?o.ctl.wb:o.wb);if(N.n){if(old==null){old=await rabyChoose('要給舊版 Excel 開嗎？',[['old','舊版也能開','那 '+N.n+' 格存成算好的結果，其他公式照舊；你在這裡的檔案不會變'],['new','保留全部公式','對方要有比較新的 Excel（2021 或 365），舊版會看到 #NAME?']],{hint:'這份用到舊版（2010、2013）沒有的函數：'+N.fns.slice(0,6).join('、')+(N.fns.length>6?'…':'')});if(!old)return;old=old==='old';}if(old)b=await(o.ctl?o.ctl.save({old:true}):Z.save(o.wb,{old:true}));}}if(!b)b=await blobOf(o);/* 重新整理以後密碼不記得了：不可以默默存成沒有密碼的 */if(o.pwLost){const v=await pwAsk(o,'這份原本有密碼，重新整理以後沒有記下來。請再打一次；空白＝這次開始不加密碼。');if(v==null)return;}if(o.pw){toast('正在加密碼…');b=await rabyOffPw.seal(b,o.pw);}download(b,o.name);o.sv=o.ver;draw();toast('存好了：'+o.name+(o.pw?'（打開要輸入密碼）':''));}
  /* 打開檔案的密碼：只放在記憶體，存檔時才加密 */async function pwAsk(o,hint){for(;;){const v=await rabyAsk(o.pw?'換密碼':'打開這份檔案要輸入的密碼','',{pw:1,ok:'下一步',hint:hint||(o.pw?'打新的密碼；空白＝拿掉密碼。':'存成 '+(o.kind==='x'?'Excel':'Word')+' 時會加密，Office 打開要輸入。忘記密碼沒有辦法救回來。這台電腦瀏覽器裡的自動存檔不會加密，公用電腦用完請關掉這份。')});if(v==null)return null;if(v){const w=await rabyAsk('再打一次密碼','',{pw:1,ok:'好',hint:'確認沒有打錯。'});if(w==null)return null;if(w!==v){hint='兩次打的不一樣，請重來。';continue;}}pwSet(o,v);return v;}}
  function pwSet(o,v){if(v&&v.length>255)throw new Error('密碼最長 255 個字');if((o.pw||'')!==v||o.pwLost)o.ver++;o.pw=v||'';o.pwLost=false;draw();auto.touch();}
  /* 只把這一份存成 PDF（不動 PDF 分頁裡的東西） */const mkPdf=L=>buildPDF(L,{...A,wm:{...A.wm,text:'',img:''},pn:{on:false},bm:false,atts:[],bg:null,meta:null});let pdN=[];async function pdfOf(o){if(o.kind==='w'&&o.ctl&&o.ctl.tocSync)await o.ctl.tocSync();const r=await pagesOf1(o);if(!r.pages.length)throw new Error('這份是空的');pdN=r.notes;return mkPdf(r.pages.map((p,i)=>item(o,p,i)));}
  async function onePdf(o){const b=await pdfOf(o),r={notes:pdN};download(b,o.name.replace(/\.\w+$/,'')+'.pdf');toast('存好了'+(r.notes.length?'。注意：'+r.notes.join('；'):''));return b;}
  /* ---- 鍵盤：編輯 Word／Excel 時先給它們 ---- */
  window.rabyOffKey=e=>{const o=OF.cur,t=o&&o.ctl;if(!t||document.querySelector('dialog[open]'))return;const a=document.activeElement,c=(e.ctrlKey||e.metaKey)&&!e.altKey,k=(e.key||'').toLowerCase(),st=()=>{e.preventDefault();e.stopImmediatePropagation();};if(c&&k==='s'){st();if(o.kind==='x'&&t.editing&&!t.commit())return;return download1(o).catch(err);}if(c&&k==='o'){st();return X0('fIn').click();}if(c&&k==='p'){st();return printIt(o).catch(err);}
    if(a&&a.closest&&a.closest('.shPan,.shFind,.dcCm,.shBar,.shNm,.shRen,#colorPan,.cmpPop')&&!/^BUTTON$/.test(a.tagName)){if(c&&(k==='f'||k==='h')){st();t.find();}return;}if(a&&a.closest&&a.closest('.shPan,.shFind,.dcCm'))return;const own=a&&t.host.contains(a)&&(a.isContentEditable||a.tagName==='TEXTAREA');if(!own){if(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))return;if(/^(Control|Shift|Alt|Meta)$/.test(e.key))return;t.focus();}
    if(o.kind==='x'){const n=document.activeElement;if(n&&n.classList.contains('shNm'))return;}t.key(e);if(!e.defaultPrevented&&/^F\d+$/.test(e.key))return;e.stopImmediatePropagation();};
  addEventListener('drop',e=>{const o=OF.cur;if(!o||!e.dataTransfer||!e.dataTransfer.files.length)return;const f=[...e.dataTransfer.files];if(o.kind==='w'&&o.ctl&&f.every(x=>/^image\//.test(x.type))){e.preventDefault();e.stopImmediatePropagation();(async()=>{for(const x of f)await o.ctl.image(x);})().catch(err);}},true);
  /* ---- Google 試算表 ---- */
  const G=window.rabyGoogle;async function gOpen(){const u=await rabyAsk('貼上 Google 試算表的連結','',{hint:'在 Google 試算表的網址列複製整串網址',ok:'打開'});if(!u)return;await gLoad(u).catch(err);}
  async function gLoad(u){const id=G.idOf(u);if(!id)throw new Error('這不是 Google 試算表的連結');if(G.ready){toast('正在從 Google 讀取…');const wb=await G.load(id);const o=add({kind:'x',name:uniq(wb.name,'x'),wb,gs:wb.gs});A.noWelcome=true;await show(o);toast('打開了。改完按上面的「Google」就能存回去');return o;}
    toast('正在從 Google 讀取…');let f;try{f=await G.openPublic(id);}catch(e){const v=await rabyChoose('瀏覽器不能直接讀這份試算表',[['dl','下載成 Excel 再拖進來','會用你自己登入的 Google 開新分頁下載，最簡單'],['set','連接 Google 帳號','設定一次，之後貼連結就能打開，還能直接存回去']]);if(v==='dl'){window.open(G.dl(id),'_blank','noopener');toast('下載好以後，把檔案拖進這個畫面');}else if(v==='set')gSet();return null;}const n=OF.list.length;await addFiles([f]);const o=OF.list[n];if(o){o.gs={id};await show(o);}return o;}
  function gSet(){const d=document.createElement('dialog');d.className='gsDlg';d.append(mk('h3','','連接 Google 試算表'),mk('p','hint','要先在 Google 申請一個「用戶端編號」（免費，公司申請一次，大家共用）。編號不是密碼，只存在這台電腦。'));const ol=mk('ol');const li=(t,c)=>{const l=mk('li','',t);if(c)l.append(document.createElement('br'),mk('code','',c));ol.append(l);return l;};const a=(l,t,u)=>{const x=mk('a','',t);x.href=u;x.target='_blank';x.rel='noopener';x.style.color='var(--acc2)';l.append(' ',x);};a(li('打開 Google 後台，建立一個專案，啟用「Google Sheets API」：'),'開啟這一頁','https://console.cloud.google.com/apis/library/sheets.googleapis.com');a(li('設定「OAuth 同意畫面」。公司有 Google Workspace 就選「內部」：'),'開啟這一頁','https://console.cloud.google.com/auth/overview');a(li('建立用戶端，類型選「網頁應用程式」：'),'開啟這一頁','https://console.cloud.google.com/auth/clients');li('「已授權的重新導向 URI」填這個：',G.back());li('把拿到的用戶端編號貼在下面');const i=mk('input');i.value=G.cid();i.placeholder='xxxx.apps.googleusercontent.com';const f=mk('div','foot'),n=mk('button','','取消'),y=mk('button','pri','存起來');f.append(n,y);d.append(ol,i,f);document.body.append(d);const cl=()=>{d.close();d.remove();};n.onclick=cl;d.oncancel=cl;d.addEventListener('keydown',e=>e.stopPropagation());y.onclick=()=>{try{G.setCid(i.value);cl();toast(G.ready?'設定好了，再貼一次連結就能打開':'已經拿掉');}catch(e){toast(e.message);}};d.showModal();}
  async function gCopy(o){const t=o.ctl,s=t.sheet,u=Z.used(s);if(u.r<0)throw new Error('這張工作表是空的');const d=t.copyData({r0:0,c0:0,r1:u.r,c1:u.c},true);await navigator.clipboard.write([new ClipboardItem({'text/plain':new Blob([d.text],{type:'text/plain'}),'text/html':new Blob([d.html],{type:'text/html'})})]);window.open('https://sheets.new','_blank','noopener');toast('已複製「'+s.name+'」。在新開的 Google 試算表按 Ctrl+V 貼上');}
  async function gSave(o,neu1){const t=o.ctl;if(t.editing&&!t.commit())return;const wb=t.wb;toast('正在存到 Google…');if(neu1||!wb.gs||!wb.gs.base){const r=await G.create(wb,o.name.replace(/\.\w+$/,''));o.gs=wb.gs;o.sv=o.ver;draw();toast('存成新的 Google 試算表了');window.open(r.url,'_blank','noopener');return r;}const r=await G.save(wb);o.sv=o.ver;draw();toast(r.changed?'存回 Google 了（'+r.changed+' 個改動）':'沒有改動，不用存');return r;}
  async function gMenu(o){const on=G.ready,wb=o.ctl.wb,L=[];if(on&&wb.gs&&wb.gs.base)L.push(['back','存回原本那份','只送有改過的格子，別人同時改的不會被蓋掉']);if(on)L.push(['new','存成新的 Google 試算表']);L.push(['copy','複製這張工作表，到 Google 貼上','會開一份新的試算表，按 Ctrl+V 就好'],['open','打開 Google 試算表…','貼連結']);if(wb.gs&&wb.gs.id)L.push(['web','在 Google 打開這份']);L.push(['set',on?'Google 連接設定…':'連接 Google 帳號…',on?'':'設定一次，就能打開自己的試算表、直接存回去']);const v=await rabyChoose('Google 試算表',L);if(!v)return o.ctl.focus();try{if(v==='back')await gSave(o);else if(v==='new')await gSave(o,true);else if(v==='copy')await gCopy(o);else if(v==='open')await gOpen();else if(v==='web')window.open(G.urlOf(wb.gs.id),'_blank','noopener');else gSet();}catch(e){if(e.need)gSet();else err(e);}}
  /* ---- 列印、合併名單（v457，做法在 shared/office-more.js） ---- */
  const M=window.rabyOffice,PVU=window.rabyPivotUI,SH=window.rabySheetX,DH=window.rabyDocX;
  async function printIt(o){if(o.kind==='x'){if(o.ctl.editing&&!o.ctl.commit())return;return M.printUI(o.ctl,()=>printGo(o).catch(err));}return printGo(o);}
  async function printGo(o){toast('正在準備列印…');const b=await pdfOf(o),u=URL.createObjectURL(b);/* 手機沒辦法從網頁直接印這種頁面：存成 PDF，用手機的分享選列印 */if(document.body.classList.contains('ph')||window.rabyMob){download(b,o.name.replace(/\.\w+$/,'')+'.pdf');toast('做成 PDF 了，用「分享」選「列印」');return;}const old=document.getElementById('offPrint');if(old)old.remove();const f=mk('iframe');f.id='offPrint';f.style.cssText='position:fixed;right:0;bottom:0;width:2px;height:2px;border:0;opacity:0';f.onload=()=>setTimeout(()=>{try{f.contentWindow.focus();f.contentWindow.print();}catch(e){window.open(u,'_blank');toast('在新分頁按 Ctrl+P 列印');}},300);f.src=u;document.body.append(f);}
  function mergeUI(o){const nm=o.name.replace(/\.\w+$/,'');M.mergeUI({T:o.ctl,base:()=>blobOf(o),run:async(how,D)=>{const base=await blobOf(o);if(D.rows.length>500)throw new Error('一次最多 500 份');const fi=D.head.findIndex(h=>/^檔名$/.test(h)),used=new Set(),name=(r,i)=>{let n=String(r[fi<0?0:fi]||'').replace(/[\\\/:*?"<>|\n]/g,'_').trim()||String(i+1),k=2;if(fi<0)n=nm+'-'+n;const b=n;while(used.has(n))n=b+'-'+k++;used.add(n);return n;};const D1=async(b)=>new File([b],'a.docx',{type:MT.w});
      if(how==='docx'){download(await M.fillAll(base,D.head,D.rows),nm+'-合併.docx');return D.rows.length;}const out=[],all=[];for(let i=0;i<D.rows.length;i++){const b=await M.fill(base,D.head,D.rows[i]),n=name(D.rows[i],i);if(how==='docxs')out.push({name:n+'.docx',blob:b});else{const r=await docxPages(await D1(b),A.assets),L=r.pages.map((p,j)=>item(o,p,j));if(how==='pdf')all.push(...L);else out.push({name:n+'.pdf',blob:await mkPdf(L)});}if(i%5===4){toast('做好 '+(i+1)+'／'+D.rows.length+' 份');await new Promise(r=>setTimeout(r));}}
      if(how==='pdf')download(await mkPdf(all),nm+'-合併.pdf');else if(out.length===1)download(out[0].blob,out[0].name);else download(await rabyZip(out),nm+'-合併.zip');return D.rows.length;}});}
  /* ---- 上方：選單、按鈕 ---- */
  {const first=[...X0('top').querySelectorAll('.cmpM')].filter(b=>b.textContent==='檔案')[0],pdfB=[...X0('top').querySelectorAll('.cmpM')].filter(b=>b.id!=='navBtn');pdfB.forEach(b=>b.classList.add('mPdf'));const T=()=>OF.cur&&OF.cur.ctl,m=(n,f,k,o)=>Object.assign({n,k,f:()=>{const t=T();try{const r=f(t,OF.cur);if(r&&r.catch)r.catch(err);}catch(e){err(e);}if(t&&!document.querySelector('dialog[open]')&&!(document.activeElement&&document.activeElement.closest('.shFind,.shPan')))t.focus();}},o||{});
    const fileM=()=>[SO!=='x'&&m('新的 Word 文件',()=>neu('w')),SO!=='w'&&m('新的 Excel 試算表',()=>neu('x')),m('打開檔案…',()=>X0('fIn').click(),'Ctrl+O'),SO!=='w'&&m('打開 Google 試算表…',()=>gOpen()),'-',m(OF.cur.kind==='x'?'存成 Excel':'存成 Word',(t,o)=>download1(o),'Ctrl+S'),m('只把這份存成 PDF',(t,o)=>onePdf(o)),m('列印…',(t,o)=>printIt(o),'Ctrl+P'),OF.cur.kind==='x'&&m('這張工作表存成 CSV',(t,o)=>{const s=t.sheet,u=Z.used(s),L=[];for(let r=0;r<=u.r;r++){const w=[];for(let c=0;c<=u.c;c++){const q=t.txt(r,c);w.push(/[",\n]/.test(q)?'"'+q.replace(/"/g,'""')+'"':q);}L.push(w.join(','));}download(new Blob(['\ufeff'+L.join('\r\n')],{type:'text/csv'}),s.name+'.csv');}),'-',m(OF.cur.pw||OF.cur.pwLost?'換密碼、拿掉密碼…':'加密碼…',async(t,o)=>{const v=await pwAsk(o);if(v!=null)toast(v?'好了，存檔時會加上密碼':'密碼拿掉了，存檔後就不用輸入');}),OF.cur.kind==='w'&&m('合併名單…',(t,o)=>mergeUI(o)),m('改檔名…',async(t,o)=>{const v=await rabyAsk('檔名',o.name.replace(/\.\w+$/,''));if(v&&v.trim()){o.name='';o.name=uniq(v.trim(),o.kind);draw();}}),SO?m('送到 PDF 編輯（合併、簽名、蓋章）',(t,o)=>blobOf(o).then(b=>rabyHandoff.send('pdf.html',b,o.name))):inPdf(OF.cur)?m('從 PDF 拿掉這份',(t,o)=>{A.items=A.items.filter(i=>i.of!==o.id);A._lbl='從 PDF 拿掉';commit();toast('PDF 裡拿掉了，這份檔案還在');}):m('放進 PDF',(t,o)=>toPdf(o)),m('關掉這份',(t,o)=>close(o))].filter(Boolean);
    const xb=C.bar([['檔案',fileM],['編輯',()=>[m('復原',t=>t.undo(),'Ctrl+Z',{on:!!T().canUndo()}),m('重做',t=>t.redo(),'Ctrl+Y',{on:!!T().canRedo()}),'-',m('剪下',t=>t.clipDo('cut'),'Ctrl+X'),m('複製',t=>t.clipDo('copy'),'Ctrl+C'),m('貼上',t=>t.clipDo('paste'),'Ctrl+V'),{n:'選擇性貼上',sub:[m('只貼上值',t=>t.clipDo('vals'),'Ctrl+Shift+V'),m('只貼上格式',t=>t.clipDo('fmt')),m('轉置（列變欄）',t=>t.clipDo('trans')),'-',m('更多…',t=>SH.pasteUI(t),'Ctrl+Alt+V')]},'-',m('往下填滿',t=>t.fill('d'),'Ctrl+D'),m('往右填滿',t=>t.fill('r'),'Ctrl+R'),{n:'清除',sub:[m('內容',t=>t.clear('v'),'Delete'),m('格式',t=>t.clear('f')),m('全部',t=>t.clear('a'))]},'-',m('格式刷',t=>t.brush(true)),m('尋找、取代…',t=>t.find(),'Ctrl+F')]],
      ['插入',()=>[m('列（上面）',t=>t.insRows()),m('列（下面）',t=>t.insRows(1)),m('欄（左邊）',t=>t.insCols()),m('欄（右邊）',t=>t.insCols(1)),m('格子…',t=>t.insUI(),'Ctrl++'),'-',m('刪除列',t=>t.delRows()),m('刪除欄',t=>t.delCols()),m('刪除格子…',t=>t.delUI(),'Ctrl+-'),'-',{n:'函數',sub:[m('加總',t=>t.autoSum('SUM'),'Alt+='),m('平均',t=>t.autoSum('AVERAGE')),m('有幾個數字',t=>t.autoSum('COUNT')),m('最大',t=>t.autoSum('MAX')),m('最小',t=>t.autoSum('MIN'))]},m('連結…',t=>t.linkUI(),'Ctrl+K'),m('圖片…',t=>SH.pickPic(t)),m('文字方塊、圖形…',t=>SH.shapeUI(t)),m('圖表…',t=>t.chartUI()),m('走勢圖（格子裡的小圖）…',t=>SH.sparkUI(t)),m('篩選器（樞紐分析表的按鈕）…',t=>window.rabySlicer.insUI(t,PVU.byName(t))),m('下拉選單…',t=>t.dvUI()),m('註解…',t=>t.noteUI(),'Shift+F2'),m('今天的日期',t=>t.stamp(false),'Ctrl+;'),m('現在的時間',t=>t.stamp(true),'Ctrl+Shift+;'),'-',m('新的工作表',t=>t.addSheet()),m('複製這張工作表',t=>t.dupSheet())]],
      ['格式',()=>[m('數字格式…',t=>t.nfUI(),'Ctrl+1'),{n:'文字',sub:[m('粗體',t=>t.style({b:t.sty(t.cs(...pos(t))).b?null:true},'粗體'),'Ctrl+B'),m('斜體',t=>t.style({i:t.sty(t.cs(...pos(t))).i?null:true},'斜體'),'Ctrl+I'),m('底線',t=>t.style({u:t.sty(t.cs(...pos(t))).u?null:1},'底線'),'Ctrl+U'),m('刪除線',t=>t.style({k:t.sty(t.cs(...pos(t))).k?null:true},'刪除線'),'Ctrl+5')]},{n:'對齊',sub:[m('靠左',t=>t.style({ha:'left'},'靠左')),m('置中',t=>t.style({ha:'center'},'置中')),m('靠右',t=>t.style({ha:'right'},'靠右')),'-',m('靠上',t=>t.style({va:'top'},'靠上')),m('上下置中',t=>t.style({va:'center'},'上下置中')),m('靠下',t=>t.style({va:null},'靠下'))]},{n:'框線',sub:[m('全部框線',t=>t.borders('all')),m('外框',t=>t.borders('out'),'Ctrl+Shift+7'),m('合計列（上細下雙）',t=>t.borders('tb')),m('拿掉框線',t=>t.borders('none'))]},m('自動換行',t=>t.style({wr:t.sty(t.cs(...pos(t))).wr?null:true},'自動換行')),'-',m('合併儲存格',t=>t.mergeAsk()),m('每一列各自合併',t=>t.merge('row')),m('取消合併',t=>t.merge('un')),'-',{n:'列和欄',sub:[m('隱藏列',t=>t.hide('r',true)),m('顯示列',t=>t.hide('r',false)),m('隱藏欄',t=>t.hide('c',true)),m('顯示欄',t=>t.hide('c',false))]},m('符合條件就變色…',t=>t.cfUI()),m('清除格式',t=>t.clear('f'))]],
      ['資料',()=>[m('由小到大排序',t=>t.sortQ(1)),m('由大到小排序',t=>t.sortQ(-1)),m('照好幾欄排序…',t=>t.sortUI()),'-',m(T().sheet.filter?'取消篩選':'篩選',t=>t.toggleFilter(),'Ctrl+Shift+L'),'-',m('樞紐分析表…',t=>PVU.start(t)),PVU.list(T()).length&&m('全部重新整理',t=>PVU.refreshAll(t)),m('摘要表（用公式）…',t=>M.pivotUI(t)),m('小計…',t=>t.subtotalUI()),{n:'群組（收合列、欄）',sub:[m('群組',t=>t.groupUI(true),'Alt+Shift+→'),m('取消群組',t=>t.groupUI(false),'Alt+Shift+←'),m('全部收起來',t=>{if(t.outline.r)t.olShow('r',1);if(t.outline.c)t.olShow('c',1);}),m('全部打開',t=>{if(t.outline.r)t.olShow('r',t.outline.r+1);if(t.outline.c)t.olShow('c',t.outline.c+1);}),m('清掉全部群組',t=>t.olClear())]},m('移除重複…',t=>M.dedupUI(t)),m('名稱…',t=>M.namesUI(t),'Ctrl+F3'),m('目標搜尋…',t=>M.goalUI(t)),m('一欄拆成好幾欄…',t=>M.splitUI(t)),'-',m('限制可以填什麼…',t=>SH.dvUI(t,'whole')),m('圈出不符合的格子',t=>{const n=SH.bad(t);if(n)toast('圈出 '+n+' 格');else if(!t.sheet._bad)toast('沒有不符合的格子');},'',{ck:!!T().sheet._bad}),m(T().sheet.prot&&T().sheet.prot.on?'取消保護…':'保護工作表…',t=>SH.protUI(t)),'-',m('Google 試算表…',(t,o)=>gMenu(o))].filter(Boolean)],
      ['檢視',()=>[m('凍結…',t=>t.freezeUI()),m('格線',t=>t.tx('格線',()=>{t.snap(t.sheet);t.sheet.noGrid=!t.sheet.noGrid;}),'',{ck:!T().sheet.noGrid}),'-',m('放大',t=>t.setZ(t.zoom*1.2)),m('縮小',t=>t.setZ(t.zoom/1.2)),m('100%',t=>t.setZ(1))]]],{before:first});xb.buttons.forEach(b=>b.classList.add('mXls'));const pos=t=>{const c=t.cur();return[c.r0,c.c0];};
    const wb=C.bar([['檔案',fileM],['編輯',()=>[m('復原',t=>t.undo(),'Ctrl+Z'),m('重做',t=>t.redo(),'Ctrl+Y'),'-',m('尋找、取代…',t=>t.find(),'Ctrl+F'),m('格式刷',t=>t.brush(true)),m('清除樣子',t=>t.clearF(),'Ctrl+空白鍵')]],
      ['插入',()=>[m('圖片…',t=>t.pickImg()),m('文字方塊、圖形…',t=>DH.shapeUI(t)),m('數學公式…',t=>DH.eqUI(t),'Alt+='),m('特殊符號…',t=>DH.symUI(t)),{n:'表格',sub:[[2,2],[3,3],[4,3],[5,4],[8,5]].map(([r,c])=>m(r+' 列 × '+c+' 欄',t=>t.table(r,c)))},m('連結…',t=>t.link(),'Ctrl+K'),m('書籤…',t=>DH.markUI(t)),m('交互參照…',t=>DH.refUI(t)),'-',m(T().tocEl()?'更新目錄':'目錄',t=>t.toc()),T().tocEl()&&m('拿掉目錄',t=>t.tocDel()),'-',m('註腳',t=>t.note.add('f'),'Ctrl+Alt+F'),m('文件結尾的註',t=>t.note.add('e'),'Ctrl+Alt+D'),m('註解（留言）',t=>t.note.cm.begin(),'Ctrl+Alt+M'),m('圖、表的編號…',t=>DH.capUI(t)),m('浮水印…',t=>DH.wmUI(t)),'-',m('換頁',t=>t.pbreak(),'Ctrl+Enter'),m('頁首',t=>t.hf('header')),m('頁尾',t=>t.hf('footer')),m('頁碼（放在頁尾）',t=>t.hf('footer','num')),m('第幾頁，共幾頁（頁尾）',t=>t.hf('footer','nn'))].filter(Boolean)],
      ['格式',()=>[{n:'樣式',sub:[['','內文','Ctrl+Alt+0'],['Title','大標題'],['H1','標題 1','Ctrl+Alt+1'],['H2','標題 2','Ctrl+Alt+2'],['H3','標題 3','Ctrl+Alt+3'],['Quote','引言']].map(([k,n,q])=>m(n,t=>t.style(k),q))},{n:'文字',sub:[m('粗體',t=>t.tog('b','粗體'),'Ctrl+B'),m('斜體',t=>t.tog('i','斜體'),'Ctrl+I'),m('底線',t=>t.tog('u','底線'),'Ctrl+U'),m('刪除線',t=>t.tog('k','刪除線')),m('上標',t=>t.tog('super','上標'),'Ctrl+Shift++'),m('下標',t=>t.tog('sub','下標'),'Ctrl+=')]},{n:'對齊',sub:[m('靠左',t=>t.para({al:'left'}),'Ctrl+L'),m('置中',t=>t.para({al:'center'}),'Ctrl+E'),m('靠右',t=>t.para({al:'right'}),'Ctrl+R'),m('左右對齊',t=>t.para({al:'justify'}),'Ctrl+J')]},{n:'清單',sub:[m('項目符號',t=>t.list('b'),'Ctrl+Shift+L'),m('1. 2. 3.',t=>t.list('n')),m('一、二、三、',t=>t.list('zh'))]},'-',m('段落…（縮排、行距、框線）',t=>DH.paraUI(t)),m('字距和底線…',t=>DH.fontUI(t),'Ctrl+D'),m('首字放大…',t=>DH.dropUI(t)),m('版面設定…（紙張、邊界、分欄）',t=>t.pageUI())]],
      ['表格',()=>[...(T().cellOf()?T().tm().map(x=>x==='-'?'-':m(x[0],()=>x[1](),x[2])):[{n:'先點在表格裡',on:false}])]],['修訂',()=>[m('記下我的修改',t=>t.note.track(!t.note.on),'Ctrl+Shift+E',{ck:T().note.on}),m('逐一看修訂',t=>t.note.show()),'-',m('全部接受',t=>t.note.accept()),m('全部不要',t=>t.note.reject())]],['檢視',()=>[m('大綱',t=>t.navOn(),'',{ck:T().nav}),'-',m('放大',t=>t.setZ(t.zoom*1.2)),m('縮小',t=>t.setZ(t.zoom/1.2)),m('100%',t=>t.setZ(1))]]],{before:first});wb.buttons.forEach(b=>b.classList.add('mDoc'));
    const sv=mk('button','pri','存成 Excel'),pv=mk('button','','看 PDF');sv.id='offSave';pv.id='offPdf';sv.dataset.keep=pv.dataset.keep='1';sv.title='存成檔案（Ctrl+S）';pv.title='放進 PDF 並切過去看：可以跟其他檔案合在一起、簽名、加頁碼、匯出';sv.onclick=()=>OF.cur&&download1(OF.cur).catch(err);if(SO){pv.textContent='存成 PDF';pv.title='只把這份存成 PDF';}pv.onclick=async()=>{const o=OF.cur;if(!o)return;try{if(SO){if(o.kind==='x'&&o.ctl.editing&&!o.ctl.commit())return;toast('正在做 PDF…');await onePdf(o);return;}if(o.kind==='x'&&o.ctl.editing&&!o.ctl.commit())return;if(!inPdf(o))await toPdf(o);await show(null);}catch(e){err(e);}};X0('bExport').after(pv,sv);
    /* 匯出 PDF 前先把改過的更新進來 */X0('bExport').addEventListener('click',e=>{if(!OF.list.some(o=>inPdf(o)&&o.pv!==o.ver))return;e.preventDefault();e.stopImmediatePropagation();sync().then(()=>X0('bExport').click()).catch(err);},true);}
  /* 一開始的畫面：直接開新的 */{const w=document.querySelector('#welcome .wq');if(w){for(const[n,ic,f]of[['寫 Word','type',()=>neu('w')],['做 Excel','tblI',()=>neu('x')],['Google 試算表','grid',gOpen]]){const b=mk('button');b.innerHTML=C.svg(ic,22);b.append(mk('span','',n));b.onclick=()=>f().catch(err);w.append(b);}}}
  X0('fIn').accept='.pdf,application/pdf,image/*,.docx,.xlsx,.pptx,.doc,.xls,.rtf,.csv,.tsv';
  /* 頁面上點兩下「Word／Excel 來的頁」照舊打開單頁編輯；右鍵可以回去改原稿 */X0('grid').addEventListener('contextmenu',e=>{const t=e.target.closest('.tile');if(!t)return;const i=[...X0('grid').querySelectorAll('.tile')].indexOf(t),it=A.items[i],o=it&&by(it.of);if(!o)return;e.preventDefault();rabyChoose(o.name,[['o','回去改 '+(o.kind==='x'?'Excel':'Word')+' 原稿','改完 PDF 這幾頁會自動更新'],['e','直接在 PDF 頁面上改','原稿不變；之後原稿再改，這裡的修改會被蓋掉']]).then(v=>{if(v==='o')show(o).catch(err);else if(v==='e')openEditor(i);});});
  const _rs=restore;restore=function(){const r=_rs.apply(this,arguments);if(OF.list.length&&!OF.cur)setTimeout(()=>sync(true).catch(()=>{}),0);return r;};
  /* ---- 自動存檔 ---- */
  OF.save=async()=>{const x=[];for(const o of OF.list){if(o.fi!=null&&inPdf(o)){if(o.fv!==o.ver)await setFile(o);}else o._x=x.push(await file(o))-1;}return{files:x,list:OF.list.map(o=>({kind:o.kind,name:o.name,fi:o.fi!=null&&inPdf(o)?o.fi:null,x:o.fi!=null&&inPdf(o)?null:o._x,id:o.id,gs:o.gs?{id:o.gs.id}:undefined,np:o.np,st:o.pv!==o.ver,enc:o.pw||o.pwLost?1:undefined})),cur:OF.cur&&OF.cur.id};};
  OF.load=(L,files)=>{OF.list=[];for(const e of L.list){const f=e.fi!=null?A.files[e.fi]:files[e.x];if(!f)continue;const o=add({kind:e.kind,name:e.name,blob:f,fi:e.fi,gs:e.gs,bv:0});if(e.id)o.id=e.id;if(e.enc)o.pwLost=true;o.np=e.np;o.fv=0;OF.n=Math.max(OF.n,+String(o.id).slice(1)+1);if(e.st)o.pv=-1;}draw();if(SO)return;const c=by(L.cur);if(c)show(c).catch(err);else if(OF.list.some(o=>o.pv!==o.ver))sync(true).catch(()=>{});};
  /* PDF 轉成 Word／Excel 以後直接開分頁改 */async function fromPdf(k){try{toast('正在轉換…');const r=k==='w'?await pdfToWord({noDownload:true}):await pdfToExcel({noDownload:true});const b=r instanceof Blob?r:window.__pdfXlsx;if(!b)throw new Error('沒有轉出東西');const f=(A.files||[])[0],o=add({kind:k,name:uniq((f&&f.name.replace(/\.\w+$/,'')||'PDF')+'（轉換）',k),blob:b,bv:0});o.ver=1;o.bv=1;await show(o);const n=r.notes||[];toast('轉好了，可以直接改'+(n.length?'。注意：'+[...n].join('；'):''));return o;}catch(e){err(e);}}
  Object.assign(OF,{fromPdf,by,show,neu,add,close,sync,toPdf,blobOf,file,onePdf,download1,gLoad,gSave,gCopy,gSet,gMenu,draw,inPdf});
  /* 試算表的內容給其他工具用（shared/brand.js 的 rabyTables：PS 資料組、AI 資料合併、AE 範本、PDF 表單直接選，不用複製貼上） */
  function pub(o){try{const t=o.ctl;if(!t)return;const L=[];for(const s of t.wb.sheets){if(s.hidden)continue;const u=Z.used(s);if(u.r<0||(u.r+1)*(u.c+1)>2e5)continue;const R=[];for(let r=0;r<=u.r;r++){const q=[];for(let c=0;c<=u.c;c++)q.push(s===t.sheet?t.txt(r,c):Z.fmt(t.val(r,c,s),(t.wb.xf&&0)||t.sty((s.cells.get(r*16384+c)||{}).s||0).nf,t.wb.d04).s);R.push(q);}L.push({sheet:s.name,rows:R});}rabyTables.put(o.name.replace(/\.\w+$/,''),L);}catch(e){console.warn('分享表格',e);}}
  /* ---- 獨立工具 ---- */
  const T0=document.title;let hm=null;
  async function soloAdd(files){let last=null;for(const f of files){const n=f.name;if(SO==='x'&&/\.(csv|tsv)$/i.test(n)){const u=new Uint8Array(await f.arrayBuffer());let t=new TextDecoder().decode(u);if(t.includes('\ufffd'))t=new TextDecoder('big5').decode(u);last=add({kind:'x',name:uniq(n,'x'),wb:Z.csv(t,n)});}
      else if(SO==='x'?/\.(xlsx|xlsm)$/i.test(n):/\.docx$/i.test(n))last=add({kind:SO,name:uniq(n,SO),blob:f,bv:0});
      else if(/\.pdf$/i.test(n)){toast('正在把 PDF 轉成可以改的'+(SO==='x'?'試算表':'文件')+'…');OF.restoring=true;try{await _af([f]);}finally{OF.restoring=false;}const k=OF.list.length;await fromPdf(SO);A.items=[];A.files=[];A.sel.clear();hist=[];hi=-1;commit();last=OF.list[k]||last;}
      else if(SO==='w'&&/^image\//.test(f.type)){const o=OF.cur||await neu('w');await o.ctl.image(f);last=null;}
      else if(/\.(doc|xls|ppt|pptx|odt|ods|docx|xlsx|csv)$/i.test(n)){const to=/\.(docx)$/i.test(n)?'word.html':/\.(xlsx|csv)$/i.test(n)?'excel.html':/\.pptx$/i.test(n)?'pdf.html':null;if(!to)toast('「'+n+'」是舊格式，請先在原本的軟體另存成 '+(/doc|odt/i.test(n)?'.docx':'.xlsx'));else if(await rabyConfirm('「'+n+'」要用「'+({'word.html':'文件','excel.html':'試算表','pdf.html':'PDF 編輯'})[to]+'」打開。',{ok:'打開',title:'換一個工具'}))await rabyHandoff.send(to,f,n);}
      else toast('「'+n+'」這種檔案不能在這裡打開');}
    if(last){try{await show(last);}catch(e){OF.list=OF.list.filter(o=>o!==last);draw();throw e;}auto.touch();}return true;}
  function home(){if(!hm){hm=mk('div');hm.id='offHome';host.append(hm);}hm.textContent='';const bx=mk('div','box'),W=SO==='w';bx.append(mk('h2','',W?'想寫什麼？':'想做什麼表？'));
    const g=mk('div','cards'),card=(n,f,cls,pic)=>{const b=mk('button','c '+(cls||''));const p=mk('i');p.innerHTML=pic||'';b.append(p,mk('span','',n));b.onclick=()=>Promise.resolve(f()).catch(err);g.append(b);return b;};
    card('空白',()=>neu(SO),'new','<b>＋</b>');for(const t of OF_TPL[SO])card(t.n,()=>useTpl(t),'',t.pic);bx.append(g);
    const r=mk('div','acts'),bt=(n,f,c)=>{const b=mk('button',c||'',n);b.onclick=()=>Promise.resolve(f()).catch(err);r.append(b);};bt('打開檔案…',()=>X0('fIn').click(),'pri');if(!W)bt('打開 Google 試算表…',gOpen);bx.append(r);
    if(OF.list.length){bx.append(mk('h3','','上次的檔案'));const l=mk('div','last');for(const o of OF.list){const b=mk('button');b.append(mk('b','',o.name.replace(/\.\w+$/,'')),mk('small','',o.gs?'Google 試算表':W?'.docx':'.xlsx'));b.onclick=()=>show(o).catch(err);l.append(b);}bx.append(l);}
    bx.append(mk('p','hint',W?'微軟的 .docx、舊的 .doc 直接拖進來就能改，存檔都是 .docx。PDF 拖進來會轉成可以改的文件。':'微軟的 .xlsx、舊的 .xls、.csv 直接拖進來就能改，存檔都是 .xlsx；Google 試算表貼連結就能打開。'));hm.append(bx);}
  async function useTpl(t){const o=await neu(SO,t.n);await t.make(o.ctl,o);o.ver++;auto.touch();if(SO==='x'){o.ctl.sel(0,0,0,0);}o.ctl.focus();draw();return o;}
  if(SO){const K=SO==='w';X0('fIn').accept=K?'.docx,.doc,.rtf,.pdf,image/*,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document':'.xlsx,.xlsm,.xls,.csv,.tsv,.pdf,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';A.noWelcome=true;document.body.classList.add('offSolo','offOn','offNone');
    OF.solo={home,useTpl,tpl:OF_TPL[SO]};/* 自動接回上次的檔案 */setTimeout(async()=>{draw();try{if(await auto.restore()){draw();}}catch(e){err(e);}},0);
    window.RABY_KEYS=[['Ctrl+S','存成 '+(K?'Word':'Excel')],['Ctrl+P','列印'],['Ctrl+O','打開檔案'],['Ctrl+Z／Ctrl+Y','復原／重做'],['Ctrl+F','尋找、取代'],...(K?[['Ctrl+B／I／U','粗體／斜體／底線'],['Ctrl+Alt+1／2／3','標題 1／2／3'],['Ctrl+L／E／R','靠左／置中／靠右'],['Ctrl+K','連結'],['Ctrl+Enter','換頁']]:[['F2','改這一格'],['F4','換成 $ 固定位置'],['Alt+=','自動加總'],['Ctrl+D／R','往下／往右填滿'],['Ctrl+1','數字格式'],['Ctrl+Shift+L','篩選'],['Ctrl+;','今天的日期'],['Shift+F2','註解']])];}
  /* ---- 指令 ---- */
  reg('office.template','用範本開新檔案（獨立的文件、試算表工具）','name；不給＝列出有哪些',async a=>{if(!SO)throw new Error('範本在「文件」和「試算表」工具裡');if(!a.name)return{nocommit:true,result:OF_TPL[SO].map(t=>t.n)};const t=OF_TPL[SO].find(x=>x.n.includes(a.name));if(!t)throw new Error('沒有這個範本');return{nocommit:true,result:(await useTpl(t)).id};});
  const cur=(k,id)=>{const o=id?OF.list.find(q=>q.id===id||q.name===id||q.name.replace(/\.\w+$/,'')===id):OF.cur&&(!k||OF.cur.kind===k)?OF.cur:OF.list.filter(q=>!k||q.kind===k).slice(-1)[0];if(!o)throw new Error(k==='x'?'沒有打開的 Excel':k==='w'?'沒有打開的 Word':'沒有打開的檔案');if(k&&o.kind!==k)throw new Error('「'+o.name+'」不是'+(k==='x'?' Excel':' Word'));return o;},ready=async(k,id)=>{const o=cur(k,id);if(!o.ctl){const was=OF.cur;await open1(o);if(OF.cur===was)o.host.hidden=OF.cur!==o;}return o;},R=(v)=>({nocommit:true,result:v});
  const G2=(t,a)=>{let r=String(a||''),s=t.sheet;const m=/^(?:'?(.+?)'?!)?([^!]+)$/.exec(r);if(m&&m[1]){s=t.wb.sheets.find(q=>q.name===m[1]);if(!s)throw new Error('沒有「'+m[1]+'」這張工作表');if(s!==t.sheet)t.goSheet(s);}const g=a?Z.pRng(m[2]):t.cur();if(!g)throw new Error('範圍要像 A1:C5');return g;},SEL=(t,a)=>{const g=G2(t,a);t.sel(g.r0,g.c0,g.r1,g.c1);return g;};
  const J=v=>Z.isE(v)?v.e:v;
  reg('office.new','開新的 Word 或 Excel','kind：word 或 excel；name 檔名',async a=>R((await neu(/^(w|word)/i.test(a.kind||'')?'w':'x',a.name)).id));reg('office.list','目前打開的 Word、Excel','',()=>R(OF.list.map(o=>({id:o.id,name:o.name,kind:o.kind==='x'?'excel':'word',inPdf:inPdf(o)}))));reg('office.show','切到某一份（pdf＝回到 PDF）','file 檔名或編號',async a=>{await show(/^pdf$/i.test(a.file||'pdf')?null:cur(null,a.file));return R(true);});
  reg('office.save','把 Word／Excel 存成檔案','file；noDownload；old true＝舊版 Excel 也能開（新函數換成算好的結果）',async a=>{const o=cur(null,a.file),b=a.old&&o.kind==='x'?(await ready('x',a.file)).ctl&&await o.ctl.save({old:true}):await blobOf(o);if(!a.noDownload)await download1(o,!!a.old);window.__offBlob=o.pw?await rabyOffPw.seal(b,o.pw):b;return R(window.__offBlob.size);});reg('office.password','打開檔案的密碼（存成 Word／Excel 時加密）','file；password 空白＝拿掉；不給＝只問有沒有密碼',async a=>{const o=cur(null,a.file);if(a.password!=null)pwSet(o,String(a.password));return R({password:!!o.pw,needAgain:!!o.pwLost});});reg('office.toPdf','把這份放進 PDF（已經在裡面就更新）','file',async a=>{await toPdf(cur(null,a.file));return R(A.items.length);});reg('office.savePdf','只把這份存成 PDF','file',async a=>R((await onePdf(cur(null,a.file))).size));reg('office.close','關掉這份','file',async a=>{const o=cur(null,a.file);o.sv=o.ver;await close(o);return R(true);});
  reg('sheet.set','在試算表填值或公式','cell（A1 或 工作表!A1）、value；或 range＋values 二維陣列',async a=>{const t=(await ready('x',a.file)).ctl,g=G2(t,a.cell||a.range),V=a.values||[[a.value]];t.tx('填值',()=>V.forEach((L,i)=>L.forEach((v,j)=>{const r=g.r0+i,c=g.c0+j;let s=t.cs(r,c);if(typeof v==='string'&&v[0]==='='){const f=v.slice(1);Z.parse(f);t.put(t.sheet,r,c,{f,v:null,s});}else if(typeof v==='string'){const p=Z.typed(v,t.sty(s).nf);if(p.nf&&t.sty(s).nf==='General')s=t.mod(s,{nf:p.nf});t.put(t.sheet,r,c,{v:p.v,s});}else t.put(t.sheet,r,c,{v:v===undefined?null:v,s});t.autoW(r,c);})));return R(J(t.val(g.r0,g.c0)));});
  reg('sheet.get','讀試算表的值','range；formulas true＝拿公式',async a=>{const t=(await ready('x',a.file)).ctl,g=G2(t,a.range||a.cell),o=[];for(let r=g.r0;r<=g.r1;r++){const L=[];for(let c=g.c0;c<=g.c1;c++){const x=t.get(r,c);L.push(a.formulas&&x&&x.f!=null?'='+x.f:J(t.val(r,c)));}o.push(L);}return R(o);});
  reg('sheet.format','試算表格式','range、bold、italic、underline、size、font、color、fill、align、valign、wrap、numberFormat、border all/out/none、merge true/false',async a=>{const t=(await ready('x',a.file)).ctl;SEL(t,a.range);const o={},M={bold:['b',v=>v||null],italic:['i',v=>v||null],underline:['u',v=>v?1:null],size:['sz',Number],font:['fn',String],color:['c',v=>v||null],fill:['bg',v=>v||null],align:['ha',v=>v||null],valign:['va',v=>v==='middle'?'center':v||null],wrap:['wr',v=>v||null],numberFormat:['nf',String]};for(const k in M)if(a[k]!==undefined)o[M[k][0]]=M[k][1](a[k]);if(Object.keys(o).length)t.style(o);if(a.border)t.borders(a.border);if(a.merge!==undefined)t.merge(a.merge?'c':'un');return R(true);});
  reg('sheet.rows','插入或刪除列欄','action insert/delete、kind row/col、at（第幾列，從 1；欄用字母）、count',async a=>{const t=(await ready('x',a.file)).ctl,row=a.kind!=='col',at=row?(+a.at||1)-1:Z.colNum(String(a.at||'A'));t.struct(row?'r':'c',at,(a.action==='delete'?-1:1)*(a.count||1));return R(true);});reg('sheet.sort','試算表排序','range、by 欄字母、desc、header true',async a=>{const t=(await ready('x',a.file)).ctl,g=G2(t,a.range);t.sort(a.header?{...g,r0:g.r0+1}:g,[[a.by?Z.colNum(a.by):g.c0,a.desc?-1:1]]);return R(true);});
  reg('sheet.filter','篩選','range；by 欄字母、keep [文字]；off',async a=>{const t=(await ready('x',a.file)).ctl;if(a.off){if(t.sheet.filter)t.toggleFilter();return R(true);}if(a.range||!t.sheet.filter){if(t.sheet.filter)t.toggleFilter();SEL(t,a.range);t.toggleFilter();}if(a.by)t.setFilter(Z.colNum(a.by),a.keep||null);return R(true);});reg('sheet.group','群組列、欄','rows "3:8" 或 cols "B:D"；off 取消；level 只看到第幾層（axis r/c）；collapse／expand（那一組）；clear',async a=>{const t=(await ready('x',a.file)).ctl;if(a.clear){t.olClear();return R(true);}const ax=a.cols!=null||a.axis==='c'?'c':'r';if(a.level){t.olShow(ax,+a.level);return R(t.outline);}const p=String(a.cols??a.rows??'').split(/[:～-]/).map(q=>ax==='c'?Z.colNum(q.trim()):+q-1),x=p[0],y=p[1]??x;if(!(x>=0&&y>=x))throw new Error('要給 rows "3:8" 或 cols "B:D"');if(a.collapse||a.expand){const r=t.outline.runs[ax].find(r=>r.a===x&&r.b===y);if(!r)throw new Error('這裡沒有群組');t.olTog(ax,r,!!a.expand);}else t.group(ax,x,y,!a.off);return R(t.outline);});reg('sheet.subtotal','小計','range（不給＝目前格子那一塊）、by 欄字母、cols [欄字母]、fn sum/count/average/max/min、sort、remove',async a=>{const t=(await ready('x',a.file)).ctl;if(a.range)SEL(t,a.range);if(a.remove)return R(Z.rng(t.unSubtotal()));const f={sum:9,count:3,average:1,max:4,min:5}[a.fn||'sum'];if(!f||!a.by)throw new Error('要給 by（照哪一欄分組）');return R(Z.rng(t.subtotal({by:Z.colNum(a.by),cols:[].concat(a.cols||[]).map(c=>Z.colNum(c)),fn:f,sort:a.sort!==false})));});reg('sheet.freeze','凍結','rows、cols',async a=>{(await ready('x',a.file)).ctl.freeze(a.rows||0,a.cols||0);return R(true);});reg('sheet.tab','工作表','action add/delete/rename/duplicate/go、name、to',async a=>{const t=(await ready('x',a.file)).ctl,s=a.name&&t.wb.sheets.find(q=>q.name===a.name);if(a.action==='add')return R(t.addSheet(a.name));if(a.name&&!s)throw new Error('沒有「'+a.name+'」');if(a.action==='rename'){t.renSheet(s||t.sheet,a.to);return R(t.wb.sheets.map(q=>q.name));}if(s)t.goSheet(s);if(a.action==='delete')await t.delSheet(true);else if(a.action==='duplicate')t.dupSheet();return R(t.wb.sheets.map(q=>q.name));});reg('sheet.chart','試算表圖表','action add/set/delete/list、range（或 pivot 樞紐分析表名稱＝樞紐分析圖）、type col/bar/line/area/pie/donut/scatter/radar、title、labels、stacked、by c/r、lines [第幾條畫成折線]、secondary 折線用右邊刻度、trend 趨勢線、xTitle、yTitle、y2Title、min、max、id',async a=>{const t=(await ready('x',a.file)).ctl,k=a.action||'add';if(k==='list')return R((t.sheet.uc||[]).filter(u=>!/^(sl|pic|sp)$/.test(u.t)).map(u=>({id:u.id,type:u.t,...(u.pv?{pivot:(window.rabySlicer.nameOf(t.wb,u.pv)||[])[1]||null}:{range:Z.rng(u.g)}),title:u.title})));if(k==='delete'){t.delChart(+a.id);return R(true);}const o={};if(a.type)o.t=a.type;if(a.range)o.g=G2(t,a.range);else if(a.pivot)o.pv=PVU.byName(t,a.pivot===true?null:a.pivot).id;if(a.title!=null)o.title=a.title;if(a.labels)o.lb=1;if(a.stacked)o.st=1;if(a.by)o.by=a.by;if(a.lines)o.ln=a.lines.map(i=>+i-1);if(a.secondary)o.r2=1;if(a.trend)o.tr=1;for(const[q,w]of[['xTitle','xt'],['yTitle','yt'],['y2Title','y2'],['min','mn'],['max','mx']])if(a[q]!=null)o[w]=a[q];if(o.t&&!/^(col|bar|line|area|pie|donut|scatter|radar)$/.test(o.t))throw new Error('type 要是 col、bar、line、area、pie、donut、scatter、radar');if(k==='set'){t.setChart(+a.id,o);return R(true);}return R(t.addChart(o));});reg('sheet.colorRule','符合條件就變色','range、kind gt/lt/eq/bt/tx/dup/top/low/above/below/fx/bar/sc/ic、a、b、color 紅/黃/綠/藍、style（bar 顏色、sc 紅黃綠/綠黃紅/白到綠/白到紅/藍白紅、ic 3Arrows 等）、rev、only；action list/delete、index 從 0',async a=>{const t=(await ready('x',a.file)).ctl;if(a.action==='list')return R((t.sheet.cf||[]).map(k=>({type:k.t,range:k.q.map(Z.rng).join(' ')})));if(a.action==='delete'){const k=(t.sheet.cf||[])[+a.index||0];if(!k)throw new Error('沒有這個規則');t.delCF(k);return R(true);}t.addCF({...a,g:G2(t,a.range)});return R(true);});reg('sheet.picture','試算表圖片','action add/set/delete/list、url 或 file、cell、w、h、id、alt',async a=>{const t=(await ready('x',a.file&&!(a.file instanceof Blob)?a.file:null)).ctl,k=a.action||'add';if(k==='list')return R((t.sheet.uc||[]).filter(u=>u.t==='pic').map(u=>({id:u.id,cell:Z.a1(u.r,u.c),w:Math.round(u.w),h:Math.round(u.h)})));if(k==='delete'){t.delU(+a.id);return R(true);}if(k==='set'){t.setU('圖片大小',L=>L.map(u=>u.id===+a.id?{...u,...(a.w?{w:+a.w}:{}),...(a.h?{h:+a.h}:{}),...(a.cell?{r:G2(t,a.cell).r0,c:G2(t,a.cell).c0}:{})}:u));return R(true);}let f=a.file instanceof Blob?a.file:null;if(!f)f=await(await fetch(a.url)).blob();return R(await SH.addPic(t,f,{at:a.cell?G2(t,a.cell):null,w:+a.w||0,h:+a.h||0,alt:a.alt}));});reg('sheet.shape','試算表圖形、文字方塊','action add/set/delete/list、kind tb/rect/roundRect/ellipse/line/rightArrow/wedgeRoundRectCallout/triangle/diamond/star5、text、cell、w、h、fill、line、color、size、align、arrow、id',async a=>{const t=(await ready('x',a.file)).ctl,k=a.action||'add';if(k==='list')return R((t.sheet.uc||[]).filter(u=>u.t==='sp').map(u=>({id:u.id,kind:u.tb?'tb':u.k,text:u.tx,cell:Z.a1(u.r,u.c)})));if(k==='delete'){t.delU(+a.id);return R(true);}const o={};for(const[q,w]of[['text','tx'],['w','w'],['h','h'],['fill','bg'],['line','bc'],['color','fc'],['size','fs'],['align','al'],['arrow','ar'],['rot','rot'],['lineWidth','bw']])if(a[q]!==undefined)o[w]=a[q];if(a.cell){const g=G2(t,a.cell);o.r=g.r0;o.c=g.c0;}if(k==='set'){t.setU('改圖形',L=>L.map(u=>u.id===+a.id?{...u,...o,ed:1,x:undefined}:u));return R(true);}return R(SH.addShape(t,a.kind||'tb',o));});reg('sheet.sparkline','走勢圖','range 資料、at 放哪裡、type line/column/stacked、color、mark [high low markers negative first last]、same 同樣刻度；action delete',async a=>{const t=(await ready('x',a.file)).ctl;if(a.action==='delete'){SH.delSpark(t,G2(t,a.at));return R(true);}return R(SH.addSpark(t,{data:G2(t,a.range),at:G2(t,a.at),type:a.type,color:a.color,mark:a.mark||['high','low'],same:a.same}));});reg('sheet.validate','限制可以填什麼','range、type list/whole/decimal/date/time/textLength/custom、op between/greaterThan…、a、b、options、message、hint、style stop/warning；action delete/check（找不符合的）',async a=>{const t=(await ready('x',a.file)).ctl;if(a.action==='check'){t.sheet._bad=null;SH.bad(t);return R([...(t.sheet._bad||[])].map(k=>Z.a1((k-k%Z.W)/Z.W,k%Z.W)));}const g=G2(t,a.range);if(a.action==='delete'){SH.setDV(t,g,null);return R(true);}const F=v=>{if(v==null)return undefined;v=String(v);if(v[0]==='='){Z.parse(v.slice(1));return v.slice(1);}const p=Z.parseInput(v);return typeof p.v==='number'?String(p.v):v;},o={u:1,q:[{r0:g.r0,c0:g.c0,r1:g.r1,c1:g.c1}],es:1,ew:a.style||'stop',em:a.message||'',pm:a.hint||''};if(a.type&&a.type!=='list'){if(!/^(whole|decimal|date|time|textLength|custom)$/.test(a.type))throw new Error('沒有這種限制');o.ty=a.type;o.op=a.op||'between';o.f=F(a.a);o.f2=F(a.b);if(o.f==null)throw new Error('要給 a');}else o.f=a.options?'"'+a.options.join(',')+'"':F(a.a);SH.setDV(t,g,o);return R(true);});reg('sheet.protect','保護工作表','open 可以填的範圍（字串或陣列）、password、allow [formatCells formatColumns formatRows insertRows deleteRows sort autoFilter]；off 取消（有密碼要給 password）',async a=>{const t=(await ready('x',a.file)).ctl;SH.protect(t,{off:a.off,password:a.password,allow:a.allow,open:a.open?[].concat(a.open).map(x=>G2(t,x)):null});return R(true);});reg('sheet.pasteSpecial','選擇性貼上（先複製）','what all/f/v/vf/fmt/cw/nt、op + - * /、skip、trans、at',async a=>{const t=(await ready('x',a.file)).ctl;if(a.at){const g=G2(t,a.at);t.sel(g.r0,g.c0,g.r1,g.c1);}await t.pasteX(a);return R(true);});reg('sheet.dropdown','下拉選單','range、options 陣列',async a=>{const t=(await ready('x',a.file)).ctl;t.addDV(G2(t,a.range),a.options||[]);return R(true);});reg('sheet.replace','試算表找字取代','find、replace、matchCase',async a=>R((await ready('x',a.file)).ctl.replace(a.find,a.replace||'',a.matchCase)));
  reg('doc.addText','在 Word 最後加文字','text（\\n 分段）、style Title/H1/H2/H3/Quote、bold、size、color、align',async a=>{const t=(await ready('w',a.file)).ctl;t.addText(a.text||'',{style:a.style,b:a.bold||undefined,sz:a.size,c:a.color,align:a.align});return R(true);});reg('doc.footnote','在 Word 游標的地方加註腳；不給 text＝列出全部註腳','text、end true＝放在文件結尾、after 接在哪幾個字後面',async a=>{const t=(await ready('w',a.file)).ctl;if(a.text==null)return R(t.note.notes());if(a.after){const h=t.hits(String(a.after),true)[0];if(!h)throw new Error('找不到「'+a.after+'」');t.goTo(h[0],h[1]+h[2]);}t.note.add(a.end?'e':'f',String(a.text));return R(t.note.notes());});
  reg('doc.comment','Word 註解：看別人的留言、加註解、回覆、標成已解決、刪掉','action list/add/reply/edit/resolve/reopen/delete/clear、index 第幾則（從 1）、text 內容、on 要註解的字（add 用；不給＝目前選到的）、reply 第幾個回覆（edit、delete 用）',async a=>{const t=(await ready('w',a.file)).ctl,n=t.note.cm,k=a.action||'list';if(k==='list')return R(n.list());if(k==='clear')return R(n.del());if(k==='add'){if(!String(a.text||'').trim())throw new Error('要給 text（註解內容）');if(a.on){const h=t.hits(String(a.on),true).filter(h=>t.ed.contains(h[0]))[0];if(!h)throw new Error('內文裡找不到「'+a.on+'」');t.selText(h[0],h[1],h[2]);}if(n.add(a.text)==null)throw new Error('先選要註解的字');return R(n.list());}
    const L=n.threads(),q=L[(+a.index||0)-1];if(!q)throw new Error('沒有第 '+a.index+' 則註解，總共 '+L.length+' 則');const m=a.reply?q.re[a.reply-1]:q;if(!m)throw new Error('這則註解沒有第 '+a.reply+' 個回覆');if((k==='reply'||k==='edit')&&!String(a.text||'').trim())throw new Error('要給 text');if(k==='reply')n.reply(q.id,a.text);else if(k==='edit')n.edit(m.id,a.text);else if(k==='resolve'||k==='reopen')n.done(q.id,k==='resolve');else if(k==='delete')n.del(m.id);else throw new Error('action 要 list、add、reply、edit、resolve、reopen、delete、clear');return R(n.list());});
  reg('doc.review','Word 追蹤修訂：看別人改了什麼、接受或不要','action list/accept/reject/on/off（on＝開始記錄自己的修改）、index 第幾個（從 1；不給＝全部）',async a=>{const n=(await ready('w',a.file)).ctl.note,k=a.action||'list';if(k==='on'||k==='off')return R(n.track(k==='on'));if(k==='list')return R(n.items());const L=n.items(),i=a.index==null?null:+a.index-1;if(i!=null&&!L[i])throw new Error('沒有第 '+a.index+' 個修訂，總共 '+L.length+' 個');if(k==='accept')n.accept(i);else if(k==='reject')n.reject(i);else throw new Error('action 要 list、accept、reject、on、off');return R(n.items().length);});
  reg('doc.text','讀 Word 的文字','',async a=>R((await ready('w',a.file)).ctl.text()));reg('doc.replace','Word 找字取代','find、replace、matchCase',async a=>R((await ready('w',a.file)).ctl.replAll(a.find,a.replace||'',a.matchCase)));reg('doc.imageWrap','Word 圖片怎麼跟字排（文繞圖）；不給 mode＝列出每張圖','index 第幾張（從 1）、mode in 跟字同一行／L 靠左字在右／R 靠右字在左／B 字繞兩邊／tb 字在上下／fr 浮在字上面／bh 墊在字後面、x、y 離這一欄左邊和這一段上緣（像素）、gap 圖和字的距離（像素）',async a=>{const t=(await ready('w',a.file)).ctl,L=t.pics();if(a.mode){const p=L[(+a.index||1)-1];if(!p)throw new Error('沒有第 '+(a.index||1)+' 張圖');t.wrap(p,a.mode,a);}return R(t.pics().map((p,i)=>{const s=t.wrOf(p);return{index:i+1,mode:s?s.mode:'舊格式',x:s&&s.x,y:s&&s.y};}));});
  reg('doc.crossRef','Word 交互參照（標題、圖表編號、編號段落、書籤）','action list／add；kind h 標題／c 圖表／n 編號段落／b 書籤、index（從 1）、what t 文字／n 編號／l 只有圖 3／p 頁碼／w 上面下面',async a=>{const t=(await ready('w',a.file)).ctl,o=DH.targets(t);if(a.action!=='add')return R(Object.fromEntries(Object.entries(o).map(([k,v])=>[k,v.map(q=>q.t)])));const q=(o[a.kind||'h']||[])[(a.index||1)-1];if(!q)throw new Error('沒有這個可以參照的東西');return R(DH.addRef(t,q,a.what||(a.kind==='c'?'l':'t')));});
  reg('doc.bookmark','Word 書籤','action add／delete／list／go；name',async a=>{const t=(await ready('w',a.file)).ctl;if(a.action==='delete'){DH.delMark(t,a.name);return R(true);}if(a.action==='go')return R(DH.goMark(t,a.name));if(a.action==='add')return R(DH.addMark(t,a.name));return R(DH.targets(t).b.map(q=>q.n));});
  reg('doc.dropCap','Word 首字放大（游標那一段）','lines 幾行高 2～10、margin（true＝放在邊界外）、off',async a=>R(DH.drop((await ready('w',a.file)).ctl,a)));
  reg('doc.equation','Word 數學公式','text 一行的寫法（x=(-b±√(b^2-4ac))/(2a)，也可以 LaTeX）；action list；index 改第幾個（從 1）',async a=>{const t=(await ready('w',a.file)).ctl,L=[...t.ed.querySelectorAll('.at.eq')];if(a.action==='list')return R(L.map(e=>rabyMath.text(rabyMath.fromOmml(t.D.x[e.dataset.x]))));DH.addEq(t,a.text||'',a.index?L[a.index-1]:null);return R(true);});reg('doc.shape','Word 文字方塊、圖形','kind tb/rect/roundRect/ellipse/line/rightArrow/wedgeRoundRectCallout/triangle/diamond/star5、text、x、y（離游標那一段）、w、h（像素）、fill、line、color、size、align、inline；action list',async a=>{const t=(await ready('w',a.file)).ctl;if(a.action==='list')return R([...t.ed.querySelectorAll('.at.im.shp')].map(e=>{const u=DH.uOf(t.D,e);return u&&{kind:u.tb&&u.k==='rect'?'tb':u.k,text:u.tx,w:Math.round(u.w),h:Math.round(u.h)};}));DH.addShape(t,{k:a.kind||'tb',tx:a.text,x:a.x,y:a.y,w:a.w,h:a.h,bg:a.fill,bc:a.line,fc:a.color,fs:a.size,al:a.align,ar:a.arrow,inline:a.inline});return R(true);});reg('doc.watermark','Word 浮水印','text 或 url（圖片）、color、opacity 0-1、angle 45/0；off 拿掉',async a=>{const t=(await ready('w',a.file)).ctl;let w=null;if(!a.off){if(a.url)w=await DH.wmPic(t.D,await(await fetch(a.url)).blob());else{if(!a.text)throw new Error('要給 text 或 url');w={t:a.text,c:a.color||'#c0c0c0',op:a.opacity||.5,ang:a.angle===0?0:45};}}t.setPg({...t.D.pg,wm:w},'浮水印');return R(true);});reg('doc.page','Word 版面','w、h 公釐、top bottom left right 公分、columns 欄數、gap 欄距公分、line 欄中間畫線、selection 只有選到的段落分欄、border 框線顏色（false 拿掉）',async a=>{const t=(await ready('w',a.file)).ctl,g={...t.D.pg},k=96/25.4;if(a.w)g.w=a.w*k;if(a.h)g.h=a.h*k;for(const[q,w]of[['top','t'],['bottom','b'],['left','l'],['right','r']])if(a[q]!=null)g[w]=a[q]*10*k;if(a.border!=null)g.bd=a.border?{c:a.border===true?'#000000':a.border,w:a.borderWidth||1.5}:null;const c=a.columns!=null?a.columns>1?{n:+a.columns,gap:(a.gap??1)*10*k,sep:a.line?1:0}:null:undefined;if(c!==undefined&&a.selection)DH.colsSel(t,c);else if(c!==undefined)g.cols=c;t.setPg({...t.D.pg,...g});return R(true);});reg('doc.paragraph','Word 段落設定（選到的段落）','left right first（點）、before after（點）、line 倍數、exact 固定行高（點）、border {top bottom left right: "1px solid #000000"}、fill、keepNext、keepLines、pageBreak、align',async a=>{const t=(await ready('w',a.file)).ctl,o={};for(const[q,w]of[['left','il'],['right','ir'],['first','fi'],['before','sb'],['after','sa'],['border','bd'],['fill','bg'],['keepNext','kn'],['keepLines','kl'],['pageBreak','pbb'],['align','al']])if(a[q]!==undefined)o[w]=a[q];if(a.line){o.ln=a.line*240;o.lr='auto';}if(a.exact){o.ln=a.exact*20;o.lr='exact';}t.para(o,'段落設定');return R(true);});reg('doc.font','Word 字距、底線（選到的字）','spacing 點、underline solid/double/dotted/dashed/wavy',async a=>{(await ready('w',a.file)).ctl.fmt({...(a.spacing!=null?{ls:+a.spacing}:{}),...(a.underline!==undefined?{u:!!a.underline,us:a.underline||null}:{})},'字距和底線');return R(true);});reg('doc.caption','Word 圖、表編號','kind 圖/表、text',async a=>{DH.addCap((await ready('w',a.file)).ctl,a.kind||'圖',a.text||'');return R(true);});reg('doc.table','在 Word 游標的地方插入表格','rows、cols',async a=>{(await ready('w',a.file)).ctl.table(a.rows||3,a.cols||3);return R(true);});
  reg('sheet.note','格子的註解','cell、text（空白＝拿掉）；不給 text＝讀',async a=>{const t=(await ready('x',a.file)).ctl,g=G2(t,a.cell);if(a.text===undefined){const n=t.sheet.nt.get(g.r0*Z.W+g.c0);return R(n?n.t:null);}t.setNote(g.r0,g.c0,a.text);return R(true);});
  reg('sheet.name','替範圍、數字或公式取名字，公式裡直接用','name、ref（A1:B5、=0.05、=LAMBDA(x,x*1.05)；不給＝目前選的範圍）、rename 舊名字、delete true＝刪掉；都不給＝列出',async a=>{const t=(await ready('x',a.file)).ctl;if(!a.name)return R(M.myNames(t).map(x=>({name:x.n,ref:'='+x.f})));return R(a.delete?M.delName(t,a.name):M.setName(t,a.name,a.ref,a.rename));});
  reg('sheet.goalSeek','目標搜尋：想要結果是多少，反過來找某一格要填多少','cell 有公式的格子、target 要變成多少、by 調整哪一格',async a=>R(M.goalSeek((await ready('x',a.file)).ctl,String(a.cell),a.target,String(a.by))));
  reg('sheet.dedup','移除重複的列（只留第一筆）','range、columns 欄字母陣列、header',async a=>{const t=(await ready('x',a.file)).ctl,g=a.range?SEL(t,a.range):M.area(t);return R(M.dedup(t,g,a.columns&&a.columns.map(Z.colNum),a.header??t.hasHead(g)));});
  reg('sheet.split','一欄拆成好幾欄','range、by 分隔符號（不給＝自己判斷）',async a=>{const t=(await ready('x',a.file)).ctl,g=SEL(t,a.range);return R(M.split(t,g,a.by||M.guessSep(t,g)));});
  reg('sheet.summary','摘要表（像樞紐分析，用公式做，放在新工作表）','range、rows 欄字母、columns 欄字母、value 欄字母、fn sum/count/avg/max/min、month（日期照月份，預設 true）、name',async a=>{const t=(await ready('x',a.file)).ctl,n=c=>c?Z.colNum(c):null,g=a.range?SEL(t,a.range):null;if(a.fn&&!/^(sum|count|avg|max|min)$/.test(a.fn))throw new Error('fn 要是 sum、count、avg、max、min');return R(M.pivot(t,{g,row:n(a.rows),col:n(a.columns),val:n(a.value),fn:a.fn,month:a.month,name:a.name}));});
  reg('sheet.slicer','交叉分析篩選器（按鈕，按一下就篩樞紐分析表）','action add/set/select/clear/delete/list；add 給 field（文字或陣列，可寫 "日期：月"）、pivot、columns、title；其他用 name 指定；select 給 items 陣列；set 給 title、columns、pivots（要一起控制的樞紐分析表名稱）',async a=>{const t=(await ready('x',a.file)).ctl,SX=window.rabySlicer,k=a.action||(a.field?'add':'list');if(k==='list')return R(SX.list(t));if(k==='add')return R(SX.add(t,PVU.byName(t,a.pivot),Array.isArray(a.field)?a.field:[a.field],{cols:a.columns,title:a.title,w:a.width,h:a.height}));const u=SX.byName(t,a.name);if(k==='select')SX.select(t,u,a.items);else if(k==='clear')SX.apply(t,u,null,1);else if(k==='delete'){SX.del(t,u);return R(true);}else if(k==='set')SX.connect(t,u,a.pivots?a.pivots.map(n=>PVU.byName(t,n).id):u.pv,{...(a.title!=null?{title:a.title}:{}),...(a.columns?{cols:a.columns>1?+a.columns:undefined}:{})});else throw new Error('action 要是 add、set、select、clear、delete、list');return R(SX.list(t).find(q=>q.name===u.nm));});
  reg('sheet.pivot','樞紐分析表（跟 Excel 的一樣，存檔後 Excel 也能繼續改）','action create/set/refresh/list/detail/delete；欄位用標題名稱：rows、columns、filters 陣列（日期可寫 "日期:年"、"日期:月"）、values [{field,fn sum/count/average/max/min,as percentOfTotal/percentOfRow/percentOfCol,name,format}]、sort {"業務":{"dir":"desc","by":"金額"}}、show/hide {"地區":["北"]}、layout compact/tabular、grandRow、grandColumn、auto；create 可給 range、at（放在同一張的哪一格，不給＝新工作表）；set/refresh/delete 可給 name；detail 給 cell',async a=>{const t=(await ready('x',a.file)).ctl,k=a.action||(a.rows||a.values||a.columns?'create':'list'),U=PVU;if(k==='list')return R(U.list(t));if(k==='create'){const at=a.at?G2(t,a.at):null;if(a.range)SEL(t,a.range);U.create(t,{range:a.range?G2(t,a.range):null,at:at&&{r:at.r0,c:at.c0},name:a.sheetName,over:!!a.overwrite,fill:p=>U.setup(t,p,a)});return R(U.list(t).pop());}if(k==='detail'){const g=G2(t,a.cell);t.sel(g.r0,g.c0);return R(U.detail(t,U.byName(t),g.r0,g.c0));}const p=U.byName(t,a.name);if(k==='refresh'){if(!await U.refresh(t,p))throw new Error('沒有重新整理成功');return R(true);}if(k==='delete'){U.remove(t,p);return R(true);}if(k==='set'){if(!await U.change(t,p,'改樞紐分析表',q=>{if(a.source)throw new Error('換資料範圍請用 range');U.setup(t,q,a);}))throw new Error('沒有改成功');if(a.range)U.setSrc(t,U.byName(t,a.name),a.range);return R(U.list(t).find(x=>x.name===p.name));}throw new Error('action 要是 create、set、refresh、list、detail、delete');});
  reg('sheet.print','列印設定（跟著檔案存）','landscape、fitWidth、a3、pageNumbers、titleRows "1:1"、area "A1:F30"；都不給＝看目前的',async a=>{const t=(await ready('x',a.file)).ctl,{file:_,...o}=a;return R(Object.keys(o).length?M.setPrint(t,o):M.getPrint(t));});
  reg('doc.toc','在 Word 插入或更新目錄（照標題 1～3）','remove true＝拿掉',async a=>{const t=(await ready('w',a.file)).ctl;if(a.remove){t.tocDel();return R(true);}return R(await t.toc());});
  reg('doc.merge','合併名單：文件裡的 {{欄位}} 換成名單每一列','csv（第一列欄位名稱）、as docx（接成一份）、noDownload；不給 csv＝列出文件用到的欄位',async a=>{const o=await ready('w',a.file),b=await blobOf(o);if(!a.csv)return R(await M.fields(b));const D=M.table(a.csv);if(!D.rows.length)throw new Error('名單是空的');const r=await M.fillAll(b,D.head,D.rows);window.__offBlob=r;if(!a.noDownload)download(r,o.name.replace(/\.\w+$/,'')+'-合併.docx');return R(D.rows.length);});
  reg('google.open','打開 Google 試算表','url',async a=>{const o=await gLoad(a.url);return R(o?o.id:null);});reg('google.save','存回 Google 試算表','file、asNew',async a=>R(await gSave(await ready('x',a.file),a.asNew)));reg('google.clientId','設定 Google 用戶端編號','id（空白＝拿掉）',a=>{G.setCid(a.id);return R(G.ready);});
  if(window.RABY_KEYS)RABY_KEYS.splice(-1,0,['Word、Excel 分頁','快捷鍵照原本的習慣：Ctrl+S 存檔、Ctrl+P 列印；Excel 的 F2、F4、Ctrl+D／R、Alt+= 都有']);
})();

/* v448 面板浮動、拉大小、存工作區（shared/dock.js） */
if(window.rabyDock)rabyDock.init({tool:'pdf',flex:1,col:2,panels:[['preview','#prevWrap','成品預覽',{h:620}],['opts','#opts','匯出設定',{h:520}]],split:['#prevWrap','#opts'],cls:[['body','noPanels'],['body','noPrev']],toast,reg});

/* ===== v485 送到其他工具：向量拿到 PDF（打開就是可以改的形狀），其他工具拿到勾選的那一頁（圖片） ===== */
if(!window.RABY_OFF)window.RABY_EXPORT=async href=>{if(!A.items.length){toast('還沒有頁面');return null;}const base=(A.files&&A.files[0]&&A.files[0].name||'文件').replace(/\.[^.]+$/,'');if(href==='ai.html'){const l=A.items.filter(it=>A.sel.has(it.id)),b=await buildPDF(l.length?l:A.items,{...A});return{blob:b,name:base+'.pdf'};}
  const it=A.items.find(q=>A.sel.has(q.id))||A.items[0],r=await renderItem(it,3,true),cv=r&&r.canvas||r,b=await new Promise(k=>cv.toBlob(k,'image/png'));return b?{blob:b,name:base+'-'+(A.items.indexOf(it)+1)+'.png'}:null;};
