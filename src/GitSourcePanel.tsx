import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Check, ChevronDown, CircleDot, FileDiff, GitBranch, GitCommit, Github, Minus, MoreHorizontal, Plus, RefreshCw, Sparkles, Upload, X } from 'lucide-react';
import { useLanguage } from './i18n';
import piIsotype from './assets/isotipo-pi-chat.svg';

type GitCommitInfo = { hash: string; subject: string; author: string; date: string };
type GitHistoryCommit = { hash: string; shortHash: string; subject: string; author: string; date: string; decorations: string };
type GitChange = { path: string; code: string; kind: string; staged: boolean; unstaged: boolean };
const HISTORY_PAGE_SIZE=40;
const HISTORY_PREVIEW_SIZE=3;
type GitStatus = { available: boolean; reason?: string; root?: string; branch?: string; branches?: string[]; remoteBranches?: string[]; remotes?: string[]; stashes?: {ref:string;message:string}[]; ahead?: number; behind?: number; head?: GitCommitInfo | null; changes?: GitChange[]; commits?: GitCommitInfo[]; history?: GitHistoryCommit[]; graph?: string[] };
type GitDiff = { path: string; working: string; staged: string; untracked: boolean };
type DiffSelection = { path: string; result: GitDiff | null };

function errorText(error: unknown) { return String(error).replace(/^Error invoking remote method '[^']+': /, '').replace(/^Error:\s*/, ''); }
function fileParts(filePath: string) { const normalized=filePath.replace(/\\/g,'/'),slash=normalized.lastIndexOf('/');return {name:normalized.slice(slash+1)||normalized,directory:slash>=0?normalized.slice(0,slash):''}; }
function fileKindLabel(change: GitChange) { return change.kind==='untracked'?'U':change.kind==='added'?'A':change.kind==='deleted'?'D':change.kind==='renamed'?'R':change.code.trim()||'M'; }
function formatCommitDate(value:string) { const date=new Date(value);return Number.isNaN(date.getTime())?value:new Intl.DateTimeFormat('es',{day:'2-digit',month:'short',year:'numeric'}).format(date); }

function GitPresence({open,flow=false,className='',children}:{open:boolean;flow?:boolean;className?:string;children:ReactNode}){
  const [mounted,setMounted]=useState(open);
  useEffect(()=>{if(open){setMounted(true);return;}if(!mounted)return;const timer=window.setTimeout(()=>setMounted(false),180);return()=>window.clearTimeout(timer);},[open,mounted]);
  if(!mounted)return null;
  return <div className={`git-presence ${flow?'flow':''} ${className} ${open?'is-open':'is-closing'}`} aria-hidden={!open}><div className="git-presence-inner">{children}</div></div>;
}

type GitHubInfo={available:boolean;accounts:string[];error?:string};
function GitHubPublishForm({open,name,setName,isPrivate,setPrivate,confirmed,setConfirmed,info,checking,busy,initializeLocal,onConnect,onSwitch,onSubmit,onCancel}:{open:boolean;name:string;setName:(value:string)=>void;isPrivate:boolean;setPrivate:(value:boolean)=>void;confirmed:boolean;setConfirmed:(value:boolean)=>void;info:GitHubInfo|null;checking:boolean;busy:boolean;initializeLocal:boolean;onConnect:(force?:boolean)=>void;onSwitch:()=>void;onSubmit:()=>void;onCancel:()=>void}){
  return <GitPresence open={open} className="git-github-presence"><form className="git-github-setup" onSubmit={event=>{event.preventDefault();onSubmit();}}>
    <div className="git-commit-heading"><label htmlFor="git-github-repo-name">Nombre del repositorio</label><Github size={14}/></div>
    <input id="git-github-repo-name" className="git-github-name" value={name} maxLength={100} onChange={event=>setName(event.target.value)} placeholder="mi-proyecto" autoComplete="off"/>
    <div className="git-github-switch-row"><span><strong>Repositorio privado</strong><small>{isPrivate?'Solo tú y las personas que invites podrán verlo.':'Cualquiera podrá ver y descargar sus archivos.'}</small></span><button type="button" role="switch" aria-checked={isPrivate} aria-label="Repositorio privado" className={`git-switch${isPrivate?' on':''}`} disabled={busy} onClick={()=>setPrivate(!isPrivate)}><i/></button></div>
    <div className="git-github-account">{busy&&info?.accounts.length?<><Github size={13}/><span>Publicando en GitHub…</span></>:busy||checking?<span className="git-github-account-skeleton" role="status" aria-label="Cargando cuenta de GitHub"><i/><i/></span>:info?.accounts.length?<><Github size={13}/><span className="git-github-account-name">Conectado como <strong>{info.accounts[0]}</strong></span><button type="button" disabled={busy} onClick={onSwitch}>Cambiar</button></>:info?.available?<><span>No hay una cuenta conectada.</span><button type="button" disabled={busy} onClick={()=>onConnect(false)}>Conectar</button></>:<span className="error">{info?.error||'Git Credential Manager no está disponible.'}</span>}</div>
    <div className="git-github-switch-row git-github-consent"><span><strong>Confirmar subida</strong><small>Revisé que los archivos que Git no ignore no contengan claves ni datos privados.</small></span><button type="button" role="switch" aria-checked={confirmed} aria-label="Confirmar subida de archivos" className={`git-switch${confirmed?' on':''}`} disabled={busy} onClick={()=>setConfirmed(!confirmed)}><i/></button></div>
    <div className="git-github-actions"><button type="button" onClick={onCancel}>Cancelar</button><button type="submit" disabled={!name.trim()||!confirmed||!info?.accounts.length||!!busy||checking}>{busy?'Publicando…':initializeLocal?'Inicializar y publicar':'Crear remoto y subir commits'}</button></div>
  </form></GitPresence>;
}

function GitCollapse({open,children}:{open:boolean;children:ReactNode}){
  return <div className={`git-collapse ${open?'is-open':''}`} aria-hidden={!open}><div className="git-collapse-inner">{children}</div></div>;
}

function ChangeRow({ change, staged, disabled, onOpen, onToggleStage }: { change: GitChange; staged: boolean; disabled: boolean; onOpen: () => void; onToggleStage: () => void }) {
  const {t}=useLanguage();
  const parts=fileParts(change.path);
  return <div className="git-change-row" title={change.path}>
    <button type="button" className="git-file-open" onClick={onOpen}>
      <span className={`git-file-type ${parts.name.split('.').pop()?.toLowerCase()||'file'}`}>{parts.name.includes('.')?parts.name.split('.').pop()!.slice(0,2).toUpperCase():'•'}</span>
      <span className="git-file-label"><strong>{parts.name}</strong>{parts.directory&&<small>{parts.directory}</small>}</span>
      <small className={`git-change-kind ${change.kind}`}>{fileKindLabel(change)}</small>
    </button>
    <button type="button" className="git-stage-button" disabled={disabled} onClick={onToggleStage} title={staged?t('removeStage'):t('stageForCommit')} aria-label={staged?t('removeStage'):t('stageForCommit')}>{staged?<Minus size={13}/>:<Plus size={13}/>}</button>
  </div>;
}

export default function GitSourcePanel({ chatId, project, isGroup, leftOffset, onActivityChange }: { chatId?: string; project?: string; isGroup: boolean; leftOffset: number; onActivityChange?: (busy:boolean)=>void }) {
  const {t}=useLanguage();
  const [status,setStatus]=useState<GitStatus|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(false),[busyAction,setBusyAction]=useState('');
  const [history,setHistory]=useState<GitHistoryCommit[]>([]),[historyLoading,setHistoryLoading]=useState(false),[historyVersion,setHistoryVersion]=useState(0),[historyExpanded,setHistoryExpanded]=useState(false),[historyHasMore,setHistoryHasMore]=useState(false),[historyMoreLoading,setHistoryMoreLoading]=useState(false);
  const historyMoreInFlight=useRef(false),historyGeneration=useRef(0);
  const [commitMessage,setCommitMessage]=useState(''),[commitAwaitingPush,setCommitAwaitingPush]=useState(false),[showActions,setShowActions]=useState(false),[stagedOpen,setStagedOpen]=useState(true),[changesOpen,setChangesOpen]=useState(true),[graphOpen,setGraphOpen]=useState(true);
  const [createBranchOpen,setCreateBranchOpen]=useState(false),[newBranchName,setNewBranchName]=useState(''),[branchMenuOpen,setBranchMenuOpen]=useState(false),[addRemoteOpen,setAddRemoteOpen]=useState(false),[remoteName,setRemoteName]=useState('origin'),[remoteUrl,setRemoteUrl]=useState('');
  const [publishOpen,setPublishOpen]=useState(false),[repositoryName,setRepositoryName]=useState(''),[repositoryPrivate,setRepositoryPrivate]=useState(true),[publishConfirmed,setPublishConfirmed]=useState(false),[githubInfo,setGithubInfo]=useState<GitHubInfo|null>(null),[githubChecking,setGithubChecking]=useState(false),[githubNotice,setGithubNotice]=useState(''),[pushAuthHelp,setPushAuthHelp]=useState(false);
  const [selection,setSelection]=useState<DiffSelection|null>(null),[diffTab,setDiffTab]=useState<'working'|'staged'>('working'),[diffError,setDiffError]=useState(''),[generatingCommitMessage,setGeneratingCommitMessage]=useState(false);
  const actionsMenuRef=useRef<HTMLDivElement|null>(null);
  useEffect(()=>{onActivityChange?.(!!(busyAction||generatingCommitMessage));return()=>onActivityChange?.(false);},[busyAction,generatingCommitMessage,onActivityChange]);

  const refresh=useCallback(async(active:()=>boolean=()=>true,fetchRemotes=false)=>{
    if(!chatId||!project||isGroup||busyAction)return;
    setLoading(true);
    try{if(fetchRemotes)await window.talk.invoke('gitAction',{id:chatId,action:'fetch'});const value=await window.talk.invoke('gitStatus',{id:chatId}) as GitStatus;if(active()){setStatus(value);setError('');}}
    catch(cause){if(active())setError(errorText(cause));}
    finally{if(active())setLoading(false);}
  },[chatId,project,isGroup,busyAction]);
  useEffect(()=>{
    let active=true,requestInFlight=false;
    if(isGroup||!chatId||!project){setStatus(null);setError('');setLoading(false);return()=>{active=false;};}
    const sync=()=>{if(!active||requestInFlight||document.visibilityState==='hidden')return;requestInFlight=true;void refresh(()=>active).finally(()=>{requestInFlight=false;});};
    sync();const timer=window.setInterval(sync,8000);document.addEventListener('visibilitychange',sync);
    return()=>{active=false;window.clearInterval(timer);document.removeEventListener('visibilitychange',sync);};
  },[refresh,isGroup,chatId,project]);
  useEffect(()=>{setCommitMessage('');setCommitAwaitingPush(false);setSelection(null);setHistory([]);setHistoryVersion(version=>version+1);setHistoryExpanded(false);setHistoryHasMore(false);setGithubInfo(null);setGithubNotice('');setPushAuthHelp(false);setPublishOpen(false);setPublishConfirmed(false);const folder=(project||'').replace(/[\\/]+$/,'').split(/[\\/]/).pop()||'proyecto';setRepositoryName(folder.replace(/[^A-Za-z0-9_.-]+/g,'-').replace(/^[.-]+|[.-]+$/g,'')||'proyecto');},[chatId,project]);
  useEffect(()=>{
    let active=true;
    historyGeneration.current++;historyMoreInFlight.current=false;setHistoryMoreLoading(false);
    if(!graphOpen||!status?.available||!chatId||!project||isGroup){setHistoryLoading(false);return()=>{active=false;};}
    setHistoryLoading(true);
    void window.talk.invoke('gitHistory',{id:chatId,offset:0}).then(value=>{if(active){const page=Array.isArray(value)?value as GitHistoryCommit[]:[];setHistory(page);setHistoryHasMore(page.length===HISTORY_PAGE_SIZE);}}).catch(cause=>{if(active){setHistory([]);setHistoryHasMore(false);setError(errorText(cause));}}).finally(()=>{if(active)setHistoryLoading(false);});
    return()=>{active=false;};
  },[chatId,project,isGroup,graphOpen,status?.root,status?.available,historyVersion]);
  useEffect(()=>{if(!selection)return;const escape=(event:KeyboardEvent)=>{if(event.key==='Escape')setSelection(null);};window.addEventListener('keydown',escape);return()=>window.removeEventListener('keydown',escape);},[selection]);
  useEffect(()=>{if(!branchMenuOpen)return;const escape=(event:KeyboardEvent)=>{if(event.key==='Escape')setBranchMenuOpen(false);};window.addEventListener('keydown',escape);return()=>window.removeEventListener('keydown',escape);},[branchMenuOpen]);
  useEffect(()=>{if(!showActions)return;const pointer=(event:PointerEvent)=>{const target=event.target;if(target instanceof Node&&actionsMenuRef.current?.contains(target))return;if(target instanceof Element&&target.closest('.git-actions-toggle'))return;setShowActions(false);};const escape=(event:KeyboardEvent)=>{if(event.key==='Escape')setShowActions(false);};document.addEventListener('pointerdown',pointer);window.addEventListener('keydown',escape);return()=>{document.removeEventListener('pointerdown',pointer);window.removeEventListener('keydown',escape);};},[showActions]);

  async function loadMoreHistory(){
    if(!chatId||!historyHasMore||historyMoreInFlight.current)return;
    const generation=historyGeneration.current;
    historyMoreInFlight.current=true;setHistoryMoreLoading(true);
    try{const value=await window.talk.invoke('gitHistory',{id:chatId,offset:history.length});if(generation!==historyGeneration.current)return;const page=Array.isArray(value)?value as GitHistoryCommit[]:[];setHistory(current=>[...current,...page]);setHistoryHasMore(page.length===HISTORY_PAGE_SIZE);}
    catch(cause){if(generation===historyGeneration.current)setError(errorText(cause));}
    finally{if(generation===historyGeneration.current){historyMoreInFlight.current=false;setHistoryMoreLoading(false);}}
  }
  async function runAction(action:string,payload:Record<string,unknown>={}){
    if(!chatId||busyAction)return;
    setBusyAction(action);setError('');setShowActions(false);
    try{const updated=await window.talk.invoke('gitAction',{id:chatId,action,...payload}) as GitStatus;setStatus(updated);if(['commit','commitAll','checkout','checkoutRemote','createBranch','fetch','pull','push','stash','stashPop'].includes(action))setHistoryVersion(version=>version+1);if(action==='commit'||action==='commitAll'){setCommitMessage('');setCommitAwaitingPush(true);}if(action==='push')setCommitAwaitingPush(false);if(action==='createBranch'){setCreateBranchOpen(false);setNewBranchName('');setBranchMenuOpen(false);}if(action==='checkout'||action==='checkoutRemote'){setBranchMenuOpen(false);setCommitAwaitingPush(false);}if(action==='addRemote'){setAddRemoteOpen(false);setRemoteUrl('');}if(selection&&!updated.changes?.some(change=>change.path===selection.path))setSelection(null);}
    catch(cause){setError(errorText(cause));if(action==='push')setPushAuthHelp(true);}
    finally{setBusyAction('');}
  }
  async function loadGitHubInfo(){
    setGithubChecking(true);
    try{setGithubInfo(await window.talk.invoke('gitHubStatus') as GitHubInfo);}
    catch(cause){setGithubInfo({available:false,accounts:[],error:errorText(cause)});}
    finally{setGithubChecking(false);}
  }
  function openPublishForm(){setPublishOpen(true);setPublishConfirmed(false);setGithubNotice('');if(!githubInfo)void loadGitHubInfo();}
  async function connectGitHub(force=false){
    setBusyAction('githubLogin');setError('');
    try{setGithubInfo(await window.talk.invoke('gitHubLogin',{force}) as GitHubInfo);setPushAuthHelp(false);setGithubNotice('Cuenta conectada. Vuelve a pulsar «Subir commit».');}
    catch(cause){setError(errorText(cause));}
    finally{setBusyAction('');}
  }
  async function publishToGitHub(){
    if(!chatId||busyAction||!publishConfirmed)return;
    setBusyAction('publishGithub');setError('');setGithubNotice('');
    try{const updated=await window.talk.invoke('gitPublishGithub',{id:chatId,name:repositoryName,private:repositoryPrivate}) as GitStatus&{githubUrl?:string;uploaded?:boolean};setStatus(updated);setPublishOpen(false);setPublishConfirmed(false);setGithubNotice(updated.githubUrl?(updated.uploaded?`Publicado en GitHub: ${updated.githubUrl}`:`Repositorio creado en GitHub: ${updated.githubUrl}. No había archivos que subir.`):'Repositorio publicado en GitHub.');}
    catch(cause){setError(errorText(cause));try{setStatus(await window.talk.invoke('gitStatus',{id:chatId}) as GitStatus);}catch{}}
    finally{setBusyAction('');}
  }
  async function generateCommitMessage(){
    if(!chatId||generatingCommitMessage||busyAction||!changes.length)return;
    setGeneratingCommitMessage(true);setError('');
    try{const message=await window.talk.invoke('gitGenerateCommitMessage',{id:chatId}) as string;setCommitMessage(message);}
    catch(cause){setError(errorText(cause));}
    finally{setGeneratingCommitMessage(false);}
  }
  async function openDiff(change:GitChange){
    if(!chatId)return;
    setSelection({path:change.path,result:null});setDiffError('');setDiffTab(change.staged&&!change.unstaged?'staged':'working');
    try{const result=await window.talk.invoke('gitDiff',{id:chatId,path:change.path}) as GitDiff;setSelection(current=>current?.path===change.path?{path:change.path,result}:current);}
    catch(cause){setDiffError(errorText(cause));}
  }

  const changes=status?.changes||[],staged=changes.filter(change=>change.staged),unstaged=changes.filter(change=>change.unstaged);
  const showUploadCommit=commitAwaitingPush||(!changes.length&&!!status?.ahead);
  const projectName=status?.root?.split(/[\\/]/).filter(Boolean).pop()||project?.split(/[\\/]/).filter(Boolean).pop()||(isGroup?'Sin proyecto en común':'Sin proyecto');
  const panelHeading=<div className="git-panel-heading dm-sidebar-label"><span className="git-panel-title">{t('versionControl')}</span><div className="git-panel-heading-actions"><button type="button" onClick={()=>void refresh(undefined,true)} disabled={loading||!!busyAction||isGroup||!project||!status?.remotes?.length} title={t('refresh')} aria-label={t('refresh')}><RefreshCw size={14} className={loading?'spinning':''}/></button><button type="button" className="git-actions-toggle" onClick={()=>setShowActions(value=>!value)} disabled={isGroup||!project||!!(status&&!status.available)} title={t('moreActions')} aria-label={t('moreActions')} aria-expanded={showActions}><MoreHorizontal size={16}/></button></div><GitPresence open={showActions}><div className="git-actions-menu" ref={actionsMenuRef}><button type="button" disabled={!!busyAction||!status?.remotes?.length} onClick={()=>void runAction('fetch')}>{t('fetch')} <small>{t('updateRemoteRefs')}</small></button><button type="button" disabled={!!busyAction||!status?.remotes?.length} onClick={()=>void runAction('pull')}>{t('pullChanges')} <small>{t('fastForwardOnly')}</small></button><button type="button" disabled={!!busyAction||!status?.remotes?.length||showUploadCommit} onClick={()=>void runAction('push')}>{t('pushCommits')} <small>{t('sendLocalCommits')}</small></button><hr/><button type="button" disabled={!!busyAction||!commitMessage.trim()||!changes.length} onClick={()=>void runAction('commitAll',{message:commitMessage})}>{t('commitAll')} <small>{t('prepareConfirmAll')}</small></button><button type="button" disabled={!!busyAction||!changes.length} onClick={()=>void runAction('stash')}>{t('stash')} <small>{t('stashDescription')}</small></button><button type="button" disabled={!!busyAction||!status?.stashes?.length} onClick={()=>void runAction('stashPop')}>{t('applyStash')} <small>{status?.stashes?.[0]?.message||t('noSavedChanges')}</small></button><hr/><button type="button" disabled={!!busyAction||isGroup||!project} onClick={()=>{setShowActions(false);setAddRemoteOpen(value=>!value);}}>{t('configureRemote')}</button></div></GitPresence></div>;
  const projectDivider=<div className="git-project-divider dm-project-section-label" title={status?.root||project||'Sin proyecto'}><span>{projectName}</span></div>;
  const githubPublishCard=<GitHubPublishForm open={publishOpen} name={repositoryName} setName={setRepositoryName} isPrivate={repositoryPrivate} setPrivate={setRepositoryPrivate} confirmed={publishConfirmed} setConfirmed={setPublishConfirmed} info={githubInfo} checking={githubChecking} busy={!!busyAction} initializeLocal={!status?.available} onConnect={force=>void connectGitHub(force)} onSwitch={()=>void connectGitHub(true)} onSubmit={()=>void publishToGitHub()} onCancel={()=>setPublishOpen(false)}/>;
  if(isGroup)return <div className="git-source-panel">{panelHeading}{projectDivider}<div className="git-empty-state"><GitBranch size={28}/><strong>{project?'Proyecto compartido':'Lo siento, no hay un proyecto común asignado'}</strong><span>{project?'Todos los agentes del grupo apuntan a esta carpeta.':'Asigna la misma carpeta a todos los agentes para mostrar el proyecto aquí.'}</span></div></div>;
  if(!project)return <div className="git-empty-state"><FileDiff size={28}/><strong>Elige un proyecto</strong><span>Asigna una carpeta al agente para revisar su repositorio.</span></div>;
  if(status&&!status.available)return <div className="git-source-panel">{panelHeading}{projectDivider}{error&&<div className="git-panel-message error"><AlertCircle size={14}/><span>{error}</span><button type="button" onClick={()=>setError('')} aria-label="Cerrar aviso"><X size={12}/></button></div>}{githubNotice&&<div className="git-panel-message git-github-success"><Check size={14}/><span>{githubNotice}</span></div>}<div className={`git-empty-state git-no-repository${publishOpen?' is-publishing':''}`}>{!publishOpen&&<><GitBranch size={28}/><strong>Este proyecto aún no tiene Git</strong><span>Inicializa un repositorio local y publícalo en tu cuenta de GitHub.</span><button type="button" className="git-publish-trigger" disabled={!!busyAction} onClick={openPublishForm}><Github size={14}/> Crear y publicar en GitHub</button></>}{githubPublishCard}</div></div>;

  const currentDiff=selection?.result?(diffTab==='staged'?selection.result.staged:selection.result.working):'';
  const closeDiff=()=>{setSelection(null);setDiffError('');};
  const renderChanges=(items:GitChange[],stagedList:boolean)=>items.map((change,index)=><ChangeRow key={`${change.path}-${stagedList?'staged':'working'}-${index}`} change={change} staged={stagedList} disabled={!!busyAction} onOpen={()=>void openDiff(change)} onToggleStage={()=>void runAction(stagedList?'unstage':'stage',{paths:[change.path]})}/>);

  return <div className="git-source-panel">
    {panelHeading}
    {projectDivider}
    <GitPresence open={addRemoteOpen} flow><form className="git-inline-form git-remote-form" onSubmit={event=>{event.preventDefault();void runAction('addRemote',{name:remoteName,url:remoteUrl});}}><input value={remoteName} onChange={event=>setRemoteName(event.target.value)} placeholder="origin" aria-label="Nombre del remoto"/><input value={remoteUrl} onChange={event=>setRemoteUrl(event.target.value)} placeholder="URL del repositorio" aria-label="URL del remoto"/><div><button type="button" onClick={()=>setAddRemoteOpen(false)}>Cancelar</button><button type="submit" disabled={!remoteUrl.trim()||!!busyAction}>Agregar</button></div></form></GitPresence>
    {githubNotice&&<div className="git-panel-message git-github-success"><Check size={14}/><span>{githubNotice}</span></div>}
    {status?.available&&!status.remotes?.length&&<div className="git-github-prompt"><span><Github size={14}/><span>Publica este repositorio en tu cuenta de GitHub.</span></span><button type="button" disabled={!!busyAction} onClick={openPublishForm}>Publicar</button></div>}
    {githubPublishCard}
    {error&&<div className="git-panel-message error"><AlertCircle size={14}/><span>{error}</span>{pushAuthHelp&&<button type="button" disabled={!!busyAction} onClick={()=>void connectGitHub(true)}>Conectar GitHub</button>}<button type="button" onClick={()=>{setError('');setPushAuthHelp(false);}} aria-label="Cerrar aviso"><X size={12}/></button></div>}
    {!status?<div className="git-status-loading files-tree-loading-state" role="status"><span className="files-tree-loading-mark" aria-hidden="true"><img className="files-tree-loading-art" src={piIsotype} alt="" draggable={false}/></span><span className="files-tree-loading-label">Cargando repositorio…</span></div>:<>
      <div className="git-branch-controls"><button type="button" className="git-branch-trigger" aria-label={`Rama actual: ${status.branch||'HEAD separado'}`} aria-expanded={branchMenuOpen} disabled={!!busyAction} onClick={()=>setBranchMenuOpen(value=>!value)}><GitBranch size={15}/><strong>{status.branch||'HEAD separado'}</strong><ChevronDown size={13}/></button><button type="button" className={`git-new-branch-button ${createBranchOpen?'open':''}`} title={createBranchOpen?'Cerrar creación de rama':'Crear rama'} aria-label={createBranchOpen?'Cerrar creación de rama':'Crear rama'} aria-expanded={createBranchOpen} disabled={!!busyAction} onClick={()=>{setBranchMenuOpen(false);setCreateBranchOpen(value=>!value);}}><Plus size={15}/></button><GitPresence open={branchMenuOpen}><div className="git-branch-menu"><small>RAMAS LOCALES</small>{status.branches?.length?status.branches.map(branch=><button type="button" key={branch} className={branch===status.branch?'current':''} onClick={()=>void runAction('checkout',{branch})}><GitBranch size={13}/><span>{branch}</span>{branch===status.branch&&<Check size={13}/>}</button>):<p>No hay ramas locales.</p>}{!!status.remoteBranches?.length&&<><small>RAMAS REMOTAS</small>{status.remoteBranches.map(branch=><button type="button" key={branch} onClick={()=>void runAction('checkoutRemote',{branch})}><GitBranch size={13}/><span>{branch}</span></button>)}</>}<button type="button" className="git-branch-menu-create" onClick={()=>{setBranchMenuOpen(false);setCreateBranchOpen(true);}}><Plus size={13}/> Crear rama nueva</button></div></GitPresence></div>
      <GitPresence open={createBranchOpen} flow><form className="git-inline-form" onSubmit={event=>{event.preventDefault();void runAction('createBranch',{branch:newBranchName});}}><input autoFocus value={newBranchName} onChange={event=>setNewBranchName(event.target.value)} placeholder="nombre-de-rama" aria-label="Nombre de la rama nueva"/><button type="submit" disabled={!newBranchName.trim()||!!busyAction}>Crear</button></form></GitPresence>
      <div className="git-sync-row">{(status.ahead||status.behind)?<span className="git-sync-counts">{status.behind?<>↓ {status.behind}</>:null}{status.ahead?<>↑ {status.ahead}</>:null}</span>:<span className="git-sync-clean"><Check size={12}/> Al día</span>}<div><button type="button" disabled={!!busyAction||!status.remotes?.length} onClick={()=>void runAction('pull')} title="Git pull" aria-label="Git pull"><span>↓</span></button></div></div>
      <section className="git-commit-card">{showUploadCommit?<><div className="git-commit-ready"><GitCommit size={16}/><span><strong>{t('commitCreated')}</strong><small>{status.ahead?`${status.ahead} ${t('pendingPush')}`:t('readyToPush')}</small></span></div><button type="button" className="git-push-commit-button" disabled={!status.remotes?.length||!!busyAction} onClick={()=>void runAction('push')}><Upload size={14}/>{busyAction==='push'?t('pushing'):t('pushCommit')}</button><small>{status.remotes?.length?t('commitSaved'):t('configureRemotePush')}</small></>:<><div className="git-commit-heading"><label htmlFor="git-commit-message">{t('commitMessage')}</label><button type="button" className="git-generate-message" onClick={()=>void generateCommitMessage()} disabled={!changes.length||!!busyAction||generatingCommitMessage} title={generatingCommitMessage?t('generatingMessage'):t('generateMessage')} aria-label={generatingCommitMessage?t('generatingMessage'):t('generateMessage')}><Sparkles size={14}/></button></div><textarea id="git-commit-message" rows={2} maxLength={500} value={commitMessage} onChange={event=>setCommitMessage(event.target.value)} onKeyDown={event=>{if((event.ctrlKey||event.metaKey)&&event.key==='Enter'){event.preventDefault();void runAction('commit',{message:commitMessage});}}} placeholder={t('describeChanges')}/><button type="button" disabled={!commitMessage.trim()||!staged.length||!!busyAction} onClick={()=>void runAction('commit',{message:commitMessage})}><Check size={14}/>{busyAction==='commit'?t('creatingCommit'):staged.length?`${t('confirmCommit')} · ${staged.length}`:t('stageFiles')}</button></>}</section>
      <section className="git-change-section"><header><button type="button" className="git-section-toggle" onClick={()=>setStagedOpen(value=>!value)} aria-expanded={stagedOpen}><ChevronDown size={14} className={!stagedOpen?'closed':''}/><strong>Preparados</strong><span className="git-count">{staged.length}</span></button>{!!staged.length&&<button type="button" className="git-section-action" disabled={!!busyAction} onClick={()=>void runAction('unstageAll')} title="Quitar todo del stage">Quitar</button>}</header><GitCollapse open={stagedOpen}>{staged.length?renderChanges(staged,true):<div className="git-section-empty">No hay archivos preparados</div>}</GitCollapse></section>
      <section className="git-change-section"><header><button type="button" className="git-section-toggle" onClick={()=>setChangesOpen(value=>!value)} aria-expanded={changesOpen}><ChevronDown size={14} className={!changesOpen?'closed':''}/><strong>{t('changes')}</strong><span className="git-count">{unstaged.length}</span></button>{!!unstaged.length&&<button type="button" className="git-section-action" disabled={!!busyAction} onClick={()=>void runAction('stageAll')} title={t('stageAll')}><Plus size={13}/><span>{t('stageAll')}</span></button>}</header><GitCollapse open={changesOpen}>{unstaged.length?renderChanges(unstaged,false):<div className="git-section-empty"><Check size={13}/> {staged.length?'Todos los cambios están preparados':status.ahead||commitAwaitingPush?'No hay archivos sin preparar; tienes commits pendientes de subir':t('workingTreeClean')}</div>}</GitCollapse></section>
      <section className="git-graph-section"><header><button type="button" className="git-section-toggle" onClick={()=>setGraphOpen(value=>!value)} aria-expanded={graphOpen}><ChevronDown size={14} className={!graphOpen?'closed':''}/><strong>{t('commitHistory')}</strong><span className="git-count">{history.length}</span><span className="git-graph-branch"><GitBranch size={12}/>{status.branch}</span></button></header><GitCollapse open={graphOpen}>{historyLoading&&!history.length?<div className="git-section-empty">Cargando historial…</div>:history.length?<div className="git-history-list">{(historyExpanded?history:history.slice(0,HISTORY_PREVIEW_SIZE)).map((commit,index)=>{const refs=commit.decorations.split(',').map(ref=>ref.trim()).filter(Boolean);return <article className="git-history-entry" key={commit.hash}><div className={`git-history-rail${index===0?' head':''}`}><i/></div><div className="git-history-content"><div className="git-history-title"><strong title={commit.subject}>{commit.subject||'(sin mensaje)'}</strong><code title={commit.hash}>{commit.shortHash}</code></div>{refs.length>0&&<div className="git-history-refs">{refs.slice(0,3).map(ref=><span key={ref} className={ref.includes('HEAD')?'current':''}>{ref}</span>)}</div>}<small><span>{commit.author}</span><i>·</i><time dateTime={commit.date}>{formatCommitDate(commit.date)}</time></small></div></article>;})}{(history.length>HISTORY_PREVIEW_SIZE||historyHasMore)&&<button type="button" className="git-history-more" onClick={()=>setHistoryExpanded(value=>!value)} aria-expanded={historyExpanded}>{historyExpanded?'Mostrar menos':'Mostrar historial completo'} {!historyExpanded&&<span>+{history.length-HISTORY_PREVIEW_SIZE}{historyHasMore?'+':''}</span>}</button>}{historyExpanded&&historyHasMore&&<button type="button" className="git-history-more" disabled={historyMoreLoading} onClick={()=>void loadMoreHistory()}>{historyMoreLoading?'Cargando…':t('showPreviousCommits')}</button>}</div>:<div className="git-section-empty"><CircleDot size={13}/> {t('noCommits')}</div>}</GitCollapse></section>
    </>}
    {busyAction&&<div className="git-operation-status"><span className="git-loading-dot"/>{busyAction==='stage'?'Preparando archivo…':busyAction==='stageAll'?'Preparando cambios…':busyAction==='unstage'||busyAction==='unstageAll'?'Actualizando stage…':busyAction==='commit'||busyAction==='commitAll'?'Creando commit…':busyAction==='checkout'||busyAction==='checkoutRemote'||busyAction==='createBranch'?'Cambiando de rama…':busyAction==='fetch'?'Actualizando referencias…':busyAction==='pull'?'Trayendo cambios…':busyAction==='push'?'Enviando commits…':busyAction==='stash'?'Guardando cambios…':busyAction==='stashPop'?'Aplicando stash…':busyAction==='addRemote'?'Configurando remoto…':`${busyAction} en curso…`}</div>}
    {selection&&createPortal(<div className="git-diff-backdrop" style={{left:leftOffset}} onMouseDown={event=>{if(event.target===event.currentTarget)closeDiff();}}><section className="git-diff-view" role="dialog" aria-modal="true" aria-label={`Diferencias de ${selection.path}`}><header><span><FileDiff size={15}/>{selection.path}</span><button type="button" onClick={closeDiff} title="Cerrar diff" aria-label="Cerrar diff"><X size={16}/></button></header>
      {selection.result&&(selection.result.staged||selection.result.working)&&<nav className="git-diff-tabs">{selection.result.working&&<button className={diffTab==='working'?'active':''} onClick={()=>setDiffTab('working')}>Sin preparar</button>}{selection.result.staged&&<button className={diffTab==='staged'?'active':''} onClick={()=>setDiffTab('staged')}>Preparado</button>}</nav>}
      <div className="git-diff-content">{diffError?<p className="git-panel-message error">{diffError}</p>:!selection.result?<p className="git-panel-message">Cargando diferencias…</p>:currentDiff?<pre>{currentDiff.split(/\r?\n/).map((line,index)=><span key={index} className={line.startsWith('+')&&!line.startsWith('+++')?'added':line.startsWith('-')&&!line.startsWith('---')?'deleted':line.startsWith('@@')?'hunk':''}><i>{index+1}</i>{line}</span>)}</pre>:selection.result.untracked?<div className="git-diff-empty"><FileDiff size={25}/><strong>Archivo nuevo sin preparar</strong><span>Prepáralo para incluirlo y revisar su diff.</span></div>:<div className="git-diff-empty"><Check size={25}/><strong>No hay diferencias en esta versión</strong><span>Puede que el archivo haya cambiado. Actualiza el estado de Git.</span></div>}</div>
    </section></div>,document.body)}
  </div>;
}
