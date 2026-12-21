/* Decorative data flow only; all displayed index values come from the validated catalog. */
(function(){
 'use strict';
 const hero=document.getElementById('rankingHero'),canvas=document.getElementById('heroCanvas'),button=document.getElementById('heroMotionToggle');
 if(!hero||!canvas||!button)return;
 if(!location.hash||/^#rank(?:\?|$)/.test(location.hash))hero.closest('.view').hidden=false;
 const ctx=canvas.getContext('2d',{alpha:true});if(!ctx){button.hidden=true;return}
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');let userPaused=null,inView=false,frame=0,previous=0,time=0,width=1,height=1;
 const pointCount=180,points=Array.from({length:pointCount},(_,i)=>({x:((i*73)%pointCount)/pointCount,y:((i*47)%pointCount)/pointCount,size:.55+(i%5)*.25,phase:i*1.73}));
 const pins=[{x:.065,y:.67,h:.12},{x:.15,y:.76,h:.13},{x:.245,y:.88,h:.09},{x:.72,y:.83,h:.11},{x:.82,y:.70,h:.16},{x:.935,y:.75,h:.10}];
 function paused(){return userPaused===null?reduced.matches:userPaused}
 function lane(x,index,t){return height*(.81+Math.sin(x*6.2+index*.14+t*.13)*.075+Math.cos(x*3.2+index*.16)*.06)+(index-4)*3}
 function dot(x,y,r,alpha,gold=false){ctx.fillStyle=gold?`rgba(244,213,135,${alpha})`:`rgba(102,255,220,${alpha})`;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()}
 function draw(t){
  ctx.clearRect(0,0,width,height);ctx.globalCompositeOperation='lighter';
  // Ribbons sit below the search field and move independently of the scenic image.
  const lanes=width<600?6:9;
  for(let k=0;k<lanes;k++){
   const gold=k===3;ctx.lineWidth=k===4?1.8:.75;ctx.strokeStyle=gold?'rgba(240,213,140,.42)':'rgba(64,246,196,.38)';ctx.beginPath();
   for(let j=0;j<=100;j++){const x=j/100,y=lane(x,k,t);if(j===0)ctx.moveTo(x*width,y);else ctx.lineTo(x*width,y)}ctx.stroke();
   for(let j=0;j<24;j++){const x=(j/24+t*(.018+k*.001)+k*.019)%1,y=lane(x,k,t),r=(j%4===0?2:1);dot(x*width,y,r,.5+Math.sin(j+t)*.2,gold)}
  }
  const count=width<600?90:pointCount;
  for(let i=0;i<count;i++){const p=points[i],x=(p.x+t*.004)%1,y=height*(.65+p.y*.35)+Math.sin(x*8+t*.35+p.phase)*height*.025,a=.12+(Math.sin(t*.9+p.phase)+1)*.15;dot(x*width,y,p.size,a,i%13===0)}
  for(let i=0;i<pins.length;i++){
   const p=pins[i],x=p.x*width,y=p.y*height,top=y-p.h*height,alpha=.6+Math.sin(t*1.1+i)*.15;
   const gradient=ctx.createLinearGradient(x,top,x,y);gradient.addColorStop(0,`rgba(115,255,215,${alpha})`);gradient.addColorStop(1,'rgba(48,243,199,0)');ctx.strokeStyle=gradient;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,top);ctx.stroke();
   const glow=ctx.createRadialGradient(x,top,0,x,top,12);glow.addColorStop(0,`rgba(161,255,221,${alpha})`);glow.addColorStop(1,'rgba(87,255,203,0)');ctx.fillStyle=glow;ctx.fillRect(x-12,top-12,24,24);dot(x,top,2.2,.9,i===4);
   ctx.strokeStyle=`rgba(90,255,211,${.18+(Math.sin(t+i)+1)*.1})`;ctx.lineWidth=.6;ctx.beginPath();ctx.ellipse(x,y,6+Math.sin(t+i)*2,2,0,0,Math.PI*2);ctx.stroke();
  }
  ctx.globalCompositeOperation='source-over';
 }
 function animate(now){frame=0;if(paused()||!inView||document.hidden)return;if(now-previous>=32){time+=Math.min((now-previous)/1000,.05);previous=now;draw(time)}frame=requestAnimationFrame(animate)}
 function update(){
  if(frame)cancelAnimationFrame(frame);frame=0;
  const stop=paused();button.setAttribute('aria-pressed',String(stop));button.setAttribute('aria-label',stop?'播放首屏动效':'暂停首屏动效');button.querySelector('.motion-label').textContent=stop?'播放动效':'暂停动效';button.querySelector('.motion-icon').textContent=stop?'▷':'Ⅱ';
  canvas.dataset.motion=stop?(reduced.matches&&userPaused===null?'reduced':'paused'):(!inView||document.hidden?'offscreen':'running');draw(time);
  if(!stop&&inView&&!document.hidden){previous=performance.now();frame=requestAnimationFrame(animate)}
 }
 function resize(){const rect=hero.getBoundingClientRect();width=Math.max(1,rect.width);height=Math.max(1,rect.height);const scale=Math.min(devicePixelRatio||1,1.5);canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);ctx.setTransform(scale,0,0,scale,0,0);update()}
 button.addEventListener('click',()=>{userPaused=!paused();update()});reduced.addEventListener('change',update);document.addEventListener('visibilitychange',update);
 const observer=new IntersectionObserver(entries=>{inView=entries[0].isIntersecting;update()},{threshold:0});observer.observe(hero);
 new ResizeObserver(resize).observe(hero);resize();
})();
