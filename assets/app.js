/* ===== SMM Philippine Nickel Ore Trade Intel — client engine ===== */
/* PAYLOAD is assigned by the gate after decryption (encrypted build) or inline (local build). */
let P, M, YMS, PRT, EXP, IMP, BANDS, YEARS, LASTM, LASTYM, LASTDAY;
function bindPayload(pl){
  P=pl; M=P.meta;
  buildWorld(P.geo, P.iso3);   // world geometry ships inside the encrypted payload
  YMS=P.yms; PRT=P.partners; EXP=P.exporters; IMP=P.importers; BANDS=P.bands;
  YEARS=[...new Set(YMS.map(m=>+m.slice(0,4)))].sort();
  LASTM=YMS.length-1; S.m1=LASTM;
  LASTYM=M.last_month; LASTDAY=M.last_day||'';
}
const PAL=['#C00000','#2f6fed','#16a39a','#e8a13a','#7b61ff','#59636f','#d47ab5','#3f8f2f','#b5651d','#0e7490'];
const tip=document.getElementById('tip');
const fmtMt = t => (t/1e6).toFixed(t/1e6>=100?0:(t/1e6>=10?1:2));
const pct = v => (100*v).toFixed(v>=0.1?0:1)+'%';
/* a coverage figure of 99.6% must not round to "100%" -- that is the opposite of the point */
const pctc = v => { const x=100*v; return (x>99.5&&x<100?x.toFixed(1):x.toFixed(x>=10?0:1))+'%'; };
const pn = i => P.pname[PRT[i]] || PRT[i];
/* Entity names resolve through the group overlay when 群组 mode is on. Entities with no
   confirmed parent fall back to their own legal name, so nothing is silently lumped together. */
const eName = i => (S.grp && P.expg && P.expg[i]) ? P.expg[i] : EXP[i];
const iName = i => (S.grp && P.impg && P.impg[i]) ? P.impg[i] : IMP[i];
const eGroupOf = i => (P.expg && P.expg[i]) || null;
const iGroupOf = i => (P.impg && P.impg[i]) || null;

/* ---------- state ---------- */
const S={ grp:0, gran:'m', pvp:'all', m0:0, m1:0, p:'all', band:'all', co:'all', bu:'all',
  structDim:'p', structMode:'pct', cmpMode:'yoy', cmpDim:'p',
  mapmode:'vol', arcs:1, fmet:'t', view:{k:1,tx:0,ty:0}, muted:{}, shsel:null, shq:'', shsort:'t' };

/* ---------- slicing ----------
   fact row: [0]ym [1]partner [2]miner [3]buyer [4]t [5]usd [6]band [7]ni [8]fe  */
function facts(opt={}){
  const m0=opt.m0??S.m0, m1=opt.m1??S.m1;
  const skipP=opt.skipP, skipCo=opt.skipCo, skipBu=opt.skipBu, skipBand=opt.skipBand;
  const out=[];
  for(const r of P.facts){
    if(r[0]<m0||r[0]>m1) continue;
    if(!skipP   && S.p!=='all'    && PRT[r[1]]!==S.p) continue;
    if(!skipCo  && S.co!=='all'   && eName(r[2])!==S.co) continue;
    if(!skipBu  && S.bu!=='all'   && iName(r[3])!==S.bu) continue;
    if(!skipBand&& S.band!=='all' && String(r[6])!==S.band) continue;
    out.push(r);
  }
  return out;
}
/* px is computed over PRICED tonnage only (r[9]) -- rows whose declared value is a unit error
   contribute volume but no value, so they cannot drag the average. */
function sum(rows){ let t=0,u=0,n=0,pt=0; for(const r of rows){ t+=r[4]; u+=r[5]; n++; pt+=r[9]; }
  return {t,usd:u,n,pt,px:pt>0?u/pt:0}; }
function byDim(rows, idx, labFn){
  const m=new Map();
  for(const r of rows){
    const k=labFn(r[idx]); let d=m.get(k);
    if(!d){ d={k,t:0,usd:0,n:0,pt:0}; m.set(k,d); }
    d.t+=r[4]; d.usd+=r[5]; d.n++; d.pt+=r[9];
  }
  const a=[...m.values()]; a.forEach(d=>d.px=d.pt>0?d.usd/d.pt:0);
  return a.sort((x,y)=>y.t-x.t);
}
const monthsIn = () => YMS.slice(S.m0,S.m1+1);
function seriesBy(rows, idx, labFn){
  const ms=monthsIn(), base=new Map();
  for(const r of rows){
    const k=labFn(r[idx]); if(!base.has(k)) base.set(k,new Array(ms.length).fill(0));
    base.get(k)[r[0]-S.m0]+=r[4];
  }
  return base;
}

/* ---------- time granularity: month / quarter / year ----------
   One switch drives the overview combo, the structure stack, the destination-share
   stack and the flows matrix, so every time series on the platform is cut the same
   way. Quarterly matters here because the wet season straddles the turn of the year:
   a monthly series is noise and a yearly one hides the season entirely. */
const Q_OF = m => Math.floor((m-1)/3)+1;
function bucketOf(i){
  const ym=YMS[i];
  if(S.gran==='y') return ym.slice(0,4);
  if(S.gran==='q') return ym.slice(0,4)+' Q'+Q_OF(+ym.slice(5,7));
  return ym;
}
function buckets(){
  const out=[], seen=new Set();
  for(let i=S.m0;i<=S.m1;i++){ const b=bucketOf(i); if(!seen.has(b)){ seen.add(b); out.push(b); } }
  return out;
}
/* a quarter or year that contains the partial last month is itself partial */
const bucketPartial = b => !!M.last_partial && bucketOf(YMS.indexOf(LASTYM))===b;
/* a bucket the window cuts through -- part-filled by the filter, not by missing data.
   Without this flag a Q1-to-Feb window reads as a collapse in Q1. */
function bucketClipped(b){
  if(S.gran==='m') return false;
  let have=0, total=0;
  for(let i=0;i<YMS.length;i++) if(bucketOf(i)===b){ total++; if(i>=S.m0&&i<=S.m1) have++; }
  return have<total;
}
const bucketFlag = b => bucketPartial(b) ? ' <span class="pflag">partial</span>'
                     : bucketClipped(b)  ? ' <span class="pflag clip">part-window</span>' : '';
function seriesByB(rows, idx, labFn){
  const bs=buckets(), bi=new Map(bs.map((b,i)=>[b,i])), base=new Map();
  for(const r of rows){
    const k=labFn(r[idx]); if(!base.has(k)) base.set(k,new Array(bs.length).fill(0));
    base.get(k)[bi.get(bucketOf(r[0]))]+=r[4];
  }
  return base;
}

/* ---------- sortable tables ----------
   The sort runs over the whole row set and only then slices to the display limit, so
   "top 25 by price" is the real top 25 and not the top 25 of the volume leaders --
   which is what a DOM-level sorter on a truncated table would silently give you. */
const SORT={};
function tbl(id, cols, rows, opt={}){
  const el=document.getElementById(id); if(!el) return [];
  const st=SORT[id]||(SORT[id]={k:opt.sort||null, dir:opt.dir||-1});
  let r=rows.slice();
  const col = st.k ? cols.find(c=>c.k===st.k) : null;
  if(col){
    /* sv lets a column separate "unknown" from "zero". An unpriced cargo is not the
       cheapest cargo, so n/a sinks to the bottom whichever way the column is sorted. */
    const gv = col.sv || (d=>d[col.k]);
    r.sort((x,y)=>{
      const av=gv(x), bv=gv(y);
      if(av==null && bv==null) return 0;
      if(av==null) return 1;
      if(bv==null) return -1;
      if(typeof av==='number' && typeof bv==='number') return (av-bv)*st.dir;
      return String(av).localeCompare(String(bv))*st.dir;
    });
  }
  const shown = opt.limit ? r.slice(0,opt.limit) : r;
  el.innerHTML =
    '<thead><tr>' + (opt.rank?'<th class="nos">#</th>':'')
    + cols.map(c=>`<th class="${c.num?'num ':''}sk${st.k===c.k?(st.dir<0?' sd':' sa'):''}"`
        + ` data-sk="${c.k}"${c.t?` title="${c.t}"`:''}>${c.h}</th>`).join('')
    + '</tr></thead><tbody>'
    + shown.map((d,i)=>`<tr${opt.rowAttr?opt.rowAttr(d):''}>`
        + (opt.rank?`<td class="nos">${i+1}</td>`:'')
        + cols.map(c=>`<td class="${c.num?'num':''}${c.cls?' '+c.cls:''}">${c.f(d,i,shown)}</td>`).join('')
        + '</tr>').join('')
    + '</tbody>';
  el.querySelectorAll('[data-sk]').forEach(n=>n.addEventListener('click',()=>{
    const k=n.dataset.sk;
    if(st.k===k) st.dir*=-1; else { st.k=k; st.dir=-1; }
    tbl(id, cols, rows, opt);
  }));
  if(opt.after) opt.after(el);
  return shown;
}

/* ---------- partial-period helper ---------- */
const isPartial = ym => ym===LASTYM && !!M.last_partial;
const partialTag = () => M.last_partial ? `<span class="pflag">${LASTYM} partial · to ${LASTDAY}</span>` : '';

