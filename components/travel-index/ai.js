(()=>{
 'use strict';
 const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),storageKey='travel-index-static-chat-v1';
 let sessions=[],current;
 try{const stored=JSON.parse(localStorage.getItem(storageKey));if(Array.isArray(stored))sessions=stored.filter(s=>s&&typeof s.id==='string'&&Array.isArray(s.messages)).slice(0,8)}catch(_){}
 function save(){try{localStorage.setItem(storageKey,JSON.stringify(sessions.slice(0,8)))}catch(_){}renderHistory()}
 function scrollBottom(){const el=$('#chatScroll');el.scrollTop=el.scrollHeight}
 function newConversation(){current={id:crypto.randomUUID(),title:'新对话',messages:[]};render();$('#chatInput').value='';$('#chatInput').focus({preventScroll:true})}
 function renderHistory(){
  $('#conversationHistory').innerHTML=sessions.length?sessions.map(s=>`<button type="button" data-session="${esc(s.id)}" class="${s.id===current?.id?'active':''}" title="${esc(s.title)}">${esc(s.title)}</button>`).join(''):'<p class="ai-history-empty">还没有对话</p>';
 }
 function messageHtml(message,index){
  if(message.role==='user')return '<article class="ai-message user"><div class="ai-user-text">'+esc(message.content)+'</div></article>';
  return '<article class="ai-message assistant" data-message="'+index+'"><div class="ai-answer-label"><span aria-hidden="true">✦</span>指数分析</div><div class="ai-answer-content">'+esc(message.content)+'</div><div class="ai-message-tools"><button class="ai-copy" type="button" data-copy="'+index+'">复制回答</button></div></article>';
 }
 function render(){
  $('#chatWelcome').hidden=!!current.messages.length;$('#chatMessages').innerHTML=current.messages.map(messageHtml).join('');$('#conversationTitle').textContent=current.messages.length?current.title:'数据分析';renderHistory();scrollBottom();
 }
 function persist(){if(!current.messages.length)return;sessions=[current,...sessions.filter(s=>s.id!==current.id)].slice(0,8);save()}
 function ask(query){
  if(!query.trim())return;
  if(!current.messages.length)current.title=query.slice(0,32);
  current.messages.push({role:'user',content:query},{role:'assistant',content:'under construction'});
  const input=$('#chatInput');input.value='';input.style.height='auto';
  persist();render();input.focus({preventScroll:true});
 }
 $('#chatForm').onsubmit=e=>{e.preventDefault();ask($('#chatInput').value.trim())};
 $('#chatInput').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){e.preventDefault();$('#chatForm').requestSubmit()}};
 $('#chatInput').oninput=e=>{e.target.style.height='auto';e.target.style.height=Math.min(160,e.target.scrollHeight)+'px'};
 $('#newConversation').onclick=()=>{newConversation()};
 $('#clearConversation').onclick=()=>{sessions=sessions.filter(s=>s.id!==current.id);save();newConversation()};
 $('#conversationHistory').onclick=e=>{const button=e.target.closest('[data-session]');if(!button)return;current=sessions.find(s=>s.id===button.dataset.session);render()};
 $('#chatMessages').onclick=async e=>{const button=e.target.closest('[data-copy]');if(!button)return;try{await navigator.clipboard.writeText(current.messages[Number(button.dataset.copy)].content);button.textContent='已复制';setTimeout(()=>button.textContent='复制回答',1500)}catch(_){button.textContent='复制失败'}};
 function suggestions(name){const questions=[name?'分析'+name+'近10日的热度变化':'比较西湖和乌镇近10日的热度','本期景区乐园综合热度前十有哪些？','根据真实历史样本，游客对天目里有哪些不满意？','阿忠的家在审美方面有哪些优点和不足？'];$('#questionSuggestions').innerHTML=questions.map(q=>'<button type="button" data-question="'+esc(q)+'">'+esc(q)+'<span aria-hidden="true">↗</span></button>').join('')}
 $('#questionSuggestions').onclick=e=>{const button=e.target.closest('[data-question]');if(button)ask(button.dataset.question)};
 newConversation();suggestions('');
 $('#aiConnection').textContent='开发中';
})();
