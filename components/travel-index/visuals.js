(function(root){
 'use strict';
 const M=root.TravelModel,colors={positive:'#478b70',negative:'#bc7463',neutral:'#bdc8b6',mixed:'#c49b58',unknown:'#e0e5d8',excluded:'#d2d8cd'};
 const palette=['#2f7559','#b88d50','#778bb1','#bf7b6b','#7f8d60','#669fa0','#927f9e','#a78b6d'];
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const motif={
  美食:'<path d="M5 17h26c-1 8-6 12-13 12S6 25 5 17Zm-1-4h28M14 5c-3 3 3 4 0 7M22 4c-3 3 3 4 0 7M9 31h18"/>',
  住宿:'<path d="m4 16 14-11 14 11M7 14v17h22V14M14 31V20h8v11M10 17h2m12 0h2M4 31h29"/>',
  景区:'<path d="m3 28 10-18 8 12 5-8 8 14M2 32h32M16 28l5-6M26 9a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z"/>',
  商业街:'<path d="M5 16V31h26V16M3 16l3-9h24l3 9M4 16c2 4 6 4 8 0 2 4 6 4 8 0 2 4 6 4 8 0 2 3 4 3 5 0M11 7l-1 9M18 7v9M25 7l1 9M10 31V22h7v9M23 22h4v5h-4Z"/>'
 };
 Object.assign(motif,{'地方美食':motif.美食,'精品民宿':motif.住宿,'主题酒店':motif.住宿,'传统景区':motif.景区,'漫游长廊核心点位':motif.景区,'城市休闲空间':motif.商业街});
 const slug=c=>({'美食':'food','地方美食':'food','住宿':'stay','精品民宿':'stay','主题酒店':'stay','景区':'scenic','传统景区':'scenic','漫游长廊核心点位':'scenic','商业街':'street','城市休闲空间':'street'}[c]||'scenic');
 function icon(category){return `<svg viewBox="0 0 36 36" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">${motif[category]||motif.景区}</svg>`}
 function landscape(color='#4d785c',accent='#c3a46a'){
  return `<svg viewBox="0 0 900 230" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="山水线描"><circle cx="716" cy="58" r="26" fill="${accent}" opacity=".7"/><g fill="none" stroke="${color}" stroke-width="1.1" opacity=".4">${Array.from({length:7},(_,i)=>`<path d="M-20 ${180+i*9}Q100 ${10+i*11} 215 ${110+i*10}T460 ${90+i*12}T720 ${112+i*9}T940 ${95+i*9}"/>`).join('')}</g><path d="M0 211Q170 168 292 188T620 169T900 209V230H0Z" fill="${color}" opacity=".08"/></svg>`;
 }
 function sparkline(rows,{color='#668d71',width=110,height=36,fill=false,key='score'}={}){
  rows=rows.filter(row=>Number.isFinite(row[key]));
  if(!rows.length)return '<span class="score-sub">暂无日值</span>';
  if(rows.length===1&&rows[0].simulated===false)return '<span class="score-sub">批次快照</span>';
  const values=rows.map(p=>p[key]),lo=Math.min(...values),hi=Math.max(...values),span=hi-lo||1;
  const pts=values.map((v,i)=>`${4+i*(width-8)/Math.max(1,values.length-1)},${height-5-(v-lo)/span*(height-10)}`);
  return `<svg class="mini-trend" viewBox="0 0 ${width} ${height}" aria-hidden="true">${fill?`<polygon points="4,${height} ${pts.join(' ')} ${width-4},${height}" fill="${color}" opacity=".1"/>`:''}<polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="1.5"/><circle cx="${pts.at(-1).split(',')[0]}" cy="${pts.at(-1).split(',')[1]}" r="2" fill="${color}"/></svg>`;
 }
 let chartIndex=0;
 function chart(series,axisOptions={mode:'auto',min:0,max:100},height=300,width=920){
  const available=series.filter(s=>s.rows.length),dates=[...new Set(available.flatMap(s=>s.rows.map(r=>r.date)))].sort().slice(-10);
  if(!dates.length)return '<div class="section-empty">暂无可用的每日指数</div>';
  const axis=M.axis(available,axisOptions.mode,axisOptions),w=Math.max(360,width),h=height,l=48,r=22,t=20,b=34,span=axis.max-axis.min||1;
  const x=i=>l+i*(w-l-r)/Math.max(1,dates.length-1),y=v=>t+(axis.max-v)/span*(h-t-b),clip='plot-'+(++chartIndex);
  let svg=`<svg class="chart" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(available.map(s=>s.name).join('、'))}每日指数，Y轴 ${M.fmt(axis.min,1)} 至 ${M.fmt(axis.max,1)}" data-y-min="${axis.min}" data-y-max="${axis.max}" data-axis-mode="${axis.mode}"><defs><clipPath id="${clip}"><rect x="${l-4}" y="${t-4}" width="${w-l-r+8}" height="${h-t-b+8}"/></clipPath></defs>`;
  for(let i=0;i<=4;i++){const v=axis.min+span*i/4;svg+=`<path d="M${l} ${y(v)}H${w-r}" stroke="#e7ebe1" stroke-dasharray="2 5"/><text x="${l-10}" y="${y(v)+4}" text-anchor="end">${M.fmt(v,span<6?1:0)}</text>`}
  dates.forEach((d,i)=>{svg+=`<text x="${x(i)}" y="${h-7}" text-anchor="middle">${d.slice(5).replace('-','/')}</text>`});
  svg+=`<g clip-path="url(#${clip})">`;
  available.forEach((s,i)=>{
   const vals=new Map(s.rows.map(r=>[r.date,r.score])),color=s.color||palette[i%palette.length];let segment=[];
   const flush=()=>{if(segment.length){const points=segment.join(' ');svg+=`<polyline points="${points}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round" pointer-events="none"/><polyline class="chart-hit" points="${points}" fill="none" stroke="transparent" stroke-width="15" data-tip="${esc(s.name)}" tabindex="0" aria-label="${esc(s.name)}"><title>${esc(s.name)}</title></polyline>`}segment=[]};
   dates.forEach((d,j)=>{if(vals.has(d))segment.push(x(j)+','+y(vals.get(d)));else flush()});flush();
   dates.forEach((d,j)=>{if(vals.has(d)){const v=vals.get(d),tip=s.pointTooltip?s.pointTooltip(s.rows.find(row=>row.date===d)):`${s.name} · ${d} · ${M.fmt(v)}`;svg+=`<circle class="chart-point" data-generated="${s.rows.find(row=>row.date===d)?.simulated!==false}" cx="${x(j)}" cy="${y(v)}" r="3.2" fill="${color}" stroke="transparent" stroke-width="10" data-date="${d}" data-value="${v}" data-curve="${esc(s.name)}" data-tip="${esc(tip)}" tabindex="0" aria-label="${esc(tip)}"><title>${esc(tip)}</title></circle>`}});
  });return svg+'</g></svg>';
 }
 function legend(series){return series.filter(s=>s.rows.length).map((s,i)=>`<span class="legend-item"><i style="--legend:${s.color||palette[i%palette.length]}"></i>${esc(s.name)}</span>`).join('')}
 function sentimentLegend(){return ['positive','negative','neutral','mixed'].map(l=>`<span><i style="--color:${colors[l]}"></i>${M.labels[l]}</span>`).join('')}
 function aspectRows(aspects,{interactive=true,aesthetic=false}={}){
  if(!aspects.length)return '<div class="section-empty">暂无这类方面的原文提及</div>';
  return aspects.map(a=>`<${interactive?'button':'div'} class="aspect-row" ${interactive?`data-aspect="${esc(a.id)}" data-aesthetic="${aesthetic}" aria-label="查看${esc(a.name)}的${a.n}条原文"`:''}><span class="aspect-name">${esc(a.name)}</span><span class="aspect-track" role="img" aria-label="正向${a.positive}，负向${a.negative}，中性${a.neutral}，混合${a.mixed}">${['positive','negative','neutral','mixed'].map(l=>`<span style="width:${a.n?100*a[l]/a.n:0}%;background:${colors[l]}"></span>`).join('')}</span><span class="aspect-count">${a.n}</span></${interactive?'button':'div'}>`).join('');
 }
 function donut(counts){
  const keys=['positive','negative','neutral','mixed'],n=M.validCount(counts),radius=53,length=2*Math.PI*radius;let offset=0;
  let svg='<svg class="donut" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 150 150" role="img" aria-label="有效文本情感分布"><circle cx="75" cy="75" r="53" fill="none" stroke="#f0f3eb" stroke-width="13"/>';
  keys.forEach(k=>{const arc=n?length*(counts[k]||0)/n:0;svg+=`<circle cx="75" cy="75" r="53" fill="none" stroke="${colors[k]}" stroke-width="13" stroke-dasharray="${arc} ${length}" stroke-dashoffset="${-offset}" transform="rotate(-90 75 75)"><title>${M.labels[k]}：${counts[k]||0}</title></circle>`;offset+=arc});
  return svg+`<text x="75" y="73" text-anchor="middle" font-size="27">${n.toLocaleString('zh-CN')}</text><text x="75" y="94" text-anchor="middle" style="font-family:sans-serif;font-size:9px;fill:#97a38c">有效文本</text></svg>`;
 }
 function radar(aspects){
  const rows=aspects.slice(0,6);if(rows.length<3)return '<div class="section-empty">现有审美方面少于3项，详见右侧原文提及。</div>';
  const scoreMode=rows.every(a=>a.simulated&&Number.isFinite(a.score));
  const w=390,cx=195,cy=175,r=112,max=scoreMode?100:Math.max(...rows.map(a=>a.n)),point=(i,scale=1)=>{const angle=-Math.PI/2+2*Math.PI*i/rows.length;return[cx+Math.cos(angle)*r*scale,cy+Math.sin(angle)*r*scale]};
  let svg='<svg class="radar" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 390 350" role="img" aria-label="审美维度图">';
  for(const scale of [.25,.5,.75,1])svg+=`<polygon points="${rows.map((_,i)=>point(i,scale).join(',')).join(' ')}" fill="none" stroke="#e3e9db"/>`;
  rows.forEach((a,i)=>{const [x,y]=point(i),[tx,ty]=point(i,1.24);svg+=`<path d="M${cx} ${cy}L${x} ${y}" stroke="#e3e9db"/><text x="${tx}" y="${ty}" text-anchor="middle" style="font:9px sans-serif;fill:#829573">${esc(a.name.slice(0,9))}</text><text x="${tx}" y="${ty+14}" text-anchor="middle" style="font:10px Georgia,serif;fill:#5c7e50">${scoreMode?M.fmt(a.score,1)+'分':a.n+'条'}</text>`});
  const points=rows.map((a,i)=>point(i,(scoreMode?a.score:a.n)/max));svg+=`<polygon points="${points.map(p=>p.join(',')).join(' ')}" fill="#4e856925" stroke="#598169" stroke-width="1.6"/>`;
  points.forEach(([x,y])=>svg+=`<circle cx="${x}" cy="${y}" r="3" fill="#598169"/>`);return svg+'</svg>';
 }
 function quote(e,{interactive=true}={}){
  return `<article class="quote-card ${esc(e.label)} ${e.simulated?'generated-value':''}"><div class="quote-tag"><span>${esc(e.aspect)}</span><span>${M.labels[e.label]}</span></div><blockquote>“${esc(e.quote)}”</blockquote><div class="quote-meta"><span>${e.simulated?'':e.quality==='summary'?'采集摘要 · ':e.quality&&e.quality!=='full'?'采集片段 · ':''}${M.platforms[e.platform]} · ${e.kind==='post'?'帖子':'一级评论'}</span>${interactive?`<button data-doc="${esc(e.document_id)}">完整语境 ↗</button>`:`<span>${esc(e.date_raw||'日期未显示')}</span>`}</div></article>`;
 }
 root.TravelVisuals={esc,colors,palette,icon,slug,landscape,sparkline,chart,legend,sentimentLegend,aspectRows,donut,radar,quote};
})(globalThis);