/* ===================== HEADER / META ===================== */
function renderHead(){
  document.getElementById('hTag').textContent='PHILIPPINES · HS 2604 · NICKEL ORE EXPORTS';
  document.getElementById('hTitle').textContent='菲律宾镍矿出口贸易情报';
  document.getElementById('hEn').textContent='Philippine Nickel Ore Trade Intelligence — shipment-level customs detail';
  const all=sum(P.facts);
  const yr=d=>{const o={};for(const r of P.facts){const y=+YMS[r[0]].slice(0,4);o[y]=(o[y]||0)+r[4];}return o;};
  const Y=yr(); const cy=YEARS[YEARS.length-1], py=cy-1;
  document.getElementById('hLead').innerHTML=
    `${YMS[0]} 至 ${LASTYM}，共 <b>${M.rows_used.toLocaleString()}</b> 船次、<b>${fmtMt(all.t)} Mt</b> 申报出口量，`+
    `覆盖 <b>${M.n_exp}</b> 家菲律宾矿商与 <b>${M.n_imp}</b> 家买家。已剔除重复报关记录并合并企业名称变体。`+
    `<br><span style="color:var(--mut);font-size:13.5px">${M.rows_used.toLocaleString()} cargoes, ${fmtMt(all.t)} Mt declared, `+
    `${M.n_exp} Philippine miners and ${M.n_imp} buyers. De-duplicated and name-consolidated. `+
    `Absolute tonnage runs well above MGB/DENR physical production — read the Methodology tab before quoting levels.</span>`;
  document.getElementById('hMeta').innerHTML=
    `<span>数据区间 Range <b>${YMS[0]} – ${LASTYM}</b>${partialTag()}</span>`+
    `<span>口径 Basis <b>EXPORT · Philippines origin</b></span>`+
    `<span>单位 Unit <b>Wet metric tonnes</b></span>`+
    `<span>来源 Source <b>Tendata customs mirror</b></span>`;
  document.getElementById('metaStrip').innerHTML=
    `<b>${M.rows_used.toLocaleString()}</b> cargoes <span class="sep">·</span>`+
    `<b>${fmtMt(all.t)} Mt</b> <span class="sep">·</span>`+
    `<b>${M.n_exp}</b> miners <span class="sep">·</span><b>${M.n_imp}</b> buyers <span class="sep">·</span>`+
    `removed <b>${M.dup_rows}</b> duplicate records (<b>${fmtMt(M.dup_t)} Mt</b>) <span class="sep">·</span>`+
    `<span class="warn">tonnage is an index, not physical supply</span> <span class="sep">·</span>`+
    `built ${M.built}`;
  document.getElementById('bdate').textContent=M.built;
  const yrT2={}; for(const r of P.facts){ const y=+YMS[r[0]].slice(0,4); yrT2[y]=(yrT2[y]||0)+r[4]; }
  const cy2=YEARS[YEARS.length-1], li=+LASTYM.slice(5,7);
  document.getElementById('footNotes').innerHTML=[
    `<div class="w"><b>Tonnage is an index, not physical supply.</b> ${cy2} annualises to ~${fmtMt((yrT2[cy2]||0)/li*12)} Mt
      against MGB/DENR production of ~${M.mgb_ref} Mwmt/yr. Shares, rankings, concentration and price direction hold;
      absolute volume does not. 申报吨位系统性高于实物产能。`,
    `<b>Cleaning.</b> ${M.dup_rows} exact duplicate records removed (${fmtMt(M.dup_t)} Mt), applied across 2020–${cy2};
      ${M.noqty_rows} value-only rows dropped; ${M.px_bad_rows} unit-error values excluded from price only
      (raw $${M.px_wavg_raw}/t → $${M.px_wavg_clean}/t). A further ${fmtMt(M.near_t)} Mt of near-duplicates was retained.`,
    `<b>Entities.</b> Name variants consolidated: buyers ${M.imp_var_before}→${M.imp_var_after},
      miners ${M.exp_var_before}→${M.exp_var_after}. Group view maps only confirmed parents
      (${M.grp_n_miner} miner groups, ${M.grp_n_buyer} buyer groups, ${pct(M.grp_miner_share)} of tonnage);
      everything else stays at legal-entity level rather than being guessed at.`,
    `<b>Coverage.</b> Ni grade is declared on ${pctc(M.grade_share)} of tonnage by ${M.grade_miners} miners, so it
      describes the cargoes that declare, not the national mix. Loading ports are omitted: the field is empty for
      2021–2024. ${M.incoterm[0][1]}/${M.rows_used} cargoes are FOB, the rest mixed terms.`,
  ].map(s=>`<div${s.startsWith('<div')?'':''}>${s.replace(/^<div class="w">/,'')}</div>`)
   .map((s,i)=>i===0?s.replace('<div>','<div class="w">'):s).join('');
  document.getElementById('bspan').textContent=YMS[0]+' to '+LASTYM;
}

/* ===================== OVERVIEW ===================== */
function renderOverview(){
  const rows=facts(), a=sum(rows);
  const ms=monthsIn();
  // KPIs
  const cy=YEARS[YEARS.length-1], py=cy-1;
  const yrT={}; for(const r of P.facts){ const y=+YMS[r[0]].slice(0,4); yrT[y]=(yrT[y]||0)+r[4]; }
  // YTD comparable window
  const lastIdx=+LASTYM.slice(5,7);
  let ytdC=0, ytdP=0;
  for(const r of P.facts){ const ym=YMS[r[0]], y=+ym.slice(0,4), mo=+ym.slice(5,7);
    if(mo<=lastIdx){ if(y===cy) ytdC+=r[4]; else if(y===py) ytdP+=r[4]; } }
  const yoy=ytdP>0?(ytdC/ytdP-1):0;
  const idn=byDim(facts({skipP:true}),1,i=>PRT[i]);
  const idnT=(idn.find(d=>d.k==='IDN')||{t:0}).t, chnT=(idn.find(d=>d.k==='CHN')||{t:0}).t;
  const tot=idn.reduce((s,d)=>s+d.t,0)||1;
  const cards=[
    {k:`${cy} YTD 出口量 · Jan–${LASTYM.slice(5)}`, v:fmtMt(ytdC)+'<small> Mt</small>',
     d:`<span class="${yoy>=0?'up':'dn'}">${yoy>=0?'▲':'▼'} ${Math.abs(100*yoy).toFixed(1)}%</span> vs ${py} same period (${fmtMt(ytdP)} Mt)`},
    {k:`中国占比 · China share`, v:pct(chnT/tot),
     d:`${fmtMt(chnT)} Mt · window ${YMS[S.m0]}–${YMS[S.m1]}`},
    {k:`印尼占比 · Indonesia share`, v:pct(idnT/tot),
     d:`${fmtMt(idnT)} Mt · window ${YMS[S.m0]}–${YMS[S.m1]} — near zero before 2023`},
    {k:'加权均价 · Weighted price', v:'$'+a.px.toFixed(1)+'<small>/t</small>',
     d:`价格口径覆盖 ${pctc(M.px_cov)} 吨位 · ${M.px_bad_rows} 条单价异常行已排除 · ${M.incoterm[0][1]}/${M.rows_used} FOB`},
  ];
  document.getElementById('kpis').innerHTML=cards.map(c=>
    `<div class="kpi"><div class="k">${c.k}</div><div class="v">${c.v}</div><div class="d">${c.d}</div></div>`).join('');

  // one-line notice; the full caveats sit in the footer
  const fy = yrT[cy] || 0, impliedFY = fy / lastIdx * 12;
  document.getElementById('topNote').innerHTML =
    `<div class="tnote"><b>口径 Basis.</b> 申报吨位系统性高于菲律宾实物产能（${cy} 年化约 ${fmtMt(impliedFY)} Mt vs MGB/DENR 约 ${M.mgb_ref} Mwmt/年）。
     结构、排名、集中度与价格方向可用；绝对吨位视为指数。
     <span style="color:var(--mut)">Declared tonnage runs above physical supply — treat shares and rankings as reliable, absolute tonnage as an index.</span>
     <a data-goto="method">方法论 Methodology →</a></div>`;
  const gt = document.getElementById('topNote').querySelector('[data-goto]');
  if (gt) gt.addEventListener('click', () => go('method'));

  // volume + realized price, cut at the selected granularity
  const bs=buckets(), bix=new Map(bs.map((b,i)=>[b,i]));
  const mt=new Array(bs.length).fill(0), mu=new Array(bs.length).fill(0), mp=new Array(bs.length).fill(0);
  for(const r of rows){ const i=bix.get(bucketOf(r[0])); mt[i]+=r[4]; mu[i]+=r[5]; mp[i]+=r[9]; }
  const bars=mt.map(v=>v/1e6), line=mt.map((v,i)=>mp[i]>0?mu[i]/mp[i]:0);
  const el=document.getElementById('chMonthly');
  el.innerHTML=combo(bs,bars,line,{w:660,h:260,bl:'Volume',ll:'Realized'});
  bindTip(el);
  document.getElementById('lgMonthly').innerHTML=
    `<span><i style="background:${PAL[0]}"></i>出口量 Volume (Mt)</span><span><i style="background:${PAL[1]}"></i>实现单价 USD/t</span>`
    + `<span style="color:var(--mut3)">${ {m:'月度 monthly',q:'季度 quarterly',y:'年度 yearly'}[S.gran] }</span>`
    + (M.last_partial?`<span style="color:var(--gld)">▲ ${LASTYM} partial</span>`:'')
    + (S.gran!=='m'&&bs.some(bucketClipped)?`<span style="color:var(--gld)">▲ end bucket cut by the window</span>`:'');

  renderStruct();

  // trend note
  const pk=mt.indexOf(Math.max(...mt)), lo=mt.indexOf(Math.min(...mt.filter(v=>v>0)));
  document.getElementById('trendnote').innerHTML=
   `<b>节奏 Rhythm.</b> 菲律宾镍矿出口有极强的旱雨季节奏：苏里高雨季约 11 月至次年 2–3 月，
    装船量通常回落至旺季的三分之一以下；4–10 月为发运高峰。
    当前区间峰值出现在 <b>${bs[pk]}</b>（${fmtMt(mt[pk])} Mt）。
    <span style="color:var(--mut)">Philippine nickel ore shipments are weather-gated: the Surigao wet season (roughly Nov–Mar) cuts
    loadings to well under a third of peak, and Apr–Oct carries the year. Any month-on-month read that ignores this is noise.</span>`;

  // destinations + miners
  const dd=byDim(facts({skipP:true}),1,i=>pn(i));
  const de=document.getElementById('chDest');
  de.innerHTML=hbars(dd,{top:10,w:520,left:120,click:1,clickV:d=>d.k});
  bindTip(de);
  de.querySelectorAll('[data-click]').forEach(n=>n.addEventListener('click',()=>{
    const iso=PRT.find(p=>pn(PRT.indexOf(p))===n.dataset.click);
    S.p = S.p===iso?'all':iso; syncControls(); renderAll();
  }));
  const se=byDim(facts({skipCo:true}),2,i=>eName(i));
  const tt=se.reduce((s,d)=>s+d.t,0)||1, mxs=se.length?se[0].t:1;
  se.forEach(d=>d.sh=d.t/tt);
  tbl('tblSell',[
    {h:'矿商 Miner',k:'k',cls:'nm',f:d=>esc(d.k)},
    {h:'吨位 Volume',k:'t',num:1,f:d=>`${fmtMt(d.t)} Mt<span class="bar" style="width:${(100*d.t/mxs).toFixed(0)}%"></span>`},
    {h:'份额',k:'sh',num:1,f:d=>pct(d.sh)},
    {h:'均价 $/t',k:'px',num:1,t:'priced tonnage only',sv:d=>d.px>0?d.px:null,f:d=>d.px>0?'$'+d.px.toFixed(1):'<span style="color:var(--mut3)">n/a</span>'},
    {h:'船次',k:'n',num:1,f:d=>d.n},
  ], se, {rank:1, sort:'t', limit:20,
    rowAttr:d=>` style="cursor:pointer" data-m="${esc(d.k)}"`,
    after:el=>el.querySelectorAll('[data-m]').forEach(n=>
      n.addEventListener('click',()=>openMiner(n.dataset.m)))});
}

