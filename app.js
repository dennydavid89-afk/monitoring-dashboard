(()=>{
'use strict';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf0=new Intl.NumberFormat('id-ID',{maximumFractionDigits:0}),nf1=new Intl.NumberFormat('id-ID',{minimumFractionDigits:1,maximumFractionDigits:1});
const f0=v=>nf0.format(Math.round(v)),f1=v=>nf1.format(v),pc=v=>f1(v)+'%';
const SAFETY=3;
const DCG=new Set(['ONLINE','PUSAT CIKUPA','RDC REG 1','RDC REG 2','RDC REG 3','RDC REG 4','RDC REG 5','RDC REG 6']);
let RAW=null,LK=[],RT=[],M=null,dl=null;
let toastT;const toast=m=>{let t=$('.toast');if(t)t.remove();t=document.createElement('div');t.className='toast';t.textContent=m;document.body.appendChild(t);clearTimeout(toastT);toastT=setTimeout(()=>t.remove(),3500)};

/* ---------- TRANSFORM (Step 1-3 + lookups) ---------- */
const STAT={0:['','gry',''],1:['Out of Stock','red','Urgent: stok kosong, kirim / buat PO segera'],2:['Urgent Restock','red','Urgent: restock sekarang'],3:['Warning','yel','Jadwalkan restock minggu ini'],4:['Cukup','grn','Pantau'],5:['Optimal','grn','Pertahankan'],6:['Cukup tinggi','grn','Pantau, tahan PO'],7:['Slow Moving','blu','Tarik / retur ke DC'],8:['Overstock','blu','Tahan PO, redistribusi ke store kekurangan']};
const GROUP={aman:[4,5,6],menipis:[2,3],oos:[1],over:[7,8]};
function statusOf(stock,f30,s30,lt){
  if(stock<=0&&f30<=0&&s30<=0)return 0;
  if(stock<=0)return (f30>0||s30>0)?1:0;
  if(f30<=0)return 7;
  const doi=stock/f30*30,rop=f30/30*((lt||0)+SAFETY);
  if(doi<15||stock<=rop)return 2;
  if(doi<=20)return 3; if(doi<30)return 4; if(doi<=45)return 5; if(doi<=60)return 6;
  return s30<=Math.max(1,.5*f30)?7:8;
}
const normRegion=r=>/^(PUSAT|KAPUK)/i.test(r)?'PUSAT CIKUPA':r;
function build(raw,lk,rt){
  const n=raw.c.m.length,c=raw.c;
  const lkV=new Map(),lkVN=new Map(),lkP=new Map();
  for(const r of lk){const v=String(r[0]??'').trim(),p=String(r[2]??'').trim(),cd=String(r[4]??'').trim();if(!cd)continue;const vn=String(r[1]??'').trim();if(v&&!lkV.has(v))lkV.set(v,cd);if(v&&!lkVN.has(v+'\t'+vn))lkVN.set(v+'\t'+vn,cd);if(p&&!lkP.has(p))lkP.set(p,cd)}
  const rtM=new Map();for(const r of rt){const k=String(r[0]??'').trim(),g=String(r[2]??'').trim();if(k&&g&&!rtM.has(k))rtM.set(k,g)}
  const plants=[],pMap=new Map(),vens=[],vMap=new Map(),regs=[],rMap=new Map(),cds=[],cMap=new Map();
  const idxOf=(m,arr,k,v)=>{let i=m.get(k);if(i===undefined){i=arr.length;arr.push(v);m.set(k,i)}return i};
  const rawP=raw.plant.map(s=>{const[a,b]=s.split('\t');return[a,b]}),rawV=raw.vendor.map(s=>{const[a,b]=s.split('\t');return[a,b]});
  const dcr=new Uint8Array(n),P=new Int32Array(n),V=new Int32Array(n),G=new Int32Array(n),C=new Uint8Array(n),node=new Uint8Array(n);
  const atp=new Float32Array(n),os=new Float32Array(n),f30=new Float32Array(n),s30=new Float32Array(n),s90=new Float32Array(n),tdr=new Float32Array(n),lt=new Float32Array(n),st=new Uint8Array(n);
  const cdFb=s=>/DATA CITRA/i.test(s)?'DCM':/NASA/i.test(s)?'NASA':/ERAFONE|TELETAMA/i.test(s)?'EAR':'N/A';
  let nBC=0,nRdc=0,nDc=0,unmR=0,unmC=0;
  for(let i=0;i<n;i++){
    const [pc_,pn]=rawP[c.p[i]];let [vc,vn]=rawV[c.v[i]];
    const rgU=String(raw.rg[c.g[i]]).trim().toUpperCase();
    const isRdc=rgU.includes('RDC'),isDc=DCG.has(rgU);
    let ff=c.f30[i];if(isRdc){ff=0;nRdc++}
    if(isDc){vc=pc_;vn=pn;nDc++}
    node[i]=(isRdc||rgU.startsWith('PUSAT'))?1:0;dcr[i]=isDc?1:0;
    let a=c.atp[i],o=c.os[i];
    if(vc.toUpperCase().includes('BC')&&c.alt[i]===8){a=0;o=0;ff=0;nBC++}
    let cd=lkVN.get(vc+'\t'+String(vn).trim())??lkV.get(vc)??lkP.get(pc_);if(!cd){cd=cdFb(raw.cd[c.d[i]]);unmC++}
    let rg=rtM.get(vc)??rtM.get(pc_);if(!rg){rg=String(raw.rg[c.g[i]]).trim();unmR++}
    P[i]=idxOf(pMap,plants,pc_,{c:pc_,n:pn});V[i]=idxOf(vMap,vens,vc,{c:vc,n:vn});
    G[i]=idxOf(rMap,regs,normRegion(rg),normRegion(rg));C[i]=idxOf(cMap,cds,cd,cd);
    atp[i]=a;os[i]=o;f30[i]=ff;s30[i]=c.s30[i];s90[i]=c.s90[i];tdr[i]=c.tdr[i];lt[i]=c.lt[i];
    st[i]=node[i]?0:statusOf(Math.max(a,0)+o,ff,c.s30[i],c.lt[i]);
  }
  const pTdr=new Uint8Array(plants.length);const tdrSum=new Float64Array(plants.length);
  for(let i=0;i<n;i++)if(!node[i])tdrSum[P[i]]+=tdr[i];
  for(let p=0;p<plants.length;p++)pTdr[p]=tdrSum[p]>0?1:0;
  const regOrder=r=>{const m=/^REGION (\d)/i.exec(r);return m?+m[1]:r==='ONLINE'?7:r==='PUSAT CIKUPA'?8:9};
  const regIdx=regs.map((_,i)=>i).sort((a,b)=>regOrder(regs[a])-regOrder(regs[b])||regs[a].localeCompare(regs[b]));
  const t2s=raw.tipe2.map(s=>s.toLowerCase()),pS=plants.map(p=>(p.c+' '+p.n).toLowerCase());
  return {n,dcr,T:Int32Array.from(c.t),Mi:Int32Array.from(c.m),P,V,G,C,node,atp,os,f30,s30,s90,tdr,lt,st,pTdr,plants,vens,regs,regIdx,cds,t2:raw.tipe2,t2s,pS,mat:raw.mat,matName:raw.matName,matSeg:raw.matSeg||[],
    stats:{nBC,nRdc,nDc,unmR,unmC}};
}

/* ---------- FILTER ---------- */
const F={q:'',t:-1,s:'all',c:-1,r:-1,d:'all',inc:true};
const IDX=(skipS)=>{
  const out=[],toks=F.q.toLowerCase().split(/\s+/).filter(Boolean),sg=(F.s==='all'||skipS)?null:new Set(GROUP[F.s]);
  for(let i=0;i<M.n;i++){
    if(F.t>=0&&M.T[i]!==F.t)continue;
    if(F.c>=0&&M.C[i]!==F.c)continue;
    if(F.r>=0&&M.G[i]!==F.r)continue;
    if(F.d!=='all'&&!M.node[i]){const t=M.pTdr[M.P[i]];if((F.d==='tdr')!==!!t)continue}
    if(F.d!=='all'&&M.node[i])continue;
    if(sg&&!sg.has(M.st[i]))continue;
    if(toks.length){const h=M.t2s[M.T[i]]+' '+M.pS[M.P[i]];let ok=true;for(const k of toks)if(!h.includes(k)){ok=false;break}if(!ok)continue}
    out.push(i);
  }
  return Int32Array.from(out);
};
const stock=i=>Math.max(M.atp[i],0)+M.os[i];
let idx=null;

/* ---------- modal drill-down ---------- */
const ctxs=[];
function num(v,ctx,fmt=f0){ctxs.push(ctx);return `<button class="num" data-c="${ctxs.length-1}">${fmt(v)}</button>`}
let cur=null,curDim='plant';
const DIMS=[['plant','Plant'],['plantName','Plant Name'],['region','Region'],['rdc','RDC / DC pemasok']];
function ctxRows(ctx){
  const o=[];
  for(let k=0;k<idx.length;k++){const i=idx[k];
    if(ctx.node===false&&M.node[i])continue;
    if(ctx.reg!==undefined&&M.G[i]!==ctx.reg)continue;
    if(ctx.cd!==undefined&&M.C[i]!==ctx.cd)continue;
    if(ctx.p!==undefined&&M.P[i]!==ctx.p)continue;
    if(ctx.v!==undefined&&M.V[i]!==ctx.v)continue;
    if(ctx.t!==undefined&&M.T[i]!==ctx.t)continue;
    if(ctx.stIn&&!ctx.stIn.includes(M.st[i]))continue;
    if(ctx.pred&&!ctx.pred(i))continue;
    o.push(i)}
  return o;
}
function openModal(ctx){cur=ctx;curDim=ctx.dim||'plant';$('#mTitle').textContent=ctx.title;$('#mQ').value='';$('#modal').hidden=false;renderModal()}
function renderModal(){
  const rows=ctxRows(cur),g=new Map(),q=$('#mQ').value.toLowerCase().trim();
  const key=i=>curDim==='plant'?[M.plants[M.P[i]].c,'']:curDim==='plantName'?[M.plants[M.P[i]].n,M.plants[M.P[i]].c]:curDim==='region'?[M.regs[M.G[i]],'']:[M.vens[M.V[i]].n,M.vens[M.V[i]].c];
  for(const i of rows){const[k,s]=key(i);let o=g.get(k+'|'+s);if(!o){o={k,s,a:0,o:0,f:0,s30:0,n:0};g.set(k+'|'+s,o)}o.a+=M.atp[i];o.o+=M.os[i];o.f+=M.f30[i];o.s30+=M.s30[i];o.n++}
  let L=[...g.values()];if(q)L=L.filter(x=>(x.k+' '+x.s).toLowerCase().includes(q));
  const mk=cur.metric||'f';L.sort((a,b)=>(b[mk==='a'?'a':mk==='o'?'o':'f']-a[mk==='a'?'a':mk==='o'?'o':'f']));
  const tot=L.reduce((t,x)=>({a:t.a+x.a,o:t.o+x.o,f:t.f+x.f,n:t.n+x.n}),{a:0,o:0,f:0,n:0});
  $('#mSub').textContent=`${f0(rows.length)} baris data · ${f0(L.length)} kelompok · filter dashboard ikut berlaku`;
  $('#mDims').innerHTML='<span class="sub">Kelompokkan:</span>'+DIMS.map(d=>`<button class="btn" data-d="${d[0]}" aria-pressed="${d[0]===curDim}">${d[1]}</button>`).join('');
  const dos=(a,o,f)=>f>0?f0((Math.max(a,0)+o)/f*30):'–';
  $('#mTab').innerHTML=`<table><thead><tr><th class="l">${DIMS.find(d=>d[0]===curDim)[1]}</th><th>ATP</th><th>OS STO IN</th><th>Fcst 30H</th><th>DOS (hari)</th><th>Baris</th></tr></thead><tbody>`+
    L.slice(0,300).map(x=>`<tr><td class="l">${esc(x.k)}${x.s?`<small>${esc(x.s)}</small>`:''}</td><td>${f0(x.a)}</td><td>${f0(x.o)}</td><td>${f0(x.f)}</td><td>${dos(x.a,x.o,x.f)}</td><td>${f0(x.n)}</td></tr>`).join('')+
    `<tr class="tot"><td class="l">Total${L.length>300?' (300 teratas ditampilkan)':''}</td><td>${f0(tot.a)}</td><td>${f0(tot.o)}</td><td>${f0(tot.f)}</td><td>${dos(tot.a,tot.o,tot.f)}</td><td>${f0(tot.n)}</td></tr></tbody></table>`;
}
document.addEventListener('click',e=>{
  const b=e.target.closest('.num');if(b){openModal(ctxs[+b.dataset.c]);return}
  const d=e.target.closest('#mDims [data-d]');if(d){curDim=d.dataset.d;renderModal()}
});
$('#mQ').addEventListener('input',()=>renderModal());
const closeAll=()=>{['#modal','#upm','#lkm'].forEach(s=>$(s).hidden=true)};
['#mClose','#uClose','#lClose'].forEach(s=>$(s).addEventListener('click',closeAll));
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeAll()});
['#modal','#upm','#lkm'].forEach(s=>$(s).addEventListener('click',e=>{if(e.target.id===s.slice(1))closeAll()}));

