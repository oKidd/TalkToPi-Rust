const surface=document.getElementById('surface'),dock=document.getElementById('dock'),avatars=document.getElementById('avatars'),notice=document.getElementById('notice'),noticeAvatar=document.getElementById('notice-avatar'),noticeTitle=document.getElementById('notice-title'),noticeText=document.getElementById('notice-text'),callStatus=document.getElementById('call-status'),callSubtitle=document.getElementById('call-subtitle'),captureButton=document.getElementById('capture'),muteButton=document.getElementById('mute'),deafenButton=document.getElementById('deafen');
const mutedIcon='<path d="M2 2l20 20M9 9v3a3 3 0 0 0 5.12 2.12M15 9V5a3 3 0 0 0-5.83-.91M5 10v2a7 7 0 0 0 11.8 5.1M19 10v2m-7 7v3m-4 0h8"/>',headphonesIcon='<path d="M3 14v-3a9 9 0 0 1 18 0v3M3 14h4v6H5a2 2 0 0 1-2-2v-2Zm18 0h-4v6h2a2 2 0 0 0 2-2v-2Z"/>',headphonesMutedIcon='<path d="M3 14v-3a9 9 0 0 1 18 0v3M3 14h4v6H5a2 2 0 0 1-2-2v-2Zm18 0h-4v6h2a2 2 0 0 0 2-2v-2ZM2 2l20 20"/>',micIcon='<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3m-4 0h8"/>',mutedMicIcon='<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M2 2l20 20M5 10v2a7 7 0 0 0 11.8 5.1M19 10v2m-7 7v3m-4 0h8"/>';
let currentConversation='',currentData=null,resizeFrame=0,lastSize='',lastPointerState=false;
function send(action,data){return window.talk?.invoke(action,data).catch(()=>{});}
function avatar(person,state='',chatId=''){const node=document.createElement('button');node.type='button';node.className=`avatar${state?` is-${state}`:''}`;node.style.backgroundColor=/^#[0-9a-f]{6}$/i.test(person.color||'')?person.color:'#7254c8';if(chatId)node.dataset.chatId=chatId;node.style.zIndex=state==='speaking'?'4':state==='working'?'3':'';const photo=String(person.photo||'');if(/^data:image\/(?:png|jpeg|webp|gif|svg\+xml);base64,/i.test(photo)){const img=document.createElement('img');img.src=photo;img.alt='';node.append(img);}else node.append(document.createTextNode((person.name||'?').trim().charAt(0).toUpperCase()||'?'));
  if(state==='working'){const indicator=document.createElement('span');indicator.className='working-indicator';indicator.setAttribute('aria-hidden','true');for(let i=0;i<3;i++)indicator.append(document.createElement('i'));node.append(indicator);}
  if(state==='muted'){const indicator=document.createElement('span');indicator.className='mute-indicator';indicator.setAttribute('aria-hidden','true');const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.innerHTML=mutedIcon;indicator.append(svg);node.append(indicator);}
  const status=state==='speaking'?' · hablando':state==='working'?' · trabajando':state==='muted'?' · micrófono silenciado':'';node.title=`${person.name||'Participante'}${status}`;node.setAttribute('aria-label',`Abrir chat con ${person.name||'Participante'}${status}`);return node;}