function renderStruct(){
  const bs=buckets();
  const dim=S.structDim, idx = dim==='p'?1:dim==='co'?2:3;
  const lab = dim==='p'? (i=>pn(i)) : dim==='co'? (i=>eName(i)) : (i=>iName(i));
  const rows=facts({skipP:dim==='p', skipCo:dim==='co', skipBu:dim==='bu'});
  const tot=byDim(rows,idx,lab);
  const top=tot.slice(0,7).map(d=>d.k), keep=new Set(top);
  const map=seriesByB(rows,idx,i=>{ const k=lab(i); return keep.has(k)?k:'其他 Other'; });
  const series=[...top,'其他 Other'].filter(k=>map.has(k)).map((k,i)=>({k,v:map.get(k),c:PAL[i%PAL.length],off:!!S.muted[k]}));
  const el=document.getElementById('chStruct');
  el.innerHTML=stack(bs,series,{w:560,h:260,p100:S.structMode==='pct'});
  bindTip(el);
  document.getElementById('lgStruct').innerHTML=series.map(s=>
    `<span class="${s.off?'off':''}" data-mute="${esc(s.k)}"><i style="background:${s.c}"></i>${esc(s.k.length>20?s.k.slice(0,19)+'…':s.k)}</span>`).join('');
  document.getElementById('lgStruct').querySelectorAll('[data-mute]').forEach(n=>
    n.addEventListener('click',()=>{ const k=n.dataset.mute; S.muted[k]=!S.muted[k]; renderStruct(); }));
}

/* ===================== CHANGE ===================== */
function windows(){
  const cy=YEARS[YEARS.length-1], py=cy-1, lastIdx=+LASTYM.slice(5,7);
  if(S.cmpMode==='yoy'){
    const a=YMS.map((m,i)=>+m.slice(0,4)===py?i:-1).filter(i=>i>=0);
    const b=YMS.map((m,i)=>+m.slice(0,4)===cy?i:-1).filter(i=>i>=0);
    return {a,b,la:String(py),lb:String(cy)+' (to '+LASTYM.slice(5)+')'};
  }
  const a=YMS.map((m,i)=>(+m.slice(0,4)===py && +m.slice(5,7)<=lastIdx)?i:-1).filter(i=>i>=0);
  const b=YMS.map((m,i)=>(+m.slice(0,4)===cy && +m.slice(5,7)<=lastIdx)?i:-1).filter(i=>i>=0);
  return {a,b,la:`${py} Jan–${LASTYM.slice(5)}`,lb:`${cy} Jan–${LASTYM.slice(5)}`};
}
function renderChange(){
  const {a,b,la,lb}=windows();
  const sa=new Set(a), sb=new Set(b);
  const dim=S.cmpDim, idx=dim==='p'?1:dim==='co'?2:3;
  const lab=dim==='p'?(i=>pn(i)):dim==='co'?(i=>eName(i)):(i=>iName(i));
  const A=new Map(), B=new Map();
  let ta=0,tb=0;
  for(const r of P.facts){
    if(S.p!=='all'&&dim!=='p'&&PRT[r[1]]!==S.p) continue;
    const k=lab(r[idx]);
    if(sa.has(r[0])){ A.set(k,(A.get(k)||0)+r[4]); ta+=r[4]; }
    else if(sb.has(r[0])){ B.set(k,(B.get(k)||0)+r[4]); tb+=r[4]; }
  }
  const keys=[...new Set([...A.keys(),...B.keys()])];
  let items=keys.map(k=>({k,v:((B.get(k)||0)-(A.get(k)||0))/1e6})).filter(d=>Math.abs(d.v)>0.001);
  items.sort((x,y)=>Math.abs(y.v)-Math.abs(x.v));
  if(items.length>9){ const rest=items.slice(9).reduce((s,d)=>s+d.v,0);
    items=items.slice(0,9); if(Math.abs(rest)>0.001) items.push({k:'其他 Other',v:rest}); }
  const el=document.getElementById('chWaterfall');
  el.innerHTML=waterfall(items, ta/1e6, {w:900,h:330,startLab:la,endLab:lb});
  bindTip(el);
  document.getElementById('wfTitle').textContent=`${la} → ${lb}`;
  const dd=(tb-ta)/1e6, pc=ta>0?(tb/ta-1)*100:0;
  document.getElementById('wfSub').innerHTML=
    `净变化 <b>${dd>=0?'+':''}${dd.toFixed(2)} Mt</b> (${pc>=0?'+':''}${pc.toFixed(1)}%) · 单位 Mt · 按${dim==='p'?'目的地':dim==='co'?'矿商':'买家'}分解`;
  document.getElementById('wfNote').innerHTML=
   `<b>读法 How to read.</b> 这是申报吨位的变化分解，不是矿山产量的变化分解。
    镜像数据覆盖率逐年提升，因此正向贡献中含有相当一部分"统计覆盖改善"而非"实物增量"。
    ${S.cmpMode==='yoy'?`注意本年仅到 ${LASTYM}，与完整上一年并非同期，口径对比请用 "YTD vs same period"。`:''}
    <span style="color:var(--mut)">This decomposes declared tonnage, not mine output. Mirror-data coverage has improved
    year on year, so part of every positive contribution is statistical, not physical.</span>`;

  // seasonality
  const byYM={}; for(const r of P.facts){ if(S.p!=='all'&&PRT[r[1]]!==S.p) continue;
    byYM[YMS[r[0]]]=(byYM[YMS[r[0]]]||0)+r[4]; }
  const yrs=YEARS.slice(-4);
  const ser=yrs.map((y,i)=>({k:String(y),hi:y===YEARS[YEARS.length-1],
    c:y===YEARS[YEARS.length-1]?PAL[0]:['#c9ccd1','#8a929c','#2f6fed'][i]||PAL[5],
    v:Array.from({length:12},(_,m)=>(byYM[`${y}-${String(m+1).padStart(2,'0')}`]||0)/1e6)}));
  const se=document.getElementById('chSeason');
  se.innerHTML=seasonal(ser,{w:560,h:270});
  bindTip(se);
  document.getElementById('lgSeason').innerHTML=ser.map(s=>
    `<span><i style="background:${s.c}"></i>${s.k}</span>`).join('');
  document.getElementById('seasNote').innerHTML=
    `单位 Mt。阴影为 11–3 月雨季。${M.last_partial?`${LASTYM} 为部分月（至 ${LASTDAY}），曲线末端不可与整月比较。`:`${LASTYM} 数据至 ${LASTDAY||'月末'}。`}`;

  // premium / discount
  const rows=facts({skipP:true});
  const nat=sum(rows); const dd2=byDim(rows,1,i=>pn(i)).filter(d=>d.t>=nat.t*0.005 && d.px>0);
  const items2=dd2.map(d=>({k:d.k,v:d.px-nat.px,t:d.t,px:d.px}));
  const pe=document.getElementById('chPrem');
  pe.innerHTML=items2.length?diverge(items2,{w:560,left:118}):'<div class="empty">No destination clears the 0.5% threshold.</div>';
  bindTip(pe);
  document.getElementById('premNote').innerHTML=
   `全国加权均价 <b>$${nat.px.toFixed(1)}/t</b>。价差主要反映<b>品位与贸易条件混合</b>，不是同品位的价格差：
    印尼方向以腐泥土矿为主、中国方向以褐铁矿为主（见"品位结构"页）。
    <span style="color:var(--mut)">The spread is a grade-and-terms composite, not a like-for-like price difference.</span>`;
}

/* ===================== MAP ===================== */
function drawMap(){
  const rows=facts({skipP:true});
  const agg=byDim(rows,1,i=>PRT[i]); const MP={}; agg.forEach(d=>MP[d.k]=d);
  const Y={};
  if(S.mapmode==='yoy'){
    const {a,b}=windows(); const sa=new Set(a), sb=new Set(b);
    const A={},B={};
    for(const r of P.facts){ const k=PRT[r[1]];
      if(sa.has(r[0])) A[k]=(A[k]||0)+r[4]; else if(sb.has(r[0])) B[k]=(B[k]||0)+r[4]; }
    for(const k of new Set([...Object.keys(A),...Object.keys(B)]))
      Y[k]=(A[k]>0)?((B[k]||0)/A[k]-1):((B[k]>0)?1:0);
  }
  const vals=agg.map(d=>d.t), mx=Math.max(...vals,1);
  const pxs=agg.filter(d=>d.px>0).map(d=>d.px);
  const pmn=Math.min(...pxs,1e9), pmx=Math.max(...pxs,0);
  let s=`<g id="mapG">`;
  s+=`<rect x="0" y="0" width="${MW}" height="${MH}" fill="var(--ocean)"/>`;
  for(const a3 in PATHS){
    const d=MP[a3]; let fill='var(--nodata)';
    if(d){
      if(S.mapmode==='vol') fill=volColor(Math.sqrt(d.t/mx));
      else if(S.mapmode==='px') fill=d.px>0?pxColor(pmx>pmn?(d.px-pmn)/(pmx-pmn):0.5):'var(--nodata)';
      else fill=yoyColor(Math.max(-1,Math.min(1,Y[a3]||0)));
    }
    const tipTxt = d ? `<b>${P.pname[a3]||a3}</b><br>${fmtMt(d.t)} Mt · ${pct(d.t/(agg.reduce((x,y)=>x+y.t,0)||1))}<br>`
        +`<span class='tr'>$${d.px.toFixed(1)}/t · ${d.n} cargoes`+(S.mapmode==='yoy'&&Y[a3]!==undefined?` · YoY ${(100*Y[a3]).toFixed(0)}%`:'')+`</span>`
      : `<b>${P.pname[a3]||a3}</b><br><span class='tr'>no recorded cargoes</span>`;
    s+=`<path class="cty${d?' has':''}" d="${PATHS[a3]}" fill="${fill}" data-tip="${tipTxt}"${d?` data-click="${a3}"`:''}/>`;
  }
  if(S.arcs){
    const o=CENT['PHL'];
    const ox=mx_(o[0],o[1]), oy=my_(o[1]);
    agg.slice(0,8).forEach(d=>{ const c=CENT[d.k]; if(!c||d.k==='PHL') return;
      const x=mx_(c[0],c[1]), y=my_(c[1]);
      const cxm=(ox+x)/2, cym=(oy+y)/2-Math.abs(x-ox)*0.22-18;
      s+=`<path class="arc" d="M${ox},${oy}Q${cxm},${cym} ${x},${y}" stroke-width="${(0.8+3.4*Math.sqrt(d.t/mx)).toFixed(2)}"/>`;
      s+=`<circle class="hub" cx="${x}" cy="${y}" r="${(2+3.6*Math.sqrt(d.t/mx)).toFixed(2)}" data-tip="<b>${P.pname[d.k]||d.k}</b><br>${fmtMt(d.t)} Mt"/>`;
    });
    s+=`<circle class="hub" cx="${ox}" cy="${oy}" r="5" data-tip="<b>Philippines</b><br>origin"/>`;
  }
  s+=`</g>`;
  const box=document.getElementById('chMap');
  box.innerHTML=`<svg viewBox="0 0 ${MW} ${MH}" id="mapSvg">${s}</svg>`;
  bindTip(box);
  applyView();
  box.querySelectorAll('[data-click]').forEach(n=>n.addEventListener('click',()=>{
    S.p = S.p===n.dataset.click?'all':n.dataset.click; syncControls(); renderAll(); }));
  const lbl={vol:'出口量 Volume',px:'均价 Avg $/t',yoy:'同比 YoY'}[S.mapmode];
  const ramp = S.mapmode==='vol'?[0,.25,.5,.75,1].map(u=>volColor(u))
    : S.mapmode==='px'?[0,.25,.5,.75,1].map(u=>pxColor(u))
    : [-1,-.5,0,.5,1].map(u=>yoyColor(u));
  document.getElementById('mapleg').innerHTML=
    `${lbl}<div class="sc">${ramp.map(c=>`<i style="background:${c}"></i>`).join('')}</div>`+
    (S.mapmode==='vol'?`0 – ${fmtMt(mx)} Mt`:S.mapmode==='px'?`$${pmn.toFixed(0)} – $${pmx.toFixed(0)}/t`:'−100% ~ +100%');
  document.getElementById('mapcov').innerHTML=
    `<span class="cov">${agg.length} destination${agg.length===1?'':'s'} recorded</span>`;

  // destination share over time
  const bs=buckets();
  const top=agg.slice(0,5).map(d=>d.k), keep=new Set(top);
  const map=seriesByB(facts({skipP:true}),1,i=>keep.has(PRT[i])?pn(i):'其他 Other');
  const series=[...top.map(k=>pn(PRT.indexOf(k))),'其他 Other'].filter(k=>map.has(k))
    .map((k,i)=>({k,v:map.get(k),c:PAL[i%PAL.length],off:!!S.muted['d'+k]}));
  const dt=document.getElementById('chDestTime');
  dt.innerHTML=stack(bs,series,{w:1180,h:260,p100:true});
  bindTip(dt);
  document.getElementById('lgDestTime').innerHTML=series.map(s=>
    `<span class="${s.off?'off':''}" data-mute2="${esc(s.k)}"><i style="background:${s.c}"></i>${esc(s.k)}</span>`).join('');
  document.getElementById('lgDestTime').querySelectorAll('[data-mute2]').forEach(n=>
    n.addEventListener('click',()=>{ S.muted['d'+n.dataset.mute2]=!S.muted['d'+n.dataset.mute2]; drawMap(); }));
  document.getElementById('mapnote').innerHTML=
   `<b>两个买家，一个市场 Two buyers, one market.</b> 菲律宾镍矿出口实际上只有两个有意义的去向：中国与印尼。
    日本、韩国合计长期不足 1%。印尼从 2023 年的近乎为零升至当前的约三成，是过去三年最大的结构性变化；
    驱动因素（印尼国内 RKAB 配额与品位下滑、HPAL/RKEF 新增产能的矿石缺口）本平台未作核实，引用前请与印尼端数据交叉验证。
    <span style="color:var(--mut)">Japan and Korea together have never reached 1%. Indonesia's rise from almost nothing in 2023 is the
    structural story; the driver is not verified here.</span>`;
}

