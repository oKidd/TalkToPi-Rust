import { useEffect, useState } from 'react';
import TerminalWindow, { TerminalLogEntry } from './TerminalWindow';

type AgentSession={chatId:string;name:string;project:string;command:string;running:boolean;logs:TerminalLogEntry[]};
export default function AgentTerminal({chatId}:{chatId:string}){
  const [session,setSession]=useState<AgentSession>({chatId,name:'Pi',project:'',command:'',running:false,logs:[]});
  const [error,setError]=useState('');
  useEffect(()=>{
    let active=true;
    const unsubscribe=window.talk.on('agent-log',(event:{chatId:string;entry:TerminalLogEntry;busy:boolean})=>{
      if(event.chatId!==chatId)return;
      setSession(previous=>{if(previous.logs.some(entry=>entry.id===event.entry.id))return {...previous,running:event.busy};return {...previous,running:event.busy,logs:[...previous.logs,event.entry].slice(-500)};});
    });
    void window.talk.invoke('agentTerminalState',{id:chatId}).then(value=>{
      if(!active)return;const saved=value as AgentSession;
      setSession(previous=>({...saved,logs:[...saved.logs,...previous.logs.filter(entry=>!saved.logs.some(item=>item.id===entry.id))].sort((a,b)=>a.time-b.time).slice(-500)}));
      window.dispatchEvent(new Event('talktopi-ready'));
    }).catch(reason=>{if(active){setError(String(reason));window.dispatchEvent(new Event('talktopi-ready'));}});
    return()=>{active=false;unsubscribe();};
  },[chatId]);
  const title=`Pi · ${session.name||'Agente'}`;
  return <TerminalWindow title={title} subtitle={session.project?`${session.project} · actividad de herramientas`:session.command||'Actividad en tiempo real'} running={session.running} statusLabel={session.running?'Trabajando':'En espera'} logs={session.logs} error={error}/>;
}
