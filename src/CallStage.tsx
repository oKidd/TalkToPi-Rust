import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { HeadphoneOff, Headphones, Maximize2, Mic, MicOff, Minimize2, Phone, UserPlus } from 'lucide-react';

type Agent = {id:string;name:string;color:string;model:string;busy:boolean;activity:string};
type Props = {
  agents:Agent[];
  selfName:string;
  selfColor:string;
  selfPhoto?:string;
  agentPhotos?:Record<string,string>;
  groupCall?:boolean;
  showExpandButton?:boolean;
  callHeight:number;
  minCallHeight:number;
  onCallHeightChange:(height:number)=>void;
  focusedId:string;
  deafenedIds:string[];
  speechChatId:string;
  activity:string;
  muted:boolean;
  workerReady:boolean;
  callError:string;
  level:number;
  agentVolumes:Record<string,number>;
  onSetAgentVolume:(id:string,volume:number)=>void;
  onToggleDeaf:(id:string)=>void;
  focus:boolean;
  chatOpen?:boolean;
  onFocus:(value:boolean)=>void;
  onRemove:(id:string)=>void;
  onMute:()=>void;
  selfDeafened:boolean;
  onSelfDeaf:()=>void;
  onInvite:()=>void;
  onLeave:()=>void;
};
export default function CallStage({agents,selfName,selfColor,selfPhoto,agentPhotos={},groupCall=false,showExpandButton=true,callHeight,minCallHeight,onCallHeightChange,focusedId,deafenedIds,speechChatId,activity,muted,workerReady,callError,level,agentVolumes,onSetAgentVolume,onToggleDeaf,focus,chatOpen=false,onFocus,onRemove,onMute,selfDeafened,onSelfDeaf,onInvite,onLeave}:Props){
  const [contextMenu,setContextMenu]=useState<{id:string;x:number;y:number}|null>(null);
  const [liveMicLevel,setLiveMicLevel]=useState(level);
  const cardRefs=useRef(new Map<string,HTMLElement>());
  const previousRects=useRef(new Map<string,DOMRect>());
  const previousView=useRef({focus,chatOpen});
  const stageViewport=useRef<HTMLDivElement>(null);
  const stageSection=useRef<HTMLElement>(null);
  const controlsRef=useRef<HTMLDivElement>(null);
  const participantKey=agents.map(agent=>agent.id).join('|');
  useEffect(()=>setLiveMicLevel(level),[level]);
  useEffect(()=>window.talk.on('level',(value:number)=>setLiveMicLevel(Number.isFinite(value)?Math.max(0,value):0)),[]);
  useLayoutEffect(()=>{
    const viewport=stageViewport.current;if(!viewport)return;
    let frame=0;const measure=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{const controlScale=Math.max(.92,Math.min(1,.92+(viewport.clientHeight-150)*.00072));controlsRef.current?.style.setProperty('--controls-scale',String(controlScale));});};
    const observer=new ResizeObserver(measure);observer.observe(viewport);measure();return()=>{cancelAnimationFrame(frame);observer.disconnect();};
  },[participantKey,focus]);
  useLayoutEffect(()=>{
    const nextRects=new Map<string,DOMRect>();
    for(const [id,node] of cardRefs.current){
      const rect=node.getBoundingClientRect(),previous=previousRects.current.get(id);nextRects.set(id,rect);
      if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)continue;
      if(previous){const dx=previous.left-rect.left,dy=previous.top-rect.top,viewChanged=previousView.current.focus!==focus||previousView.current.chatOpen!==chatOpen;const nativeTransition=viewChanged&&typeof document.startViewTransition==='function';if((dx||dy)&&!nativeTransition)node.animate([{transform:`translate(${dx}px, ${dy}px)`},{transform:'translate(0, 0)'}],{duration:340,easing:'cubic-bezier(.22,.75,.25,1)'});}
      else if(!previousView.current.focus&&!focus)node.animate([{opacity:0,transform:'scale(.98)'},{opacity:1,transform:'scale(1)'}],{duration:180,easing:'ease-out'});
    }
    previousRects.current=nextRects;previousView.current={focus,chatOpen};
  },[participantKey,focus,chatOpen]);
  function closeContextMenu(){const menu=document.querySelector<HTMLElement>('.private-agent-menu');if(!menu){setContextMenu(null);return;}if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){setContextMenu(null);return;}menu.animate([{opacity:1,transform:'translateY(0) scale(1)'},{opacity:0,transform:'translateY(5px) scale(.98)'}],{duration:120,easing:'ease-in',fill:'forwards'});window.setTimeout(()=>setContextMenu(null),120);}
  useEffect(()=>{const close=(event:PointerEvent)=>{if(!(event.target as HTMLElement).closest('.private-agent-menu'))closeContextMenu();};const escape=(event:KeyboardEvent)=>{if(event.key==='Escape')closeContextMenu();};document.addEventListener('pointerdown',close);document.addEventListener('keydown',escape);return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',escape);};},[]);
  function startResize(event:React.PointerEvent<HTMLDivElement>){
    if(focus)return;event.preventDefault();const startY=event.clientY,startHeight=callHeight;let nextHeight=startHeight;
    const move=(moveEvent:PointerEvent)=>{nextHeight=Math.max(minCallHeight,Math.min(600,startHeight+moveEvent.clientY-startY));stageSection.current?.style.setProperty('--call-stage-height',`${nextHeight}px`);};
    const stop=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',stop);window.removeEventListener('pointercancel',stop);onCallHeightChange(nextHeight);};
    window.addEventListener('pointermove',move);window.addEventListener('pointerup',stop,{once:true});window.addEventListener('pointercancel',stop,{once:true});
  }
  return <section ref={stageSection} className={`private-call ${focus?'full':'inline'} ${groupCall?'group-listening':''}`} style={{'--call-stage-height':`${callHeight}px`} as React.CSSProperties} aria-label="Llamada con Pi">
    <div className="private-call-stage-viewport" ref={stageViewport}><div className="private-call-content">
    <div className="private-call-grid" data-participants={Math.min(agents.length+1,6)}>
      {agents.map((agent,index)=><article key={agent.id} ref={node=>{if(node)cardRefs.current.set(agent.id,node);else cardRefs.current.delete(agent.id);}} onContextMenu={event=>{event.preventDefault();setContextMenu({id:agent.id,x:Math.min(event.clientX,window.innerWidth-238),y:Math.min(event.clientY,window.innerHeight-148)});}} className={`private-call-tile agent ${speechChatId===agent.id?'is-speaking':''} ${deafenedIds.includes(agent.id)?'deafened':''}`} style={{'--tile-color':agent.color||'#7254c8',viewTransitionName:`call-agent-${index}`} as React.CSSProperties}>
        <div className="private-tile-select" aria-hidden="true"><div className="private-avatar agent-avatar" style={{backgroundColor:agent.color||'#7254c8',...(agentPhotos[agent.id]?{backgroundImage:`url("${agentPhotos[agent.id]}")`,backgroundSize:'cover',backgroundPosition:'center'}:{})}}>{!agentPhotos[agent.id]&&agent.name.trim().charAt(0).toUpperCase()}</div></div>
        <span className="private-tile-label">{agent.name} <small>· Pi</small></span>
        <span className="private-tile-state">{speechChatId===agent.id?'Hablando':agent.busy?(agent.activity&&agent.activity!=='Listo'?agent.activity:'Pensando'):deafenedIds.includes(agent.id)?'Ensordecido':'Escuchando'}</span>
        <span className="private-tile-model" title={agent.model}>{agent.model}</span>
      </article>)}
      <article ref={node=>{if(node)cardRefs.current.set('self',node);else cardRefs.current.delete('self');}} className={`private-call-tile self ${!muted&&liveMicLevel>.008?'is-speaking':''}`} style={{'--tile-color':selfColor,viewTransitionName:'call-self'} as React.CSSProperties}>
        <div className="private-avatar self-avatar" style={{backgroundColor:selfColor,...(selfPhoto?{backgroundImage:`url("${selfPhoto}")`,backgroundSize:'cover',backgroundPosition:'center'}:{})}}>{!selfPhoto&&(selfName.trim().charAt(0).toUpperCase()||'T')}</div><span className="private-tile-label">{selfName}</span>
        <span className="private-tile-state" title={callError||activity}>{callError?'Error del micrófono':!workerReady?(activity||'Preparando micrófono…'):muted?'Micrófono silenciado':activity.includes('hablando')?'Micrófono en pausa':'En llamada'}</span>
        <span className="private-tile-mic">{muted?<MicOff size={15}/>:<Mic size={15}/>}</span>
      </article>
    </div>
    {contextMenu&&createPortal((()=>{const agent=agents.find(item=>item.id===contextMenu.id);return agent?<div className="private-agent-menu" style={{left:contextMenu.x,top:contextMenu.y}} onPointerDown={event=>event.stopPropagation()}><strong>{agent.name}</strong><label htmlFor="agent-volume">Volumen de voz <span>{Math.round((agentVolumes[agent.id]??0.5)*100)}%</span></label><input id="agent-volume" type="range" min="0" max="1" step="0.05" value={agentVolumes[agent.id]??0.5} style={{'--range-value':`${(agentVolumes[agent.id]??0.5)*100}%`} as React.CSSProperties} onChange={event=>onSetAgentVolume(agent.id,Number(event.target.value))}/><button type="button" className="private-agent-action" onClick={()=>onToggleDeaf(agent.id)}>{deafenedIds.includes(agent.id)?<Headphones size={14}/>:<HeadphoneOff size={14}/>} {deafenedIds.includes(agent.id)?'Permitir escuchar':'Ensordecer'}</button><button type="button" className="private-agent-action" onClick={()=>{closeContextMenu();onRemove(agent.id);}}><Phone size={14}/> Desconectar</button></div>:null;})(),document.body)}
    </div></div>
    <div ref={controlsRef} className="private-call-controls" style={{transform:'scale(var(--controls-scale, 1))'}}>
      <button className={`private-control ${muted?'muted':''}`} onClick={onMute} title={muted?'Activar micrófono':'Silenciar micrófono'} aria-label={muted?'Activar micrófono':'Silenciar micrófono'} aria-pressed={muted}>{muted?<MicOff size={18}/>:<Mic size={18}/>}</button>
      <button className={`private-control ${selfDeafened?'muted':''}`}  onClick={onSelfDeaf} title={selfDeafened?'Volver a escuchar voces':'Dejar de escuchar voces'} aria-label={selfDeafened?'Volver a escuchar voces':'Dejar de escuchar voces'}>{selfDeafened?<HeadphoneOff size={18}/>:<Headphones size={18}/>}</button>
      <button className="private-control" onClick={onInvite} title="Invitar otro agente" aria-label="Invitar otro agente"><UserPlus size={18}/></button>
      {!focus&&showExpandButton&&<button className="private-control" onClick={()=>onFocus(true)} title="Ampliar llamada" aria-label="Ampliar llamada"><Maximize2 size={18}/></button>}
      {focus&&<button className="private-control" onClick={()=>onFocus(false)} title="Reducir llamada" aria-label="Reducir llamada"><Minimize2 size={18}/></button>}
      <button className="private-control hangup" onClick={onLeave} title="Colgar" aria-label="Colgar"><Phone size={18} fill="currentColor"/></button>
    </div>
    {!focus&&<div className="private-call-resize" role="separator" aria-orientation="horizontal" aria-label="Cambiar altura de la llamada" aria-valuemin={minCallHeight} aria-valuemax={600} aria-valuenow={callHeight} tabIndex={0} onPointerDown={startResize} onKeyDown={event=>{if(event.key==='ArrowUp'||event.key==='ArrowDown'){event.preventDefault();onCallHeightChange(Math.max(minCallHeight,Math.min(600,callHeight+(event.key==='ArrowUp'?10:-10))));}}}/>}
  </section>;
}