/* ===================== FLOWS ===================== */
function renderFlows(){
  const ms=buckets(), rows=facts({skipP:true});
  const dests=byDim(rows,1,i=>pn(i)).slice(0,6).map(d=>d.k);
  const cell={};
  for(const r of rows){ const k=pn(r[1]), kk=keep(k); const key=bucketOf(r[0])+'|'+kk;
    const c=cell[key]||(cell[key]={t:0,u:0,n:0,pt:0}); c.t+=r[4]; c.u+=r[5]; c.n++; c.pt+=r[9]; }
  function keep(k){ return dests.includes(k)?k:'其他 Other'; }
  const cols=[...dests,'其他 Other'];
  const met=S.fmet;
  const fmtCell=c=>{ if(!c||!c.t) return '<span style="color:var(--mut3)">—</span>';
    if(met==='t') return fmtMt(c.t);
    if(met==='usd') return '$'+(c.u/1e6).toFixed(1)+'m';
    return c.pt>0?'$'+(c.u/c.pt).toFixed(1):'<span style="color:var(--mut3)">n/a</span>'; };
  let h=`<thead><tr><th>${ {m:'月份 Month',q:'季度 Quarter',y:'年份 Year'}[S.gran] }</th>`+cols.map(c=>`<th class="num">${esc(c)}</th>`).join('')
    +`<th class="num">合计 Total</th></tr></thead><tbody>`;
  for(let i=ms.length-1;i>=0;i--){
    const m=ms[i]; let tt=0,tu=0;
    let tp=0;
    const tds=cols.map(c=>{ const x=cell[m+'|'+c]; if(x){tt+=x.t;tu+=x.u;tp+=x.pt;} return `<td class="num">${fmtCell(x)}</td>`; }).join('');
    const totc={t:tt,u:tu,pt:tp};
    h+=`<tr><td class="nm">${m}${bucketFlag(m)}</td>${tds}<td class="num"><b>${fmtCell(totc)}</b></td></tr>`;
  }
  document.getElementById('tblFlows').innerHTML=h+'</tbody>';
  document.getElementById('flowsFoot').innerHTML=
    `单位：Volume = Mt，Value = USD m，Unit price = USD/t（加权）。${M.incoterm[0][1]} of ${M.rows_used} cargoes are FOB; `+
    `the remainder mix CIF/CFR/DDP/EXW, so cross-destination price comparison is not on a fully consistent basis.`
    + (M.last_partial?` ${LASTYM} is a partial month (to ${LASTDAY}).`:'')
    + (S.gran!=='m'?` 标记 part-window 的桶被当前筛选区间截断，不是发运下滑。A bucket marked part-window is cut by the date filter, not a drop in shipments.`:'');
  renderPivot();
}

/* ===================== MINER × DESTINATION PIVOT =====================
   v3's one genuinely better tool: who ships where, in one grid. The month × destination
   matrix above answers "when"; this answers "who". Destination columns are the top four
   in the current window, so the grid follows the data instead of hard-coding China/Indonesia. */
function pivotData(){
  let rows=facts({skipP:true, skipCo:true});
  /* a single period, v3-style: the picker narrows this table only, so the rest of the
     platform keeps the window you set in the filter bar and stays comparable. */
  if(S.pvp!=='all') rows=rows.filter(r=>bucketOf(r[0])===S.pvp);
  const tops=byDim(rows,1,i=>pn(i)).slice(0,4).map(d=>d.k);
  const kept=new Set(tops), cols=[...tops,'其他 Other'];
  const m=new Map();
  for(const r of rows){
    const k=eName(r[2]); let d=m.get(k);
    if(!d){ d={k,t:0,u:0,n:0,pt:0,c:{}}; for(const c of cols) d.c[c]={t:0,u:0,pt:0,px:0}; m.set(k,d); }
    const x=d.c[kept.has(pn(r[1]))?pn(r[1]):'其他 Other'];
    x.t+=r[4]; x.u+=r[5]; x.pt+=r[9];
    d.t+=r[4]; d.u+=r[5]; d.n++; d.pt+=r[9];
  }
  const a=[...m.values()];
  a.forEach(d=>{ d.px=d.pt>0?d.u/d.pt:0;
    for(const c of cols){ const x=d.c[c]; x.px=x.pt>0?x.u/x.pt:0;
      d['v_'+c]=x.t; d['u_'+c]=x.u; d['p_'+c]=x.px>0?x.px:null; } });
  return {cols,rows:a};
}
/* the picker follows the granularity switch: on 季 Q it lists quarters, on 年 Y years */
function pvList(){ return buckets().slice().reverse(); }   // newest first
function pvStep(dir){                                       // dir > 0 = later
  const bs=pvList();
  if(!bs.length) return;
  if(S.pvp==='all'){ S.pvp=bs[0]; return renderPivot(); }
  let i=bs.indexOf(S.pvp);
  if(i<0){ S.pvp='all'; return renderPivot(); }
  i = dir>0 ? i-1 : i+1;
  if(i<0 || i>=bs.length) return;
  S.pvp=bs[i]; renderPivot();
}
function renderPivot(){
  const bs=pvList();
  /* the window or the granularity may have moved under a selected period */
  if(S.pvp!=='all' && !bs.includes(S.pvp)) S.pvp='all';
  const sel=document.getElementById('pvPeriod');
  if(sel){
    sel.innerHTML=`<option value="all">全区间 Whole window</option>`
      + bs.map(b=>`<option value="${esc(b)}"${b===S.pvp?' selected':''}>${esc(b)}${bucketPartial(b)?' · partial':bucketClipped(b)?' · part-window':''}</option>`).join('');
    const i=bs.indexOf(S.pvp);
    document.getElementById('pvNext').disabled = (S.pvp!=='all' && i<=0);
    document.getElementById('pvPrev').disabled = (S.pvp!=='all' && i>=bs.length-1);
  }
  const {cols,rows}=pivotData(), met=S.fmet;
  const cell=x=>{ if(!x||!x.t) return '<span style="color:var(--mut3)">—</span>';
    if(met==='t')   return fmtMt(x.t);
    if(met==='usd') return '$'+(x.u/1e6).toFixed(1)+'m';
    return x.pt>0 ? '$'+x.px.toFixed(1) : '<span style="color:var(--mut3)">n/a</span>'; };
  const pfx = met==='t'?'v_' : met==='usd'?'u_' : 'p_';
  const C=[{h:'矿商 Miner',k:'k',cls:'nm',f:d=>esc(d.k)}];
  for(const c of cols) C.push({h:esc(c),k:pfx+c,num:1,f:d=>cell(d.c[c])});
  C.push({h:'合计 Total',k:(met==='px'?'px':met==='usd'?'u':'t'),num:1,cls:'tot',
          sv:(met==='px'?(d=>d.px>0?d.px:null):null),
          f:d=>`<b>${cell({t:d.t,u:d.u,pt:d.pt,px:d.px})}</b>`});
  C.push({h:'船次',k:'n',num:1,f:d=>d.n});
  tbl('tblPivot', C, rows, {rank:1, sort:(met==='px'?'px':met==='usd'?'u':'t'),
    rowAttr:d=>` style="cursor:pointer" data-m="${esc(d.k)}"`,
    after:el=>el.querySelectorAll('[data-m]').forEach(n=>
      n.addEventListener('click',()=>openMiner(n.dataset.m)))});
  const T=rows.reduce((s,d)=>({t:s.t+d.t,u:s.u+d.u,n:s.n+d.n,pt:s.pt+d.pt}),{t:0,u:0,n:0,pt:0});
  const px=T.pt>0?T.u/T.pt:0;
  const plab = S.pvp==='all' ? `${YMS[S.m0]} – ${YMS[S.m1]}`
             : `${S.pvp}${bucketPartial(S.pvp)?' · partial':bucketClipped(S.pvp)?' · part-window':''}`;
  document.getElementById('pvTotal').innerHTML=
    `<span class="ptot"><span class="lb">${esc(plab)}</span>`
   +`<b>${fmtMt(T.t)}</b> Mt<span class="sep">·</span>$<b>${(T.u/1e6).toFixed(0)}</b>m`
   +`<span class="sep">·</span>$<b>${px.toFixed(1)}</b>/t<span class="sep">·</span><b>${T.n}</b> cargoes</span>`;
  document.getElementById('pvCount').innerHTML=
    `<span class="cov">${rows.length} miner${rows.length===1?'':'s'} × ${cols.length} destinations`
   +`${S.pvp==='all'?'':' · single period'}</span>`;
}

