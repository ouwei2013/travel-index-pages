/* Shared rules for the demonstrative leaderboard and product comparison. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.TravelIndexMetrics=factory()})(globalThis,function(){
 const labels={heat:'热度指数',sentiment:'舆情指数',aesthetic:'审美指数'};
 const platforms=['wechat','douyin','xiaohongshu','weibo'],boardPlatforms=['combined','wechat','douyin','xiaohongshu','weibo'];
 const publisher='中国旅游出版传媒集团旅游传播研究院　浙江省艺术时尚与产融创新联合会',brand='浙江文旅产业指数';
 const categoryName=name=>name==='传统景区'?'景区乐园':name;
 const round=n=>Math.round(n*100)/100;
 function columns(metric,taxonomy={}){return [['combined',labels[metric]+'（总）'],...(metric==='heat'?[['wechat','微信'],['douyin','抖音'],['xiaohongshu','小红书'],['weibo','微博']]:(metric==='aesthetic'?taxonomy.aesthetic_dimensions:taxonomy.dimensions||[])?.map(d=>[d.id,d.name])||[])]}
 function unit(key){let hash=2166136261;for(let i=0;i<key.length;i++)hash=Math.imul(hash^key.charCodeAt(i),16777619);return (hash>>>0)/4294967296}
 function evaluation(id,base,metric,platform,date,latest,dimension='total',object=null){
  const observed=object?.platform_evaluations?.[platform]?.[metric];
  if(observed){if(date!==object.observed_date)return null;return dimension==='total'?observed.score:observed.aspects.find(a=>a.id===dimension)?.score??null}
  if(object?.simulated_evaluations&&dimension==='total')base=object.simulated_evaluations[metric];
  if(!Number.isFinite(base)||!date||!latest)return null;
  const key=id+'|'+metric+'|'+dimension,days=(Date.parse(date)-Date.parse(latest))/86400000,phase=unit(key+'|phase')*Math.PI*2;
  // Preserve the existing cross-platform snapshot; these splits are for demonstration only.
  const offset=platform==='combined'?0:(unit(key+'|'+platform+'|offset')-.5)*12;
  const curve=(Math.sin(phase+days*.61)-Math.sin(phase))*(1+unit(key+'|amplitude')*2)+days*(unit(key+'|slope')-.5)*.35;
  const stats=dimension==='total'?(object?.simulated_evaluation_stats?.[metric]||object?.[metric]):(object?.simulated_aspects?.[metric]||(metric==='aesthetic'?object?.aesthetic_aspects:object?.aspects))?.find(a=>a.id===dimension);
  if(stats?.valid_n>0){
   if(platform==='combined'&&days===0)return stats.score;
   const probability=Math.max(0,Math.min(1,stats.positive_rate/100+(offset+curve)/100));
   const n=Math.max(1,Math.round(stats.valid_n*(1+curve/20))),positive=Math.round(n*probability);
   const effective=Math.max(.2,stats.effective_n*(1+(offset+curve)/30));
   return round(100*positive/n*effective/(effective+10));
  }
  return round(Math.min(99.99,Math.max(0,base+offset+curve)));
 }
 function series(object,metric,platform,dates,dimension='total'){
  if(metric==='heat')return (platform==='combined'?object.daily:object.platform_daily?.[platform])||[];
  const simulatedDimension=object.simulated_aspects?.[metric]?.find(a=>a.id===dimension);
  const actual=object.platform_evaluations?.[platform]?.[metric];
  const base=dimension==='total'?(actual?actual.score:object.simulated_evaluations?.[metric]??object[metric]?.score):(!object.platform_evaluations?.[platform]&&simulatedDimension?simulatedDimension.score:(metric==='aesthetic'?object.aesthetic_aspects:object.aspects)?.find(a=>a.id===dimension)?.score);
  return Number.isFinite(base)?dates.map(date=>({date,score:evaluation(object.id,base,metric,platform,date,dates.at(-1),dimension,object),simulated:!object.platform_evaluations?.[platform]?.[metric]})).filter(r=>Number.isFinite(r.score)):[];
 }
 function generated(object,metric='heat',platform='combined',date){
  if(metric!=='heat')return !object?.platform_evaluations?.[platform]?.[metric];
  const row=(platform==='combined'?object?.daily:object?.platform_daily?.[platform])?.find(r=>r.date===date);
  return !row||row.simulated!==false||row.data_status==='partial';
 }
 function previousMonth(date,dates){
  const d=new Date(date+'T00:00:00Z');d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-1);
  const month=d.toISOString().slice(0,7);return dates.filter(value=>value.startsWith(month)).sort().at(-1)||null;
 }
 return {labels,platforms,boardPlatforms,columns,publisher,brand,categoryName,round,evaluation,series,generated,previousMonth};
});
