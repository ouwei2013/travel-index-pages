'use strict';
(async()=>{
  const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  async function readRegistry(){
    const compressed=$('meta[name="target-registry-compressed"]');
    if(compressed&&typeof DecompressionStream==='function'){
      try{
        const response=await fetch(compressed.content);
        if(response.ok&&response.body)return await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
      }catch(_){/* Fall back to the plain registry when compressed reading is unavailable. */}
    }
    const response=await fetch($('meta[name="target-registry"]').content);
    if(!response.ok)throw new Error('Registry could not be loaded');
    return response.json();
  }
  const D=await readRegistry(),catMap=new Map(D.categories.map(c=>[c.id,c]));
  const storageKey='zhejiang-monitoring-plan-'+D.meta.version;
  const reviewDefaults=D.review_defaults||{};
  const defaults={excluded:[...(reviewDefaults.excluded_ids||[])],dimensionChoices:{},dimensionNames:{},dimensionNotes:{},aestheticChoices:{},aestheticNames:{},aestheticNotes:{}};
  let saved={},savedVersion;
  try{
    for(const version of [D.meta.version,...(D.dimensions.status==='client_confirmed'?[]:(D.meta.previous_local_draft_versions||[]))]){
      const raw=localStorage.getItem('zhejiang-monitoring-plan-'+version);
      if(!raw)continue;
      const candidate=JSON.parse(raw);
      if(candidate&&typeof candidate==='object'&&!Array.isArray(candidate)){saved=candidate;savedVersion=version;break}
    }
  }catch(_){/* Use a fresh draft when local storage cannot be read. */}
  const state={...defaults,...saved};
  for(const key of ['dimensionChoices','dimensionNames','dimensionNotes','aestheticChoices','aestheticNames','aestheticNotes']){
    if(!state[key]||typeof state[key]!=='object'||Array.isArray(state[key]))state[key]={};
  }
  if(!Array.isArray(state.excluded))state.excluded=[...defaults.excluded];
  if(savedVersion&&savedVersion!==D.meta.version){
    state.excluded=[...new Set([...defaults.excluded,...state.excluded])];
    for(const id of reviewDefaults.migration_reset_dimension_ids||[]){delete state.dimensionChoices[id];delete state.dimensionNames[id]}
    for(const id of reviewDefaults.migration_reset_aesthetic_ids||[]){delete state.aestheticChoices[id];delete state.aestheticNames[id]}
  }
  const excluded=new Set(state.excluded),pageSize=25,validPages=['targets','dimensions','aesthetics'];
  let page=0,dimensionCategory='food',aestheticCategory='homestay';
  function save(){
    state.excluded=[...excluded];
    try{localStorage.setItem(storageKey,JSON.stringify(state));$('#saveStatus').textContent='已保存到本机'}
    catch(_){$('#saveStatus').textContent='无法保存到本机，请导出提案'}
  }
  function showPage(name){
    if(name==='corridors'){$('#targetCategory').value='corridor';resetTargetFilters();name='targets'}
    if(!validPages.includes(name))name='targets';
    $$('.pane').forEach(p=>p.hidden=p.id!==name);
    $$('[data-page]').forEach(b=>{const active=b.dataset.page===name;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
    if(name==='targets')renderTargets();
    if(name==='dimensions')renderDimensions();
    if(name==='aesthetics')renderAesthetics();
    history.replaceState(null,'','#'+name);window.scrollTo({top:0,behavior:'instant'});
  }
  function renderGradeOptions(){
    const category=$('#targetCategory').value;
    const grades=[...new Set(D.targets.filter(t=>category==='all'||t.category===category).flatMap(t=>t.grades))];
    $('#targetGrade').innerHTML='<option value="all">全部等级</option>'+grades.map(g=>`<option>${esc(g)}</option>`).join('');
  }
  function resetTargetFilters(){
    page=0;$('#targetCity').value='all';$('#targetSearch').value='';$('#targetRoute').value='all';renderGradeOptions();
  }
  function filteredTargets(){
    const category=$('#targetCategory').value,city=$('#targetCity').value,grade=$('#targetGrade').value,route=$('#targetRoute').value,selection=$('#targetSelection').value,q=$('#targetSearch').value.trim().toLowerCase();
    return D.targets.filter(t=>(category==='all'||t.category===category)&&(category!=='corridor'||route==='all'||t.route_id===route)&&(city==='all'||t.city===city)&&(grade==='all'||t.grades.includes(grade))&&(selection==='all'||(selection==='excluded'?excluded.has(t.id):!excluded.has(t.id)))&&(!q||[t.name,t.city,t.county,...t.raw_names,...(t.aliases||[]),t.space_type||'',...t.tags,t.route_name||''].join(' ').toLowerCase().includes(q)));
  }
  function renderTargets(){
    $('#routeFilterField').hidden=$('#targetCategory').value!=='corridor';
    const rows=filteredTargets(),pages=Math.max(1,Math.ceil(rows.length/pageSize));page=Math.min(page,pages-1);
    $('#targetCount').textContent=`${rows.length.toLocaleString('zh-CN')} 个关键词 · 已选 ${rows.filter(t=>!excluded.has(t.id)).length.toLocaleString('zh-CN')} 个`;
    const tags=items=>items.map(g=>`<span class="tag">${esc(g)}</span>`).join('')||'—';
    $('#targetRows').innerHTML=rows.slice(page*pageSize,(page+1)*pageSize).map(t=>{
      const aliases=t.aliases||[],raw=t.raw_names.filter(n=>n!==t.name&&!aliases.includes(n));
      const associated=(t.related_categories||[]).map(id=>catMap.get(id).name);
      return `<tr class="${excluded.has(t.id)?'row-excluded':''}"><td><input type="checkbox" data-keep="${t.id}" aria-label="选择：${esc(t.name)}" ${excluded.has(t.id)?'':'checked'}></td><td class="target-name">${esc(t.name)}${aliases.length?`<small>常用名：${esc(aliases.join('、'))}</small>`:''}${raw.length?`<small>原名称：${esc(raw.join('、'))}</small>`:''}${associated.length?`<small>同时属于：${esc(associated.join('、'))}</small>`:''}</td><td>${esc(catMap.get(t.category).name)}</td><td>${esc(t.city)}${t.county?`<small>${esc(t.county)}</small>`:''}</td><td>${tags(t.grades)}</td><td>${tags([...new Set([t.space_type,...t.tags].filter(x=>x&&!/候选$/.test(x)))])}</td><td>${t.route_name?`${esc(t.route_name)}<small>点位 ${t.route_position}</small>`:'—'}</td></tr>`;
    }).join('')||'<tr><td colspan="7" class="empty">没有符合条件的关键词</td></tr>';
    $('#pageInfo').textContent=`${page+1} / ${pages} 页`;
    $('#prevTargets').disabled=page===0;$('#nextTargets').disabled=page>=pages-1;
    $$('[data-keep]').forEach(input=>input.onchange=()=>{if(input.checked)excluded.delete(input.dataset.keep);else excluded.add(input.dataset.keep);save();renderTargets()});
  }
  function dimensionEnabled(d,optional=false){return typeof state.dimensionChoices[d.id]==='boolean'?state.dimensionChoices[d.id]:!optional}
  function dimensionCard(d,optional){
    const enabled=dimensionEnabled(d,optional);
    return `<article class="dimension-card ${enabled?'':'disabled'}"><label class="dimension-label"><input type="checkbox" data-dimension="${d.id}" ${enabled?'checked':''}><span>${esc(d.name)}</span></label><p class="dimension-definition">${esc(d.definition)}</p><label class="field">名称<input data-dimension-name="${d.id}" value="${esc(state.dimensionNames[d.id]??d.name)}" maxlength="40" aria-label="维度名称：${esc(d.name)}"></label></article>`;
  }
  function renderDimensions(){
    const c=D.dimensions.categories[dimensionCategory];
    $('#dimensionCategories').innerHTML=D.categories.map(c=>`<button class="${c.id===dimensionCategory?'active':''}" data-dimension-category="${c.id}">${esc(c.name)}</button>`).join('');
    $('#dimensionCategoryName').textContent=catMap.get(dimensionCategory).name;
    $('#dimensionCount').textContent=`已选 ${c.dimensions.filter(d=>dimensionEnabled(d)).length+c.optional.filter(d=>dimensionEnabled(d,true)).length} 项`;
    $('#dimensionCards').innerHTML=c.dimensions.map(d=>dimensionCard(d,false)).join('');
    $('#optionalDimensions').innerHTML=c.optional.map(d=>dimensionCard(d,true)).join('');
    $('#optionalTitle').hidden=c.optional.length===0;
    $('#optionalDimensions').hidden=c.optional.length===0;
    $('#dimensionNote').value=state.dimensionNotes[dimensionCategory]||'';
    $$('[data-dimension-category]').forEach(b=>b.onclick=()=>{dimensionCategory=b.dataset.dimensionCategory;renderDimensions()});
    $$('[data-dimension]').forEach(input=>input.onchange=()=>{state.dimensionChoices[input.dataset.dimension]=input.checked;save();renderDimensions()});
    $$('[data-dimension-name]').forEach(input=>input.oninput=()=>{state.dimensionNames[input.dataset.dimensionName]=input.value;save()});
  }
  function aestheticEnabled(d){return typeof state.aestheticChoices[d.id]==='boolean'?state.aestheticChoices[d.id]:true}
  function renderAesthetics(){
    const A=D.aesthetics,c=A.categories[aestheticCategory];
    $('#aestheticCategories').innerHTML=A.scope.map(id=>`<button class="${id===aestheticCategory?'active':''}" data-aesthetic-category="${id}">${esc(catMap.get(id).name)}</button>`).join('');
    $('#aestheticCategoryName').textContent=catMap.get(aestheticCategory).name;
    $('#aestheticCount').textContent=`已选 ${c.dimensions.filter(aestheticEnabled).length} 项`;
    $('#aestheticCards').innerHTML=c.dimensions.map(d=>`<article class="dimension-card ${aestheticEnabled(d)?'':'disabled'}"><label class="dimension-label"><input type="checkbox" data-aesthetic="${d.id}" ${aestheticEnabled(d)?'checked':''}><span>${esc(d.name)}</span></label><p class="dimension-definition">${esc(d.definition)}</p><label class="field">名称<input data-aesthetic-name="${d.id}" value="${esc(state.aestheticNames[d.id]??d.name)}" maxlength="40" aria-label="审美维度名称：${esc(d.name)}"></label></article>`).join('');
    $('#aestheticNote').value=state.aestheticNotes[aestheticCategory]||'';
    $$('[data-aesthetic-category]').forEach(b=>b.onclick=()=>{aestheticCategory=b.dataset.aestheticCategory;renderAesthetics()});
    $$('[data-aesthetic]').forEach(input=>input.onchange=()=>{state.aestheticChoices[input.dataset.aesthetic]=input.checked;save();renderAesthetics()});
    $$('[data-aesthetic-name]').forEach(input=>input.oninput=()=>{state.aestheticNames[input.dataset.aestheticName]=input.value;save()});
  }
  function download(name,text,type){
    const a=document.createElement('a'),objectUrl=URL.createObjectURL(new Blob([text],{type}));a.href=objectUrl;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(objectUrl),1500);
  }
  function exportReview(){
    const dimensions=Object.fromEntries(D.categories.map(c=>{const d=D.dimensions.categories[c.id];return [c.id,{category:c.name,selected:[...d.dimensions.filter(x=>dimensionEnabled(x)),...d.optional.filter(x=>dimensionEnabled(x,true))].map(x=>({id:x.id,name:(state.dimensionNames[x.id]||x.name).trim()||x.name,definition:x.definition})),note:state.dimensionNotes[c.id]||''}]}));
    const aesthetics=Object.fromEntries(D.aesthetics.scope.map(id=>[id,{category:catMap.get(id).name,selected:D.aesthetics.categories[id].dimensions.filter(aestheticEnabled).map(d=>({id:d.id,name:(state.aestheticNames[d.id]||d.name).trim()||d.name,definition:d.definition})),note:state.aestheticNotes[id]||''}]));
    const keywords=D.targets.filter(t=>!excluded.has(t.id)).map(t=>({id:t.id,entity_id:t.entity_id,category:catMap.get(t.category).name,name:t.name,raw_names:t.raw_names,aliases:t.aliases||[],city:t.city,county:t.county,grades:t.grades,space_type:t.space_type||'',tags:t.tags.filter(x=>!/候选$/.test(x)),related_target_ids:t.related_target_ids||[],route:t.route_name||'',route_position:t.route_position||null}));
    download('浙江文旅_关键词与维度提案.json',JSON.stringify({version:D.meta.version,exported_at:new Date().toISOString(),keywords,dimensions,aesthetic_dimensions:aesthetics},null,2),'application/json');
  }
  function exportFiltered(){
    const rows=[['关键词','原名称','常用名','品类','城市','区县','等级','空间类型','特色标签','所属线路','线路点位序号','已选'],...filteredTargets().map(t=>[t.name,t.raw_names.join(' / '),(t.aliases||[]).join(' / '),catMap.get(t.category).name,t.city,t.county,t.grades.join(' / '),t.space_type||'',t.tags.filter(x=>!/候选$/.test(x)).join(' / '),t.route_name||'',t.route_position||'',excluded.has(t.id)?'否':'是'])];
    const cell=v=>{let s=String(v??'');if(/^[=+\-@]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
    download('浙江文旅_关键词列表.csv','\ufeff'+rows.map(r=>r.map(cell).join(',')).join('\r\n'),'text/csv;charset=utf-8');
  }
  $('#targetCategory').innerHTML='<option value="all">全部品类</option>'+D.categories.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('');
  $('#targetCity').innerHTML='<option value="all">全部城市</option>'+[...new Set(D.targets.map(t=>t.city))].sort((a,b)=>a.localeCompare(b,'zh-CN')).map(c=>`<option>${esc(c)}</option>`).join('');
  $('#targetRoute').innerHTML+=D.routes.map(r=>`<option value="${r.id}">${esc(r.name)}</option>`).join('');
  renderGradeOptions();
  $$('[data-page]').forEach(b=>b.onclick=()=>showPage(b.dataset.page));
  window.addEventListener('hashchange',()=>showPage(location.hash.slice(1)));
  $('#targetCategory').onchange=()=>{resetTargetFilters();renderTargets()};
  for(const id of ['targetCity','targetGrade','targetRoute','targetSelection'])$('#'+id).onchange=()=>{page=0;renderTargets()};
  let searchTimer;$('#targetSearch').oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{page=0;renderTargets()},120)};
  $('#prevTargets').onclick=()=>{page--;renderTargets()};$('#nextTargets').onclick=()=>{page++;renderTargets()};
  $('#exportFiltered').onclick=exportFiltered;
  $('#dimensionNote').oninput=()=>{state.dimensionNotes[dimensionCategory]=$('#dimensionNote').value;save()};
  $('#aestheticNote').oninput=()=>{state.aestheticNotes[aestheticCategory]=$('#aestheticNote').value;save()};
  $$('.export-review').forEach(b=>b.onclick=exportReview);
  renderTargets();renderDimensions();renderAesthetics();$('#loading').hidden=true;showPage(location.hash.slice(1));
})().catch(error=>{console.error('Page failed',error);const loading=document.getElementById('loading');loading.hidden=false;loading.textContent='加载失败，请刷新页面';});