/* ===================== GRADE ===================== */
function gradeRows(){ return facts({skipBand:true}).filter(r=>r[7]>0); }
function renderGrade(){
  const g=gradeRows(), all=facts({skipBand:true});
  const gt=g.reduce((s,r)=>s+r[4],0), at=all.reduce((s,r)=>s+r[4],0)||1;
  document.getElementById('gradecov').innerHTML=
    `<span class="cov">declared on ${pctc(gt/at)} of tonnage · ${g.length} cargoes · ${M.grade_miners} miners</span>`;
  document.getElementById('gradenote').innerHTML=
   `<b>覆盖率警告 Coverage warning.</b> 全样本中仅 <b>${pct(M.grade_share)}</b> 的吨位在报关描述里申报了镍品位，
    且申报行为高度集中于 <b>${M.grade_miners}</b> 家矿商——其余主要矿商几乎从不申报。
    因此<b>本页不能用于推算菲律宾全国品位结构</b>，它描述的是"会申报品位的那部分货"。
    <span style="color:var(--mut)">Only ${pct(M.grade_share)} of tonnage declares a Ni grade, and declaration is a habit of a
    handful of miners rather than a random sample. This page describes the cargoes that declare, not the national mix.</span>`;

  // band distribution
  const bd=new Array(BANDS.length).fill(0);
  for(const r of g) if(r[6]>=0) bd[r[6]]+=r[4];
  const data=BANDS.map((b,i)=>({k:b,t:bd[i],usd:0,px:0}));
  const gsum={}; for(const r of g){ if(r[6]<0)continue; const o=gsum[r[6]]||(gsum[r[6]]={t:0,u:0,pt:0}); o.t+=r[4]; o.u+=r[5]; o.pt+=r[9]; }
  data.forEach((d,i)=>{ const o=gsum[i]; if(o&&o.pt){ d.usd=o.u; d.px=o.u/o.pt; } });
  const be=document.getElementById('chBands');
  be.innerHTML=hbars(data.filter(d=>d.t>0),{top:9,w:520,left:210,rowH:26,
    tip:d=>`${fmtMt(d.t)} Mt · ${pct(d.t/(gt||1))}<br><span class='tr'>$${d.px.toFixed(1)}/t</span>`});
  bindTip(be);
  // bimodality boxes
  const lim=bd[0]+bd[1], sap=bd[3]+bd[4], tr=bd[2];
  document.getElementById('bimodBox').innerHTML=
    `<div class="bx"><div class="t">褐铁矿 Limonite &lt;1.0%</div><div class="v">${pct(lim/(gt||1))}</div>
      <div class="s">${fmtMt(lim)} Mt · HPAL / 低镍高铁路线</div></div>
     <div class="bx"><div class="t">过渡 Transition</div><div class="v">${pct(tr/(gt||1))}</div>
      <div class="s">${fmtMt(tr)} Mt</div></div>
     <div class="bx"><div class="t">腐泥土 Saprolite ≥1.3%</div><div class="v">${pct(sap/(gt||1))}</div>
      <div class="s">${fmtMt(sap)} Mt · RKEF / NPI 路线</div></div>`;

  // grade by destination
  const dests=byDim(g,1,i=>pn(i)).slice(0,5).map(d=>d.k);
  const ser=BANDS.map((b,bi)=>({k:b,c:PAL[bi%PAL.length],
    v:dests.map(dk=>g.filter(r=>pn(r[1])===dk&&r[6]===bi).reduce((s,r)=>s+r[4],0))}));
  const gd=document.getElementById('chGradeDest');
  /* destinations are categories, not a continuum -- an area chart here would draw a slope
     between China and Indonesia that means nothing. Stacked bars, one per destination. */
  gd.innerHTML=stackBars(dests,ser.filter(s=>s.v.some(v=>v>0)),{w:520,h:250});
  bindTip(gd);
  document.getElementById('lgGradeDest').innerHTML=ser.filter(s=>s.v.some(v=>v>0))
    .map(s=>`<span><i style="background:${s.c}"></i>${esc(s.k.split(' ')[0])}</span>`).join('');

  // scatter Ni vs price
  const pts=g.filter(r=>r[5]>0&&r[9]>0).map(r=>({x:r[7],y:r[5]/r[9],r:r[4],
    n:eName(r[2])+' → '+pn(r[1])+' · '+YMS[r[0]], c:PRT[r[1]]==='IDN'?PAL[1]:PAL[0]}));
  const sc=document.getElementById('chScatter');
  sc.innerHTML=scatterNi(pts,{w:560,h:300});
  bindTip(sc);
  // correlation + medians
  const med=a=>{ const s=[...a].sort((x,y)=>x-y); return s.length?s[Math.floor(s.length/2)]:0; };
  const cn=g.filter(r=>PRT[r[1]]==='CHN'), idn=g.filter(r=>PRT[r[1]]==='IDN');
  const wavg=a=>{ const t=a.reduce((s,r)=>s+r[4],0); return t?a.reduce((s,r)=>s+r[7]*r[4],0)/t:0; };
  const wpx=a=>{ const t=a.reduce((s,r)=>s+r[9],0); return t?a.reduce((s,r)=>s+r[5],0)/t:0; };
  document.getElementById('scatNote').innerHTML=
   `<b style="color:var(--red)">中国 China</b> 均 <b>${wavg(cn).toFixed(2)}% Ni</b>（中位 ${med(cn.map(r=>r[7])).toFixed(2)}），实现 $${wpx(cn).toFixed(1)}/t · ${cn.length} 票；
    <b style="color:${PAL[1]}">印尼 Indonesia</b> 均 <b>${wavg(idn).toFixed(2)}% Ni</b>（中位 ${med(idn.map(r=>r[7])).toFixed(2)}），实现 $${wpx(idn).toFixed(1)}/t · ${idn.length} 票。
    两家互不相关的矿商各自呈现同一方向，且价格与品位相互印证：<b>菲律宾把褐铁矿发往中国、把腐泥土矿发往印尼</b>。
    这与"印尼 RKEF 产能缺高品位矿、国内 RKAB 供应不足"一致，但本平台未核实该因果，仅陈述数据方向。
    <span style="color:var(--mut)">Two unrelated miners show the same direction and price corroborates grade. The causal story is not verified here.</span>`;

  // who declares
  const dec=byDim(g,2,i=>eName(i));
  const ge=document.getElementById('chGradeConc');
  ge.innerHTML=hbars(dec,{top:8,w:520,left:180,
    tip:d=>`${fmtMt(d.t)} Mt declared · ${d.n} cargoes`});
  bindTip(ge);
}
/* 100% stacked bars for CATEGORICAL x (destinations, miners) — never an area chart */
function stackBars(cats, series, opt={}){
  const W=opt.w||520, H=opt.h||250, L=46,R=12,TP=12,B=34;
  const iw=W-L-R, ih=H-TP-B;
  if(!cats.length) return '<div class="empty">No data.</div>';
  const tot=cats.map((_,i)=>series.reduce((a,s)=>a+(s.v[i]||0),0));
  const bw=iw/cats.length;
  let s='';
  for(let i=0;i<=4;i++){ const y=TP+ih*i/4;
    s+=`<line class="gl" x1="${L}" y1="${y}" x2="${W-R}" y2="${y}"/>`
      +T(L-6,y+3.5,(100*(4-i)/4).toFixed(0)+'%','ax','end'); }
  cats.forEach((c,i)=>{
    let acc=0;
    const x=L+i*bw+bw*0.18, w=bw*0.64;
    series.forEach(se=>{
      const v=tot[i]>0?(se.v[i]||0)/tot[i]:0; if(v<=0) return;
      const y1=TP+ih-ih*acc, y0=TP+ih-ih*(acc+v);
      s+=`<rect x="${x.toFixed(1)}" y="${y0.toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(0.6,y1-y0).toFixed(1)}"
          fill="${se.c}" opacity=".85"
          data-tip="<b>${esc(c)}</b><br>${esc(se.k)}<br>${fmtMt(se.v[i])} Mt · ${pct(v)}"/>`;
      acc+=v;
    });
    s+=T(L+i*bw+bw/2, H-16, c.length>12?c.slice(0,11)+'…':c, 'axb','middle');
    s+=T(L+i*bw+bw/2, H-4, fmtMt(tot[i])+' Mt', 'ax','middle');
  });
  return svg(W,H,s);
}

function scatterNi(pts,opt={}){
  const W=opt.w||560,H=opt.h||300,L=48,R=14,TP=12,B=36,iw=W-L-R,ih=H-TP-B;
  if(!pts.length) return '<div class="empty">No declared-grade cargoes in this selection.</div>';
  const xmin=0.4,xmax=1.8, ymin=0, ymax=nMax(Math.max(...pts.map(p=>p.y),1));
  const X=v=>L+iw*(v-xmin)/(xmax-xmin), Y=v=>TP+ih-ih*(v-ymin)/(ymax-ymin||1);
  const rmax=Math.max(...pts.map(p=>p.r),1);
  let s='';
  for(let i=0;i<=5;i++){ const y=TP+ih*i/5;
    s+=`<line class="gl" x1="${L}" y1="${y}" x2="${W-R}" y2="${y}"/>`
      +T(L-6,y+3.5,'$'+(ymax-(ymax-ymin)*i/5).toFixed(0),'ax','end'); }
  for(let i=0;i<=7;i++){ const v=xmin+(xmax-xmin)*i/7;
    s+=T(X(v),H-12,v.toFixed(1)+'%','ax','middle'); }
  s+=`<rect x="${X(xmin)}" y="${TP}" width="${X(1.0)-X(xmin)}" height="${ih}" fill="${PAL[0]}" opacity=".04"/>`;
  s+=`<rect x="${X(1.3)}" y="${TP}" width="${X(xmax)-X(1.3)}" height="${ih}" fill="${PAL[1]}" opacity=".05"/>`;
  s+=T(X(0.7),TP+12,'褐铁矿 Limonite','ax','middle')+T(X(1.55),TP+12,'腐泥土 Saprolite','ax','middle');
  pts.forEach(p=>{ s+=`<circle cx="${X(Math.max(xmin,Math.min(xmax,p.x)))}" cy="${Y(p.y)}" r="${(2+5*Math.sqrt(p.r/rmax)).toFixed(1)}"
    fill="${p.c}" opacity=".34" stroke="${p.c}" stroke-width=".6" stroke-opacity=".8"
    data-tip="<b>${esc(p.n)}</b><br>Ni ${p.x}% · $${p.y.toFixed(1)}/t<br><span class='tr'>${fmtMt(p.r)} Mt</span>"/>`; });
  s+=T(L,H-1,'Ni grade (%) — bubble = cargo tonnage','ax','start');
  return svg(W,H,s);
}

