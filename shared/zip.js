'use strict';
/* 打包成 ZIP（v61，自己寫的，不壓縮，UTF-8 檔名）：rabyZip([{name,blob}]) → Promise<Blob>。
   一次下載很多檔時用，瀏覽器才不會一直跳「允許下載多個檔案」。同名的會自動加 -2、-3。 */
(function(){
  const T=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
  const crc=u=>{let c=0xFFFFFFFF;for(let i=0;i<u.length;i++)c=T[(c^u[i])&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0;};
  window.rabyZip=async function(files){const enc=new TextEncoder(),parts=[],cen=[];let off=0;const used=new Set(),D0=new Date(),dt=((D0.getFullYear()-1980)<<9)|((D0.getMonth()+1)<<5)|D0.getDate(),tm=(D0.getHours()<<11)|(D0.getMinutes()<<5)|(D0.getSeconds()>>1);
    for(const f of files){let nm=String(f.name||'file').replace(/[\\:*?"<>|]/g,'_'),k=2;while(used.has(nm))nm=f.name.replace(/(\.[^.]+)?$/,m=>`-${k++}${m}`);used.add(nm);const n=enc.encode(nm),d=new Uint8Array(await f.blob.arrayBuffer()),c=crc(d);
      const h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(10,tm,true);h.setUint16(12,dt,true);h.setUint32(14,c,true);h.setUint32(18,d.length,true);h.setUint32(22,d.length,true);h.setUint16(26,n.length,true);
      parts.push(h.buffer,n,d);const ce=new DataView(new ArrayBuffer(46));ce.setUint32(0,0x02014b50,true);ce.setUint16(4,20,true);ce.setUint16(6,20,true);ce.setUint16(8,0x0800,true);ce.setUint16(12,tm,true);ce.setUint16(14,dt,true);ce.setUint32(16,c,true);ce.setUint32(20,d.length,true);ce.setUint32(24,d.length,true);ce.setUint16(28,n.length,true);ce.setUint32(42,off,true);cen.push(ce.buffer,n);off+=30+n.length+d.length;}
    const cs=cen.reduce((a,b)=>a+b.byteLength,0),e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cs,true);e.setUint32(16,off,true);
    return new Blob([...parts,...cen,e.buffer],{type:'application/zip'});};
})();