/* ---------- RENDER ---------- */
function sums(ids,filt){let a=0,o=0,f=0,s=0;for(const i of ids){if(filt&&!filt(i))continue;a+=Math.max(M.atp[i],0);o+=M.os[i];f+=M.f30[i];s+=M.s30[i]}return{a,o,f,s}}
const dosOf=x=>x.f>0?(x.a+x.o)/x.f*30:null;
const ptList=()=>M.cds.map((_,i)=>i).sort((a,b)=>M.cds[a].localeCompare(M.cds[b]));
function groupBy(ids,keyF,filt){const g=new Map();for(const i of ids){if(filt&&!filt(i))continue;const k=keyF(i);let o=g.get(k);if(!o){o={a:0,o:0,f:0,s:0,n:0,m:0};g.set(k,o)}o.a+=Math.max(M.atp[i],0);o.o+=M.os[i];o.f+=M.f30[i];o.s+=M.s30[i];o.m+=Math.min(stock(i),M.f30[i]);o.n++}return g}
function render(){
  idx=IDX();ctxs.length=0;
  const dcF=F.inc?null:i=>!M.node[i];
  const S=sums(idx,dcF);let SM=0;for(const i of idx){if(dcF&&!dcF(i))continue;SM+=Math.min(stock(i),M.f30[i])}
  // KPIs
  const crit=new Set(),critRows=[];let noStockStores=new Set(),sug=0,stores=new Set();
  for(const i of idx){if(M.node[i])continue;stores.add(M.P[i]);const s=M.st[i];if(s===1||s===2){crit.add(M.T[i]);critRows.push(i)}
    if(M.f30[i]>0)sug+=Math.ceil(Math.max(0,M.f30[i]-stock(i)))}
  const stAtp=new Map();for(const i of idx){if(M.node[i])continue;stAtp.set(M.P[i],(stAtp.get(M.P[i])||0)+Math.max(M.atp[i],0))}
  for(const[p,v]of stAtp)if(v<=0)noStockStores.add(p);
  const base={dim:'plant'};
  $('#kpis').innerHTML=[
   ['Total ATP',num(S.a,{...base,title:'ATP per Plant',metric:'a',node:F.inc?undefined:false})],
   ['Total OS STO IN',num(S.o,{...base,title:'OS STO IN per Plant',metric:'o',node:F.inc?undefined:false})],
   ['Total Fcst 30 hari',num(S.f,{...base,title:'Fcst 30 hari per Plant',metric:'f',node:F.inc?undefined:false})],
   ['DOS jaringan (hari)',S.f>0?num(dosOf(S),{...base,title:'DOS per Plant',node:F.inc?undefined:false},f0):'–'],
   ['Tipe 2 di bawah ROP / OOS',f0(crit.size),null,`${f0(critRows.length)} kombinasi SKU–store`,true],
   ['Suggest order 30 hari',f0(sug)+' unit',null,`${f0(stores.size)} store · ${f0(noStockStores.size)} tanpa stok`]
  ].map(k=>`<div class="kpi${k[4]?' crit':''}"><div class="l">${k[0]}</div><div class="v">${k[1]}</div><div class="d">${k[3]||'&nbsp;'}</div></div>`).join('');
  // DOS region x PT
  const pts=ptList(),regIdx=M.regIdx;
  const cell=(a,o,f,ctx)=>f>0?num((a+o)/f*30,ctx,f0):'<span class="sub">–</span>';
  let h=`<table><thead><tr><th class="l">Region group baru</th>${pts.map(p=>`<th>${esc(M.cds[p])}</th>`).join('')}<th>Total</th></tr></thead><tbody>`;
  const gRC=groupBy(idx,i=>M.G[i]*100+M.C[i],dcF),gR=groupBy(idx,i=>M.G[i],dcF);
  for(const r of regIdx){if(!gR.has(r))continue;
    h+=`<tr><td class="l"><b>${esc(M.regs[r])}</b></td>`+pts.map(p=>{const x=gRC.get(r*100+p);return `<td>${x?cell(x.a,x.o,x.f,{title:`DOS ${M.regs[r]} · ${M.cds[p]}`,reg:r,cd:p,node:F.inc?undefined:false}):'<span class="sub">–</span>'}</td>`}).join('')+
    `<td><b>${cell(gR.get(r).a,gR.get(r).o,gR.get(r).f,{title:`DOS ${M.regs[r]}`,reg:r,node:F.inc?undefined:false})}</b></td></tr>`}
  const gC=groupBy(idx,i=>M.C[i],dcF);
  h+=`<tr class="tot"><td class="l">Total</td>`+pts.map(p=>{const x=gC.get(p);return `<td>${x?cell(x.a,x.o,x.f,{title:`DOS ${M.cds[p]}`,cd:p,node:F.inc?undefined:false}):'–'}</td>`}).join('')+`<td>${cell(S.a,S.o,S.f,{title:'DOS total',node:F.inc?undefined:false})}</td></tr></tbody></table>`;
  $('#tDos').innerHTML=h;
  // Pemenuhan
  const sugR=new Map(),t2R=new Map();
  for(const i of idx){if(M.node[i])continue;const r=M.G[i];if(M.f30[i]>0)sugR.set(r,(sugR.get(r)||0)+Math.ceil(Math.max(0,M.f30[i]-stock(i))));
    if(M.st[i]===1||M.st[i]===2){let s=t2R.get(r);if(!s){s=new Set();t2R.set(r,s)}s.add(M.T[i])}}
  h=`<table><thead><tr><th class="l">Region</th><th>ATP</th><th>OS STO IN</th><th>Fcst 30H</th><th>Pemenuhan (maks 100%)</th><th>Suggest qty</th><th>Tipe 2 ≤ ROP</th></tr></thead><tbody>`;
  let tp={a:0,o:0,f:0,s:0};
  for(const r of regIdx){const x=gR.get(r);if(!x)continue;tp.s+=sugR.get(r)||0;
    h+=`<tr><td class="l"><b>${esc(M.regs[r])}</b></td><td>${num(x.a,{title:'ATP '+M.regs[r],reg:r,metric:'a',node:F.inc?undefined:false})}</td><td>${num(x.o,{title:'OS STO IN '+M.regs[r],reg:r,metric:'o',node:F.inc?undefined:false})}</td><td>${num(x.f,{title:'Fcst '+M.regs[r],reg:r,metric:'f',node:F.inc?undefined:false})}</td><td>${x.f>0?pc(Math.min(100,x.m/x.f*100)):'–'}</td><td>${f0(sugR.get(r)||0)}</td><td>${f0((t2R.get(r)||new Set()).size)}</td></tr>`}
  h+=`<tr class="tot"><td class="l">Total</td><td>${f0(S.a)}</td><td>${f0(S.o)}</td><td>${f0(S.f)}</td><td>${S.f>0?pc(Math.min(100,SM/S.f*100)):'–'}</td><td>${f0(sug)}</td><td>${f0(crit.size)}</td></tr></tbody></table>`;
  $('#tFul').innerHTML=h;
  renderSeg();renderCharts();renderAct();renderSD();if($('#drw').classList.contains('open'))renderRet();
}
/* store-level segmentation */
function renderSeg(){
  const m=new Map();
  for(const i of idx){if(M.node[i])continue;const k=M.G[i]*100000+M.P[i];let o=m.get(k);if(!o){o={r:M.G[i],p:M.P[i],a:0,at:0,o:0,f:0,s:0,sm:0};m.set(k,o)}o.sm+=Math.min(Math.max(M.s30[i],0),M.f30[i]);o.a+=Math.max(M.atp[i],0);if(M.tdr[i]>0)o.at+=Math.max(M.atp[i],0);o.o+=M.os[i];o.f+=M.f30[i];o.s+=M.s30[i]}
  const R=new Map();const z=()=>({n:0,stk:0,f:0,s:0,m:0});
  const get=r=>{let o=R.get(r);if(!o){o={tdr:z(),non:z(),tS:z(),tN:z(),all:z(),tOs:0};R.set(r,o)}return o};
  const add=(b,x,has)=>{b.n++;b.f+=x.f;b.s+=x.s;b.m+=x.sm;if(has)b.stk++};
  const tdrNoStock=new Map();
  for(const x of m.values()){const t=M.pTdr[x.p],o=get(x.r),has=(t?x.at:x.a)>0;
    add(o.all,x,has);add(t?o.tdr:o.non,x,has);
    if(t){add(has?o.tS:o.tN,x,has);if(!has){if(!tdrNoStock.has(x.r))tdrNoStock.set(x.r,{n:0,os:0});const q=tdrNoStock.get(x.r);q.n++;if(x.o>0)q.os++}}}
  const kpi=b=>b.f>0?pc(Math.min(100,b.m/b.f*100)):'–';
  const order=M.regIdx.filter(r=>R.has(r));
  const pcs=(a,b)=>b>0?pc(a/b*100):'–';
  const stCtx=(r,pred,t)=>({title:t,reg:r,node:false,dim:'plant',pred});
  let h=`<table><thead><tr><th class="l">Region</th><th>Total store</th><th>Store TDR</th><th>Store Non TDR</th><th>KPI TDR</th></tr></thead><tbody>`;
  const T={all:z(),tdr:z(),non:z()};
  for(const r of order){if(M.regs[r]==='ONLINE')continue;const o=R.get(r);for(const k of['all','tdr','non'])for(const q of['n','stk','f','s','m'])T[k][q]+=o[k][q];
    h+=`<tr><td class="l"><b>${esc(M.regs[r])}</b></td><td>${f0(o.all.n)}</td><td>${f0(o.tdr.n)}</td><td>${f0(o.non.n)}</td><td>${kpi(o.tdr)}</td></tr>`}
  const ktT=T.tdr.f>0?Math.min(100,T.tdr.m/T.tdr.f*100):null,knT=T.non.f>0?Math.min(100,T.non.m/T.non.f*100):null;
  h+=`<tr class="tot"><td class="l">Total</td><td>${f0(T.all.n)}</td><td>${f0(T.tdr.n)}</td><td>${f0(T.non.n)}</td><td>${kpi(T.tdr)}</td></tr></tbody></table>`;
  h=`<table><thead><tr><th class="l">Region</th><th>Total store TDR</th><th>Total store Non TDR</th><th>TDR ada stok (toko)</th><th>% dari total TDR region</th><th>TDR tanpa stok (toko)</th><th>% dari total Non TDR region</th></tr></thead><tbody>`;
  const TT={tS:z(),tN:z(),tdr:z(),non:z()};let worst=null;
  for(const r of order){const o=R.get(r);for(const k of['tS','tN','tdr','non'])for(const q of['n','f','s','m'])TT[k][q]+=o[k][q];
    const pn=o.tdr.n?o.tN.n/o.tdr.n*100:0;if(o.tdr.n>=3&&(!worst||pn>worst.pn))worst={r,pn,n:o.tN.n,tot:o.tdr.n};
    const pnn=o.non.n?o.tN.n/o.non.n*100:0;
    h+=`<tr><td class="l"><b>${esc(M.regs[r])}</b></td><td>${f0(o.tdr.n)}</td><td>${f0(o.non.n)}</td><td>${f0(o.tS.n)}</td><td>${pcs(o.tS.n,o.tdr.n)}</td><td><b>${f0(o.tN.n)}</b></td><td>${pcs(o.tN.n,o.non.n)}<div class="bar"><i style="width:${Math.min(100,pnn)}%"></i></div></td></tr>`}
  h+=`<tr class="tot"><td class="l">Total</td><td>${f0(TT.tdr.n)}</td><td>${f0(TT.non.n)}</td><td>${f0(TT.tS.n)}</td><td>${pcs(TT.tS.n,TT.tdr.n)}</td><td>${f0(TT.tN.n)}</td><td>${pcs(TT.tN.n,TT.non.n)}</td></tr></tbody></table>`;
  $('#tTdr').innerHTML=h;
  // insights
  const ins=[],kS=TT.tS.f>0?Math.min(100,TT.tS.m/TT.tS.f*100):null,kN=TT.tN.f>0?Math.min(100,TT.tN.m/TT.tN.f*100):null;
  if(!TT.tdr.n){ins.push('Tidak ada store TDR pada filter saat ini.')}else{
    ins.push(`Dari ${f0(TT.tdr.n)} store TDR, ${f0(TT.tN.n)} (${pcs(TT.tN.n,TT.tdr.n)}) tidak memiliki ATP pada item TDR-nya.`);
    if(worst)ins.push(`Gap stok paling kritis ada di <b>${esc(M.regs[worst.r])}</b>: ${f0(worst.n)} dari ${f0(worst.tot)} store TDR (${f1(worst.pn)}%) kosong.`);
    if(kS!=null&&kN!=null)ins.push(`KPI toko TDR ber-stok ${pc(kS)} vs tanpa stok ${pc(kN)} (selisih ${f1(kS-kN)} poin): ketersediaan stok ${kS>kN?'berdampak langsung pada pencapaian KPI':'belum terlihat menaikkan KPI pada filter ini'}.`);
    else if(kS!=null)ins.push(`KPI toko TDR ber-stok ${pc(kS)}; toko TDR tanpa stok tidak punya forecast sebagai pembanding.`);
    if(ktT!=null&&knT!=null)ins.push(`Secara agregat KPI TDR ${pc(ktT)} vs Non TDR ${pc(knT)}.`)}
  $('#ins').innerHTML=ins.map(x=>`<li>${x}</li>`).join('');
  // recs
  const wr=worst?M.regs[worst.r]:'region dengan gap terbesar';
  let osN=0;for(const v of tdrNoStock.values())osN+=v.os;
  let slowN=0;for(const i of idx)if(!M.node[i]&&(M.st[i]===7||M.st[i]===8))slowN++;
  $('#rec').innerHTML=[
   `<b>Prioritaskan alokasi STO ke store TDR kosong</b>, mulai ${esc(wr)} (${f0(worst?worst.n:TT.tN.n)} store). Gunakan kolom Suggest Qty pada tabel aksi dan jalankan PO / STO terlebih dahulu untuk Tipe 2 yang punya TDR Qty.`,
   `<b>Percepat OS STO IN yang tertahan</b>: ${f0(osN)} store TDR kosong sudah punya stok dalam perjalanan. Minta DC pemasok mengonfirmasi jadwal tiba dan prioritaskan pengiriman ke store ini.`,
   `<b>Redistribusi dari stok slow moving / overstock</b>: ada ${f0(slowN)} kombinasi SKU–store berstatus biru. Tarik ke DC atau transfer antar-store satu region ke store TDR kosong, lalu tetapkan minimum display sebesar TDR Qty agar tidak kosong lagi.`
  ].map(x=>`<li>${x}</li>`).join('');
}
/* charts */
let ch1=null,ch2=null,cmode='reg';
const css=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
function renderCharts(){
  if(typeof Chart==='undefined'){return}
  const c1=css('--c1'),c2=css('--c2'),c3=css('--c3'),ink=css('--muted'),line=css('--line');
  let labels=[],sales=[],fc=[],stk=[];
  if(cmode==='reg'){const g=groupBy(idx,i=>M.G[i],i=>!M.node[i]);for(const r of M.regIdx){const x=g.get(r);if(!x)continue;labels.push(M.regs[r]);sales.push(x.s);fc.push(x.f);stk.push(x.a+x.o)}}
  else if(cmode==='t2'){const g=groupBy(idx,i=>M.T[i],i=>!M.node[i]);const L=[...g.entries()].sort((a,b)=>b[1].s-a[1].s).slice(0,10);for(const[t,x]of L){labels.push(M.t2[t]);sales.push(x.s);fc.push(x.f);stk.push(x.a+x.o)}}
  else{let s30=0,s90=0,wk=0,sa=0;for(const i of idx){if(M.node[i])continue;s30+=M.s30[i];s90+=M.s90[i];sa+=Math.max(M.atp[i],0)+M.os[i]}
    labels=['Rata² 30 hari (hari 31–90)','30 hari terakhir','Fcst 30 hari ke depan'];const f=sums(idx,i=>!M.node[i]).f;sales=[(s90-s30)/2,s30,f];stk=[sa,sa,sa];fc=[]}
  const ds=[{type:'bar',label:cmode==='per'?'Penjualan / forecast':'Penjualan 30 hari',data:sales,backgroundColor:c1,order:2}];
  if(fc.length)ds.push({type:'bar',label:'Fcst 30 hari',data:fc,backgroundColor:c2,order:2});
  ds.push({type:'line',label:'Sisa stok (ATP + OS)',data:stk,borderColor:c3,backgroundColor:c3,pointRadius:4,borderWidth:2.5,tension:.25,order:1});
  if(ch1)ch1.destroy();
  ch1=new Chart($('#cx1'),{data:{labels,datasets:ds},options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},
    plugins:{legend:{labels:{color:ink,boxWidth:12}},tooltip:{callbacks:{label:c=>`${c.dataset.label}: ${f0(c.parsed.y)}`}}},
    scales:{x:{ticks:{color:ink,maxRotation:40,autoSkip:false,callback(v){const s=this.getLabelForValue(v);return s.length>16?s.slice(0,15)+'…':s}},grid:{display:false}},y:{beginAtZero:true,ticks:{color:ink,callback:v=>f0(v)},grid:{color:line}}}}});
  // donut
  const g=groupBy(idx,i=>M.T[i],i=>!M.node[i]);let L=[...g.entries()].map(([t,x])=>[M.t2[t],x.a+x.o]).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]);
  const top=L.slice(0,8),rest=L.slice(8).reduce((s,x)=>s+x[1],0);if(rest>0)top.push(['Lainnya',rest]);
  const pal=['#1B365D','#2F6FED','#5B8DEF','#2A9D8F','#C77D12','#8E5BD6','#C44569','#5C7089','#A9B6C8'];
  const tot=top.reduce((s,x)=>s+x[1],0);
  if(ch2)ch2.destroy();
  ch2=new Chart($('#cx2'),{type:'doughnut',data:{labels:top.map(x=>x[0]),datasets:[{data:top.map(x=>x[1]),backgroundColor:pal,borderColor:css('--surface'),borderWidth:2}]},
    options:{responsive:true,maintainAspectRatio:false,cutout:'58%',plugins:{legend:{position:'right',labels:{color:ink,boxWidth:12,generateLabels:c=>c.data.labels.map((l,i)=>({text:`${l.length>24?l.slice(0,23)+'…':l} · ${f1(c.data.datasets[0].data[i]/tot*100)}%`,fillStyle:pal[i],strokeStyle:pal[i],fontColor:ink,index:i}))}},tooltip:{callbacks:{label:c=>`${c.label}: ${f0(c.parsed)} unit`}}}}});
}
/* generic table with sort + pagination */
function mkTable(o){
  // o:{el,pager,cols:[{k,t,l?,fmt(row),val(row)}],rows,page,size,sort}
  const st=o.state||(o.state={page:0,sort:o.defSort||null,dir:1});
  return {o,set(rows){o.rows=rows;st.page=0;this.draw()},draw(){
    let rows=o.rows.slice();
    if(st.sort){const c=o.cols.find(c=>c.k===st.sort);rows.sort((a,b)=>{const x=c.val(a),y=c.val(b);return (x<y?-1:x>y?1:0)*st.dir})}
    const size=o.size||20,pages=Math.max(1,Math.ceil(rows.length/size));if(st.page>=pages)st.page=pages-1;
    const sl=rows.slice(st.page*size,st.page*size+size);
    $(o.el).innerHTML=`<table><thead><tr>${o.cols.map(c=>`<th class="s${c.l?' l':''}" tabindex="0" data-k="${c.k}" aria-sort="${st.sort===c.k?(st.dir>0?'ascending':'descending'):'none'}">${c.t}</th>`).join('')}</tr></thead><tbody>${sl.map(r=>`<tr>${o.cols.map(c=>`<td class="${c.l?'l ':''}${c.w?'wrapc':''}">${c.fmt(r)}</td>`).join('')}</tr>`).join('')||`<tr><td class="l" colspan="${o.cols.length}">Tidak ada data pada filter ini.</td></tr>`}</tbody></table>`;
    $(o.pager).innerHTML=`<span>${f0(rows.length)} baris · hal ${st.page+1}/${pages}</span><button class="btn" data-p="-1" ${st.page<=0?'disabled':''}>Sebelumnya</button><button class="btn" data-p="1" ${st.page>=pages-1?'disabled':''}>Berikutnya</button>`;
  },st};
}
function wire(t,o){
  const sort=k=>{const s=t.st;if(s.sort===k)s.dir*=-1;else{s.sort=k;s.dir=1}t.draw()};
  $(o.el).addEventListener('click',e=>{const h=e.target.closest('th.s');if(h)sort(h.dataset.k)});
  $(o.el).addEventListener('keydown',e=>{if(e.key==='Enter'){const h=e.target.closest('th.s');if(h)sort(h.dataset.k)}});
  $(o.pager).addEventListener('click',e=>{const b=e.target.closest('[data-p]');if(b){t.st.page+=+b.dataset.p;t.draw()}});
}
const doiOf=i=>M.f30[i]>0?stock(i)/M.f30[i]*30:null;
const sugOf=i=>M.f30[i]>0?Math.ceil(Math.max(0,M.f30[i]-stock(i))):0;
const matName=i=>M.matName[M.Mi[i]];
let tAct,tSD,aRows=[];
const actCols=[
 {k:'p',t:'Tipe 2 / Produk',l:1,w:1,val:i=>M.t2[M.T[i]],fmt:i=>`<b>${esc(M.t2[M.T[i]])}</b><small>${esc(matName(i))} · ${esc(M.mat[M.Mi[i]])}</small>`},
 {k:'s',t:'Store',l:1,w:1,val:i=>M.plants[M.P[i]].n,fmt:i=>`${esc(M.plants[M.P[i]].n)}<small>${esc(M.plants[M.P[i]].c)} · ${esc(M.regs[M.G[i]])} · DC: ${esc(M.vens[M.V[i]].n)}</small>`},
 {k:'a',t:'ATP (on-hand)',val:i=>M.atp[i],fmt:i=>num(M.atp[i],{title:'ATP · '+M.plants[M.P[i]].n,p:M.P[i],t:M.T[i],dim:'plantName',metric:'a'})},
 {k:'o',t:'Total OS STO IN',val:i=>M.os[i],fmt:i=>f0(M.os[i])},
 {k:'f',t:'Fcst 30 hari',val:i=>M.f30[i],fmt:i=>f1(M.f30[i])},
 {k:'d',t:'DOI (hari)',val:i=>doiOf(i)??1e9,fmt:i=>{const d=doiOf(i);return d==null?'–':f0(d)}},
 {k:'t',t:'Status & aksi',l:1,w:1,val:i=>({1:0,2:1,3:2,4:3,5:4,6:5,7:6,8:7})[M.st[i]],fmt:i=>{const s=STAT[M.st[i]];return `<span class="badge b-${s[1]}">${s[0]}</span><small>${s[2]}</small>`}},
 {k:'g',t:'Suggest order (30 hari)',val:sugOf,fmt:i=>`<b>${f0(sugOf(i))}</b>`}
];
function renderAct(){
  const q=$('#aQ').value.toLowerCase().trim();
  aRows=[];for(const i of idx){if(M.node[i]||!M.st[i])continue;aRows.push(i)}
  let rows=aRows;if(q)rows=rows.filter(i=>(M.t2s[M.T[i]]+' '+matName(i).toLowerCase()+' '+M.pS[M.P[i]]+' '+M.regs[M.G[i]].toLowerCase()).includes(q));
  const crit=aRows.filter(i=>M.st[i]<=2).length;
  $('#aSub').textContent=`${f0(aRows.length)} kombinasi SKU–store aktif · ${f0(crit)} merah · DOI = (ATP + OS STO IN) / Fcst 30 hari × 30 · ROP = Fcst/hari × (lead time + ${SAFETY} hari)`;
  if(!tAct.st.sort){tAct.st.sort='t';tAct.st.dir=1}
  tAct.set(rows);
}
function renderSD(){
  const g=new Map();
  for(const i of idx){const k=M.P[i]*100000+M.V[i];let o=g.get(k);if(!o){o={p:M.P[i],v:M.V[i],r:M.G[i],c:M.C[i],a:0,o:0,f:0};g.set(k,o)}o.a+=Math.max(M.atp[i],0);o.o+=M.os[i];o.f+=M.f30[i]}
  const q=$('#sQ').value.toLowerCase().trim();let rows=[...g.values()];
  if(q)rows=rows.filter(x=>(M.plants[x.p].c+' '+M.plants[x.p].n+' '+M.vens[x.v].c+' '+M.vens[x.v].n+' '+M.regs[x.r]).toLowerCase().includes(q));
  $('#sSub').textContent=`${f0(g.size)} kombinasi store–DC pada filter saat ini`;
  tSD.set(rows);
}
const sdCols=[
 {k:'s',t:'Store (Plant)',l:1,val:x=>M.plants[x.p].n,fmt:x=>`<b>${esc(M.plants[x.p].n)}</b><small>${esc(M.plants[x.p].c)}</small>`},
 {k:'v',t:'Pemasok (DC)',l:1,val:x=>M.vens[x.v].n,fmt:x=>`${esc(M.vens[x.v].n)}<small>${esc(M.vens[x.v].c)}</small>`},
 {k:'r',t:'Region',l:1,val:x=>M.regs[x.r],fmt:x=>esc(M.regs[x.r])},
 {k:'c',t:'PT',l:1,val:x=>M.cds[x.c],fmt:x=>esc(M.cds[x.c])},
 {k:'a',t:'ATP',val:x=>x.a,fmt:x=>num(x.a,{title:'ATP · '+M.plants[x.p].n,p:x.p,v:x.v,dim:'plantName',metric:'a'})},
 {k:'o',t:'OS STO IN',val:x=>x.o,fmt:x=>num(x.o,{title:'OS STO IN · '+M.plants[x.p].n,p:x.p,v:x.v,dim:'plantName',metric:'o'})},
 {k:'f',t:'Fcst 30H',val:x=>x.f,fmt:x=>num(x.f,{title:'Fcst 30H · '+M.plants[x.p].n,p:x.p,v:x.v,dim:'plantName',metric:'f'})},
 {k:'t',t:'Stok total',val:x=>x.a+x.o,fmt:x=>f0(x.a+x.o)},
 {k:'d',t:'DOS (hari)',val:x=>x.f>0?(x.a+x.o)/x.f*30:1e9,fmt:x=>x.f>0?f0((x.a+x.o)/x.f*30):'–'}
];
/* export */
async function exportXls(){
  const rows=aRows.filter(i=>sugOf(i)>0).sort((a,b)=>M.regs[M.G[a]].localeCompare(M.regs[M.G[b]])||M.plants[M.P[a]].n.localeCompare(M.plants[M.P[b]].n)||sugOf(b)-sugOf(a));
  if(!rows.length){toast('Tidak ada item dengan Suggest Order > 0 pada filter ini');return}
  const aoa=[['Region','PT','Plant','Plant Name','Supplying Vendor','Supplying Vendor Name','Tipe 2','Material','Material Name','ATP','Total OS STO IN','Total Fcst 30 Days','DOI (hari)','Status','Suggest Order Qty (30 hari)']];
  for(const i of rows){const d=doiOf(i);aoa.push([M.regs[M.G[i]],M.cds[M.C[i]],M.plants[M.P[i]].c,M.plants[M.P[i]].n,M.vens[M.V[i]].c,M.vens[M.V[i]].n,M.t2[M.T[i]],M.mat[M.Mi[i]],matName(i),M.atp[i],M.os[i],Math.round(M.f30[i]*10)/10,d==null?'':Math.round(d*10)/10,STAT[M.st[i]][0],sugOf(i)])}
  if(typeof XLSX==='undefined'){toast('Library Excel belum termuat');return}
  const wb=XLSX.utils.book_new(),ws=XLSX.utils.aoa_to_sheet(aoa);ws['!cols']=aoa[0].map((_,k)=>({wch:[10,6,14,30,14,26,30,12,36,8,8,10,8,14,12][k]}));
  XLSX.utils.book_append_sheet(wb,ws,'Restock PO');
  await saveBook(wb,`Restock_PO_${new Date().toISOString().slice(0,10)}.xlsx`,rows.length);
}
async function saveBook(wb,name,n){
  if(!dl){try{XLSX.writeFile(wb,name);toast(`File ${name} diunduh`)}catch(e){toast('Gagal mengunduh: '+(e&&e.message||e))}return}
  try{const buf=XLSX.write(wb,{type:'array',bookType:'xlsx'});await dl.save({filename:name,data:new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})});toast(`File ${name} disimpan${n?` (${f0(n)} baris)`:''}`)}
  catch(e){if(e&&e.code==='declined')toast('Unduhan dibatalkan');else toast('Gagal menyimpan: '+(e&&e.message||e))}
}