/* ===================== MINERS ===================== */
function minerList(){
  const rows=facts({skipCo:true});
  let a=byDim(rows,2,i=>eName(i));
  if(S.shq){ const q=S.shq.toLowerCase(); a=a.filter(d=>d.k.toLowerCase().includes(q)); }
  const k=S.shsort;
  a.sort((x,y)=> k==='a'? x.k.localeCompare(y.k) : k==='px'? y.px-x.px : k==='n'? y.n-x.n : y.t-x.t);
  return a;
}
function renderMiners(){
  const a=minerList(), mx=Math.max(...a.map(d=>d.t),1);
  // never open an empty right pane: default to the largest miner in the current window
  if((!S.shsel || !a.some(d=>d.k===S.shsel)) && a.length) S.shsel=a[0].k;
  document.getElementById('shScroll').innerHTML = a.length? a.map((d,i)=>
    `<div class="shrow${S.shsel===d.k?' sel':''}" data-m="${esc(d.k)}">
       <span class="rk">${i+1}</span>
       <span class="nmw"><b class="n1">${esc(d.k)}</b><span class="n2">${d.n} cargoes · $${d.px.toFixed(1)}/t</span></span>
       <span class="vv">${fmtMt(d.t)}<small>Mt</small></span>
       <span class="mag" style="width:${(100*d.t/mx).toFixed(1)}%"></span>
     </div>`).join('') : '<div class="empty">No miner matches.</div>';
  document.getElementById('shScroll').querySelectorAll('[data-m]').forEach(n=>
    n.addEventListener('click',()=>{ S.shsel=n.dataset.m; renderMiners(); }));
  renderMinerDetail();
}
function renderMinerDetail(){
  const box=document.getElementById('shDetail');
  if(!S.shsel){ box.innerHTML='<div class="card"><div class="empty">左侧选择一家矿商查看画像<br>Select a miner to open its profile</div></div>'; return; }
  const nm=S.shsel, rows=facts({skipCo:true}).filter(r=>eName(r[2])===nm);
  if(!rows.length){ box.innerHTML='<div class="card"><div class="empty">No cargoes in the current filter window.</div></div>'; return; }
  const a=sum(rows), ms=monthsIn();
  const dests=byDim(rows,1,i=>pn(i)), buyers=byDim(rows,3,i=>iName(i));
  const mt=new Array(ms.length).fill(0), mu=new Array(ms.length).fill(0), mp=new Array(ms.length).fill(0);
  for(const r of rows){ mt[r[0]-S.m0]+=r[4]; mu[r[0]-S.m0]+=r[5]; mp[r[0]-S.m0]+=r[9]; }
  const gr=rows.filter(r=>r[7]>0);
  const gw=gr.length? gr.reduce((s,r)=>s+r[7]*r[4],0)/gr.reduce((s,r)=>s+r[4],0) : 0;
  const share=a.t/(sum(facts({skipCo:true})).t||1);
  const first=YMS[Math.min(...rows.map(r=>r[0]))], last=YMS[Math.max(...rows.map(r=>r[0]))];
  box.innerHTML=
   `<div class="shhead"><h2>${esc(nm)}</h2>
      <div class="sub"><span><b>${fmtMt(a.t)} Mt</b> · ${pct(share)} of window</span>
        <span class="sep">·</span><span>${a.n} cargoes</span>
        <span class="sep">·</span><span>$${a.px.toFixed(1)}/t</span>
        <span class="sep">·</span><span>${first} → ${last}</span>
        ${gw?`<span class="sep">·</span><span>declared Ni <b>${gw.toFixed(2)}%</b> (${gr.length} cargoes)</span>`
            :`<span class="sep">·</span><span style="color:var(--mut3)">no declared grade</span>`}</div></div>
    <div class="grid g2">
      <div class="card"><h3>Monthly shipments</h3><div class="csub">月度发运 · bars = Mt, line = USD/t</div>
        <div id="mdM"></div></div>
      <div class="card"><h3>Destinations</h3><div class="csub">目的地结构</div><div id="mdD"></div></div>
    </div>
    <div class="card" style="margin-top:16px"><h3>Buyers</h3>
      <div class="csub">该矿商的买家明细 · click a buyer to filter the whole platform</div>
      <div class="tw"><table id="mdB"></table></div></div>`;
  const e1=document.getElementById('mdM');
  e1.innerHTML=combo(ms,mt.map(v=>v/1e6),mt.map((v,i)=>mp[i]>0?mu[i]/mp[i]:0),{w:560,h:230});
  bindTip(e1);
  const e2=document.getElementById('mdD');
  e2.innerHTML=donut(dests.slice(0,6),{w:300,h:230});
  bindTip(e2);
  const tb=buyers.reduce((s,d)=>s+d.t,0)||1;
  document.getElementById('mdB').innerHTML=
   `<thead><tr><th>#</th><th>买家 Buyer</th><th class="num">吨位</th><th class="num">份额</th><th class="num">$/t</th><th class="num">船次</th></tr></thead><tbody>`
   + buyers.slice(0,25).map((d,i)=>`<tr style="cursor:pointer" data-b="${esc(d.k)}"><td>${i+1}</td><td class="nm">${esc(d.k)}</td>`
     +`<td class="num">${fmtMt(d.t)} Mt</td><td class="num">${pct(d.t/tb)}</td><td class="num">$${d.px.toFixed(1)}</td><td class="num">${d.n}</td></tr>`).join('')
   + '</tbody>';
  document.getElementById('mdB').querySelectorAll('[data-b]').forEach(n=>
    n.addEventListener('click',()=>{ S.bu=n.dataset.b; syncControls(); renderAll(); }));
}
function openMiner(nm){ S.shsel=nm; go('miners'); }

/* ===================== BUYERS ===================== */
function renderBuyers(){
  const rows=facts({skipBu:true});
  const a=byDim(rows,3,i=>iName(i)), tot=a.reduce((s,d)=>s+d.t,0)||1;
  document.getElementById('buycov').innerHTML=`<span class="cov">${a.length} buyers in window</span>`;
  const be=document.getElementById('chBuyers');
  be.innerHTML=hbars(a,{top:15,w:560,left:200,click:1,clickV:d=>d.k});
  bindTip(be);
  be.querySelectorAll('[data-click]').forEach(n=>n.addEventListener('click',()=>{
    S.bu = S.bu===n.dataset.click?'all':n.dataset.click; syncControls(); renderAll(); }));
  const le=document.getElementById('chLorenz');
  le.innerHTML=lorenz(a.map(d=>d.t),{w:330,h:250});
  bindTip(le);
  const top3=a.slice(0,3).reduce((s,d)=>s+d.t,0)/tot, top10=a.slice(0,10).reduce((s,d)=>s+d.t,0)/tot;
  document.getElementById('lorNote').innerHTML=
   `前 3 大买家合计 <b>${pct(top3)}</b>，前 10 大 <b>${pct(top10)}</b>，共 ${a.length} 个买家实体。
    买家集中度远高于矿商端——这是菲律宾镍矿贸易的结构特征：卖方分散、买方（中资贸易商与印尼冶炼厂采购平台）高度集中。
    <span style="color:var(--mut)">Buy-side concentration runs well above sell-side: many miners, few buyers.</span>`;
  const supOf=new Map();
  a.forEach(d=>{ d.sh=d.t/tot;
    supOf.set(d.k, byDim(rows.filter(r=>iName(r[3])===d.k),2,x=>eName(x)).slice(0,2).map(x=>x.k).join(', ')); });
  tbl('tblBuy',[
    {h:'买家 Buyer',k:'k',cls:'nm',f:d=>esc(d.k)},
    {h:'吨位 Volume',k:'t',num:1,f:d=>fmtMt(d.t)+' Mt'},
    {h:'份额',k:'sh',num:1,f:d=>pct(d.sh)},
    {h:'均价 $/t',k:'px',num:1,t:'priced tonnage only',sv:d=>d.px>0?d.px:null,f:d=>d.px>0?'$'+d.px.toFixed(1):'<span style="color:var(--mut3)">n/a</span>'},
    {h:'船次',k:'n',num:1,f:d=>d.n},
    {h:'主要来源 Top miners',k:'sup',cls:'sup',f:d=>esc(supOf.get(d.k)||'')},
  ], a, {rank:1, sort:'t', limit:80,
    rowAttr:d=>` style="cursor:pointer" data-b="${esc(d.k)}"`,
    after:el=>el.querySelectorAll('[data-b]').forEach(n=>
      n.addEventListener('click',()=>{ S.bu=n.dataset.b; syncControls(); renderAll(); }))});
}

/* ===================== BILATERAL ===================== */
function biRows(){
  const rows=facts();
  const m=new Map();
  for(const r of rows){ const k=r[2]+'|'+r[3];
    let d=m.get(k); if(!d){ d={e:eName(r[2]),b:iName(r[3]),rel:(eGroupOf(r[2])&&eGroupOf(r[2])===iGroupOf(r[3]))?1:0,t:0,u:0,n:0,pt:0,p:{},f:r[0],l:r[0]}; m.set(k,d); }
    d.t+=r[4]; d.u+=r[5]; d.n++; d.pt+=r[9]; d.p[PRT[r[1]]]=(d.p[PRT[r[1]]]||0)+r[4];
    d.f=Math.min(d.f,r[0]); d.l=Math.max(d.l,r[0]); }
  const a=[...m.values()]; a.forEach(d=>{ d.px=d.pt>0?d.u/d.pt:0;
    d.dest=Object.entries(d.p).sort((x,y)=>y[1]-x[1])[0][0]; });
  return a.sort((x,y)=>y.t-x.t);
}
function renderBi(){
  const a=biRows(), tot=a.reduce((s,d)=>s+d.t,0)||1;
  document.getElementById('bicount').innerHTML=`<span class="cov">${a.length} active pairs</span>`;
  a.forEach(d=>{ d.sh=d.t/tot; d.fm=YMS[d.f]; d.lm=YMS[d.l]; });
  tbl('tblBi',[
    {h:'矿商 Miner',k:'e',cls:'nm',f:d=>esc(d.e)},
    {h:'买家 Buyer',k:'b',cls:'nm',f:d=>esc(d.b)},
    {h:'目的地',k:'dest',f:d=>`<span class="chip ${d.dest==='CHN'?'c-r':d.dest==='IDN'?'c-b':'c-m'}">${d.dest}</span>`},
    {h:'吨位',k:'t',num:1,f:d=>fmtMt(d.t)+' Mt'},
    {h:'份额',k:'sh',num:1,f:d=>pct(d.sh)},
    {h:'$/t',k:'px',num:1,t:'priced tonnage only',sv:d=>d.px>0?d.px:null,f:d=>d.px>0?'$'+d.px.toFixed(1):'<span style="color:var(--mut3)">n/a</span>'},
    {h:'船次',k:'n',num:1,f:d=>d.n},
    {h:'关联 Rel.',k:'rel',f:d=>d.rel?'<span class="chip c-t" title="miner and buyer map to the same parent group">关联方 related</span>':'<span style="color:var(--mut3)">–</span>'},
    {h:'首次',k:'fm',cls:'sm',f:d=>d.fm},
    {h:'最近',k:'lm',cls:'sm',f:d=>d.lm},
  ], a, {rank:1, sort:'t', limit:250});
}

