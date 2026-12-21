/* Product rankings and detail views. The validated analysis remains the source of truth. */
(async function(){
 'use strict';
 const M=TravelModel,V=TravelVisuals,I=TravelIndexMetrics,{esc}=V,$=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
 async function loadJSON(url){
  if(url.startsWith('/api/')){
   for(let attempt=0;attempt<3;attempt++){
    try{const r=await fetch(url,{signal:AbortSignal.timeout(20000)});if(!r.ok){const error=new Error('数据暂时无法加载，请稍后重试。');error.permanent=r.status>=400&&r.status<500&&r.status!==429;throw error}return await r.json()}
    catch(error){if(error.permanent||attempt===2)throw error;await new Promise(resolve=>setTimeout(resolve,400*(attempt+1)))}
   }
  }
  if(typeof DecompressionStream==='function' && !url.includes('evidence/')){
   try{const r=await fetch(url+'.gz');if(r.ok&&r.body)return await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json()}catch(_){/* Plain JSON remains available for older browsers and failed transfers. */}
  }
  const r=await fetch(url);if(!r.ok)throw new Error('数据暂时无法加载，请稍后重试。');return r.json();
 }
 const D=await loadJSON($('meta[name="travel-catalog"]').content),byId=new Map(D.objects.map(o=>[o.id,o]));
 const dates=[...D.meta.common_dates].sort(),lastDate=dates.at(-1),pageSize=15;
 const API='/api/travel-demo/v1',platformKeys=['combined','wechat','douyin','xiaohongshu','weibo'];
 const categories=['food','homestay','hotel','scenic','urban','corridor'].map(id=>D.categories.find(c=>c.id===id)).filter(Boolean),categoryName=I.categoryName;
 const defaultCategory=categories[0].name,scenicCategory=categories.find(c=>c.id==='scenic').name,monthDates=new Map(dates.map(d=>[d.slice(0,7),d]));
 const categoryValue=value=>categories.find(c=>c.id===value||c.name===value||categoryName(c.name)===value)?.name;
 const state={rank:{category:defaultCategory,metric:'heat',sort:'combined',direction:'desc',date:lastDate,query:'',page:0},object:null,section:'heat',detail:{platform:'combined',date:lastDate},detailModes:new Set(['combined']),detailAxis:{mode:'auto',min:0,max:100},compare:{platform:'combined',category:scenicCategory,metric:'heat',query:'',selected:new Set(),autoPick:true,axis:{mode:'auto',min:0,max:100}},evidence:null};
 let rankingRequest=0,compareRequest=0,searchTimer,initialRanking=D.initial_ranking,currentRanking=null;
 const parts=new Map(),lookup=new Map(D.lookup.map(o=>[o.id,o]));
 function part(category,panel){
  const key=categories.find(c=>c.name===category).id+'-'+panel;
  if(!parts.has(key))parts.set(key,loadJSON('data/'+key+'.json').catch(e=>{parts.delete(key);throw e}));
  return parts.get(key);
 }
 async function api(route,f={}){
  const q=(f.query||'').trim().toLowerCase();
  if(route.startsWith('/products/')){
   const item=lookup.get(decodeURIComponent(route.split('/').pop()));
   if(!item)throw Error('未找到产品');
   return (await part(item.category,item.panel)).find(o=>o.id===item.id);
  }
  const cat=categoryValue(f.category),seen=new Set();
  if(route==='/suggestions'||route==='/options'){
   const suggestions=route==='/suggestions';
   const order=o=>o.name.toLowerCase()===q?0:o.name.toLowerCase().startsWith(q)?1:o.name.toLowerCase().includes(q)?2:3;
   const rows=D.lookup.filter(o=>(!cat||o.category===cat)&&(q?o.search_text.includes(q):o.panel)).sort((a,b)=>(suggestions?order(a)-order(b):0)||b.heat_snapshot-a.heat_snapshot||a.id.localeCompare(b.id)).filter(o=>!seen.has(o.entity_id)&&seen.add(o.entity_id)).slice(0,f.limit||120).map(o=>({...o,matched_alias:order(o)===3?o.aliases.find(a=>a.toLowerCase().includes(q)):null}));
   return {rows};
  }
  const pool=[...await part(cat,1)];
  if(q&&D.lookup.some(o=>!o.panel&&o.category===cat))pool.push(...await part(cat,0));
  const candidates=pool.sort((a,b)=>a.id.localeCompare(b.id)).filter(o=>!seen.has(o.entity_id)&&seen.add(o.entity_id));
  const columns=boardColumns(f.metric,cat),sort=columns.some(([k])=>k===f.sort)?f.sort:'combined',prior=I.previousMonth(f.date,dates);
  const series=(o,key)=>I.series(o,f.metric,f.metric==='heat'?key:'combined',dates,f.metric==='heat'||key==='combined'?'total':key);
  const score=(o,k,d)=>series(o,k).find(v=>v.date===d)?.score??null;
  const ranked=d=>{
   const rows=candidates.map(o=>({o,p:+(o.data_status==='partial'),v:score(o,sort,d)})).sort((a,b)=>b.p-a.p||(b.v??-1)-(a.v??-1));
   let rank=0;rows.forEach((r,i)=>{if(!i||r.v!==rows[i-1].v||r.p!==rows[i-1].p)rank=i+1;r.rank=r.v===null?null:rank});return rows;
  };
  const prev=new Map(prior?ranked(prior).map(r=>[r.o.id,r.rank]):[]);
  const all=ranked(f.date).filter(r=>r.o.search_text.includes(q));
  if(f.direction==='asc')all.sort((a,b)=>b.p-a.p||(a.v??Infinity)-(b.v??Infinity));
  const size=f.page_size||15,page=Math.min(f.page||0,Math.max(0,Math.ceil(all.length/size)-1));
  const rows=all.slice(page*size,page*size+size).map(({o,v,rank})=>{
   const details=Object.fromEntries(columns.map(([k])=>[k,k==='combined'?o[f.metric]:(f.metric==='sentiment'?o.aspects:o.aesthetic_aspects).find(a=>a.id===k)]));
   return {object:o,value:v,rank,monthly_change:rank&&prev.get(o.id)?prev.get(o.id)-rank:null,score_details:details,values:Object.fromEntries(columns.map(([k])=>[k,score(o,k,f.date)])),trend:series(o,sort).filter(p=>p.date<=f.date).slice(-10)};
  });
  return {rows,columns,page,total:all.length,scope:f,previous_month_date:prior,candidate_count:categories.find(c=>c.name===cat).entities};
 }
 async function exportTable(f){
  const {rows,columns}=await api('/index-rankings',{...f,page:0,page_size:D.lookup.length});
  const csv=[['排名','产品名称',...columns.map(c=>c[1]),'月度排名变化','日期'],...rows.map(r=>[r.rank,r.object.name,...columns.map(([k])=>r.values[k]),r.monthly_change,f.date])];
  return {text:()=> '\uFEFF'+csv.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n')};
 }

 function remember(o){if(!byId.get(o.id)?.details_loaded||o.details_loaded)byId.set(o.id,o);return byId.get(o.id)}
 async function getProduct(id){const known=byId.get(id);if(known?.details_loaded)return known;const o=await api('/products/'+encodeURIComponent(id),{report_version:D.report_version||'',heat_scale_version:D.heat_scale_version||''});remember(o);if(o.audience&&!D.audience.profiles.some(p=>p.object===o.name))D.audience.profiles.push(o.audience);return o}
 const cache=new Map(),dialogFocus=new Map(),detailPanels=new Map(),searchCompletions=[];let toastTimer,routeVersion=0,detailContext='';
 if('scrollRestoration' in history)history.scrollRestoration='manual';
 function productAvatar(o){
  return `<span class="avatar-fallback">${V.icon(o.category)}</span>${o.image?`<img class="product-photo" src="${esc(o.image.thumbnail)}" width="160" height="120" loading="lazy" decoding="async" alt="">${o.image.illustrative?'<span class="photo-demo-tag">示意</span>':''}`:''}`;
 }
 function productBanner(o){
  const p=o.image;if(!p?.banner)return '';
  return `<picture class="product-cover"><source media="(max-width:600px)" srcset="${esc(p.mobile)}"><img class="product-banner-photo" src="${esc(p.banner)}" width="1280" height="580" fetchpriority="high" decoding="async" alt="${esc(p.alt)}"></picture><div class="product-cover-shade" aria-hidden="true"></div>`;
 }
 function photoCredit(o){
  const p=o.image;if(!p?.source_url)return '';
  return `<div class="product-photo-credit">${p.illustrative?`<span>${esc(p.label)}</span>`:''}<a href="${esc(p.source_url)}" target="_blank" rel="noopener noreferrer" title="${esc(p.source_title)}">图片来源 ↗</a></div>`;
 }
 document.addEventListener('error',event=>{
  const target=event.target;
  if(target.matches?.('.product-photo')){target.parentElement.querySelector('.photo-demo-tag')?.remove();target.remove()}
  if(target.matches?.('.product-banner-photo')){target.closest('.product-hero')?.classList.remove('has-photo');target.closest('picture')?.remove()}
 },true);
 const num=n=>n.toLocaleString('zh-CN');
 function toast(text){clearTimeout(toastTimer);$('#toast').textContent=text;$('#toast').hidden=false;toastTimer=setTimeout(()=>$('#toast').hidden=true,3500)}
 function showDialog(dialog){if(!dialog.open){dialogFocus.set(dialog,document.activeElement);dialog.showModal();document.body.style.overflow='hidden'}}
 for(const dialog of $$('dialog')){
  dialog.addEventListener('close',()=>{if(!$$('dialog[open]').length)document.body.style.overflow='';const target=dialogFocus.get(dialog);if(target&&document.contains(target))target.focus()});
  dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}});
 }
 $$('[data-close-dialog]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
 function preferredOptions(o,options=state.rank){return {platform:platformKeys.includes(options.platform||options.sort)?(options.platform||options.sort):'combined',date:options.date||lastDate}}
 function productURL(o,section='heat',options=preferredOptions(o)){return '#product/'+o.id+'/'+section+'?'+new URLSearchParams({platform:options.platform,date:options.date})}
 function productLink(o,section='heat',options){return location.origin+location.pathname+productURL(o,section,options)}
 function deltaHTML(value){return value===null?'<span class="delta flat">—</span>':`<span class="delta ${value>0?'up':value<0?'down':'flat'}">${value>0?'↗ +':value<0?'↘ ':''}${M.fmt(value)} 点</span>`}
 function scoreHTML(value,emphasis=false,small=''){return `<span class="score-number ${emphasis?'emphasis':''}">${M.fmt(value)}</span>${small?`<span class="score-sub">${esc(small)}</span>`:''}`}
 function metricCard(label,value,note,extra=''){return `<div class="product-metric"><span>${esc(label)}</span><strong>${esc(value)}</strong>${extra}<small>${esc(note)}</small></div>`}
 function renderSummary(){
  $('#heroPeriod').textContent='演示区间 '+dates[0].replaceAll('-','.')+' — '+lastDate.replaceAll('-','.');
  $('#heroSignalValues').innerHTML=`${M.fmt(D.industry.at(-1).rebased)} <small>首日 = 100</small>`;
  const stats=[[num(D.meta.objects),'候选产品','六个监测品类'],[num(D.meta.panel_entities),'榜单展示对象','跨品类按实体去重'],[String(dates.length),'每日热度','近10日走势'],[String(D.meta.history_objects),'历史样本关联','已采集数据独立保留']];
  $('#summaryStats').innerHTML=stats.map(([value,label,note])=>`<div class="summary-stat"><strong>${value}</strong><div><span>${label}</span><small>${note}</small></div></div>`).join('');
  $('#footerPeriod').textContent=`演示区间 ${dates[0]} — ${lastDate}`;
 }
 function boardColumns(metric,category=state.rank.category){return I.columns(metric,D.taxonomies[category])}
 function renderRankColumns(f){
  const columns=boardColumns(f.metric);
  $('#rankingColumns').innerHTML='<tr><th scope="col">项目</th><th scope="col">产品名称</th>'+columns.map(([key,label])=>`<th scope="col"${f.sort===key?' aria-sort="'+(f.direction==='asc'?'ascending':'descending')+'"':''}><button type="button" data-sort="${key}" class="rank-sort-button ${f.sort===key?'active':''}" aria-label="按${label}排序">${label} <span aria-hidden="true">${f.sort!==key?'⇅':f.direction==='asc'?'↑':'↓'}</span></button></th>`).join('')+'<th scope="col">月度排名变化</th><th scope="col">近10日走势</th><th scope="col">操作</th></tr>';
  $('#rankSort').innerHTML=columns.map(([key,label])=>`<option value="${key}">${label}</option>`).join('');$('#rankSort').value=f.sort;
  $('#rankDirection').textContent=f.direction==='asc'?'升序 ↑':'降序 ↓';
 }
 function changeRankSort(key,toggle=true){const f=state.rank;f.direction=toggle&&f.sort===key&&f.direction==='desc'?'asc':'desc';f.sort=key;f.page=0;renderRankRows()}
 function renderRanking(){
  const f=state.rank;if(!boardColumns(f.metric).some(([key])=>key===f.sort))f.sort='combined';
  $('#rankCategories').innerHTML=categories.map(c=>`<button type="button" data-category="${c.name}" class="${f.category===c.name?'active':''}" aria-pressed="${f.category===c.name}">${categoryName(c.name)}<small>${c.panel_count}</small></button>`).join('');
  $('#rankMetrics').innerHTML=[['heat','热度榜'],['sentiment','舆情榜'],['aesthetic','审美榜']].map(([key,name])=>`<button type="button" data-metric="${key}" class="${key===f.metric?'active':''}" aria-pressed="${key===f.metric}">${name}</button>`).join('');
  $('#rankDate').value=f.date;$('#rankSearch').value=f.query;$('#heroSearch').value=f.query;
  $$('[data-category]').forEach(b=>b.onclick=()=>{clearTimeout(searchTimer);f.category=b.dataset.category;f.query='';f.page=0;renderRanking()});
  $$('[data-metric]').forEach(b=>b.onclick=()=>{f.metric=b.dataset.metric;f.sort='combined';f.direction='desc';f.page=0;renderRanking()});
  return renderRankRows();
 }
 function monthDelta(value){return value===null?'<span class="delta flat" title="暂无上月同口径排名">—</span>':`<span class="delta ${value>0?'up':value<0?'down':'flat'}">${value>0?'↑ '+value+' 位':value<0?'↓ '+Math.abs(value)+' 位':'持平'}</span>`}
 async function renderRankRows(){
  const token=++rankingRequest,f={...state.rank};renderRankColumns(f);$('.ranking-table-wrap').setAttribute('aria-busy','true');
  try{
   const useInitial=initialRanking&&f.category===defaultCategory&&f.metric==='heat'&&f.sort==='combined'&&f.direction==='desc'&&f.date===lastDate&&!f.query&&f.page===0&&initialRanking.rows.every(r=>r.values&&Object.hasOwn(r.values,'douyin'));
   const result=useInitial?initialRanking:await api('/index-rankings',{...f,page_size:pageSize});initialRanking=null;if(token!==rankingRequest)return;currentRanking=result;
   const rows=result.rows,pages=Math.max(1,Math.ceil(result.total/pageSize)),columns=boardColumns(f.metric),sortLabel=columns.find(([key])=>key===f.sort)[1];
   state.rank.page=result.page;rows.forEach(r=>remember(r.object));
   $('#rankingTitle').textContent=categoryName(f.category)+'排行榜';
   $('#rankingContext').textContent=`${f.date.slice(0,7)} · 截至 ${result.scope.date} · ${sortLabel}${f.direction==='asc'?'升序':'降序'}`;
   $('#rankingCount').textContent=`${num(result.total)} 个展示产品 · ${num(result.candidate_count)} 个候选`;
   $('#rankingFootnote').textContent=(result.previous_month_date?'月度排名变化对照 '+result.previous_month_date+'；':'暂无上月同口径排名，月度变化显示“—”；')+'走势对应当前排序指标。';
   $('#rankingRows').innerHTML=rows.map(r=>{
    const o=r.object,href=productURL(o,{heat:'heat',sentiment:'opinion',aesthetic:'aesthetic'}[f.metric],preferredOptions(o,f)),label=r.rank===null?'—':String(r.rank).padStart(2,'0');
    const data=columns.map(([key,name],i)=>`<td style="--score-column:${i===0?'1 / -1':(i-1)%4+1};--score-row:${i===0?2:3+Math.floor((i-1)/4)}" class="board-score ${sourceClass(o,f.metric,f.metric==='heat'?key:'combined',f.date)}" data-label="${name}">${scoreHTML(r.values[key],key==='combined',f.metric==='aesthetic'&&o.aesthetic.applicable===false?'不适用':'')}${f.metric==='heat'?'':scoreSupport(r.score_details?.[key])}</td>`).join('');
    return `<tr data-product-id="${o.id}" style="--score-rows:${Math.ceil((columns.length-1)/4)}"><td class="board-position"><span class="rank-position ${r.rank&&r.rank<=3?'top':''}">${label}</span></td><td class="board-product"><div class="product-cell"><a href="${href}" class="product-avatar ${V.slug(o.category)}" tabindex="-1" aria-hidden="true">${productAvatar(o)}</a><a href="${href}"><span class="product-name">${esc(o.name)}</span><span class="product-sub">${esc(o.city)} · ${categoryName(o.category)}</span></a></div></td>${data}<td class="board-monthly" data-label="月度排名变化">${monthDelta(r.monthly_change)}</td><td class="board-trend" data-label="近10日走势" title="${sortLabel}近10日走势">${V.sparkline(r.trend)}</td><td class="board-actions"><div class="row-actions"><a href="${href}" aria-label="查看${esc(o.name)}详情">详情 ↗</a><button type="button" data-poster="${o.id}" aria-label="分享${esc(o.name)}海报"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><rect x="4" y="6" width="12" height="12" rx="1"/><path d="M10 13V2m-4 4 4-4 4 4"/></svg></button></div></td></tr>`;
   }).join('')||`<tr><td colspan="${boardColumns(f.metric,f.category).length+5}" class="empty">此品类没有匹配的产品。试试标准名称或别名。</td></tr>`;
   $('#rankPage').textContent=`${result.page+1} / ${pages}`;$('#rankPrev').disabled=result.page===0;$('#rankNext').disabled=result.page>=pages-1;
   $$('[data-poster]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{const o=await getProduct(b.dataset.poster);await TravelExports.openPoster({object:o,options:preferredOptions(o,f)})}catch(_){toast('产品暂时无法加载，请重试。')}finally{b.disabled=false}});
  }catch(error){console.error('Ranking load failed',error);if(token===rankingRequest){$('#rankingRows').innerHTML=`<tr><td colspan="${boardColumns(f.metric,f.category).length+5}" class="empty">榜单暂时无法加载。<button class="text-button" id="retryRank">重试</button></td></tr>`;$('#retryRank').onclick=renderRankRows}}finally{if(token===rankingRequest)$('.ranking-table-wrap').setAttribute('aria-busy','false')}
 }
 function loadDetail(o){
  if(!cache.has(o.id))cache.set(o.id,loadJSON(o.detail_bundle.url).then(data=>{if(data.object_id!==o.id)throw new Error('原文对象不匹配');return data}).catch(e=>{cache.delete(o.id);throw e}));
  return cache.get(o.id);
 }
 function navigateDetail(url){if(location.hash===url)return;history.pushState(null,'',url);showRoute()}
 $('#detailView').addEventListener('click',event=>{
  const link=event.target.closest('a[href^="#product/"]');
  if(!link||!state.object||!link.getAttribute('href').startsWith('#product/'+state.object.id+'/')||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();navigateDetail(link.getAttribute('href'));
 });
 async function showRoute(){
  searchCompletions.forEach(completion=>completion.close());
  const previous=!$('#detailView').hidden&&state.object?{id:state.object.id,section:state.section,context:detailContext,y:window.scrollY}:null;
  if(previous&&detailContext&&$('#detailContent').dataset.panelContext===detailContext)detailPanels.set(previous.section,{nodes:[...$('#detailContent').childNodes],scrollY:previous.y});
  let scrollTarget=0;
  routeVersion++;const version=routeVersion,raw=location.hash.slice(1)||'rank',[path,query='']=raw.split('?'),parts=path.split('/'),params=new URLSearchParams(query);
  let view=parts[0];if(['overview','objects','sentiment','aesthetic','audience'].includes(view))view='rank';if(view==='heat')view='compare';if(view==='method')view='methods';
  if(!['rank','product','compare','methods'].includes(view)){location.replace('#rank');return}
  const ids={rank:'rankingView',product:'detailView',compare:'compareView',methods:'methodsView'};
  $$('.view').forEach(el=>el.hidden=el.id!==ids[view]);
  $$('[data-nav]').forEach(a=>{const active=a.dataset.nav===(view==='product'?'rank':view);a.classList.toggle('active',active);if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
  if(view==='rank'){
   if(query){const f=state.rank;f.category=categoryValue(params.get('category'))||defaultCategory;if(Object.hasOwn(I.labels,params.get('metric')))f.metric=params.get('metric');const sort=params.get('sort')||params.get('platform');if(boardColumns(f.metric,f.category).some(([key])=>key===sort))f.sort=sort;f.direction=params.get('direction')==='asc'?'asc':'desc';f.date=monthDates.get((params.get('date')||'').slice(0,7))||lastDate;f.query=params.get('query')||'';f.page=0}
   renderRanking();document.title=I.brand;
  }
  if(view==='product'){
   const id=D.meta.legacy_routes[parts[1]]||parts[1],section=['heat','opinion','aesthetic','audience','history'].includes(parts[2])?parts[2]:'heat';
   if(!byId.get(id)?.details_loaded){$('#productHeader').innerHTML='<div class="detail-skeleton" role="status">正在加载产品…</div>';$('#detailContent').innerHTML='';$('#detailContent').dataset.panelContext='';$('#productHeader').dataset.panelContext='';$('#detailTabs').innerHTML=''}
   let o;try{o=await getProduct(id)}catch(_){if(version!==routeVersion)return;toast('未找到这个产品，已返回排行榜。');location.replace('#rank');return}if(version!==routeVersion)return;
   if(state.object?.id!==o.id){state.detailAxis={mode:'auto',min:0,max:100};state.detailModes=new Set([params.get('platform')||preferredOptions(o).platform])}
   state.object=o;state.section=section;state.detail={platform:platformKeys.includes(params.get('platform'))?params.get('platform'):preferredOptions(o).platform,date:dates.includes(params.get('date'))?params.get('date'):lastDate};
   const contextKey=o.id+'|'+state.detail.platform+'|'+state.detail.date,preserveHeader=previous?.context===contextKey&&$('#productHeader').dataset.panelContext===contextKey;
   if(detailContext!==contextKey){detailPanels.clear();detailContext=contextKey}
   const saved=detailPanels.get(section);renderProduct(o,section,preserveHeader);document.title=o.name+' · '+I.brand;
   if(previous?.id===o.id){const navTop=$('#productHeader').getBoundingClientRect().bottom+window.scrollY+parseFloat(getComputedStyle($('#detailTabs')).marginTop);scrollTarget=saved?.scrollY??Math.min(previous.y,Math.max(0,navTop-12))}
  }
  if(view==='compare'){
   if(query){const f=state.compare;f.category=categoryValue(params.get('category'))||scenicCategory;f.platform='combined';if(Object.hasOwn(I.labels,params.get('metric')))f.metric=params.get('metric');if(params.has('products')){f.selected=new Set((params.get('products')||'').split(',').filter(id=>/^[a-z0-9-]{1,80}$/.test(id)).slice(0,10));f.autoPick=false}}
   renderCompare();document.title='指数对比 · '+I.brand;
  }
  if(view==='methods'){renderMethods();document.title='指数简介 · '+I.brand}
  window.scrollTo({top:scrollTarget,behavior:'instant'});requestAnimationFrame(()=>{if(version===routeVersion)window.scrollTo({top:scrollTarget,behavior:'instant'})});$('#chartTooltip').hidden=true;
  return version;
 }
 function sourceClass(o,metric='heat',platform='combined',date=lastDate){return I.generated(o,metric,platform,date)?'generated-value':''}
 function renderProduct(o,section,preserveHeader=false){
  const opts=state.detail,heat=M.value(D,o,{metric:'heat',...opts}),place=M.rankOf(D,o,opts),delta=M.change(D,o,opts.platform,opts.date);
  $('#detailBreadcrumb').textContent=o.name;
  if(!preserveHeader){
  $('#productHeader').dataset.panelContext=detailContext;
  $('#productHeader').innerHTML=`<div class="product-hero ${o.image?.banner?'has-photo':''}">${productBanner(o)}<div class="product-heading"><div class="product-identity"><div class="product-avatar ${V.slug(o.category)}" aria-hidden="true">${productAvatar(o)}</div><div><span class="section-index">${categoryName(o.category)} / 产品详情</span><h1>${esc(o.name)}</h1><p class="product-labels">${opts.date} · ${M.platforms[opts.platform]}热度${place.rank?' · 品类内第 '+place.rank+' 名':''}</p></div></div><div class="product-actions"><button class="button button-light" id="productPoster">分享海报 ↗</button><button class="button button-dark" id="productReport">生成分析报告 ↗</button></div></div><div class="product-aliases">查询表达：${o.aliases.map(esc).join(' / ')}</div><div class="contour" aria-hidden="true"></div>${photoCredit(o)}</div><div class="product-metrics">${metricCard(M.platforms[opts.platform]+'热度指数',M.fmt(heat),opts.date,deltaHTML(delta))}${metricCard('舆情指数',M.fmt(o.sentiment.score),`正面 ${M.fmt(o.sentiment.positive_rate,1)}% · ${o.sentiment.support_post_n??o.sentiment.sample_post_n} 篇帖`)}${metricCard('审美指数',M.fmt(o.aesthetic.score),o.aesthetic.applicable===false?'本品类不单列':`正面 ${M.fmt(o.aesthetic.positive_rate,1)}% · ${o.aesthetic.support_post_n??o.aesthetic.sample_post_n} 篇帖`)}${metricCard('帖子 / 一级评论',o.post_n+' / '+num(o.comment_n),'帖子与一级评论数量')}</div>`;
  $('#detailTabs').innerHTML=[['heat','热度走势'],['opinion','舆情分析'],['aesthetic','审美分析'],['audience','群体洞察'],...(o.history?[['history','历史采集']]:[])].map(([key,name])=>`<a data-detail-section="${key}" href="${productURL(o,key,opts)}" class="${key===section?'active':''}" ${key===section?'aria-current="page"':''}>${name}</a>`).join('');
  $('#productPoster').onclick=()=>TravelExports.openPoster({object:o,options:{...opts}});
  $('#productReport').onclick=()=>TravelExports.openReport(o,{...opts});
  }
  $$('#detailTabs a').forEach(a=>{const active=a.dataset.detailSection===section;a.classList.toggle('active',active);if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
  const saved=detailPanels.get(section);if(saved)$('#detailContent').replaceChildren(...saved.nodes);else ({heat:renderProductHeat,opinion:renderProductOpinion,aesthetic:renderProductAesthetic,audience:renderProductAudience,history:renderProductHistory})[section](o);
  $('#detailContent').dataset.panelContext=detailContext;
  const cards=$$('#productHeader .product-metric');
  [sourceClass(o,'heat',opts.platform,opts.date),sourceClass(o,'sentiment'),sourceClass(o,'aesthetic'),o.sentiment.simulated?'generated-value':''].forEach((c,i)=>cards[i]?.classList.toggle('generated-value',!!c));
  $('#detailContent').classList.toggle('generated-analysis',(section==='opinion'&&I.generated(o,'sentiment'))||(section==='aesthetic'&&I.generated(o,'aesthetic'))||section==='audience');
  bindTooltips();
 }
 function axisHTML(prefix,axisState,series){
  const bounds=M.axis(series,axisState.mode,axisState);
  return `<form class="axis-controls" id="${prefix}Form" novalidate><label>Y 轴范围<select id="${prefix}Mode">${[['auto','自动适配'],['full','完整范围 0—100'],['custom','自定义范围']].map(([id,name])=>`<option value="${id}" ${id===axisState.mode?'selected':''}>${name}</option>`).join('')}</select></label><label>下限<input id="${prefix}Min" type="number" min="0" max="100" step="any" value="${M.fmt(bounds.min,1)}" ${axisState.mode==='custom'?'':'disabled'}></label><label>上限<input id="${prefix}Max" type="number" min="0" max="100" step="any" value="${M.fmt(bounds.max,1)}" ${axisState.mode==='custom'?'':'disabled'}></label><button class="button button-light" type="submit" ${axisState.mode==='custom'?'':'disabled'}>应用</button></form><p class="axis-error" id="${prefix}Error" role="alert"></p>`;
 }
 function mountChart({prefix,chartId,legendId,axisId,series,axisState}){
  function draw(){
   $('#'+axisId).innerHTML=axisHTML(prefix,axisState,series);$('#'+chartId).innerHTML=V.chart(series,axisState,300,Math.min(920,Math.max(420,$('#'+chartId).clientWidth)));$('#'+legendId).innerHTML=V.legend(series);bindTooltips();const bounds=M.axis(series,axisState.mode,axisState),clipped=series.flatMap(s=>s.rows).filter(r=>r.score<bounds.min||r.score>bounds.max).length;if(clipped)$('#'+prefix+'Error').textContent='当前有'+clipped+'个点超出所设范围，可扩大Y轴查看。';
   $('#'+prefix+'Mode').onchange=e=>{const bounds=M.axis(series,axisState.mode,axisState);axisState.mode=e.target.value;if(axisState.mode==='custom'){axisState.min=bounds.min;axisState.max=bounds.max}draw()};
   $('#'+prefix+'Form').onsubmit=e=>{
    e.preventDefault();const low=$('#'+prefix+'Min').value,high=$('#'+prefix+'Max').value,next={mode:'custom',min:Number(low),max:Number(high)};
    try{if(!low||!high)throw new Error('请输入上下限。');M.axis(series,'custom',next);Object.assign(axisState,next);draw()}catch(err){$('#'+prefix+'Error').textContent=err.message}
   };
  }draw();
 }
 function renderProductHeat(o){
  const opts=state.detail,summary=M.reportSummary(D,o,opts);
  $('#detailContent').innerHTML=`<div class="detail-grid"><section class="surface"><div class="surface-head"><div><span class="section-index">DAILY HEAT</span><h2>每日热度指数</h2><p>近10日 · 鼠标移入查看日期和分值</p></div><select id="detailPlatform" aria-label="详情热度平台">${platformKeys.map(p=>`<option value="${p}">${M.platforms[p]}热度</option>`).join('')}</select></div><div id="detailHeatModes" class="chart-legend"></div><div id="detailAxis"></div><div id="detailLegend" class="chart-legend"></div><div id="detailChart"></div></section><section class="surface"><div class="surface-head"><div><span class="section-index">PLATFORM HEAT</span><h2>各平台热度</h2><p>${opts.date} · 归一化分值</p></div></div>${platformKeys.slice(1).map(p=>`<div class="platform-card"><div><span class="platform-dot ${p}"></span>${M.platforms[p]}热度</div><strong class="${sourceClass(o,'heat',p,opts.date)}">${M.fmt(M.value(D,o,{metric:'heat',platform:p,date:opts.date}))}</strong></div>`).join('')}<p class="muted-note">综合热度按平台权重合成；当前采用演示配置。</p></section></div><section class="surface full-surface"><div class="surface-head"><div><span class="section-index">OBSERVATIONS</span><h2>本期表现</h2></div><button class="text-button" id="heatReport">生成图文报告 ↗</button></div><div class="insight-list"><p>${esc(summary.heat)}</p><p>${esc(summary.sentiment)}</p><p>${o.aesthetic.applicable?esc(summary.aesthetic):'本品类不单列审美指数；外观与食欲在舆情维度中展示。'}</p></div></section>`;
  $('#detailPlatform').value=opts.platform;$('#detailPlatform').onchange=e=>{state.detailModes=new Set([e.target.value]);navigateDetail(productURL(o,'heat',{...opts,platform:e.target.value}))};
  function draw(){
   $('#detailHeatModes').innerHTML=platformKeys.map(p=>`<label class="legend-item"><input type="checkbox" data-heat-platform="${p}" ${state.detailModes.has(p)?'checked':''}>${M.platforms[p]}热度</label>`).join('');
   const series=[...state.detailModes].map((p,i)=>({name:o.name+' · '+M.platforms[p],rows:M.series(D,o,p).filter(r=>r.date<=opts.date),color:V.palette[i],pointTooltip:row=>TravelHeatScale.pointTooltip({name:o.name,platform:p,...row,values:Object.fromEntries(platformKeys.slice(1).map(key=>[key,M.value(D,o,{platform:key,date:row.date})])),weights:D.meta.platform_weights})}));mountChart({prefix:'detailY',chartId:'detailChart',legendId:'detailLegend',axisId:'detailAxis',series,axisState:state.detailAxis});
   $$('[data-heat-platform]').forEach(input=>input.onchange=()=>{if(input.checked)state.detailModes.add(input.dataset.heatPlatform);else state.detailModes.delete(input.dataset.heatPlatform);draw()});
  }draw();
  $('#heatReport').onclick=()=>TravelExports.openReport(o,{...opts});
 }
 function renderProductHistory(o){
  if(!o.history){$('#detailContent').innerHTML='<div class="surface section-empty">此产品暂未关联历史采集样本。</div>';return}
  const h=o.history,old=h.object,series=['wechat','douyin'].map((p,i)=>({name:M.platforms[p]+'历史热度',rows:h.platform_daily[p],color:V.palette[i]}));
  $('#detailContent').innerHTML=`<p class="period-note"><span class="observed-badge">历史采集</span> ${h.period.start} — ${h.period.end} · ${old.post_n}篇帖子 / ${old.comment_n}条一级评论。</p><section class="surface"><div class="surface-head"><h2>已采集历史热度</h2></div><div class="chart-legend">${V.legend(series)}</div>${V.chart(series,{mode:'auto'})}<table class="history-table"><thead><tr><th>原监测名称</th><th>历史舆情指数</th><th>历史审美指数</th></tr></thead><tbody><tr><td>${esc(old.name)}</td><td>${M.fmt(old.sentiment.score)}</td><td>${M.fmt(old.aesthetic.score)}</td></tr></tbody></table><p class="muted-note">历史文本分析使用当时的维度体系；当前六品类的维度演示独立展示。</p></section><section class="surface full-surface"><div class="surface-head"><h2>历史评价片段</h2></div><div class="evidence-grid">${old.preview_evidence.opinion.slice(0,3).map(e=>V.quote(e,{interactive:false})).join('')}</div></section>`;bindTooltips();
 }
 function opinionDistribution(o){
  const counts=o.label_counts,n=M.validCount(counts),total=Object.values(counts).reduce((a,b)=>a+b,0);
  return `<div class="distribution-top">${V.donut(counts)}<div class="label-list">${['positive','negative','neutral','mixed'].map(l=>`<div><i style="--color:${V.colors[l]}"></i><span class="label">${M.labels[l]}</span><strong>${counts[l]||0}</strong><small>${n?M.fmt((counts[l]||0)/n*100,1):'—'}%</small></div>`).join('')}</div></div><div class="micro-stats"><div><strong>${counts.unknown||0}</strong>证据不足</div><div><strong>${counts.excluded||0}</strong>无关讨论</div><div><strong>${total?M.fmt(100*n/total,1)+'%':'—'}</strong>可判定文本占比</div></div>`;
 }
 function renderProductOpinion(o){
  const aspects=[...o.aspects].sort((a,b)=>b.n-a.n||a.id.localeCompare(b.id));
  $('#detailContent').innerHTML=`<p class="period-note">帖子与一级评论的情感及维度分析。</p><div class="detail-grid equal"><section class="surface"><div class="surface-head"><div><span class="section-index">SENTIMENT DISTRIBUTION</span><h2>用户评价分布</h2></div></div>${opinionDistribution(o)}<p class="muted-note">证据不足和无关讨论不参与舆情计分。</p></section><section class="surface"><div class="surface-head"><div><span class="section-index">EXPERIENCE ASPECTS</span><h2>评价方面 × 情感</h2><p>点击维度查看对应评价</p></div></div><div class="sentiment-legend">${V.sentimentLegend()}</div><div class="aspect-list">${V.aspectRows(aspects)}</div><p class="muted-note">同一文本可涉及多个评价方面。</p></section></div><section class="surface full-surface"><div class="surface-head"><div><span class="section-index">ORIGINAL VOICES</span><h2>评价示例</h2><p>维度名称与上方图表一致</p></div><button class="button button-light" id="allEvidence">查看更多示例 ↗</button></div><div class="evidence-grid">${o.preview_evidence.opinion.map(e=>V.quote(e)).join('')||'<div class="section-empty">暂无可判定的评价原文</div>'}</div></section>`;
  bindAspects(o);bindDocuments(o);$('#allEvidence').onclick=()=>openEvidence(o);
 }
 function renderProductAesthetic(o){
  if(!o.aesthetic.applicable){$('#detailContent').innerHTML='<section class="surface"><div class="surface-head"><h2>美食品类不单列审美指数</h2></div><p class="muted-note">“外观与食欲”保留在舆情分析的评价维度中。</p><a class="button button-light" href="'+productURL(o,'opinion',state.detail)+'">查看评价维度 ↗</a></section>';return}
  const aspects=M.aestheticAspects(o),summary=M.reportSummary(D,o,state.detail);
  $('#detailContent').innerHTML=`<p class="period-note">${esc(summary.aesthetic)}</p><div class="detail-grid equal"><section class="surface"><div class="surface-head"><div><span class="section-index">AESTHETIC PROFILE</span><h2>审美维度</h2><p>本品类的四项审美维度 · 0—100分</p></div></div><div class="radar-wrap">${V.radar(aspects)}</div></section><section class="surface"><div class="surface-head"><div><span class="section-index">AESTHETIC ASPECTS</span><h2>审美维度 × 情感</h2><p>点击维度查看对应评价</p></div></div><div class="sentiment-legend">${V.sentimentLegend()}</div><div class="aspect-list">${V.aspectRows(aspects,{aesthetic:true})}</div></section></div><section class="surface full-surface"><div class="surface-head"><div><span class="section-index">AESTHETIC EXAMPLES</span><h2>审美评价示例</h2><p></p></div><button class="button button-light" id="allAestheticEvidence">查看更多示例 ↗</button></div><div class="evidence-grid">${o.preview_evidence.aesthetic.map(e=>V.quote(e)).join('')}</div></section><details class="surface full-surface"><summary>审美维度定义</summary>${aspects.map(a=>`<div class="dimension-description"><strong>${esc(a.name)}</strong>${esc(a.definition)}</div>`).join('')}</details>`;
  bindAspects(o);bindDocuments(o);$('#allAestheticEvidence').onclick=()=>openEvidence(o,{aesthetic:true});
 }
 function audienceBars(rows){return rows.slice(0,5).map(r=>`<div class="demographic-row"><div class="demographic-label"><span>${esc(r.name)}</span><span>${esc(r.share_raw)}<small>TGI ${esc(r.tgi_raw)}</small></span></div><div class="demographic-track"><span style="width:${Math.max(0,Math.min(100,r.share_percent))}%"></span></div></div>`).join('')}
 function renderProductAudience(o){
  const p=o.audience;
  $('#detailContent').innerHTML=`<p class="period-note"></p><div class="detail-grid equal" id="audienceCharts">${[['gender','性别分布'],['age','年龄分布'],['city','城市分布'],['interest','兴趣分布']].map(([key,name])=>`<section class="surface"><div class="surface-head"><h2>${name}</h2></div>${audienceBars(p.distributions[key])}</section>`).join('')}</div><p class="muted-note">各项最多展示前5个群体。</p>`;
 }
 function bindAspects(o){$$('[data-aspect]').forEach(b=>b.onclick=()=>openEvidence(o,{dimension:b.dataset.aspect,aesthetic:b.dataset.aesthetic==='true'}))}
 function bindDocuments(o){$$('[data-doc]').forEach(b=>b.onclick=()=>openDocument(o,b.dataset.doc))}
 async function openEvidence(o,options={}){
  const f={aesthetic:false,dimension:'all',label:'all',platform:'all',query:'',page:0,...options};state.evidence={object:o,filter:f};
  $('#evidenceTitle').textContent=o.name+' · 评价文本';$('#evidenceControls').innerHTML='';$('#evidenceBody').innerHTML='<div class="section-empty">正在读取评价文本…</div>';$('#evidencePages').innerHTML='';showDialog($('#evidenceDialog'));
  try{
   const data=await loadDetail(o);if(state.evidence?.object.id!==o.id)return;
   const dimensions=f.aesthetic?D.taxonomies[o.category].aesthetic_dimensions:D.taxonomies[o.category].dimensions;
   $('#evidenceControls').innerHTML=`<label class="sr-only" for="evidenceDimension">评价维度</label><select id="evidenceDimension"><option value="all">全部维度</option>${dimensions.map(d=>`<option value="${d.id}">${esc(d.name)}</option>`).join('')}</select><label class="sr-only" for="evidenceLabel">情感</label><select id="evidenceLabel"><option value="all">全部情感</option>${['positive','negative','neutral','mixed'].map(l=>`<option value="${l}">${M.labels[l]}</option>`).join('')}</select><label class="sr-only" for="evidencePlatform">来源平台</label><select id="evidencePlatform"><option value="all">全部平台</option>${['douyin','xiaohongshu','weibo'].map(p=>`<option value="${p}">${M.platforms[p]}</option>`).join('')}</select><label class="sr-only" for="evidenceSearch">搜索原文</label><input type="search" id="evidenceSearch" placeholder="搜索评价文本">`;
   $('#evidenceDimension').value=f.dimension;
   function draw(){
    const rows=M.evidenceSelection(data.evidence,f),pages=Math.max(1,Math.ceil(rows.length/10));f.page=Math.min(f.page,pages-1);
    $('#evidenceBody').innerHTML=rows.slice(f.page*10,(f.page+1)*10).map(e=>V.quote(e)).join('')||'<div class="section-empty">当前条件下没有匹配的原文。</div>';
    $('#evidencePages').innerHTML=`<button id="evidencePrev" class="icon-button" ${f.page===0?'disabled':''} aria-label="上一页原文">←</button><span>${f.page+1} / ${pages} · ${rows.length} 条方面片段</span><button id="evidenceNext" class="icon-button" ${f.page>=pages-1?'disabled':''} aria-label="下一页原文">→</button>`;
    $('#evidencePrev').onclick=()=>{f.page--;draw();$('#evidenceDialog').scrollTop=0};$('#evidenceNext').onclick=()=>{f.page++;draw();$('#evidenceDialog').scrollTop=0};bindDocuments(o);
   }
   for(const [id,key] of [['evidenceDimension','dimension'],['evidenceLabel','label'],['evidencePlatform','platform']])$('#'+id).onchange=e=>{f[key]=e.target.value;f.page=0;draw()};
   $('#evidenceSearch').oninput=e=>{f.query=e.target.value;f.page=0;draw()};draw();
  }catch(err){$('#evidenceBody').innerHTML='<div class="section-empty">原文暂时加载失败。<button class="text-button" id="retryEvidence">点击重试</button></div>';$('#retryEvidence').onclick=()=>openEvidence(o,options)}
 }
 async function openDocument(o,id){
  $('#evidenceTitle').textContent=o.name+' · 文本语境';$('#evidenceControls').innerHTML='';$('#evidencePages').innerHTML='';$('#evidenceBody').innerHTML='<div class="section-empty">正在读取评价文本…</div>';showDialog($('#evidenceDialog'));
  try{
   const data=await loadDetail(o),doc=data.documents.find(d=>d.id===id);if(!doc)throw new Error('未找到原文');const parent=doc.kind==='comment'?data.documents.find(d=>d.kind==='post'&&d.post_key===doc.post_key):null;
   $('#evidenceBody').innerHTML=`<div class="document-meta"><span>${M.platforms[doc.platform]}</span><span>${doc.kind==='post'?'帖子正文':'一级评论'}</span><span>${M.labels[doc.label]}</span><span>${esc(doc.date_raw||'日期未显示')}</span></div>${parent?`<h3>父帖正文</h3><div class="fulltext ${parent.simulated?'generated-value':''}" style="margin:12px 0 24px">${esc(parent.text||'无可见正文')}</div><h3>评论</h3>`:''}<div class="fulltext ${doc.simulated?'generated-value':''}" style="margin-top:12px">${esc(doc.text||'仅媒体内容，无可见文字')}</div>${doc.semantic_reason?`<p class="document-reason">${esc(doc.semantic_reason)}</p>`:''}${doc.truncated?'<p class="document-reason">来源内容存在截断，此处展示实际采集的可见文字。</p>':''}<p class="document-reason">原文 ID：${esc(doc.id)}</p>${/^https?:\/\//.test(doc.url)?`<a class="button button-light" href="${esc(doc.url)}" target="_blank" rel="noopener noreferrer" style="margin-top:18px">打开公开原帖 ↗</a>`:''}`;
  }catch(err){$('#evidenceBody').innerHTML='<div class="section-empty">原文暂时无法加载，请稍后重试。</div>'}
 }
 function bindTooltips(){
  const tip=$('#chartTooltip');
  const show=(el,x,y)=>{tip.textContent=el.dataset.tip;tip.classList.toggle('generated-value',el.dataset.generated==='true');tip.hidden=false;tip.style.left=Math.max(8,Math.min(x+14,innerWidth-tip.offsetWidth-8))+'px';tip.style.top=Math.max(8,y-tip.offsetHeight-10)+'px'};
  $$('[data-tip]').forEach(el=>{el.onmousemove=e=>show(el,e.clientX,e.clientY);el.onmouseleave=()=>tip.hidden=true;el.onfocus=()=>{const r=el.getBoundingClientRect();show(el,r.left+r.width/2,r.top)};el.onblur=()=>tip.hidden=true});
 }
 function scoreSupport(s){return s&&s.valid_n>0?`<small class="score-support" title="正面 ${s.positive_n} / ${s.valid_n} 条；${s.support_post_n} 篇独立父帖，${s.support_comment_n} 条一级评论；每帖最多20条评论计入样本支持度">正面 ${M.fmt(s.positive_rate,1)}% · ${s.support_post_n} 篇帖</small>`:''}
 const maxCompare=10,compareColors=[...V.palette,'#4069a2','#9b4e79'];
 const compareOptionCache=new Map();
 function compareDimensions(f){
  if(f.metric==='heat')return [...I.platforms.map(id=>({id,name:M.platforms[id]+'热度指数'})),{id:'mean',name:'近10日均值'},{id:'peak',name:'近10日峰值'},{id:'change',name:'较期初变化'}];
  const taxonomy=D.taxonomies[f.category];return (f.metric==='sentiment'?taxonomy?.dimensions:taxonomy?.aesthetic_dimensions)||[];
 }
 function comparisonSeries(o,f,dimension='total'){return I.series(o,f.metric,f.platform,dates,dimension).filter(p=>p.date<=lastDate).slice(-10)}
 function comparisonValue(o,f,dimension){
  if(f.metric==='heat'&&I.platforms.includes(dimension))return o.platform_daily?.[dimension]?.find(r=>r.date===lastDate)?.score??null;
  const rows=comparisonSeries(o,f,f.metric==='heat'?'total':dimension),first=rows[0],last=rows.at(-1);
  if(!last)return null;
  if(dimension==='mean')return I.round(rows.reduce((sum,r)=>sum+r.score,0)/rows.length);
  if(dimension==='peak')return Math.max(...rows.map(r=>r.score));
  if(dimension==='change')return rows.length>1?I.round(last.score-first.score):null;
  return last.date===lastDate?last.score:null;
 }
 function compareShareURL(f,objects){return location.origin+location.pathname+'#compare?'+new URLSearchParams({category:f.category,metric:f.metric,products:objects.map(o=>o.id).join(',')})}
 function renderComparisonResults(objects,f){
  const name=f.metric==='heat'?'综合热度指数':I.labels[f.metric],platform=M.platforms[f.platform];
  const rows=[{id:'total',name},...compareDimensions(f)].map(d=>({id:d.id,label:d.name,unit:d.id==='change'?'点':'分',values:objects.map(o=>comparisonValue(o,f,d.id)),generated:objects.map(o=>I.generated(o,f.metric,f.metric==='heat'&&I.platforms.includes(d.id)?d.id:'combined',lastDate))}));
  if(!objects.length||(f.metric==='aesthetic'&&f.category==='地方美食'))rows.length=0;
  const empty=f.metric==='aesthetic'&&f.category==='地方美食'?'地方美食不单列审美指数。可切换到舆情指数比较外观与食欲。':objects.length?'所选产品暂无这个指数的可比数据。':'请先勾选要对比的产品。';
  $('#comparePeriod').textContent=`${categoryName(f.category)} · ${name} · 截至 ${lastDate}`;
  $('#compareMatrix').innerHTML=rows.length?`<table class="comparison-table"><thead><tr><th scope="col">对比维度</th>${objects.map((o,i)=>`<th scope="col"><a href="${productURL(o,{heat:'heat',sentiment:'opinion',aesthetic:'aesthetic'}[f.metric],{platform:f.platform,date:lastDate})}"><span class="comparison-product-image product-avatar ${V.slug(o.category)}">${productAvatar(o)}</span><strong>${esc(o.name)}</strong></a><small><i style="--compare-color:${compareColors[i]}"></i>${esc(o.city||categoryName(o.category))}</small></th>`).join('')}</tr></thead><tbody>${rows.map(row=>{
   const scores=row.values.filter(Number.isFinite),best=scores.length>1&&Math.min(...scores)!==Math.max(...scores)?Math.max(...scores):null;
   return `<tr><th scope="row">${esc(row.label)}</th>${row.values.map((value,i)=>`<td class="${best!==null&&value===best?'comparison-best ':''}${row.generated[i]?'generated-value':''}">${value===null?'—':M.fmt(value)+(row.unit==='点'?' 点':'')}${f.metric==='heat'?'':scoreSupport(row.id==='total'?objects[i][f.metric]:(f.metric==='sentiment'?objects[i].aspects:objects[i].aesthetic_aspects).find(a=>a.id===row.id))}</td>`).join('')}</tr>`;
  }).join('')}</tbody></table>`:`<div class="section-empty">${empty}</div>`;
  const series=objects.map((o,i)=>({name:o.name,rows:comparisonSeries(o,f),color:compareColors[i],pointTooltip:f.metric==='heat'?row=>TravelHeatScale.pointTooltip({name:o.name,platform:f.platform,...row}):row=>`${o.name} · ${platform} · ${name}\n${row.date} · ${M.fmt(row.score)} 分`}));
  $('#compareTrendPanel').hidden=!series.some(s=>s.rows.length);$('#compareTrendTitle').textContent=name+' · 近10日走势';
  if(!$('#compareTrendPanel').hidden)mountChart({prefix:'compareY',chartId:'compareChart',legendId:'compareLegend',axisId:'compareAxis',series,axisState:f.axis});
  else for(const id of ['compareAxis','compareLegend','compareChart'])$('#'+id).innerHTML='';
  $('#comparePoster').disabled=objects.length<2||!rows.some(row=>row.values.some(Number.isFinite));
  $('#comparePoster').onclick=()=>TravelExports.openPoster({comparison:{products:objects,rows,series,metricName:name,categoryName:categoryName(f.category),platformName:platform,date:lastDate,period:dates[0]+' — '+lastDate,url:compareShareURL(f,objects)}});
 }
 async function renderCompare(){
  const token=++compareRequest,f=state.compare,filter={compare:'1',category:f.category,platform:f.platform,date:lastDate,query:f.query};
  for(const [id,key] of [['compareCategory','category'],['compareMetric','metric']])$('#'+id).value=f[key];
  $('#comparePoster').disabled=true;$('#compareChoices').setAttribute('aria-busy','true');
  try{
   const key=JSON.stringify(filter);
   if(!compareOptionCache.has(key)){if(compareOptionCache.size>=40)compareOptionCache.delete(compareOptionCache.keys().next().value);compareOptionCache.set(key,api('/options',filter).catch(error=>{compareOptionCache.delete(key);throw error}))}
   const result=await compareOptionCache.get(key);if(token!==compareRequest)return;
   if(f.autoPick){f.autoPick=false;for(const o of result.rows.slice(0,2))f.selected.add(o.id)}
   const selected=await Promise.allSettled([...f.selected].map(getProduct));if(token!==compareRequest)return;
   const products=selected.filter(r=>r.status==='fulfilled'&&r.value.category===f.category).map(r=>r.value);f.selected=new Set(products.map(o=>o.id));
   const choices=$('#compareChoices'),scroll=choices.scrollTop,focused=document.activeElement?.dataset.compare;
   choices.innerHTML=result.rows.map(o=>`<label><input type="checkbox" data-compare="${esc(o.id)}" ${f.selected.has(o.id)?'checked':''}>${esc(o.name)}<small>${esc(o.city||'')}</small></label>`).join('')||'<p class="section-empty">当前条件下没有可选产品。</p>';
   choices.scrollTop=scroll;if(focused)choices.querySelector(`[data-compare="${CSS.escape(focused)}"]`)?.focus({preventScroll:true});
   $('#compareCount').textContent=f.selected.size+' / '+maxCompare;
   $('#compareSelected').innerHTML=products.map(o=>`<button type="button" data-remove-compare="${esc(o.id)}" aria-label="移除${esc(o.name)}">${esc(o.name)} ×</button>`).join('');
   $('#compareNote').textContent='每次可选同一品类的产品，最多10个。';
   $$('[data-compare]').forEach(b=>b.onchange=()=>{if(b.checked&&f.selected.size>=maxCompare){b.checked=false;toast('最多同时对比10个产品。');return}if(b.checked)f.selected.add(b.dataset.compare);else f.selected.delete(b.dataset.compare);renderCompare()});
   $$('[data-remove-compare]').forEach(b=>b.onclick=()=>{f.selected.delete(b.dataset.removeCompare);renderCompare()});
   renderComparisonResults(products,f);
  }catch(_){if(token===compareRequest){$('#compareNote').textContent='对比数据暂时无法加载，请重试。';$('#compareMatrix').innerHTML='<div class="section-empty">暂无对照数据。</div>';$('#compareTrendPanel').hidden=true}}
  finally{if(token===compareRequest)$('#compareChoices').setAttribute('aria-busy','false')}
 }
 function renderMethods(){
  const cards=[
   ['监测对象',`六个品类，共${num(D.meta.objects)}个候选产品。前四类各保留100个演示对象，漫游长廊保留120条线路—点位记录，城市休闲空间保留37个候选。各品类榜单按实体去重，搜索可查当前品类的完整候选。`,'名单版本：'+D.meta.registry_version],
   ['热度指数','各平台使用0—100分的热度序列。综合热度按平台权重合成；本次演示配置不代表已核定的平台真实流量占比。','演示权重：抖音42% / 微信28% / 小红书20% / 微博10%'],
   ['舆情指数','每类5项。P为正面文本数，N为可判定文本数（正面、负面、中性、混合）。维度只统计提及该维度的文本；总指数按每条文本的整体评价计算。','指数 = 100 × P/N × E/(E+10)'],
   ['审美指数','非美食品类各4项。只使用明确涉及审美的文本，每条原文只计一次总体审美评价；地方美食不单列。采用与舆情相同的公式。','指数 = 100 × 正面比例 × 样本支持度'],
   ['样本支持度','U为相关评价涉及的独立父帖数，C为去重后的一级评论数，每篇父帖最多20条评论计入C。样本少时适度折减，不把一条正评当满分。参数10为当前版本设定；没有样本显示“—”。','E = U + 0.2 × C；支持度 = E/(E+10)。点赞、转发不增加舆情或审美分数。'],
   ['数据性质','微信与抖音按同对象有效查询词汇总日值，跨批次去重；缺失值用演示值补充，以浅灰显示。平台分值为100 × ln(1+汇总日值) / ln(1+本批平台最大汇总日值)，基准固定于本次采集批次。',`演示日期：${dates[0]} — ${lastDate}<br>历史样本关联：${D.meta.history_objects}个产品`],
   ['月份与排名','每月榜单取该月最近一个有数据的日期。月度排名变化以上月同品类、同指数、同平台口径的名次减去本期名次计算。','暂无上月可比名次时显示“—”。'],
   ['分享与报告','海报和图文报告沿用当前选择的产品、平台、日期和维度，生成数值以浅灰显示。支持下载PNG海报、独立HTML报告和打印为PDF。','报告和海报中的模拟数据不代表实际经营评价。']
  ];$('#methodCards').innerHTML=cards.map(([title,text,formula])=>`<section class="surface"><h2>${title}</h2><p>${text}</p><div class="method-formula">${formula}</div></section>`).join('');
 }
 $('#compareCategory').innerHTML=categories.map(c=>`<option value="${c.name}">${categoryName(c.name)}</option>`).join('');
 $('#rankDate').innerHTML=[...monthDates.entries()].reverse().map(([month,date])=>`<option value="${date}">${month.slice(0,4)}年${Number(month.slice(5))}月</option>`).join('');
 $('#rankDate').onchange=e=>{state.rank.date=e.target.value;state.rank.page=0;renderRankRows()};
 $('#rankingColumns').onclick=e=>{const button=e.target.closest('[data-sort]');if(button){changeRankSort(button.dataset.sort);$('#rankingColumns [data-sort="'+button.dataset.sort+'"]')?.focus({preventScroll:true})}};
 $('#rankSort').onchange=e=>changeRankSort(e.target.value,false);$('#rankDirection').onclick=()=>changeRankSort(state.rank.sort);
 function queueSearch(value){clearTimeout(searchTimer);state.rank.query=value;state.rank.page=0;searchTimer=setTimeout(renderRankRows,180)}
 $('#rankSearch').oninput=e=>{if(e.isComposing)return;$('#heroSearch').value=e.target.value;queueSearch(e.target.value)};
 $('#heroSearch').oninput=e=>{if(e.isComposing)return;$('#rankSearch').value=e.target.value;queueSearch(e.target.value)};
 $('#heroSearchForm').onsubmit=async e=>{e.preventDefault();clearTimeout(searchTimer);const query=$('#heroSearch').value.trim();if(query){try{const matches=await api('/suggestions',{query,category:'全部',limit:1});if($('#heroSearch').value.trim()!==query)return;if(matches.rows.length)state.rank.category=matches.rows[0].category}catch(_){}}state.rank.query=query;state.rank.page=0;await renderRanking();$('#rankingTitle').focus({preventScroll:true});$('.ranking-panel').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'})};
 $$('[data-hero-query]').forEach(b=>b.onclick=()=>{$('#heroSearch').value=b.dataset.heroQuery;$('#heroSearchForm').requestSubmit()});
 $('#rankPrev').onclick=()=>{state.rank.page--;renderRankRows()};$('#rankNext').onclick=()=>{state.rank.page++;renderRankRows()};

 $('#compareMetric').onchange=e=>{state.compare.metric=e.target.value;state.compare.axis={mode:'auto',min:0,max:100};renderCompare()};
 $('#compareCategory').onchange=e=>{const f=state.compare;f.category=e.target.value;f.selected.clear();f.autoPick=false;f.query='';$('#compareSearch').value='';$('#compareChoices').innerHTML='';renderCompare()};
 $('#compareSearch').oninput=e=>{if(e.isComposing)return;state.compare.query=e.target.value;clearTimeout(searchTimer);searchTimer=setTimeout(renderCompare,200)};
 const suggestionCache=new Map();
 function completeSearch(input,{category,select,filters=()=>({})}){
  const menu=document.createElement('div'),anchor=input.closest('.hero-search,.search-box')||input;
  menu.id=input.id+'Suggestions';menu.className='search-suggestions';menu.hidden=true;menu.setAttribute('role','listbox');menu.setAttribute('aria-label','匹配的产品');document.body.append(menu);
  input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-haspopup','listbox');input.setAttribute('aria-controls',menu.id);input.setAttribute('aria-expanded','false');input.autocomplete='off';
  let timer,version=0,active=-1,rows=[],composing=false;
  const close=()=>{clearTimeout(timer);version++;active=-1;menu.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');input.removeAttribute('aria-busy')};
  function position(){
   if(menu.hidden)return;const rect=anchor.getBoundingClientRect();if(!input.getClientRects().length||rect.bottom<0||rect.top>innerHeight){close();return}
   const width=Math.min(Math.max(rect.width,320),innerWidth-16),below=innerHeight-rect.bottom-12,above=rect.top-12,up=below<160&&above>below;
   menu.style.width=width+'px';menu.style.left=Math.max(8,Math.min(rect.left,innerWidth-width-8))+'px';menu.style.maxHeight=Math.max(80,Math.min(320,(up?above:below)-8))+'px';
   menu.style.top=(up?Math.max(8,rect.top-menu.offsetHeight-6):rect.bottom+6)+'px';
  }
  function highlight(value,query){
   const text=String(value),lower=text.toLowerCase(),q=query.toLowerCase();let start=0,html='',at;
   while(q&&(at=lower.indexOf(q,start))>=0){html+=esc(text.slice(start,at))+'<mark>'+esc(text.slice(at,at+q.length))+'</mark>';start=at+q.length}
   return html+esc(text.slice(start));
  }
  function setActive(index){
   active=index;menu.querySelectorAll('[role="option"]').forEach((button,i)=>{button.classList.toggle('selected',i===active);button.setAttribute('aria-selected',String(i===active))});
   const chosen=menu.querySelector('[data-suggestion="'+active+'"]');if(chosen){input.setAttribute('aria-activedescendant',chosen.id);chosen.scrollIntoView({block:'nearest'})}else input.removeAttribute('aria-activedescendant');
  }
  function choose(index){const row=rows[index];if(!row)return;close();select(row)}
  function render(result,query){
   rows=result.rows;active=-1;input.removeAttribute('aria-activedescendant');
   menu.innerHTML=rows.length?rows.map((row,i)=>`<button type="button" role="option" tabindex="-1" id="${menu.id}-${i}" data-suggestion="${i}" aria-selected="false"><span><strong>${highlight(row.name,query)}</strong>${row.matched_alias?`<small>别名：${highlight(row.matched_alias,query)}</small>`:''}</span><span class="suggestion-meta">${esc(row.city||'')}<small>${esc(categoryName(row.category))}</small></span></button>`).join(''):'<p class="suggestion-empty" role="status">没有匹配的产品</p>';
   menu.hidden=false;menu.scrollTop=0;input.setAttribute('aria-expanded','true');position();
  }
  function schedule(){
   close();const query=input.value.trim(),scope=category(),filter=filters(),token=version;if(!query||composing)return;
   timer=setTimeout(async()=>{
    input.setAttribute('aria-busy','true');const key=JSON.stringify([scope,query.toLowerCase(),filter]);
    try{let result=suggestionCache.get(key);if(!result){result=await api('/suggestions',{...filter,query,category:scope,limit:8});if(suggestionCache.size>=100)suggestionCache.delete(suggestionCache.keys().next().value);suggestionCache.set(key,result)}
     if(token===version&&document.activeElement===input&&input.value.trim()===query&&category()===scope&&JSON.stringify(filter)===JSON.stringify(filters()))render(result,query);
    }catch(_){if(token===version)close()}finally{if(token===version)input.removeAttribute('aria-busy')}
   },140);
  }
  input.addEventListener('input',event=>{if(!event.isComposing&&!composing)schedule()});
  input.addEventListener('compositionstart',()=>{composing=true;close();clearTimeout(searchTimer)});input.addEventListener('compositionend',event=>{composing=false;input.oninput?.(event);schedule()});
  input.addEventListener('focus',()=>{searchCompletions.forEach(other=>other.close());schedule()});
  input.addEventListener('keydown',event=>{
   if(event.isComposing||composing)return;
   if(event.key==='Escape'){event.preventDefault();close();return}
   if(event.key==='Tab'){close();return}
   if(!menu.hidden&&rows.length&&['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();setActive(event.key==='ArrowDown'?(active+1)%rows.length:(active<=0?rows.length-1:active-1))}
   if(!menu.hidden&&active>=0&&event.key==='Enter'){event.preventDefault();choose(active)}
  });
  input.addEventListener('blur',close);
  menu.addEventListener('pointerdown',event=>{if(event.target.closest('[data-suggestion]'))event.preventDefault()});
  menu.addEventListener('click',event=>{const button=event.target.closest('[data-suggestion]');if(button)choose(Number(button.dataset.suggestion))});
  document.addEventListener('pointerdown',event=>{if(event.target!==input&&!menu.contains(event.target))close()});
  window.addEventListener('scroll',position,{passive:true,capture:true});window.addEventListener('resize',position);
  searchCompletions.push({close});
 }
 function openSuggestedProduct(row,global=false){
  clearTimeout(searchTimer);state.rank.query=row.name;state.rank.page=0;if(global)state.rank.category=row.category;$('#rankSearch').value=$('#heroSearch').value=row.name;location.hash=productURL(row);
 }
 completeSearch($('#heroSearch'),{category:()=> '全部',select:row=>openSuggestedProduct(row,true)});
 completeSearch($('#rankSearch'),{category:()=>state.rank.category,select:row=>openSuggestedProduct(row)});
 completeSearch($('#compareSearch'),{category:()=>state.compare.category,filters:()=>({compare:'1',platform:state.compare.platform,date:lastDate}),select:async row=>{
  const f=state.compare;if(!f.selected.has(row.id)&&f.selected.size>=maxCompare){toast('最多同时对比10个产品。');return}
  const key=[f.category,f.platform].join('|');try{await getProduct(row.id)}catch(_){toast('产品暂时无法加载。');return}
  if(key!==[f.category,f.platform].join('|'))return;
  if(!f.selected.has(row.id)&&f.selected.size>=maxCompare){toast('最多同时对比10个产品。');return}
  clearTimeout(searchTimer);f.selected.add(row.id);f.query='';$('#compareSearch').value='';renderCompare();
 }});
 $('#rankingPoster').onclick=async()=>{const f={...state.rank};try{const data=await api('/index-rankings',{...f,page:0,page_size:10});await TravelExports.openPoster({rows:data.rows.filter(r=>r.rank!==null),category:f.category,metric:f.metric,options:{...f,platform:f.metric==='heat'?f.sort:'combined',score_label:boardColumns(f.metric,f.category).find(([key])=>key===f.sort)?.[1]}})}catch(_){toast('榜单暂时无法加载，请重试。')}};
 $('#exportRanking').onclick=async()=>{const b=$('#exportRanking');b.disabled=true;try{ const r=await exportTable(state.rank);TravelExports.download('浙江文旅_榜单.csv',await r.text(),'text/csv;charset=utf-8')}catch(_){toast('导出失败，请重试。')}finally{b.disabled=false}};
 TravelExports.init({D,loadDetail,showDialog,toast,productLink});
 window.addEventListener('hashchange',showRoute);let resizeTimer;window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(!$('#detailView').hidden&&state.section==='heat')renderProductHeat(state.object);if(!$('#compareView').hidden)renderCompare()},150)});
 renderSummary();showRoute();$('#componentLoad').hidden=true;
 // Expose read-only inspection hooks for browser verification without a second data source.
 window.travelProductApp={state,catalog:D,loadDetail,ranked:()=>currentRanking?.rows||[],showRoute};
 $('#indexAiLink').onclick=e=>{e.preventDefault();toast('在线分析服务暂不可用，请使用指数对比或产品分析报告。')};
})().catch(error=>{console.error('Travel index load failed',error);const banner=document.getElementById('componentLoad');banner.textContent='数据暂时无法加载，请刷新页面重试。';banner.classList.add('error')});