/* ---------- setup & loading ---------- */
function fillSelects(){
  const sel=(el,items,all)=>{$(el).innerHTML=`<option value="-1">${all}</option>`+items.map(([v,t])=>`<option value="${v}">${esc(t)}</option>`).join('')};
  sel('#fT',M.t2.map((t,i)=>[i,t]).sort((a,b)=>a[1].localeCompare(b[1])),'Semua tipe 2');
  sel('#fC',M.cds.map((t,i)=>[i,t]),'Semua PT');
  sel('#fR',M.regIdx.map(i=>[i,M.regs[i]]),'Semua region');
}
function notes(){
  const s=M.stats,u=RAW.mapNote||[];
  $('#notes').innerHTML=[
   `Step 1: Region Group berisi “RDC” → Total Fcst 30 Days = 0 (${f0(s.nRdc)} baris). Untuk Online, Pusat Cikupa, RDC Reg 1–6 (${f0(s.nDc)} baris), Supplying Vendor/Name diisi Plant/Plant Name (DC menjadi pemasok dirinya sendiri), mengikuti tabel Store–DC referensi.`,
   `Step 2: PT = lookup Supplying Vendor + Supplying Vendor Name ke sheet Lookup (kolom Company Description); Region Group baru = lookup Supplying Vendor ke sheet Routing Region. Cadangan bila tidak ketemu: lookup Plant, lalu nilai kolom lama (${f0(s.unmC)} baris tanpa company, ${f0(s.unmR)} baris tanpa region di routing). Region “PUSAT CIKUPA REG n” digabung menjadi PUSAT CIKUPA.`,
   `Step 3: Supplying Vendor berisi “BC” dan AltSource = 8 → ATP, Total OS STO IN, Total Fcst 30 Days = 0 (${f0(s.nBC)} baris).`,
   `Store = baris selain DC/RDC/Pusat Cikupa. Stok = ATP (negatif dianggap 0) + OS STO IN. Baris tanpa stok, forecast, dan penjualan dianggap tidak aktif.`,
   `Toko TDR = store yang punya TDR Qty &gt; 0 pada data; “ada stok” toko TDR dinilai dari ATP item yang ber-TDR Qty. Kolom KPI tidak ada di file, jadi KPI = Σ min(Penjualan 30 hari, Fcst 30 hari) / Σ Fcst 30 hari per kelompok, maksimal 100%. Pemenuhan stok = Σ min(ATP + OS STO IN, Fcst 30 hari) / Σ Fcst 30 hari, maksimal 100%; kelebihan stok di satu SKU tidak menutup kekurangan SKU lain.`,
   `Status: Merah bila DOI &lt; 15 hari, stok ≤ ROP, atau stok kosong dengan forecast; Kuning 15–20; Hijau 30–45 (20–30 dan 45–60 ditampilkan “Cukup”, kelompok Aman); Biru bila DOI &gt; 60 (Slow Moving bila penjualan 30 hari ≤ max(1, 50% forecast), atau stok ada tanpa forecast). ROP = Fcst/hari × (TransLeadTime + ${SAFETY} hari). Suggest order = pembulatan ke atas dari (Fcst 30 hari − stok), minimum 0.`,
   `Data harga tidak tersedia, sehingga distribusi “nilai” stok memakai unit. Angka dibulatkan: qty 0 desimal, DOS/DOI/persen 1 desimal.`,
   ...u.map(x=>'Kolom disesuaikan otomatis: '+x)
  ].map(x=>`<li>${x}</li>`).join('');
  $('#meta').textContent=`${f0(M.n)} baris · ${f0(M.plants.length)} plant · ${f0(M.t2.length)} tipe 2 · Lookup ${f0(LK.length)} baris · Routing ${f0(RT.length)} baris`;
}
function init(){
  M=build(RAW,LK,RT);fillSelects();
  F.t=-1;F.c=-1;F.r=-1;F.s='all';F.d='all';F.q='';
  $('#fQ').value='';$('#fS').value='all';
  document.querySelectorAll('#fD button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v==='all'));
  notes();$('#loading').hidden=true;$('#app').hidden=false;render();
}
async function loadEmbedded(){
  const b64=$('#blob').textContent.trim();const bin=atob(b64),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
  const txt=await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  const D=JSON.parse(txt);RAW=D;LK=D.lookup;RT=D.routing;
}
/* uploads */
const norm=s=>String(s??'').toLowerCase().replace(/[^a-z0-9]/g,'');
const COLS={m:['material'],mn:['materialname','materialdescription'],t:['tipe2','type2','tipe'],v:['supplyingvendor','vendor'],vn:['supplyingvendorname','vendorname'],p:['plant'],pn:['plantname'],g:['regiongroup','region'],d:['companydescription','company'],alt:['altsource','altsrc'],lt:['transleadtimeindays','transleadtime','leadtime'],atp:['atp'],tdr:['tdrqty','tdr'],s30:['totalsales30days','sales30days','totalsales30d'],s90:['totalsales90days','sales90days','totalsales90d'],f30:['totalfcst30days','fcst30days','totalfcst30d'],os:['totalosstoin','osstoin'],ps:['pricesegment','segmenharga']};
async function readFile(f){
  const buf=await f.arrayBuffer();
  const wb=XLSX.read(buf,{type:'array',cellFormula:false,cellStyles:false,cellHTML:false});return wb;
}
const aoa=ws=>XLSX.utils.sheet_to_json(ws,{header:1,raw:true,defval:''});
const findSheet=(wb,re)=>wb.SheetNames.find(n=>re.test(n));
function toRaw(rows){
  const hdr=rows[0].map(norm),ix={},missing=[],mapNote=[];
  for(const[k,al]of Object.entries(COLS)){let j=-1;for(const a of al){j=hdr.indexOf(a);if(j>=0)break}if(j<0){if(k!=='ps')missing.push(al[0])}else{ix[k]=j;if(norm(rows[0][j])!==al[0])mapNote.push(`“${rows[0][j]}” dibaca sebagai ${al[0]}`)}}
  if(missing.length)throw new Error('Kolom tidak ditemukan: '+missing.join(', '));
  const dict=()=>({a:[],m:new Map()}),di=(d,v)=>{let i=d.m.get(v);if(i===undefined){i=d.a.length;d.a.push(v);d.m.set(v,i)}return i};
  const mat=new Map(),t2=dict(),ven=dict(),pl=dict(),rg=dict(),cd=dict(),matN=[],matC=[],matS=[];
  const c={m:[],t:[],v:[],p:[],g:[],d:[],alt:[],lt:[],atp:[],tdr:[],s30:[],s90:[],f30:[],os:[]};
  const nz=x=>{const v=+x;return isFinite(v)?v:0};
  for(let r=1;r<rows.length;r++){const R=rows[r];if(R[ix.m]===''&&R[ix.p]==='')continue;
    const mk=String(R[ix.m]);let mi=mat.get(mk);if(mi===undefined){mi=matC.length;mat.set(mk,mi);matC.push(mk);matN.push(String(R[ix.mn]));const sg=ix.ps===undefined?'':String(R[ix.ps]).trim();matS.push(sg||'Tanpa segmen')}
    c.m.push(mi);c.t.push(di(t2,String(R[ix.t])));c.v.push(di(ven,String(R[ix.v])+'\t'+String(R[ix.vn])));c.p.push(di(pl,String(R[ix.p])+'\t'+String(R[ix.pn])));
    c.g.push(di(rg,String(R[ix.g])));c.d.push(di(cd,String(R[ix.d])));c.alt.push(nz(R[ix.alt]));c.lt.push(nz(R[ix.lt]));c.atp.push(nz(R[ix.atp]));c.tdr.push(nz(R[ix.tdr]));
    c.s30.push(nz(R[ix.s30]));c.s90.push(nz(R[ix.s90]));c.f30.push(nz(R[ix.f30]));c.os.push(nz(R[ix.os]))}
  return {mat:matC,matName:matN,matSeg:matS,tipe2:t2.a,vendor:ven.a,plant:pl.a,rg:rg.a,cd:cd.a,c,mapNote};
}
const tbl=r=>r.slice(1).filter(x=>x.some(v=>v!==''));
async function processUpload(){
  const msg=$('#uMsg'),go=$('#uGo');
  const fm=$('#uMain').files[0],fl=$('#uLk').files[0],fr=$('#uRt').files[0];
  if(!fm&&!fl&&!fr){msg.textContent='Pilih minimal satu file.';return}
  go.disabled=true;
  try{
    let raw=RAW,lk=LK,rt=RT;
    if(fm){msg.textContent='Membaca data penjualan, mohon tunggu…';await new Promise(r=>setTimeout(r,30));
      const wb=await readFile(fm);
      const sn=findSheet(wb,/^sheet1$|sales|data|stok|inventory/i)||wb.SheetNames[0];
      raw=toRaw(aoa(wb.Sheets[sn]));
      const a=findSheet(wb,/lookup/i),b=findSheet(wb,/routing/i);
      if(a)lk=tbl(aoa(wb.Sheets[a]));if(b)rt=tbl(aoa(wb.Sheets[b]))}
    if(fl){const wb=await readFile(fl);lk=tbl(aoa(wb.Sheets[findSheet(wb,/lookup/i)||wb.SheetNames[0]]))}
    if(fr){const wb=await readFile(fr);rt=tbl(aoa(wb.Sheets[findSheet(wb,/routing/i)||wb.SheetNames[0]]))}
    msg.textContent='Menghitung ulang…';await new Promise(r=>setTimeout(r,30));
    RAW=raw;LK=lk;RT=rt;init();closeAll();toast('Data baru diterapkan');msg.textContent='';
  }catch(e){msg.textContent='Gagal: '+(e&&e.message||e)}
  go.disabled=false;
}
/* events */
let qT;const deb=(f,ms=250)=>(...a)=>{clearTimeout(qT);qT=setTimeout(()=>f(...a),ms)};
$('#fQ').addEventListener('input',deb(()=>{F.q=$('#fQ').value;render()}));
$('#fT').addEventListener('change',()=>{F.t=+$('#fT').value;render()});
$('#fS').addEventListener('change',()=>{F.s=$('#fS').value;render()});
$('#fC').addEventListener('change',()=>{F.c=+$('#fC').value;render()});
$('#fR').addEventListener('change',()=>{F.r=+$('#fR').value;render()});
$('#fInc').addEventListener('change',()=>{F.inc=$('#fInc').checked;render()});
$('#fD').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;F.d=b.dataset.v;document.querySelectorAll('#fD button').forEach(x=>x.setAttribute('aria-pressed',x===b));render()});
$('#fX').addEventListener('click',()=>{F.t=F.c=F.r=-1;F.s='all';F.d='all';F.q='';$('#fT').value=$('#fC').value=$('#fR').value='-1';$('#fS').value='all';$('#fQ').value='';document.querySelectorAll('#fD button').forEach(x=>x.setAttribute('aria-pressed',x.dataset.v==='all'));render()});
$('#cMode').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;cmode=b.dataset.v;document.querySelectorAll('#cMode button').forEach(x=>x.setAttribute('aria-pressed',x===b));renderCharts()});
$('#aQ').addEventListener('input',deb(renderAct));$('#sQ').addEventListener('input',deb(renderSD));
$('#aX').addEventListener('click',exportXls);
$('#btnUp').addEventListener('click',()=>{$('#upm').hidden=false});
$('#uGo').addEventListener('click',processUpload);
$('#btnLk').addEventListener('click',()=>{$('#lkInfo').textContent=`Lookup ${f0(LK.length)} baris · Routing ${f0(RT.length)} baris`;$('#lkm').hidden=false});
$('#lkDl').addEventListener('click',async()=>{const wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['Supplying Vendor','Supplying Vendor Name','Plant','Plant Name','Company Description'],...LK]),'lookup');
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['PLANT CODE','PLANT DESC','REGION'],...RT]),'routing region');
  await saveBook(wb,'Lookup_Routing_Region.xlsx')});