/* ===================== METHOD ===================== */
function renderMethod(){
  const all=sum(P.facts);
  document.getElementById('intgBadge').innerHTML=
    `<span class="cov">${M.rows_used.toLocaleString()} of ${M.rows_raw.toLocaleString()} raw rows used</span>`;
  const cards=[
    {k:'重复记录 Duplicates removed', v:M.dup_rows, s:`${fmtMt(M.dup_t)} Mt · identical date, pair, weight, value, port and scrape batch`},
    {k:'有金额无吨位 Value-only rows', v:M.noqty_rows, s:`$${(M.noqty_usd/1e6).toFixed(0)}m dropped so they cannot distort $/t`},
    {k:'矿商名称变体 Miner variants', v:`${M.exp_var_before}→${M.exp_var_after}`, s:'consolidated into legal entities'},
    {k:'买家名称变体 Buyer variants', v:`${M.imp_var_before}→${M.imp_var_after}`, s:'the largest buyer alone appeared under 17 spellings'},
    {k:'单价异常 Unit-error values', v:M.px_bad_rows, s:`$${(M.px_bad_usd/1e6).toFixed(0)}m excluded from price — raw $${M.px_wavg_raw}/t vs corrected $${M.px_wavg_clean}/t`},
    {k:'价格口径覆盖 Price coverage', v:pctc(M.px_cov), s:'share of tonnage carrying a usable declared value'},
  ];
  document.getElementById('intgCards').innerHTML=cards.map(c=>
    `<div class="kpi"><div class="k">${c.k}</div><div class="v">${c.v}</div><div class="d" style="color:var(--mut);font-weight:500">${c.s}</div></div>`).join('');

  // reconciliation chart
  const yrT={}; for(const r of P.facts){ const y=+YMS[r[0]].slice(0,4); yrT[y]=(yrT[y]||0)+r[4]; }
  const ys=YEARS.filter(y=>y<YEARS[YEARS.length-1]||true);
  const dec=ys.map(y=>yrT[y]/1e6), mgb=ys.map(()=>34);
  const re=document.getElementById('chRecon');
  re.innerHTML=lines(ys.map(String),[
    {k:'Declared exports',c:PAL[0],v:dec},
    {k:'MGB/DENR production ≈34 Mwmt',c:PAL[5],v:mgb}],{w:560,h:250});
  bindTip(re);
  const lastFull=ys[ys.length-2];
  document.getElementById('reconNote').innerHTML=
   `单位 Mt。红线为本数据集申报出口量，灰线为菲律宾 MGB/DENR 口径全国产量参考值（约 ${M.mgb_ref} Mwmt/年，常年基本持平）。
    ${lastFull} 年申报量为产量参考值的约 <b>${(yrT[lastFull]/1e6/34).toFixed(1)}×</b>。
    出口量在物理上不可能长期高于产量——差额来自镜像数据的重复捕获与多源合并，而非实际供应。
    <span style="color:var(--mut)">Exports cannot exceed production for years on end. The gap is duplicate capture in the mirror
    feed, not supply. This is the single most important caveat on this platform.</span>`;

  // consolidation
  const ce=document.getElementById('chConsol');
  ce.innerHTML=hbars([
    {k:'买家 Buyers',t:M.imp_var_before,usd:0,px:0},{k:'买家(归并后)',t:M.imp_var_after,usd:0,px:0},
    {k:'矿商 Miners',t:M.exp_var_before,usd:0,px:0},{k:'矿商(归并后)',t:M.exp_var_after,usd:0,px:0}],
    {top:4,w:520,left:150,fmt:v=>v+' entities',tip:d=>d.t+' entities'});
  bindTip(ce);
  document.getElementById('tblConsol').innerHTML=
   `<thead><tr><th>归并示例 Example merge groups</th></tr></thead><tbody>`
   + (M.merge_samples||[]).map(s=>`<tr><td style="font-size:11.5px;line-height:1.6">${esc(s)}</td></tr>`).join('')
   + '</tbody>';

  document.getElementById('meth1').innerHTML=
   `<h4>数据来源与口径 Source &amp; basis</h4>
    <p>Tendata 菲律宾海关出口明细，HS 2604（镍矿及精矿），${YMS[0]} 至 ${LASTYM}，逐票记录。
    吨位为海关申报<b>湿吨 (wmt)</b>；金额为申报美元值。${M.incoterm[0][1]} / ${M.rows_used} 票为 FOB，其余混合 CIF/CFR/DDP/EXW，
    因此跨主体均价比较口径并不完全一致。</p>
    <h4>去重 De-duplication</h4>
    <p>剔除 <code>${M.dup_rows}</code> 条完全重复记录（${fmtMt(M.dup_t)} Mt）——同日期、同矿商、同买家、同重量、同金额、同装运港、
    <u>且同一抓取批次 batchId</u>。同批次内字段完全一致属记录复制，而非两船实货。
    <b>本次对 2020–${YEARS[YEARS.length-1]} 全区间统一处理</b>，因此同比口径一致（此前版本仅清洗单一年度，同比不可比）。</p>
    <p>另有约 <code>${fmtMt(M.near_t)} Mt</code> 属"近重复"（同矿商-买家-船型、5 日内），<u>未</u>剔除：
    旺季同一矿商向同一买家连续发运两船完全正常，剔除会误伤真实货量。此数字仅作为口径敏感性区间提供。</p>
    <h4>价格口径 Price basis</h4>
    <p>申报金额中存在明显的单位错误：<code>${M.px_bad_rows}</code> 条记录的隐含单价落在 $3–100/t 的合理区间之外，
    其中 27 条高于 $1,000/t（最极端一条为某矿商 2023-03 的 55,000 吨货申报 <b>$12.9 亿</b>，折合 $23,500/t）。
    这些行合计 <b>$${(M.px_bad_usd/1e6).toFixed(0)}m</b>，仅占 0.2% 吨位却占申报总值的约两成。
    <b>处理方式：吨位保留，金额剔除</b>——重量字段本身是正常的船货规模，可信；金额不可信。
    若不作处理，全样本加权均价为 <code>$${M.px_wavg_raw}/t</code>；剔除后为 <code>$${M.px_wavg_clean}/t</code>，后者与菲律宾镍矿实际 FOB 水平一致。
    本平台所有 $/t 均按剔除后口径计算，价格口径覆盖 ${pctc(M.px_cov)} 的吨位。</p>
    <h4>剔除的行 Dropped rows</h4>
    <p><code>${M.noqty_rows}</code> 行有申报金额但无吨位（合计 $${(M.noqty_usd/1e6).toFixed(0)}m），无法用于吨位或单价计算，已整行剔除。</p>`;
  document.getElementById('meth2').innerHTML=
   `<h4>实体归并 Entity consolidation</h4>
    <p>原始买家名称 ${M.imp_var_before} 个字符串变体（最大买家一家就有 17 种写法），矿商 ${M.exp_var_before} 个。
    剥离法人后缀（CO/LTD/PTE/INC/CORP/LLC）、统一单复数与 &amp;/AND、修正常见拼写（NICKLE→NICKEL、DEVELOPEMNT→DEVELOPMENT）后，
    归并为买家 <b>${M.imp_var_after}</b>、矿商 <b>${M.exp_var_after}</b> 个实体。全部归并组已逐条人工核对，无误合并。</p>
    <h4>品位 Grade</h4>
    <p>镍品位自报关商品描述解析（如 <code>NI 1.3 FE 20</code>）。覆盖率仅 <b>${pct(M.grade_share)}</b> 的吨位、${M.grade_rows} 票、
    集中于 ${M.grade_miners} 家矿商。<b>不可据此推算全国品位结构</b>，详见"品位结构"页说明。</p>
    <h4>港口 Ports</h4>
    <p>装运港字段在 2021–2024 年<b>全部为空</b>，2025 年约八成为空——这是 Tendata 不同抓取版本的字段差异，
    不是实际装运结构变化。因此本平台<b>不提供港口时间序列</b>，以免产生虚假的产地迁移结论。</p>
    <h4>最大局限 The binding limit</h4>
    <p>申报吨位系统性高于菲律宾实物产能（见左侧对账图）。<b>请把本平台用于结构、排名、集中度、流向与价格方向判断，
    不要把绝对吨位当作实物供应量对外引用。</b></p>`;
}

