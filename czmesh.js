/* CamadaZen visual mesh codec. Geometry only; original 3MF is not stored. */
'use strict';
const CZMesh=(()=>{
 const CODEC='czmesh-1',MAX=2*1024*1024,MAX_RAW=24*1024*1024,MAX_TRI=250000,MAX_VERT=750000,MAX_META=512*1024;
 const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
 const ok=(v,m='Modelo compacto inválido.')=>{if(!v)throw Error(m)};
 const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const exact=(x,k)=>obj(x)&&Object.keys(x).length===k.length&&k.every(a=>Object.hasOwn(x,a));
 const size=x=>enc.encode(JSON.stringify(x)).length;
 const base64=x=>{let s='';for(let i=0;i<x.length;i+=32768)s+=String.fromCharCode(...x.subarray(i,i+32768));return btoa(s)};
 const un64=s=>{ok(typeof s==='string'&&s.length<=MAX*4/3+4&&s.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(s));return Uint8Array.from(atob(s),c=>c.charCodeAt(0))};
 async function transform(raw,format,limit){const reader=new Blob([raw]).stream().pipeThrough(format==='gzip'?new CompressionStream('gzip'):new DecompressionStream('gzip')).getReader();let total=0,chunks=[];try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>limit){await reader.cancel();throw Error('Limite de dados 3D excedido.');}chunks.push(value);}}finally{reader.releaseLock()}const out=new Uint8Array(total);let n=0;for(const c of chunks){out.set(c,n);n+=c.length}return out}
 const signed=(n)=>n<0?-2*n-1:2*n;
 function add(arr,n){ok(Number.isSafeInteger(n)&&n>=0&&n<=4e10);while(n>=128){arr.push(n%128+128);n=Math.floor(n/128)}arr.push(n)}
 function shape(parts){
   ok(Array.isArray(parts)&&parts.length<=100);let nv=0,nf=0;
   for(const p of parts){ok(obj(p)&&Array.isArray(p.v)&&p.v.length>=9&&p.v.length%3===0&&Array.isArray(p.f)&&p.f.length>=3&&p.f.length%3===0&&Array.isArray(p.zones)&&p.zones.length>=1&&p.zones.length<=128&&Array.isArray(p.faceZones)&&p.faceZones.length===p.f.length/3);nv+=p.v.length/3;nf+=p.f.length/3;ok(nv<=MAX_VERT&&nf<=MAX_TRI,'Modelo acima do limite de 250 000 triângulos.');}
   return {nv,nf};
 }
 async function encode(model,scale=1000){
   ok(obj(model)&&model.version===1&&[100,1000].includes(scale));shape(model.parts);
   const {parts,...info}=model,meta={scale,info,parts:parts.map(({v,f,faceZones,...p})=>({...p,nv:v.length/3,nf:f.length/3}))};
   const m=enc.encode(JSON.stringify(meta));ok(m.length<=MAX_META,'Configuração demasiado grande.');
   const geometry=[];
   for(const p of parts){
     const prev=[0,0,0];for(let j=0;j<p.v.length;j++){const v=p.v[j];ok(typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e7);const q=Math.round(v*scale),k=j%3;add(geometry,signed(q-prev[k]));prev[k]=q;}
     let last=0;for(const f of p.f){ok(Number.isInteger(f)&&f>=0&&f<p.v.length/3);add(geometry,signed(f-last));last=f;}
     for(const z of p.faceZones){ok(Number.isInteger(z)&&z>=0&&z<p.zones.length);geometry.push(z)}
   }
   ok(4+m.length+geometry.length<=MAX_RAW);
   const raw=new Uint8Array(4+m.length+geometry.length);new DataView(raw.buffer).setUint32(0,m.length,true);raw.set(m,4);raw.set(geometry,4+m.length);
   const gz=await transform(raw,'gzip',MAX_RAW);
   return {codec:CODEC,data:base64(gz)};
 }
 async function decode(wire){
   ok(exact(wire,['codec','data'])&&wire.codec===CODEC&&size(wire)<=MAX,'Modelo compacto superior a 2 MiB ou inválido.');
   const raw=await transform(un64(wire.data),'gunzip',MAX_RAW);ok(raw.length>=4);const len=new DataView(raw.buffer).getUint32(0,true);
   ok(len>0&&len<=MAX_META&&4+len<=raw.length);const meta=JSON.parse(dec.decode(raw.subarray(4,4+len)));
   ok(exact(meta,['scale','info','parts'])&&[100,1000].includes(meta.scale)&&obj(meta.info)&&meta.info.version===1&&!Object.hasOwn(meta.info,'parts')&&Array.isArray(meta.parts)&&meta.parts.length<=100);
   let pos=4+len,nv=0,nf=0;
   function read(){let n=0,m=1;for(let j=0;j<6;j++){ok(pos<raw.length);const b=raw[pos++];n+=(b%128)*m;ok(n<=4e10);if(b<128){ok(j===0||b!==0);return n%2?-(n+1)/2:n/2}m*=128;}throw Error('Inteiro inválido.')}
   const parts=[];
   for(const p of meta.parts){
     ok(obj(p)&&Number.isSafeInteger(p.nv)&&p.nv>=3&&Number.isSafeInteger(p.nf)&&p.nf>=1&&Array.isArray(p.zones)&&p.zones.length>=1&&p.zones.length<=128&&!['v','f','faceZones'].some(k=>Object.hasOwn(p,k)));
     nv+=p.nv;nf+=p.nf;ok(nv<=MAX_VERT&&nf<=MAX_TRI);ok(pos+3*p.nv+4*p.nf<=raw.length);
     const v=[],f=[],faceZones=[],prev=[0,0,0];
     for(let j=0;j<3*p.nv;j++){const k=j%3,q=prev[k]+read();ok(Number.isSafeInteger(q)&&Math.abs(q)<=1e7*meta.scale);prev[k]=q;v.push(q/meta.scale)}
     let last=0;for(let j=0;j<3*p.nf;j++){last+=read();ok(Number.isSafeInteger(last)&&last>=0&&last<p.nv);f.push(last)}
     for(let j=0;j<p.nf;j++){ok(pos<raw.length&&raw[pos]<p.zones.length);faceZones.push(raw[pos++])}
     const {nv:n,nf:t,...rest}=p;parts.push({...rest,v,f,faceZones});
   }
   ok(pos===raw.length);
   return {...meta.info,parts};
 }
 function bounds(parts){const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(const p of parts)for(let j=0;j<p.v.length;j++){const k=j%3;lo[k]=Math.min(lo[k],p.v[j]);hi[k]=Math.max(hi[k],p.v[j])}return {lo,hi}}
 // Optional conservative voxel clustering only if precise compact encoding is too large.
 // Protect all open edges, material seams and axis extrema. Reject a collapsed zone/part
 // or reversed surviving face. Maximum displacement is <= sqrt(3)*cell.
 function clusterPart(p,cell){
   const count=p.v.length/3,protect=new Uint8Array(count),zones=new Int16Array(count).fill(-1),edges=new Map(),b=bounds([p]);
   for(let j=0;j<p.f.length;j+=3){const z=p.faceZones[j/3],a=p.f[j],c=p.f[j+1],d=p.f[j+2];for(const i of [a,c,d]){if(zones[i]>=0&&zones[i]!==z)protect[i]=1;zones[i]=z}
     for(const [x,y] of [[a,c],[c,d],[d,a]]){const key=Math.min(x,y)*count+Math.max(x,y);edges.set(key,(edges.get(key)||0)+1)}
   }
   for(const [k,n] of edges)if(n!==2){protect[Math.floor(k/count)]=1;protect[k%count]=1}
   for(let i=0;i<count;i++)for(let k=0;k<3;k++)if(p.v[i*3+k]===b.lo[k]||p.v[i*3+k]===b.hi[k])protect[i]=1;
   const map=new Map(),v=[],indices=new Uint32Array(count);
   for(let i=0;i<count;i++){const xyz=p.v.slice(i*3,i*3+3);const key=protect[i]?'p'+i:zones[i]+':'+xyz.map(n=>Math.floor(n/cell)).join(',');let j=map.get(key);if(j===undefined){j=v.length/3;map.set(key,j);v.push(...xyz)}indices[i]=j}
   const f=[],faceZones=[],seen=new Set(),used=new Set();
   const normal=(a,b,c,vals)=>{const u=[0,1,2].map(k=>vals[b*3+k]-vals[a*3+k]),w=[0,1,2].map(k=>vals[c*3+k]-vals[a*3+k]);return [u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]]};
   for(let j=0;j<p.f.length;j+=3){const src=p.f.slice(j,j+3),[a,b,c]=src.map(i=>indices[i]),z=p.faceZones[j/3];if(a===b||b===c||a===c)continue;const key=[a,b,c].sort((x,y)=>x-y).join(',');if(seen.has(key))continue;seen.add(key);const n=normal(...src,p.v),q=normal(a,b,c,v);if(n.reduce((s,x,k)=>s+x*q[k],0)<=0)return p;f.push(a,b,c);faceZones.push(z);used.add(z)}
   if(f.length<3||used.size!==new Set(p.faceZones).size)return p;
   return {...p,v,f,faceZones};
 }
 async function optimize(model){
   const original=shape(model.parts),before=size(model);
   let best=await encode(model,1000),cell=0,scale=1000;
   if(size(best)>MAX){scale=100;best=await encode(model,scale)}
   if(size(best)>MAX&&model.parts.length){const b=bounds(model.parts),span=Math.max(...b.hi.map((v,k)=>v-b.lo[k]));for(const c of [0.025,0.05,0.1,0.15,0.25]){if(c>span*0.003)break;const reduced={...model,parts:model.parts.map(p=>clusterPart(p,c))};const candidate=await encode(reduced,100);if(size(candidate)<size(best)){best=candidate;cell=c;}if(size(best)<=MAX)break;}}
   ok(size(best)<=MAX,'Mesmo otimizado, o modelo excede 2 MiB. Simplifica uma cópia do 3MF e volta a importar; o original é preservado.');
   const decoded=await decode(best),after=shape(decoded.parts);
   return {wire:best,model:decoded,bytes:size(best),before,triangles:after.nf,originalTriangles:original.nf,cell,scale};
 }
 return Object.freeze({CODEC,MAX,size,encode,decode,optimize,bounds});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=CZMesh;