matchMedia('(prefers-color-scheme:dark)').addEventListener?.('change',()=>M&&renderCharts());
new MutationObserver(()=>M&&renderCharts()).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});


/* ---------- LAPORAN RETUR (drawer) ---------- */
const PRICE={};
const segOf=i=>M.matSeg[M.Mi[i]]||'Tanpa segmen';
let rtRows=[],rtT=null;
function drawerPrice(){
  const segs=[...new Set(M.matSeg.length?M.matSeg:['Tanpa segmen'])].sort();
  $('#rtPrice').innerHTML=segs.map((g,k)=>`<div><label for="pr${k}">${esc(g)}</label><input type="text" inputmode="numeric" id="pr${k}" data-seg="${esc(g)}" value="${PRICE[g]||''}" placeholder="0"></div>`).join('');
}
function renderRet(){
  const minQ=Math.max(1,parseInt($('#rtMin').value)||1),par=$('#rtPar').checked,q=$('#rtQ').value.toLowerCase().trim();
  const ids=IDX(true),all=[];
  for(const i of ids){
    if(M.node[i]||M.dcr[i]||(M.st[i]!==7&&M.st[i]!==8))continue;
    const atp=Math.max(M.atp[i],0),stk=atp+M.os[i],f=M.f30[i],td=M.tdr[i];
    const std=Math.ceil(Math.max(f,td)),mx=Math.ceil(Math.max(2*f,td));
    const ret=Math.min(Math.floor(stk-mx),atp);
    if(ret<minQ)continue;
    const pr=+PRICE[segOf(i)]||0,doi=f>0?stk/f*30:null;
    let ket=f>0?`DOI ${f0(doi)} hari (&gt; 60), Fcst 30H ${f1(f)}`:'Tanpa forecast, slow moving';
    if(td>0)ket+=`; sisakan display TDR ${f0(td)}`;
    if(M.os[i]>0)ket+=`; ada OS STO IN ${f0(M.os[i])}`;
    all.push({i,stk,std,ret,val:ret*pr,ket});
  }
  const hasPrice=Object.values(PRICE).some(v=>+v>0);
  const key=x=>hasPrice?x.val:x.ret;
  all.sort((a,b)=>key(b)-key(a)||b.ret-a.ret);
  const totQ=all.reduce((s,x)=>s+x.ret,0),totV=all.reduce((s,x)=>s+x.val,0),totK=all.reduce((s,x)=>s+key(x),0);
  let sel=all;
  if(par&&all.length){let c=0;sel=[];for(const x of all){sel.push(x);c+=key(x);if(c>=.8*totK)break}}
  const mats=new Set(all.map(x=>M.Mi[x.i])),stores=new Set(all.map(x=>M.P[x.i]));
  const selQ=sel.reduce((s,x)=>s+x.ret,0),selV=sel.reduce((s,x)=>s+x.val,0);
  const rp=v=>'Rp '+nf0.format(Math.round(v));
  $('#rtKpi').innerHTML=[
    ['Material over',f0(mats.size),`${f0(all.length)} baris SKU–store · ${f0(stores.size)} store`],
    ['Total qty retur',f0(totQ)+' unit',`${f0(sel.length)} baris paling material = ${f0(selQ)} unit`]
  ].map(k=>`<div class="kpi"><div class="l">${k[0]}</div><div class="v">${k[1]}</div><div class="d">${k[2]}</div></div>`).join('');
  rtRows=sel;
  let view=sel;if(q)view=sel.filter(x=>(M.pS[M.P[x.i]]+' '+M.mat[M.Mi[x.i]]+' '+matName(x.i).toLowerCase()).includes(q));
  const cols=[
    {k:'kt',t:'Kode toko',l:1,val:x=>M.plants[M.P[x.i]].c,fmt:x=>esc(M.plants[M.P[x.i]].c)},
    {k:'nt',t:'Nama toko',l:1,w:1,val:x=>M.plants[M.P[x.i]].n,fmt:x=>`${esc(M.plants[M.P[x.i]].n)}<small>${esc(M.regs[M.G[x.i]])}</small>`},
    {k:'ks',t:'Kode SKU',l:1,val:x=>String(M.mat[M.Mi[x.i]]),fmt:x=>esc(M.mat[M.Mi[x.i]])},
    {k:'nb',t:'Nama barang',l:1,w:1,val:x=>matName(x.i),fmt:x=>`${esc(matName(x.i))}<small>${esc(M.t2[M.T[x.i]])}</small>`},
    {k:'st',t:'Stok saat ini',val:x=>x.stk,fmt:x=>f0(x.stk)},
    {k:'sd',t:'Kebutuhan standar',val:x=>x.std,fmt:x=>f0(x.std)},
    {k:'rt',t:'Jumlah over (qty retur)',val:x=>x.ret,fmt:x=>`<b>${f0(x.ret)}</b>`},
    {k:'kk',t:'Keterangan',l:1,w:1,val:x=>x.ket,fmt:x=>x.ket}
  ];
  if(!rtT){rtT=mkTable({el:'#rtTab',pager:'#rtPg',cols,size:25});wire(rtT,{el:'#rtTab',pager:'#rtPg'})}
  rtT.o.cols=cols;
  rtT.st.sort=null;rtT.set(view);
  $('#rtNote').textContent=`Kebutuhan standar = maks(Fcst 30 hari, TDR Qty). Batas maksimal = maks(2 × Fcst 30 hari, TDR Qty). Qty retur = stok (ATP + OS STO IN) dikurangi batas maksimal, tidak melebihi ATP. ${par?'Menampilkan baris yang membentuk 80% dari total '+(hasPrice?'nilai':'qty')+'.':'Menampilkan semua baris.'}`;
  // insights
  const byR=new Map(),byT=new Map();let noF=0;
  for(const x of all){byR.set(M.G[x.i],(byR.get(M.G[x.i])||0)+x.ret);byT.set(M.T[x.i],(byT.get(M.T[x.i])||0)+x.ret);if(M.f30[x.i]<=0)noF+=x.ret}
  const top=m=>[...m.entries()].sort((a,b)=>b[1]-a[1])[0];
  const ins=[];
  if(!all.length){ins.push('Tidak ada material Over pada filter ini.')}else{
    const[r,rq]=top(byR),[t,tq]=top(byT);
    ins.push(`<b>${esc(M.regs[r])}</b> menyumbang ${pc(rq/totQ*100)} qty retur (${f0(rq)} unit).`);
    ins.push(`Tipe 2 terbesar: <b>${esc(M.t2[t])}</b> dengan ${f0(tq)} unit (${pc(tq/totQ*100)}).`);
    ins.push(`${pc(noF/totQ*100)} qty retur berasal dari item tanpa forecast, artinya stok tersangkut di toko yang tidak lagi punya permintaan. ${f0(sel.length)} dari ${f0(all.length)} baris membentuk 80% dampak.`)}
  $('#rtIns').innerHTML=ins.map(x=>`<li>${x}</li>`).join('');
  $('#rtRec').innerHTML=[
    '<b>Retur bertahap dari baris paling material</b>: mulai dari tabel di atas, tarik ke DC pemasok atau transfer ke store satu region yang berstatus merah.',
    '<b>Hentikan alokasi otomatis</b> ke store dan Tipe 2 tanpa forecast, serta tinjau ulang min/max store agar batas maksimal tidak melebihi 60 hari cover.',
    '<b>Pantau mingguan</b> DOI &gt; 45 hari dan OS STO IN yang masih berjalan ke store Over; batalkan atau alihkan sebelum tiba.'
  ].map(x=>`<li>${x}</li>`).join('');
}
function openRet(){if(!M)return;$('#drw').classList.add('open');$('#drw').setAttribute('aria-hidden','false');renderRet()}
function closeRet(){$('#drw').classList.remove('open');$('#drw').setAttribute('aria-hidden','true')}
$('#btnRt').addEventListener('click',openRet);$('#tabRt').addEventListener('click',openRet);
$('#rtClose').addEventListener('click',closeRet);$('#drwScrim').addEventListener('click',closeRet);
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeRet()});
$('#rtMin').addEventListener('input',deb(renderRet));$('#rtPar').addEventListener('change',renderRet);$('#rtQ').addEventListener('input',deb(renderRet));
$('#rtX').addEventListener('click',async()=>{
  if(!rtRows.length){toast('Tidak ada data retur');return}
  const hasPrice=Object.values(PRICE).some(v=>+v>0);
  const aoa=[['Kode Toko','Nama Toko','Region','Kode SKU','Nama Barang','Tipe 2','Stok Saat Ini','Kebutuhan Standar','Jumlah Over (Qty Retur)','Keterangan']];
  for(const x of rtRows){const i=x.i;aoa.push([M.plants[M.P[i]].c,M.plants[M.P[i]].n,M.regs[M.G[i]],M.mat[M.Mi[i]],matName(i),M.t2[M.T[i]],x.stk,x.std,x.ret,x.ket.replace(/&gt;/g,'>')])}
  const wb=XLSX.utils.book_new(),ws=XLSX.utils.aoa_to_sheet(aoa);ws['!cols']=[14,30,10,12,36,28,10,10,12,50].map(w=>({wch:w}));
  XLSX.utils.book_append_sheet(wb,ws,'Retur');await saveBook(wb,`Laporan_Retur_${new Date().toISOString().slice(0,10)}.xlsx`,rtRows.length)});

tAct=mkTable({el:'#tAct',pager:'#pAct',cols:actCols,size:20});wire(tAct,{el:'#tAct',pager:'#pAct'});
tSD=mkTable({el:'#tSD',pager:'#pSD',cols:sdCols,size:20});wire(tSD,{el:'#tSD',pager:'#pSD'});
(async()=>{
  try{dl=await window.claude?.use?.('downloads')||null}catch(e){dl=null}
  try{await loadEmbedded();init()}catch(e){$('#loading').textContent='Gagal memuat data: '+(e&&e.message||e)}
})();
})();