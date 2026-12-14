import './tauri-bridge';
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import ProjectTerminal from './ProjectTerminal';
import AgentTerminal from './AgentTerminal';
import CallDock from './CallDock';
import './style.css';
import './extra.css';
import './window-bar.css';
import './minimal.css';
import './dm.css';
import './call-stage.css';
import './call-dock-native.css';
import './multi-agent.css';
import './project-controls.css';
import './assign-project-button.css';
import './notification-settings.css';
import './provider-accounts.css';
import './project-terminal.css';
import './scrollbars.css';
import './animations.css';
import './details-sidebar.css';
import './git-panel.css';
import './agent-stats.css';
import './resource-panel.css';
import './safety.css';
import './runtime-setup.css';
import './files-workspace.css';
import './project-section-collapse.css';
import './native-tooltip.css';
import './discovery-dashboard.css';
import './grain.css';
import './custom-css-settings.css';
import './accessibility.css';

class AppErrorBoundary extends React.Component<{children:React.ReactNode},{error:Error|null;recoveryError:string}> {
  state:{error:Error|null;recoveryError:string}={error:null,recoveryError:''};
  static getDerivedStateFromError(error:Error){return {error};}
  componentDidCatch(error:Error){console.error('TalkToPi: fallo de interfaz',error);window.dispatchEvent(new Event('talktopi-ready'));}
  private recover=async()=>{
    try{await window.talk.invoke('leave');this.setState({error:null,recoveryError:''});}
    catch(error){this.setState({recoveryError:String(error)});}
  };
  render(){return this.state.error?<div style={{minHeight:'100vh',background:'#18171d',color:'#eee',padding:32,fontFamily:'system-ui'}} role="alert"><h2>Falló la interfaz</h2><p>Los chats siguen guardados. Salir de la llamada permite volver al chat sin recargar la misma pantalla rota.</p><pre style={{whiteSpace:'pre-wrap',color:'#ffbcc5'}}>{this.state.error.message}</pre><details><summary>Detalle técnico para diagnosticar el fallo</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{this.state.error.stack}</pre></details>{this.state.recoveryError&&<p>{this.state.recoveryError}</p>}<button onClick={()=>void this.recover()} style={{padding:'10px 16px',cursor:'pointer'}}>Salir de la llamada y volver al chat</button></div>:this.props.children;}
}

const query=new URLSearchParams(window.location.search),projectTerminalId=query.get('project-terminal'),agentTerminalId=query.get('agent-terminal'),callDock=query.has('call-dock');
const bootSplash=document.getElementById('boot-splash');
if(bootSplash&&(projectTerminalId||agentTerminalId||callDock))bootSplash.remove();
if(bootSplash&&!projectTerminalId&&!agentTerminalId&&!callDock){
  const startedAt=performance.now(),minimumVisible=1800;
  let ready=false,scheduled=false;
  const dismiss=()=>{
    if(!ready||scheduled)return;
    scheduled=true;
    window.setTimeout(()=>{
      bootSplash.classList.add('fade');
      window.setTimeout(()=>bootSplash.remove(),360);
    },Math.max(0,minimumVisible-(performance.now()-startedAt)));
  };
  window.addEventListener('talktopi-ready',()=>{ready=true;dismiss();},{once:true});
  window.setTimeout(()=>{ready=true;dismiss();},12000);
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><AppErrorBoundary>{callDock?<CallDock/>:projectTerminalId?<ProjectTerminal chatId={projectTerminalId}/>:agentTerminalId?<AgentTerminal chatId={agentTerminalId}/>:<App/>}</AppErrorBoundary></React.StrictMode>);