function measureSurface(){const rect=surface.getBoundingClientRect(),transform=getComputedStyle(document.body).transform,matrix=transform==='none'?null:new DOMMatrixReadOnly(transform),bodyScale=matrix?Math.hypot(matrix.a,matrix.b)||1:1;return {width:rect.width/bodyScale,height:rect.height/bodyScale};}
function resizeToContent(){if(resizeFrame)return;resizeFrame=requestAnimationFrame(()=>{resizeFrame=0;const size=measureSurface(),width=Math.ceil(size.width+6),height=Math.ceil(size.height+6),key=`${width}x${height}`;if(key===lastSize)return;lastSize=key;void send('callDockResize',{width,height});});}
let dockMotion=0;
async function setDockExpanded(expanded){
  const value=!!expanded;if(dock.classList.contains('expanded')===value)return;
  const token=++dockMotion;
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){dock.classList.toggle('expanded',value);dock.style.width='';dock.style.transition='';surface.style.width='';resizeToContent();return;}
  const wasExpanded=dock.classList.contains('expanded'),fromDockWidth=dock.getBoundingClientRect().width/(Number.parseFloat(surface.style.zoom)||1),fromSurfaceWidth=surface.offsetWidth;
  dock.classList.add('measuring');dock.style.transition='none';dock.style.width='max-content';surface.style.width='max-content';dock.classList.toggle('expanded',value);
  const targetDockWidth=dock.offsetWidth,targetSurfaceWidth=surface.offsetWidth,targetSize=measureSurface();
  dock.classList.toggle('expanded',wasExpanded);dock.style.width=`${fromDockWidth}px`;surface.style.width=`${Math.max(fromSurfaceWidth,targetSurfaceWidth)}px`;void dock.offsetWidth;dock.classList.remove('measuring');
  if(dock.hidden||!fromDockWidth||Math.abs(fromDockWidth-targetDockWidth)<2){dock.classList.toggle('expanded',value);dock.style.width='';dock.style.transition='';surface.style.width='';resizeToContent();return;}
  if(value)await send('callDockResize',{width:Math.ceil(targetSize.width+6),height:Math.ceil(targetSize.height+6)});if(token!==dockMotion)return;
  dock.style.transition='width 360ms cubic-bezier(.4,0,.2,1),gap 360ms cubic-bezier(.4,0,.2,1)';
  requestAnimationFrame(()=>{if(token===dockMotion){dock.classList.toggle('expanded',value);dock.style.width=`${targetDockWidth}px`;}});
  await new Promise(resolve=>{let finished=false;const done=()=>{if(finished)return;finished=true;window.clearTimeout(timer);dock.removeEventListener('transitionend',onEnd);resolve();},onEnd=event=>{if(event.target===dock&&event.propertyName==='width')done();},timer=window.setTimeout(done,400);dock.addEventListener('transitionend',onEnd);});
  if(token!==dockMotion)return;dock.style.width='';dock.style.transition='';surface.style.width='';resizeToContent();
}
function avatarCount(count,chatId){const node=document.createElement('button');node.type='button';node.className='avatar more-count';node.dataset.chatId=chatId||'';node.textContent=`+${count}`;node.title=`${count} participantes más`;node.setAttribute('aria-label',`Abrir llamada con ${count} participantes más`);return node;}
function formatDuration(startedAt){const total=Math.max(0,Math.floor((Date.now()-startedAt)/1000)),hours=Math.floor(total/3600),minutes=Math.floor(total%3600/60),seconds=total%60;return hours?`${String(hours).padStart(2,'0')}:${String(minutes).padStart(2,'0')}:${String(seconds).padStart(2,'0')}`:`${String(minutes).padStart(2,'0')}:${String(seconds).padStart(2,'0')}`;}
function updateTimer(){if(!currentData?.connected)return;callSubtitle.textContent=`${currentData.callTitle||'Pi'} · ${formatDuration(currentData.startedAt||Date.now())}`;}
function update(data){if(!data)return;currentData=data;currentConversation=data.conversationId||'';dock.hidden=!data.connected;avatars.replaceChildren();if(!data.connected){resizeToContent();return;}
  const self=data.self||{name:'Tú',color:'#7254c8'},agents=Array.isArray(data.agents)?data.agents:[],workingIds=new Set((Array.isArray(data.working)?data.working:[]).map(agent=>agent.id));
  const selfState=data.muted?'muted':Number(data.level)>.008?'speaking':'';avatars.append(avatar(self,selfState,currentConversation));
  agents.forEach(agent=>{const state=data.speaker?.id===agent.id?'speaking':workingIds.has(agent.id)||agent.busy?'working':'';avatars.append(avatar(agent,state,agent.id));});
  const peopleCount=agents.length+1;if(peopleCount>3){while(avatars.children.length>3)avatars.removeChild(avatars.lastElementChild);avatars.append(avatarCount(peopleCount-3,currentConversation));}
  callStatus.title=`Abrir conversación: ${data.callTitle||'Llamada'}`;updateTimer();
  muteButton.classList.toggle('muted',!!data.muted);muteButton.title=data.muted?'Activar micrófono':'Silenciar micrófono';muteButton.setAttribute('aria-label',muteButton.title);muteButton.innerHTML=`<svg viewBox="0 0 24 24">${data.muted?mutedMicIcon:micIcon}</svg>`;deafenButton.classList.toggle('muted',!!data.selfDeafened);deafenButton.title=data.selfDeafened?'Volver a escuchar voces':'Silenciar voces';deafenButton.setAttribute('aria-label',deafenButton.title);deafenButton.innerHTML=`<svg viewBox="0 0 24 24">${data.selfDeafened?headphonesMutedIcon:headphonesIcon}</svg>`;
  resizeToContent();
}
function showNotice(data){if(!data){notice.hidden=true;notice.removeAttribute('data-chat-id');resizeToContent();return;}notice.dataset.chatId=data.chatId;noticeAvatar.replaceChildren();noticeAvatar.style.backgroundColor=/^#[0-9a-f]{6}$/i.test(data.color||'')?data.color:'#7254c8';const photo=String(data.photo||'');if(/^data:image\/(?:png|jpeg|webp|gif|svg\+xml);base64,/i.test(photo)){const img=document.createElement('img');img.src=photo;img.alt='';noticeAvatar.append(img);}else noticeAvatar.textContent=(data.agentName||'P').trim().charAt(0).toUpperCase();noticeTitle.textContent=`${data.agentName||'Pi'} terminó de trabajar`;noticeText.textContent=String(data.text||'El agente terminó de trabajar.');notice.hidden=false;resizeToContent();}
notice.addEventListener('click',()=>{const chatId=notice.dataset.chatId;if(chatId)void send('callDockOpenChat',{chatId});});
avatars.addEventListener('click',event=>{const target=event.target.closest('button[data-chat-id]');if(target?.dataset.chatId)void send('callDockOpenChat',{chatId:target.dataset.chatId});});
callStatus.addEventListener('click',()=>{if(currentConversation)void send('callDockOpenChat',{chatId:currentConversation});});
captureButton.addEventListener('click',()=>void send('callDockCaptureScreen'));
document.getElementById('invite').addEventListener('click',()=>void send('callDockOpenInvite'));
muteButton.addEventListener('click',()=>void send('callDockMute'));
deafenButton.addEventListener('click',()=>void send('callDockDeafen'));
document.getElementById('leave').addEventListener('click',()=>void send('callDockLeave'));
function pointerState(inside){if(lastPointerState===inside)return;lastPointerState=inside;void send('callDockPointer',{inside});}
surface.addEventListener('pointerenter',()=>pointerState(true));surface.addEventListener('pointerleave',()=>pointerState(false));surface.addEventListener('pointerdown',()=>pointerState(true));
window.setInterval(updateTimer,1000);
window.talk?.on('call-dock:update',update);
window.talk?.on('call-dock:notification',showNotice);
window.talk?.on('call-dock:settings',settings=>{const scale=Number(settings?.scale);surface.style.zoom=String(Number.isFinite(scale)?Math.max(.75,Math.min(1.25,scale)):1);const corner=String(settings?.corner||'top-right');document.body.classList.toggle('anchor-left',corner.endsWith('left'));document.body.classList.toggle('anchor-bottom',corner.startsWith('bottom'));resizeToContent();});
window.talk?.on('call-dock:hover',hovered=>{lastPointerState=!!hovered;void setDockExpanded(!!hovered);});
window.talk?.on('call-dock:visibility',visible=>{document.body.classList.toggle('visible',!!visible);if(!visible)pointerState(false);});
