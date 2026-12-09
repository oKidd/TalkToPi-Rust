import { useEffect, useState } from 'react';
import { Play, Square } from 'lucide-react';
import TerminalWindow, { TerminalLogEntry } from './TerminalWindow';

type TerminalEntry=TerminalLogEntry;
type TerminalSession={chatId:string;name:string;project:string;command:string;installCommand?:string;phase?:'stopped'|'installing'|'running';running:boolean;stopping:boolean;errorCount:number;logs:TerminalEntry[]};
const emptySession=(chatId:string):TerminalSession=>({chatId,name:'Terminal',project:'',command:'',phase:'stopped',running:false,stopping:false,errorCount:0,logs:[]});

export default function ProjectTerminal({chatId}:{chatId:string}){
  const [session,setSession]=useState<TerminalSession>(()=>emptySession(chatId));
  const [error,setError]=useState('');
  useEffect(()=>{
    let active=true,initialLoad=true,refreshing=false;
    const refresh=async()=>{
      if(refreshing)return;refreshing=true;
      try{
        const saved=await window.talk.invoke('projectTerminalState',{id:chatId}) as TerminalSession;
        if(!active)return;
        setSession(previous=>{const logs=new Map<string,TerminalEntry>();for(const entry of [...(saved.logs||[]),...previous.logs])logs.set(entry.id,entry);return{...saved,logs:[...logs.values()].sort((a,b)=>a.time-b.time)};});
        if(initialLoad){initialLoad=false;window.dispatchEvent(new Event('talktopi-ready'));}
      }catch(reason){if(active&&initialLoad){initialLoad=false;setError(String(reason));window.dispatchEvent(new Event('talktopi-ready'));}}
      finally{refreshing=false;}
    };
    const unsubscribe=window.talk.on('project-log',(event:{chatId:string;entry:TerminalEntry;running:boolean;stopping:boolean;phase?:TerminalSession['phase'];command?:string;errorCount:number})=>{
      if(event.chatId!==chatId)return;
      setSession(previous=>({...previous,running:event.running,stopping:event.stopping,phase:event.phase||'stopped',command:event.command||previous.command,errorCount:event.errorCount,logs:previous.logs.some(entry=>entry.id===event.entry.id)?previous.logs:[...previous.logs,event.entry]}));
    });
    void refresh();
    const timer=window.setInterval(()=>void refresh(),5000);
    return()=>{active=false;window.clearInterval(timer);unsubscribe();};
  },[chatId]);
  async function stop(){setError('');try{await window.talk.invoke('stopProjectServer',{id:chatId});}catch(reason){setError(String(reason));}}
  async function start(){setError('');try{await window.talk.invoke('startProjectServer',{id:chatId});}catch(reason){setError(String(reason));}}
  const title=session.name||'Terminal',startLabel=session.logs.some(entry=>entry.text.includes('Iniciando en'))?'Iniciar de nuevo':'Iniciar proyecto';
  return <TerminalWindow title={title} subtitle={session.command||session.project||'Proceso del proyecto'} running={session.running} statusLabel={session.running?(session.stopping?'Deteniendo':session.phase==='installing'?'Instalando dependencias':'En ejecución'):'Detenido'} logs={session.logs} error={error} actions={session.running?<button type="button" className="project-terminal-stop" disabled={session.stopping} onClick={()=>void stop()} title="Detener proceso"><Square size={13} fill="currentColor"/> Detener</button>:<button type="button" className="project-terminal-start" onClick={()=>void start()} title={startLabel}><Play size={13} fill="currentColor"/> {startLabel}</button>}/>;
}
