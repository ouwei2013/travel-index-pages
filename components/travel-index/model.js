/* Shared data rules for the ranking, product views and exported reports. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.TravelModel=factory()})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const categories=['地方美食','精品民宿','主题酒店','传统景区','漫游长廊核心点位','城市休闲空间'];
 const platforms={combined:'综合',wechat:'微信',douyin:'抖音',xiaohongshu:'小红书',weibo:'微博'};
 const labels={positive:'正向',negative:'负向',neutral:'中性',mixed:'混合',unknown:'证据不足',excluded:'无关'};
 const finite=v=>typeof v==='number'&&Number.isFinite(v);
 const precision=v=>finite(v)?Math.round((v+Number.EPSILON)*100)/100:null;
 const fmt=(v,n=2)=>finite(v)?v.toFixed(n):'—';
 function series(D,o,mode='wechat'){return(mode==='combined'?o.daily:(o.platform_daily?.[mode]||D.daily_platform.filter(p=>p.object===o.name&&p.platform===mode))).filter(p=>finite(p.score)).slice().sort((a,b)=>a.date.localeCompare(b.date))}
 function value(D,o,options={}){
  if(options.metric==='sentiment'||options.metric==='aesthetic')return precision(o[options.metric].score);
  return precision(series(D,o,options.platform).find(p=>p.date===options.date)?.score);
 }
 function ranked(D,options={}){
  const objects=D.objects.filter(o=>!options.category||options.category==='全部'||o.category===options.category);
  const rows=objects.map(o=>({object:o,value:value(D,o,options),rank:null})).sort((a,b)=>finite(a.value)?finite(b.value)?b.value-a.value||a.object.id.localeCompare(b.object.id):-1:finite(b.value)?1:a.object.id.localeCompare(b.object.id));
  let previous,rank=0;rows.forEach((r,i)=>{if(finite(r.value)){if(r.value!==previous)rank=i+1;r.rank=rank;previous=r.value}});return rows;
 }
 function change(D,o,platform,date){
  const dates=o.simulated?D.meta.common_dates:[...new Set(D.daily_platform.filter(p=>p.platform===platform).map(p=>p.date))].sort(),i=dates.indexOf(date);
  if(i<1)return null;
  const rows=series(D,o,platform),current=rows.find(p=>p.date===date),previous=rows.find(p=>p.date===dates[i-1]);
  return current&&previous?precision(current.score-previous.score):null;
 }
 function labelCounts(documents){const counts=Object.fromEntries(Object.keys(labels).map(l=>[l,0]));documents.forEach(d=>{if(d.label in counts)counts[d.label]++});return counts}
 function validCount(counts){return ['positive','negative','neutral','mixed'].reduce((n,k)=>n+(counts[k]||0),0)}
 function aestheticAspects(o){return o.aesthetic_aspects||o.aspects.filter(a=>a.aesthetic)}
 function topAspects(o,aesthetic=false){return (aesthetic?aestheticAspects(o):o.aspects).filter(a=>a.n>0).slice().sort((a,b)=>b.n-a.n||a.id.localeCompare(b.id))}
 function rankOf(D,o,options){return o.ranks?{rank:o.ranks[options.platform+'|'+options.date]??null}:ranked(D,{category:o.category,metric:'heat',...options}).find(r=>r.object.id===o.id)||{rank:null}}
 function evidenceSelection(evidence,{aesthetic=false,dimension='all',label='all',platform='all',query=''}={}){
  const q=query.trim().toLocaleLowerCase();
  return evidence.filter(e=>(!aesthetic||e.aesthetic)&&(dimension==='all'||e.dimension_id===dimension)&&(label==='all'||e.label===label)&&(platform==='all'||e.platform===platform)&&(!q||e.quote.toLocaleLowerCase().includes(q)));
 }
 function balancedEvidence(evidence,aesthetic=false,limit=6){
  const rows=evidence.filter(e=>!aesthetic||e.aesthetic),out=[],seen=new Set();
  const add=e=>{if(e&&!seen.has(e.document_id)&&out.length<limit){seen.add(e.document_id);out.push(e)}};
  for(const label of ['positive','negative','mixed','neutral'])add(rows.find(e=>e.label===label));
  rows.forEach(add);return out;
 }
 function axis(seriesList,mode='auto',custom={min:0,max:100}){
  const values=seriesList.flatMap(s=>s.rows.map(p=>p.score)).filter(finite);
  if(mode==='full'||!values.length)return {min:0,max:100,mode};
  if(mode==='custom'){
   if(!finite(custom.min)||!finite(custom.max)||custom.min<0||custom.max>100||custom.min>=custom.max)throw new Error('请输入有效范围：0 ≤ 下限 < 上限 ≤ 100。');
   return {...custom,mode};
  }
  const low=Math.min(...values),high=Math.max(...values),pad=high>low?(high-low)*.16:Math.max(.5,Math.abs(low)*.01);
  return {min:Math.max(0,Math.floor((low-pad)*10)/10),max:Math.min(100,Math.ceil((high+pad)*10)/10),mode:'auto'};
 }
 function reportSummary(D,o,{platform='wechat',date}={}){
  const points=series(D,o,platform),point=points.find(p=>p.date===date),delta=change(D,o,platform,date),place=rankOf(D,o,{platform,date});
  const aspects=topAspects(o).slice(0,3),aesthetics=topAspects(o,true).slice(0,3),negative=o.aspects.filter(a=>a.negative>0).sort((a,b)=>b.negative-a.negative).slice(0,2);
  return {
   heat:point?`${date}，${platforms[platform]}热度指数为 ${fmt(point.score)}${delta===null?'':`，较前一日${delta>=0?'上升':'下降'} ${fmt(Math.abs(delta))} 点`}。在本次监测的${o.category}对象中位列第 ${place.rank}。`:`${date} 暂无${platforms[platform]}日值，本期不参与该平台热度排名。`,
   sentiment:finite(o.sentiment.score)?`舆情指数为 ${fmt(o.sentiment.score)}，基于 ${o.sentiment.sample_text_n} 条有效评价、涉及 ${o.sentiment.sample_post_n} 篇帖子。${aspects.length?`提及较多的方面是${aspects.map(a=>`${a.name}（${a.n}条）`).join('、')}。`:''}${negative.length?`负向提及集中于${negative.map(a=>`${a.name}（${a.negative}条）`).join('、')}。`:''}`:'当前没有足够的可判定文本，舆情指数暂缺。',
   aesthetic:finite(o.aesthetic.score)?`审美指数为 ${fmt(o.aesthetic.score)}，基于 ${o.aesthetic.sample_text_n} 条审美评价、涉及 ${o.aesthetic.sample_post_n} 篇帖子。${aesthetics.length?`主要审美方面包括${aesthetics.map(a=>`${a.name}（${a.n}条提及）`).join('、')}。`:''}${o.aesthetic.low_sample?'当前审美评价样本较少，分数需结合原文阅读。':''}`:o.aesthetic.applicable===false?'地方美食不单列审美指数；外观与食欲在评价维度中展示。':'当前没有可计分的审美评价，审美指数暂缺；描述性提及单独保留。'
  };
 }
 return {categories,platforms,labels,finite,precision,fmt,series,value,ranked,rankOf,change,labelCounts,validCount,aestheticAspects,topAspects,evidenceSelection,balancedEvidence,axis,reportSummary};
});