/* ===================== CSV ===================== */
function dl(kind){
  let rows=[], name='export.csv';
  if(kind==='flows'){ name='ph_nickel_flows.csv'; rows=[['period','destination','tonnes','usd','usd_per_t','cargoes']];
    const m=new Map();
    for(const r of facts({skipP:true})){ const k=bucketOf(r[0])+'|'+pn(r[1]);
      const d=m.get(k)||{t:0,u:0,n:0,pt:0}; d.t+=r[4]; d.u+=r[5]; d.n++; d.pt+=r[9]; m.set(k,d); }
    [...m.entries()].sort().forEach(([k,d])=>{ const [mo,ds]=k.split('|');
      rows.push([mo,ds,d.t.toFixed(1),d.u.toFixed(0),d.pt>0?(d.u/d.pt).toFixed(2):'',d.n]); });
  } else if(kind==='pivot'){ name='ph_nickel_miner_x_destination.csv';
    const pv=pivotData(), head=['miner'];
    for(const c of pv.cols) head.push(c+'_tonnes', c+'_usd', c+'_usd_per_t');
    head.push('total_tonnes','total_usd','total_usd_per_t','cargoes');
    rows=[head];
    pv.rows.slice().sort((x,y)=>y.t-x.t).forEach(d=>{
      const row=[d.k];
      for(const c of pv.cols){ const x=d.c[c];
        row.push(x.t.toFixed(1), x.u.toFixed(0), x.pt>0?x.px.toFixed(2):''); }
      row.push(d.t.toFixed(1), d.u.toFixed(0), d.pt>0?d.px.toFixed(2):'', d.n);
      rows.push(row); });
  } else if(kind==='buyers'){ name='ph_nickel_buyers.csv'; rows=[['buyer','tonnes','usd','usd_per_t','cargoes']];
    byDim(facts({skipBu:true}),3,i=>iName(i)).forEach(d=>rows.push([d.k,d.t.toFixed(1),d.usd.toFixed(0),d.px.toFixed(2),d.n]));
  } else { name='ph_nickel_bilateral.csv'; rows=[['miner','buyer','main_destination','tonnes','usd','usd_per_t','cargoes','first','last']];
    biRows().forEach(d=>rows.push([d.e,d.b,d.dest,d.t.toFixed(1),d.u.toFixed(0),d.px.toFixed(2),d.n,YMS[d.f],YMS[d.l]])); }
  const csv=rows.map(r=>r.map(v=>/[",\n]/.test(String(v))?'"'+String(v).replace(/"/g,'""')+'"':v).join(',')).join('\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
  a.download=name; a.click(); URL.revokeObjectURL(a.href);
}

/* ===================== CONTROLS ===================== */
function syncControls(){
  const chips=[];
  if(S.p!=='all') chips.push(['p','目的地 '+(P.pname[S.p]||S.p)]);
  if(S.co!=='all') chips.push(['co','矿商 '+S.co]);
  if(S.bu!=='all') chips.push(['bu','买家 '+S.bu]);
  if(S.band!=='all') chips.push(['band','品位 '+BANDS[+S.band]]);
  if(S.m0!==0||S.m1!==LASTM) chips.push(['m','区间 '+YMS[S.m0]+'–'+YMS[S.m1]]);
  if(S.grp) chips.push(['grp','集团口径 Group view']);
  document.getElementById('activeChips').innerHTML=chips.map(c=>
    `<span class="fchip">${esc(c[1])}<button data-clr="${c[0]}">×</button></span>`).join('');
  document.getElementById('activeChips').querySelectorAll('[data-clr]').forEach(n=>
    n.addEventListener('click',()=>{ const k=n.dataset.clr;
      if(k==='m'){S.m0=0;S.m1=LASTM;}
      else if(k==='grp'){ S.grp=0; S.co='all'; S.bu='all';
        document.querySelectorAll('[data-f="grp"]').forEach(b=>b.classList.toggle('on',b.dataset.v==='0')); }
      else S[k]='all';
      syncControls(); renderAll(); }));
  const nf=facts().length;
  document.getElementById('filtCount').textContent=`${nf.toLocaleString()} / ${M.rows_used.toLocaleString()} cargoes`;
  document.getElementById('fP').value=S.p;
  document.getElementById('fBand').value=S.band;
  document.getElementById('fM0').value=S.m0;
  document.getElementById('fM1').value=S.m1;
  document.getElementById('fCo').value=S.co==='all'?'':S.co;
  document.getElementById('fBu').value=S.bu==='all'?'':S.bu;
}
function buildControls(){
  const y=document.getElementById('fYear');
  y.innerHTML='<option value="all">全部 All</option>'+YEARS.map(v=>`<option value="${v}">${v}</option>`).join('');
  const opts=YMS.map((m,i)=>`<option value="${i}">${m}</option>`).join('');
  document.getElementById('fM0').innerHTML=opts; document.getElementById('fM1').innerHTML=opts;
  document.getElementById('fP').innerHTML='<option value="all">全部 All</option>'
    + PRT.map(p=>`<option value="${p}">${P.pname[p]||p}</option>`).join('');
  document.getElementById('fBand').innerHTML='<option value="all">全部 All</option>'
    + BANDS.map((b,i)=>`<option value="${i}">${b}</option>`).join('');
  y.addEventListener('change',e=>{ const v=e.target.value;
    if(v==='all'){S.m0=0;S.m1=LASTM;}
    else { const idx=YMS.map((m,i)=>m.startsWith(v)?i:-1).filter(i=>i>=0);
      S.m0=idx[0]; S.m1=idx[idx.length-1]; }
    syncControls(); renderAll(); });
  ['fM0','fM1'].forEach(id=>document.getElementById(id).addEventListener('change',e=>{
    const v=+e.target.value;
    if(id==='fM0'){ S.m0=Math.min(v,S.m1); } else { S.m1=Math.max(v,S.m0); }
    syncControls(); renderAll(); }));
  document.getElementById('fP').addEventListener('change',e=>{S.p=e.target.value;syncControls();renderAll();});
  document.getElementById('fBand').addEventListener('change',e=>{S.band=e.target.value;syncControls();renderAll();});
  combo_ac('fCo','fCoList',()=>nameList('e'),v=>{S.co=v;});
  combo_ac('fBu','fBuList',()=>nameList('i'),v=>{S.bu=v;});
  document.getElementById('reset').addEventListener('click',()=>{
    S.m0=0;S.m1=LASTM;S.p='all';S.co='all';S.bu='all';S.band='all';S.muted={};S.grp=0;
    document.querySelectorAll('[data-f="grp"]').forEach(b=>b.classList.toggle('on',b.dataset.v==='0'));
    document.getElementById('fYear').value='all'; syncControls(); renderAll(); });
}
function nameList(which){
  const n = which==='e' ? EXP.map((_,i)=>eName(i)) : IMP.map((_,i)=>iName(i));
  return [...new Set(n)].sort();
}
function combo_ac(inId,listId,getList,set){
  const inp=document.getElementById(inId), list=document.getElementById(listId);
  const show=()=>{ const q=inp.value.trim().toLowerCase();
    const a=getList().filter(n=>!q||n.toLowerCase().includes(q)).slice(0,40);
    list.innerHTML = a.length? `<b>${a.length} match${a.length===1?'':'es'}</b>`
      + a.map(n=>`<a data-v="${esc(n)}">${esc(n)}</a>`).join('')
      : '<div class="none">No match</div>';
    list.classList.add('open');
    list.querySelectorAll('[data-v]').forEach(n=>n.addEventListener('mousedown',ev=>{
      ev.preventDefault(); set(n.dataset.v); list.classList.remove('open'); syncControls(); renderAll(); }));
  };
  inp.addEventListener('focus',show); inp.addEventListener('input',show);
  inp.addEventListener('blur',()=>setTimeout(()=>list.classList.remove('open'),140));
  inp.addEventListener('keydown',e=>{ if(e.key==='Enter'){ const f=list.querySelector('[data-v]');
    if(f){ set(f.dataset.v); list.classList.remove('open'); syncControls(); renderAll(); } }
    if(e.key==='Escape'){ inp.value=''; set('all'); list.classList.remove('open'); syncControls(); renderAll(); } });
}

/* ===================== TABS / WIRING ===================== */
let CUR='overview';
function go(tab){
  CUR=tab;
  document.querySelectorAll('#tabs a').forEach(a=>a.classList.toggle('is-active',a.dataset.tab===tab));
  document.querySelectorAll('.tabpanel').forEach(p=>p.classList.toggle('on',p.dataset.panel===tab));
  document.getElementById('ctlbar').style.display = (tab==='method')?'none':'';
  renderAll();
  window.scrollTo({top:0,behavior:'instant'});
}
function renderAll(){
  try{
    if(CUR==='overview') renderOverview();
    else if(CUR==='change') renderChange();
    else if(CUR==='map') drawMap();
    else if(CUR==='flows') renderFlows();
    else if(CUR==='grade') renderGrade();
    else if(CUR==='miners') renderMiners();
    else if(CUR==='buyers') renderBuyers();
    else if(CUR==='bilateral') renderBi();
    else if(CUR==='method') renderMethod();
  }catch(e){ console.error('[philnickel] render failed on tab '+CUR, e); }
}
function wire(){
  document.querySelectorAll('#tabs a, .gnav-brand').forEach(a=>
    a.addEventListener('click',()=>go(a.dataset.tab)));
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-f]'); if(b){
      const f=b.dataset.f, v=b.dataset.v;
      if(f==='arcs'){ S.arcs=S.arcs?0:1; b.classList.toggle('on',!!S.arcs);
        b.textContent='Flows '+(S.arcs?'✓':'✗'); drawMap(); return; }
      if(f==='grp'){ S.grp = +v; S.co='all'; S.bu='all'; S.shsel=null; }
      else S[f]=v;
      b.parentElement.querySelectorAll(`[data-f="${f}"]`).forEach(x=>x.classList.remove('on'));
      b.classList.add('on');
      if(f==='structDim'||f==='structMode') renderStruct(); else renderAll();
      return; }
    const z=e.target.closest('[data-zoom]'); if(z){
      if(z.dataset.zoom==='in') zoomBy(1.45); else if(z.dataset.zoom==='out') zoomBy(1/1.45);
      else { S.view={k:1,tx:0,ty:0}; applyView(); } return; }
    const fo=e.target.closest('[data-focus]'); if(fo){ focusOn(fo.dataset.focus); return; }
    const d=e.target.closest('[data-dl]'); if(d){ dl(d.dataset.dl); return; }
  });
  const pvs=document.getElementById('pvPeriod');
  if(pvs){
    pvs.addEventListener('change',e=>{ S.pvp=e.target.value; renderPivot(); });
    document.getElementById('pvPrev').addEventListener('click',()=>pvStep(-1));
    document.getElementById('pvNext').addEventListener('click',()=>pvStep(1));
  }
  document.getElementById('shq').addEventListener('input',e=>{S.shq=e.target.value;renderMiners();});
  document.getElementById('shsort').addEventListener('change',e=>{S.shsort=e.target.value;renderMiners();});
  document.getElementById('themeBtn').addEventListener('click',()=>{
    const d=document.documentElement.dataset.theme==='dark';
    document.documentElement.dataset.theme=d?'light':'dark';
    document.getElementById('themeBtn').textContent=d?'◐ Dark':'◑ Light';
    try{localStorage.setItem('pn_theme',d?'light':'dark');}catch(_){}
    renderAll(); });
  // map pan / zoom
  const box=document.getElementById('chMap');
  let drag=null;
  box.addEventListener('mousedown',e=>{ const svg=box.querySelector('svg'); if(!svg) return;
    drag={x:e.clientX,y:e.clientY,tx:S.view.tx,ty:S.view.ty}; svg.classList.add('drag'); });
  window.addEventListener('mousemove',e=>{ if(!drag) return;
    const svg=box.querySelector('svg'); const r=svg.getBoundingClientRect();
    const sc=MW/r.width;
    S.view.tx=drag.tx+(e.clientX-drag.x)*sc; S.view.ty=drag.ty+(e.clientY-drag.y)*sc; applyView(); });
  window.addEventListener('mouseup',()=>{ if(drag){ const svg=box.querySelector('svg');
    if(svg) svg.classList.remove('drag'); drag=null; } });
  box.addEventListener('wheel',e=>{ if(!box.querySelector('svg')) return; e.preventDefault();
    const r=box.querySelector('svg').getBoundingClientRect(), sc=MW/r.width;
    zoomBy(e.deltaY<0?1.14:1/1.14,(e.clientX-r.left)*sc,(e.clientY-r.top)*sc); },{passive:false});
}

/* ===================== BOOT ===================== */
let BOOTED=false;
function boot(){
  if(BOOTED) return; BOOTED=true;
  try{ const t=localStorage.getItem('pn_theme');
    if(t) document.documentElement.dataset.theme=t;
    document.getElementById('themeBtn').textContent = t==='dark' ? '◑ Light' : '◐ Dark';
  }catch(_){ }
  renderHead(); buildControls(); syncControls(); wire(); go('overview');
}
