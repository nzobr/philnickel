/* SVG chart primitives + Robinson world projection */
const esc = s => String(s).replace(/[<>&"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c]));

const fmtT = t => t>=1e6 ? (t/1e6).toFixed(t/1e6>=100?0:1)+' Mt' : t>=1e3 ? (t/1e3).toFixed(0)+' kt' : Math.round(t)+' t';

const fmtU = v => v>=1e9 ? '$'+(v/1e9).toFixed(2)+'bn' : v>=1e6 ? '$'+(v/1e6).toFixed(1)+'m' : '$'+Math.round(v).toLocaleString();

const fmtP = v => v>0 ? '$'+v.toFixed(1) : '—';

function svg(w,h,inner,cls){ return `<svg class="cv ${cls||''}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet">${inner}</svg>`; }
/* Axis ceiling. The old ladder (1/2/2.5/5/10) rounded a 52 Mt series up to 100 and threw away
   half the plot height. Finer steps keep the data filling the frame. */

function nMax(v){
  if(v<=0) return 1;
  const e=Math.pow(10,Math.floor(Math.log10(v))), m=v/e;
  for(const s of [1,1.2,1.5,2,2.5,3,4,5,6,8,10]) if(m<=s+1e-9) return s*e;
  return 10*e;
}

const T = (x,y,s,cls,anc) => `<text x="${x}" y="${y}" class="${cls||'ax'}" text-anchor="${anc||'start'}">${esc(s)}</text>`;

/* tooltip */

function bindTip(el){
  el.querySelectorAll('[data-tip]').forEach(n=>{
    n.addEventListener('mousemove',e=>{ tip.innerHTML=n.dataset.tip; tip.style.opacity=1;
      const r=tip.getBoundingClientRect();
      tip.style.left=Math.min(e.clientX+13, innerWidth-r.width-10)+'px';
      tip.style.top=Math.max(8, e.clientY-r.height-11)+'px'; });
    n.addEventListener('mouseleave',()=>tip.style.opacity=0);
  });
}

function hbars(data, opt={}){
  const n = Math.min(data.length, opt.top||20);
  const rowH = opt.rowH||21, W=opt.w||520, L=opt.left||142, R=58, H=n*rowH+8;
  const mx = Math.max(...data.slice(0,n).map(d=>opt.val?opt.val(d):d.t))||1;
  let s='';
  for(let i=0;i<n;i++){
    const d=data[i], v = opt.val?opt.val(d):d.t, y=i*rowH+4, bw=(W-L-R)*(v/mx);
    const lab = opt.lab?opt.lab(d):d.k;
    s += `<g data-tip="<b>${esc(lab)}</b><br>${opt.tip?opt.tip(d):fmtT(d.t)+' · '+fmtU(d.usd)+' · '+fmtP(d.px)+'/t'}" style="cursor:${opt.click?'pointer':'default'}" ${opt.click?`data-click="${esc(opt.clickV?opt.clickV(d):d.k)}"`:''}>
      <rect x="0" y="${y-3}" width="${W}" height="${rowH-2}" fill="transparent"/>
      ${T(L-7, y+11, lab.length>22?lab.slice(0,21)+'…':lab, 'axb','end')}
      <rect x="${L}" y="${y+2}" width="${Math.max(1,bw)}" height="${rowH-9}" rx="2" fill="${opt.color?opt.color(d,i):PAL[0]}" opacity="${opt.fade?0.35+0.65*(v/mx):0.88}"/>
      ${T(L+bw+6, y+11, opt.fmt?opt.fmt(v,d):fmtT(v),'ax')}</g>`;
  }
  return svg(W,H,s);
}

function combo(cats, bars, line, opt={}){
  const W=opt.w||640, H=opt.h||250, L=46, R=46, TP=12, B=30;
  const iw=W-L-R, ih=H-TP-B;
  const bmax=nMax(Math.max(...bars)), lmax=nMax(Math.max(...line.filter(v=>v>0))||1);
  const lmin=0, bw=iw/cats.length;
  let s='';
  for(let i=0;i<=4;i++){ const y=TP+ih*i/4; s+=`<line class="gl" x1="${L}" y1="${y}" x2="${W-R}" y2="${y}"/>`
    + T(L-6, y+3.5, (bmax*(4-i)/4).toFixed(bmax>=10?0:1),'ax','end'); }
  bars.forEach((v,i)=>{
    const h=ih*(v/bmax), x=L+i*bw+bw*0.16, y=TP+ih-h;
    s+=`<rect x="${x}" y="${y}" width="${bw*0.68}" height="${Math.max(0.5,h)}" fill="${PAL[0]}" opacity=".82" rx="1"
        data-tip="<b>${cats[i]}</b><br>${opt.bl||'Volume'}: ${fmtMt(bars[i]*1e6)} Mt<br><span class='tr'>${opt.ll||'Price'}: ${line[i]>0?'$'+line[i].toFixed(1)+'/t':'n/a'}</span>"/>`;
  });
  const pts=line.map((v,i)=> v>0 ? [L+i*bw+bw/2, TP+ih-ih*(v/lmax)] : null).filter(Boolean);
  if(pts.length>1) s+=`<polyline fill="none" stroke="${PAL[1]}" stroke-width="1.9" stroke-linejoin="round" points="${pts.map(p=>p.join(',')).join(' ')}"/>`;
  pts.forEach(p=> s+=`<circle cx="${p[0]}" cy="${p[1]}" r="2.1" fill="#fff" stroke="${PAL[1]}" stroke-width="1.5"/>`);
  for(let i=0;i<=4;i++){ const y=TP+ih*i/4; s+=T(W-R+6, y+3.5, '$'+(lmax*(4-i)/4).toFixed(0),'ax'); }
  if(opt.brk>0){
    const x=L+opt.brk*bw;
    s+=`<line x1="${x}" y1="${TP}" x2="${x}" y2="${TP+ih}" stroke="var(--mut)" stroke-width="1.2" stroke-dasharray="4 3"/>`;
    s+=`<rect x="${x}" y="${TP}" width="${W-R-x}" height="${ih}" fill="var(--mut)" opacity=".05"/>`;
    s+=T(x+4, TP+10, 'line-up basis','ax');
  }
  const step=Math.ceil(cats.length/9);
  cats.forEach((c,i)=>{ if(i%step===0) s+=T(L+i*bw+bw/2, H-10, c,'ax','middle'); });
  return svg(W,H,s);
}

function stack(cats, series, opt={}){
  const W=opt.w||640, H=opt.h||260, L=46,R=12,TP=12,B=28;
  const iw=W-L-R, ih=H-TP-B;
  const tot=cats.map((_,i)=>series.reduce((a,s)=>a+(s.v[i]||0),0));
  const mx = opt.p100?1:nMax(Math.max(...tot));
  const xs=i=>L+(cats.length===1?iw/2:iw*i/(cats.length-1));
  let s='';
  for(let i=0;i<=4;i++){ const y=TP+ih*i/4; s+=`<line class="gl" x1="${L}" y1="${y}" x2="${W-R}" y2="${y}"/>`
    + T(L-6,y+3.5, opt.p100?((100*(4-i)/4).toFixed(0)+'%'):(mx*(4-i)/4).toFixed(mx>=10?0:1),'ax','end'); }
  const base=new Array(cats.length).fill(0);
  series.forEach((se,si)=>{
    const up=[],dn=[];
    for(let i=0;i<cats.length;i++){
      const d = opt.p100 ? (tot[i]>0?(se.v[i]||0)/tot[i]:0) : (se.v[i]||0);
      const y0=TP+ih-ih*(base[i]/mx), y1=TP+ih-ih*((base[i]+d)/mx);
      up.push([xs(i),y1]); dn.push([xs(i),y0]); base[i]+=d;
    }
    s+=`<path d="M${up.map(p=>p.join(',')).join('L')}L${dn.reverse().map(p=>p.join(',')).join('L')}Z"
        fill="${se.c}" opacity="${se.off?0.06:0.8}" stroke="${se.c}" stroke-width=".7" stroke-opacity="${se.off?0.1:0.55}"/>`;
  });
  cats.forEach((c,i)=>{ const w=iw/cats.length;
    s+=`<rect x="${xs(i)-w/2}" y="${TP}" width="${w}" height="${ih}" fill="transparent"
      data-tip="<b>${c}</b><br>${series.filter(x=>!x.off).map(x=>`${x.n}: ${opt.p100?((tot[i]>0?100*(x.v[i]||0)/tot[i]:0).toFixed(1)+'%'):fmtMt((x.v[i]||0)*1e6)+' Mt'}`).join('<br>')}"/>`; });
  if(opt.brk>0){ const x=xs(opt.brk);
    s+=`<line x1="${x}" y1="${TP}" x2="${x}" y2="${TP+ih}" stroke="var(--mut)" stroke-width="1.2" stroke-dasharray="4 3"/>`; }
  const step=Math.ceil(cats.length/9);
  cats.forEach((c,i)=>{ if(i%step===0) s+=T(xs(i), H-9, c,'ax','middle'); });
  return svg(W,H,s);
}

function lines(cats, series, opt={}){
  const W=opt.w||640,H=opt.h||260,L=46,R=12,TP=12,B=28,iw=W-L-R,ih=H-TP-B;
  const all=series.flatMap(s=>s.v.filter(v=>isFinite(v)));
  const mx=nMax(Math.max(...all,1)), mn=0;
  const xs=i=>L+(cats.length===1?iw/2:iw*i/(cats.length-1));
  let s='';
  for(let i=0;i<=4;i++){ const y=TP+ih*i/4; s+=`<line class="gl" x1="${L}" y1="${y}" x2="${W-R}" y2="${y}"/>`
    +T(L-6,y+3.5,(mx*(4-i)/4).toFixed(0),'ax','end'); }
  if(opt.base100){ const y=TP+ih-ih*(100/mx); s+=`<line x1="${L}" y1="${y}" x2="${W-R}" y2="${y}" stroke="${PAL[5]}" stroke-width="1" stroke-dasharray="3 3"/>`; }
  series.forEach(se=>{ if(se.off) return;
    const pts=se.v.map((v,i)=>isFinite(v)?[xs(i),TP+ih-ih*(v/mx)]:null).filter(Boolean);
    if(pts.length>1) s+=`<polyline fill="none" stroke="${se.c}" stroke-width="1.9" stroke-linejoin="round" points="${pts.map(p=>p.join(',')).join(' ')}"/>`; });
  cats.forEach((c,i)=>{ const w=iw/cats.length;
    s+=`<rect x="${xs(i)-w/2}" y="${TP}" width="${w}" height="${ih}" fill="transparent"
      data-tip="<b>${c}</b><br>${series.filter(x=>!x.off).map(x=>`${x.n}: ${isFinite(x.v[i])?x.v[i].toFixed(1):'—'}`).join('<br>')}"/>`; });
  if(opt.brk>0){ const x=xs(opt.brk);
    s+=`<line x1="${x}" y1="${TP}" x2="${x}" y2="${TP+ih}" stroke="var(--mut)" stroke-width="1.2" stroke-dasharray="4 3"/>`; }
  const step=Math.ceil(cats.length/9);
  cats.forEach((c,i)=>{ if(i%step===0) s+=T(xs(i),H-9,c,'ax','middle'); });
  return svg(W,H,s);
}

function waterfall(items, base, opt={}){
  const W=opt.w||660, H=opt.h||300, L=52, R=14, TP=14, B=64;
  const iw=W-L-R, ih=H-TP-B;
  let run=base, lo=base, hi=base;
  const steps=items.map(d=>{ const a=run; run+=d.v; lo=Math.min(lo,run); hi=Math.max(hi,run);
    return {...d, a, b:run}; });
  const end=run;
  hi=Math.max(hi,base,end);
  // Do NOT force zero into the range. A waterfall whose axis starts at 0 renders every delta
  // as an invisible sliver next to two huge anchor columns -- which defeats the entire chart.
  // The axis is truncated to the running path and labelled as such.
  const span=Math.max(hi-lo,1e-6);
  const pad=span*0.35; const mn=lo-pad, mx=hi+pad*0.35;
  const Y=v=>TP+ih-ih*(v-mn)/Math.max(1e-9,mx-mn);
  const n=steps.length+2, bw=iw/n;
  let s='';
  for(let i=0;i<=4;i++){ const y=TP+ih*i/4;
    s+=`<line class="gl" x1="${L}" y1="${y}" x2="${W-R}" y2="${y}"/>`
      +T(L-6,y+3.5,(mx-(mx-mn)*i/4).toFixed(0),'ax','end'); }
  const bar=(i,y0,y1,col,lab,val,sub)=>{
    const x=L+i*bw+bw*0.18, w=bw*0.64;
    const yy=Math.min(y0,y1), hh=Math.max(1.5,Math.abs(y1-y0));
    let g=`<rect x="${x.toFixed(1)}" y="${yy.toFixed(1)}" width="${w.toFixed(1)}" height="${hh.toFixed(1)}"
      rx="2" fill="${col}" opacity=".9" data-tip="<b>${esc(lab)}</b><br>${sub}"/>`;
    g+=T(x+w/2, yy-5, val, 'axb','middle');
    const words=String(lab).split(' ');
    g+=T(x+w/2, TP+ih+15, words[0].slice(0,11),'ax','middle');
    if(words[1]) g+=T(x+w/2, TP+ih+26, words.slice(1).join(' ').slice(0,11),'ax','middle');
    return g;
  };
  const floor=TP+ih;
  s+=bar(0,floor,Y(base),PAL[5],opt.baseLab||'Base',fmtMt(base*1e6),`${fmtMt(base*1e6)} Mt`);
  steps.forEach((d,i)=>{
    const up=d.v>=0;
    // growth green / decline red, matching .up/.dn used everywhere else in the terminal
    s+=bar(i+1,Y(d.a),Y(d.b),up?'#1f9d6b':PAL[0],d.k,(d.v>=0?'+':'')+d.v.toFixed(1),
      `${d.v>=0?'+':''}${d.v.toFixed(2)} Mt · ${d.p>0?'+':''}${(100*d.p).toFixed(1)}% vs base`);
    if(i<steps.length-1) s+=`<line x1="${L+(i+1)*bw+bw*0.82}" y1="${Y(d.b)}" x2="${L+(i+2)*bw+bw*0.18}"
      y2="${Y(d.b)}" stroke="var(--line2)" stroke-width="1" stroke-dasharray="2 2"/>`;
  });
  s+=bar(n-1,floor,Y(end),PAL[5],opt.endLab||'Now',fmtMt(end*1e6),`${fmtMt(end*1e6)} Mt`);
  // axis-break marks under the two anchor columns so the truncation is visible, not implied
  [0,n-1].forEach(i=>{ const x=L+i*bw+bw*0.18, w=bw*0.64;
    s+=`<path d="M${x},${floor} l${w*0.25},-5 l${w*0.25},10 l${w*0.25},-10 l${w*0.25},5"
        fill="none" stroke="var(--bg)" stroke-width="3"/>`; });
  s+=T(L, H-6, 'axis truncated — anchor columns are cut to keep the deltas legible','ax');
  return svg(W,H,s);
}

function seasonal(series, opt={}){
  const W=opt.w||560,H=opt.h||270,L=46,R=14,TP=12,B=30,iw=W-L-R,ih=H-TP-B;
  const MO=['J','F','M','A','M','J','J','A','S','O','N','D'];
  const all=series.flatMap(s=>s.v.filter(v=>v>0));
  const mx=nMax(Math.max(...all,1)), mn=0;
  const xs=i=>L+iw*i/11, Y=v=>TP+ih-ih*(v-mn)/(mx-mn);
  let s='';
  for(let i=0;i<=4;i++){ const y=TP+ih*i/4;
    s+=`<line class="gl" x1="${L}" y1="${y}" x2="${W-R}" y2="${y}"/>`
      +T(L-6,y+3.5,(mx-(mx-mn)*i/4).toFixed(0),'ax','end'); }
  // monsoon band: Indonesian wet season roughly Nov-Mar
  s+=`<rect x="${xs(0)}" y="${TP}" width="${xs(2)-xs(0)}" height="${ih}" fill="var(--blu)" opacity=".05"/>`;
  s+=`<rect x="${xs(10)}" y="${TP}" width="${W-R-xs(10)}" height="${ih}" fill="var(--blu)" opacity=".05"/>`;
  s+=T(xs(1),TP+11,'Nov–Mar wet season','ax','middle');
  series.forEach(se=>{
    const pts=se.v.map((v,i)=>v>0?[xs(i),Y(v)]:null).filter(Boolean);
    if(pts.length>1) s+=`<polyline points="${pts.map(p=>p.join(',')).join(' ')}" fill="none"
      stroke="${se.c}" stroke-width="${se.hi?2.6:1.8}" stroke-linejoin="round"
      opacity="${se.hi?1:.72}" ${se.dash?'stroke-dasharray="4 3"':''}/>`;
    pts.forEach(p=>s+=`<circle cx="${p[0]}" cy="${p[1]}" r="${se.hi?2.6:2}" fill="${se.c}"/>`);
  });
  MO.forEach((m,i)=>{ s+=T(xs(i),H-9,m,'ax','middle');
    s+=`<rect x="${xs(i)-iw/24}" y="${TP}" width="${iw/12}" height="${ih}" fill="transparent"
      data-tip="<b>${['January','February','March','April','May','June','July','August','September','October','November','December'][i]}</b><br>`
      +series.map(x=>`${x.n}: ${x.v[i]>0?x.v[i].toFixed(1)+' Mt':'—'}`).join('<br>')+`"/>`; });
  return svg(W,H,s);
}

function diverge(items, opt={}){
  const rowH=opt.rowH||23, W=opt.w||560, L=opt.left||118, R=54;
  const H=items.length*rowH+8, iw=W-L-R, mid=L+iw*0.42;
  const mx=Math.max(...items.map(d=>Math.abs(d.v)))||1;
  let s=`<line x1="${mid}" y1="0" x2="${mid}" y2="${H-6}" stroke="var(--line2)" stroke-width="1"/>`;
  items.forEach((d,i)=>{
    const y=i*rowH+4, w=(iw*0.5)*(Math.abs(d.v)/mx);
    const up=d.v>=0, x=up?mid:mid-w;
    s+=`<g data-tip="<b>${esc(d.k)}</b><br>${d.v>=0?'+':''}$${d.v.toFixed(1)}/t vs national average<br>`
      +`<span class='tr'>${fmtMt(d.t)} Mt · realized $${d.px.toFixed(1)}/t</span>">`
      +`<rect x="0" y="${y-3}" width="${W}" height="${rowH-2}" fill="transparent"/>`
      +T(L-7,y+11,d.k.length>17?d.k.slice(0,16)+'…':d.k,'axb','end')
      +`<rect x="${x.toFixed(1)}" y="${y+2}" width="${Math.max(1,w).toFixed(1)}" height="${rowH-9}"
         rx="2" fill="${up?PAL[0]:'#1f9d6b'}" opacity=".85"/>`
      +T(up?x+w+6:x-6, y+11, (d.v>=0?'+':'')+'$'+d.v.toFixed(0),'ax',up?'start':'end')+`</g>`;
  });
  return svg(W,H,s);
}

function lorenz(vals, opt={}){
  const W=opt.w||330,H=opt.h||250,L=40,R=14,TP=12,B=32,iw=W-L-R,ih=H-TP-B;
  const srt=[...vals].sort((a,b)=>b-a), tot=srt.reduce((a,b)=>a+b,0)||1;
  let cum=0; const pts=[[L,TP+ih]];
  srt.forEach((v,i)=>{ cum+=v; pts.push([L+iw*(i+1)/srt.length, TP+ih-ih*cum/tot]); });
  let s='';
  for(let i=0;i<=4;i++){ const y=TP+ih*i/4;
    s+=`<line class="gl" x1="${L}" y1="${y}" x2="${W-R}" y2="${y}"/>`
      +T(L-6,y+3.5,(100-25*i)+'%','ax','end'); }
  s+=`<line x1="${L}" y1="${TP+ih}" x2="${W-R}" y2="${TP}" stroke="var(--mut)" stroke-width="1"
      stroke-dasharray="4 3" opacity=".55"/>`;
  s+=`<path d="M${pts.map(p=>p.join(',')).join('L')}L${W-R},${TP+ih}Z" fill="${PAL[0]}" opacity=".10"/>`;
  s+=`<polyline points="${pts.map(p=>p.join(' ')).join(' ')}" fill="none" stroke="${PAL[0]}" stroke-width="2.2"/>`;
  // markers at top 3 / 10
  [3,10].forEach(k=>{ if(k>=srt.length) return;
    const c=srt.slice(0,k).reduce((a,b)=>a+b,0)/tot;
    const x=L+iw*k/srt.length, y=TP+ih-ih*c;
    s+=`<circle cx="${x}" cy="${y}" r="3.4" fill="${PAL[0]}"/>`
      +T(x+7,y+4,`top ${k} = ${(100*c).toFixed(0)}%`,'axb');
  });
  s+=T(L+iw/2,H-8,'destinations, largest first','ax','middle');
  return svg(W,H,s);
}

function donut(data, opt={}){
  const W=opt.w||300,H=opt.h||230,cx=W/2,cy=H/2,r=Math.min(W,H)/2-14,ri=r*0.6;
  const tot=data.reduce((a,d)=>a+d.t,0)||1; let a0=-Math.PI/2,s='';
  data.forEach((d,i)=>{ const a1=a0+2*Math.PI*d.t/tot, la=(a1-a0)>Math.PI?1:0;
    const p=(rr,a)=>[cx+rr*Math.cos(a),cy+rr*Math.sin(a)];
    const [x0,y0]=p(r,a0),[x1,y1]=p(r,a1),[x2,y2]=p(ri,a1),[x3,y3]=p(ri,a0);
    s+=`<path d="M${x0},${y0}A${r},${r} 0 ${la} 1 ${x1},${y1}L${x2},${y2}A${ri},${ri} 0 ${la} 0 ${x3},${y3}Z"
      fill="${PAL[i%PAL.length]}" opacity=".88" stroke="#fff" stroke-width="1.4"
      data-tip="<b>${esc(d.k)}</b><br>${fmtMt(d.t)} Mt · ${pct(d.t/tot)}<br><span class='tr'>${fmtP(d.px)}/t</span>"/>`;
    a0=a1; });
  s+=T(cx,cy-2,fmtMt(tot)+' Mt','axb','middle')+T(cx,cy+13,'total','ax','middle');
  return svg(W,H,s);
}

function scatter(pts, opt={}){
  const W=opt.w||560,H=opt.h||300,L=48,R=14,TP=12,B=34,iw=W-L-R,ih=H-TP-B;
  const xmin=0,xmax=nMax(Math.max(...pts.map(p=>p.x),1));
  const ymin=2500,ymax=7500;
  const X=v=>L+iw*(v-xmin)/(xmax-xmin), Y=v=>TP+ih-ih*(v-ymin)/(ymax-ymin);
  const rmax=Math.max(...pts.map(p=>p.r),1);
  let s='';
  for(let i=0;i<=5;i++){ const y=TP+ih*i/5; s+=`<line class="gl" x1="${L}" y1="${y}" x2="${W-R}" y2="${y}"/>`
    +T(L-6,y+3.5,(ymax-(ymax-ymin)*i/5).toFixed(0),'ax','end'); }
  for(let i=0;i<=5;i++){ const x=L+iw*i/5; s+=T(x,H-12,'$'+(xmax*i/5).toFixed(0),'ax','middle'); }
  // Tier-C regression line cv = 2720 + 26.65*px
  s+=`<line x1="${X(0)}" y1="${Y(2720)}" x2="${X(xmax)}" y2="${Y(Math.min(7500,2720+26.65*xmax))}"
      stroke="${PAL[5]}" stroke-width="1.3" stroke-dasharray="4 3" opacity=".7"/>`;
  pts.forEach(p=>{ s+=`<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="${2+5*Math.sqrt(p.r/rmax)}" fill="${p.c||PAL[0]}"
    opacity=".38" stroke="${p.c||PAL[0]}" stroke-width=".6" stroke-opacity=".8"
    data-tip="<b>${esc(p.n)}</b><br>CV ${p.y} kcal/kg ARB<br>${fmtP(p.x)}/t · ${fmtT(p.r)}"/>`; });
  s+=T(W/2,H-1,'realized price USD/t','axb','middle');
  s+=`<text x="12" y="${TP+ih/2}" class="axb" text-anchor="middle" transform="rotate(-90 12 ${TP+ih/2})">CV kcal/kg (ARB)</text>`;
  s+=`<text x="${X(xmax)-4}" y="${Y(Math.min(7400,2720+26.65*xmax))-6}" class="ax" text-anchor="end">Tier-C fit r=0.91</text>`;
  return svg(W,H,s);
}

function rob(lat){
  const s=lat<0?-1:1, a=Math.min(Math.abs(lat),90)/5;
  const i=Math.min(17,Math.floor(a)), t=a-i;
  return { A: RA[i]+(RA[i+1]-RA[i])*t, B: (RB[i]+(RB[i+1]-RB[i])*t)*s };
}

function splitRing(ring){
  const parts=[]; let cur=[ring[0]];
  for(let i=1;i<ring.length;i++){
    const q=ring[i-1], p=ring[i], d=p[0]-q[0];
    if(Math.abs(d)>180){
      const edgeQ = d>0 ? -180 : 180, edgeP = -edgeQ;
      const dw = d - 360*Math.sign(d);
      const t = dw!==0 ? (edgeQ-q[0])/dw : 0;
      const latX = q[1] + (p[1]-q[1])*Math.max(0,Math.min(1,t));
      cur.push([edgeQ,latX]); parts.push(cur); cur=[[edgeP,latX],p];
    } else cur.push(p);
  }
  parts.push(cur);
  // The ring is closed, so its final piece continues into its first piece. Without rejoining
  // them, each is closed by a straight chord back to its own start -- which for Russia cuts a
  // visible gash diagonally across Siberia. Rejoined, every piece begins and ends on the same
  // ±180 edge, so the closing segment lies along the map border and is invisible.
  if(parts.length>1) parts[0] = parts.pop().concat(parts[0]);
  return parts.filter(r=>r.length>2);
}

function HSL(h,s,l){
  h=((h%360)+360)%360; s=Math.max(0,Math.min(100,s))/100; l=Math.max(0,Math.min(100,l))/100;
  const c=(1-Math.abs(2*l-1))*s, x=c*(1-Math.abs((h/60)%2-1)), m=l-c/2;
  const seg=[[c,x,0],[x,c,0],[0,c,x],[0,x,c],[x,0,c],[c,0,x]][Math.floor(h/60)%6];
  return '#'+seg.map(v=>Math.round((v+m)*255).toString(16).padStart(2,'0')).join('');
}

function volColor(u){ return isDark() ? HSL(6-2*u,55+40*u,18+34*u) : HSL(8-4*u,58+34*u,90-48*u); }

function pxColor(u){ return isDark() ? HSL(212-152*u,40+35*u,26+26*u) : HSL(210-150*u,45+30*u,74-28*u); }

function yoyColor(u){ const a=Math.abs(u);
  return isDark() ? (u>=0?HSL(150,35+35*a,20+26*a):HSL(0,35+40*a,20+28*a))
                  : (u>=0?HSL(150,35+40*a,72-24*a):HSL(0,35+45*a,74-26*a)); }

/* zoom / pan state */


/* ---------- map: Robinson projection ----------
   Equirectangular badly distorts high latitudes and made Russia/Canada dominate the frame.
   Robinson is the standard compromise projection for exactly this kind of world thematic map. */
const RA=[1.0000,0.9986,0.9954,0.9900,0.9822,0.9730,0.9600,0.9427,0.9216,0.8962,
          0.8679,0.8350,0.7986,0.7597,0.7186,0.6732,0.6213,0.5722,0.5322];
const RB=[0.0000,0.0620,0.1240,0.1860,0.2480,0.3100,0.3720,0.4340,0.4958,0.5571,
          0.6176,0.6769,0.7346,0.7903,0.8435,0.8936,0.9394,0.9761,1.0000];
function rob(lat){
  const s=lat<0?-1:1, a=Math.min(Math.abs(lat),90)/5;
  const i=Math.min(17,Math.floor(a)), t=a-i;
  return { A: RA[i]+(RA[i+1]-RA[i])*t, B: (RB[i]+(RB[i+1]-RB[i])*t)*s };
}
const RX=0.8487, RY=1.3523, DEG=Math.PI/180;
const MW=1000, LAT0=83, LAT1=-56;
const HALF=RX*Math.PI, SC=MW/(2*HALF);
const YT=RY*rob(LAT0).B, YB=RY*rob(LAT1).B;
const MH=Math.round((YT-YB)*SC);
const mx_=(lon,lat)=>(RX*rob(lat).A*lon*DEG + HALF)*SC;
const my_=lat=>(YT - RY*rob(lat).B)*SC;

/* Split a ring wherever it crosses the antimeridian, inserting the exact edge crossing.
   Without this, Russia's Chukotka and Fiji jump from +179 to -179 and get drawn as a
   horizontal band straight across the map -- the stripes in the first build. */
function splitRing(ring){
  const parts=[]; let cur=[ring[0]];
  for(let i=1;i<ring.length;i++){
    const q=ring[i-1], p=ring[i], d=p[0]-q[0];
    if(Math.abs(d)>180){
      const edgeQ = d>0 ? -180 : 180, edgeP = -edgeQ;
      const dw = d - 360*Math.sign(d);
      const t = dw!==0 ? (edgeQ-q[0])/dw : 0;
      const latX = q[1] + (p[1]-q[1])*Math.max(0,Math.min(1,t));
      cur.push([edgeQ,latX]); parts.push(cur); cur=[[edgeP,latX],p];
    } else cur.push(p);
  }
  parts.push(cur);
  // The ring is closed, so its final piece continues into its first piece. Without rejoining
  // them, each is closed by a straight chord back to its own start -- which for Russia cuts a
  // visible gash diagonally across Siberia. Rejoined, every piece begins and ends on the same
  // ±180 edge, so the closing segment lies along the map border and is invisible.
  if(parts.length>1) parts[0] = parts.pop().concat(parts[0]);
  return parts.filter(r=>r.length>2);
}
const CENT={}, PATHS={};
/* built once the payload is decrypted: geometry travels inside payload.enc */
function buildWorld(GEO, ISO3){
  for(const f of GEO.features){
    const a3=ISO3[String(f.id)]; if(!a3) continue;
    const polys = f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;
    let d='', best=0, bc=null;
    for(const poly of polys){
      for(const ring of poly){
        if(!ring || ring.length<3) continue;
        for(const seg of splitRing(ring)){
          d+='M'+seg.map(c=>mx_(c[0],c[1]).toFixed(1)+','+my_(c[1]).toFixed(1)).join('L')+'Z';
        }
      }
      const ring=poly[0]; if(!ring||ring.length<3) continue;
      let x0=181,x1=-181,y0=91,y1=-91;
      for(const c of ring){ x0=Math.min(x0,c[0]);x1=Math.max(x1,c[0]);y0=Math.min(y0,c[1]);y1=Math.max(y1,c[1]); }
      const area=(x1-x0)*(y1-y0)*Math.cos((y0+y1)/2*DEG);
      if(area>best){ best=area; bc=[(x0+x1)/2,(y0+y1)/2]; }
    }
    PATHS[a3]=(PATHS[a3]||'')+d;
    if(bc && !CENT[a3]) CENT[a3]=bc;
  }
  // hand-set anchors where the bbox centroid falls in water or on the wrong island
  Object.assign(CENT,{IDN:[114,-3.5],CHN:[108,33],IND:[79,22],TWN:[121,23.7],HKG:[114.1,22.3],
    SGP:[103.8,1.35],PHL:[122,12],MYS:[110,3.5],JPN:[138,36],KOR:[127.8,36.5],VNM:[106,16],
    THA:[101,15],BGD:[90,24],PAK:[69,30],LKA:[81,7.5],MMR:[96,21],KHM:[105,12.5],BRN:[114.7,4.5],
    NZL:[173,-41],AUS:[134,-25],USA:[-98,39],RUS:[95,62],GBR:[-2,54],NOR:[9,61],CHL:[-71,-35],
    PNG:[144,-6],ARE:[54,24],OMN:[57,21],TUR:[35,39],ZAF:[24,-29],BRA:[-52,-11],MEX:[-102,24]});
}

/* theme-aware map palette */
const isDark = () => document.documentElement.dataset.theme==='dark';
const cssv = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
/* Emit hex, not hsl(): SVG 1.1 renderers (and some PDF export paths) do not accept hsl()
   in a fill attribute, which silently renders every choropleth country black. */
function HSL(h,s,l){
  h=((h%360)+360)%360; s=Math.max(0,Math.min(100,s))/100; l=Math.max(0,Math.min(100,l))/100;
  const c=(1-Math.abs(2*l-1))*s, x=c*(1-Math.abs((h/60)%2-1)), m=l-c/2;
  const seg=[[c,x,0],[x,c,0],[0,c,x],[0,x,c],[x,0,c],[c,0,x]][Math.floor(h/60)%6];
  return '#'+seg.map(v=>Math.round((v+m)*255).toString(16).padStart(2,'0')).join('');
}
function volColor(u){ return isDark() ? HSL(6-2*u,55+40*u,18+34*u) : HSL(8-4*u,58+34*u,90-48*u); }
function pxColor(u){ return isDark() ? HSL(212-152*u,40+35*u,26+26*u) : HSL(210-150*u,45+30*u,74-28*u); }
function yoyColor(u){ const a=Math.abs(u);
  return isDark() ? (u>=0?HSL(150,35+35*a,20+26*a):HSL(0,35+40*a,20+28*a))
                  : (u>=0?HSL(150,35+40*a,72-24*a):HSL(0,35+45*a,74-26*a)); }

/* zoom / pan state */
const FOCUS={ world:{lon:0,lat:14,k:1}, apac:{lon:112,lat:14,k:2.6}, eu:{lon:14,lat:48,k:3.2} };
function applyView(){
  const g=document.getElementById('mapG'); if(!g) return;
  const {k,tx,ty}=S.view;
  g.setAttribute('transform',`translate(${tx} ${ty}) scale(${k})`);
}
function focusOn(name){
  if(name==='world'){ S.view={k:1,tx:0,ty:0}; applyView(); return; }
  const f=FOCUS[name]||FOCUS.world;
  const cx=mx_(f.lon,f.lat), cy=my_(f.lat);
  S.view={k:f.k, tx:MW/2-cx*f.k, ty:MH/2-cy*f.k};
  applyView();
}
function zoomBy(mult, ox, oy){
  const v=S.view, k=Math.max(1,Math.min(12,v.k*mult));
  const cx=ox??MW/2, cy=oy??MH/2;
  S.view={k, tx:cx-(cx-v.tx)*(k/v.k), ty:cy-(cy-v.ty)*(k/v.k)};
  applyView();
}

