/* Compact chart-point explanations. Activity counts are demonstration estimates. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.TravelHeatScale=factory()})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const platforms=['wechat','douyin','xiaohongshu','weibo'];
 const names={combined:'综合',wechat:'微信',douyin:'抖音',xiaohongshu:'小红书',weibo:'微博'};
 const finite=v=>typeof v==='number'&&Number.isFinite(v);
 const logScale=n=>.2*Math.log1p(1000*n)+.4*Math.log1p(100*n)+.2*Math.log1p(20*n)+.2*Math.log1p(10*n);
 const reference=logScale(1000);
 function estimate(score){
  if(!finite(score)||score<0||score>100)return null;
  let low=0,high=1000;
  for(let i=0;i<60;i++){const mid=(low+high)/2;if(logScale(mid)<score/100*reference)low=mid;else high=mid}
  const works=score===0?0:(low+high)/2/10;
  return {works,views:works*100/.01};
 }
 function approximate(v){
  if(v>0&&v<1)return '不足1';
  const n=Number(v.toPrecision(2));
  return '约'+(n>=1e8?Number((n/1e8).toPrecision(2))+'亿':n>=1e4?Number((n/1e4).toPrecision(2))+'万':Math.round(n).toLocaleString('zh-CN'));
 }
 function contributions(score,values,weights){
  if(!finite(score)||platforms.some(p=>!finite(values?.[p])||!finite(weights?.[p])||weights[p]<0))return null;
  if(Math.abs(platforms.reduce((sum,p)=>sum+weights[p],0)-1)>1e-8)return null;
  const rows=platforms.map(p=>({platform:p,exact:values[p]*weights[p]*100}));
  if(Math.abs(rows.reduce((sum,r)=>sum+r.exact,0)-score*100)>5)return null;
  for(const r of rows)r.cents=Math.round(r.exact);
  const difference=Math.round(score*100)-rows.reduce((sum,r)=>sum+r.cents,0);
  if(Math.abs(difference)>rows.length)return null;
  const order=[...rows].sort((a,b)=>difference>0?(b.exact-b.cents)-(a.exact-a.cents):(a.exact-a.cents)-(b.exact-b.cents));
  for(let i=0;i<Math.abs(difference);i++)order[i].cents+=Math.sign(difference);
  return Object.fromEntries(rows.map(r=>[r.platform,r.cents/100]));
 }
 function pointTooltip({name,platform,date,score,values,weights,raw_value,query_values,simulated,data_status}){
  const heading=`${name} · ${names[platform]||platform} ${finite(score)?score.toFixed(2):'—'}`;
  if(finite(raw_value))return heading+'\n'+date+'\n原始指数汇总 '+raw_value.toLocaleString('zh-CN')+'\n'+Object.entries(query_values||{}).map(([q,v])=>q+' '+v.toLocaleString('zh-CN')).join(' · ');
  if(platform==='combined'){
   const c=contributions(score,values,weights);
   return heading+'\n'+date+''+(c?` · 加权构成\n微信 ${c.wechat.toFixed(2)}分 · 抖音 ${c.douyin.toFixed(2)}分\n小红书 ${c.xiaohongshu.toFixed(2)}分 · 微博 ${c.weibo.toFixed(2)}分`:'\n平台构成数据暂缺');
  }
  const n=estimate(score),works={wechat:'篇内容',douyin:'条作品',xiaohongshu:'篇笔记',weibo:'条微博'}[platform],views=platform==='douyin'?'播放':platform==='xiaohongshu'?'浏览':'阅读';
  return heading+'\n'+date+(n?`\n${approximate(n.works)}${works} · ${approximate(n.views)}次${views}（估算）`:'');
 }
 return {estimate,contributions,pointTooltip};
});
