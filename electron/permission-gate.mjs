import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';

const riskyCommands = [
  /\b(?:rm|rmdir|del|erase|format|diskpart)\b/i,
  /\b(?:remove-item|clear-item|stop-computer|restart-computer|shutdown)\b/i,
  /\b(?:sudo|runas)\b/i,
  /\breg(?:\.exe)?\s+(?:delete|add)\b/i,
  /\bgit\s+(?:reset\s+--hard|clean\s+-[^\n]*f)/i,
  /\b(?:curl|wget|invoke-webrequest)\b[^\n]*(?:\||;|&&)\s*(?:iex|bash|sh|python|node)\b/i,
  /\b(?:start-process\b[^\n]*-verb\s+runas|set-executionpolicy)\b/i,
];

function outsideProject(target, cwd) {
  if (typeof target !== 'string' || !target.trim()) return false;
  const project = path.resolve(cwd || process.cwd());
  const absolute = path.resolve(project, target);
  const relative = path.relative(project, absolute);
  return relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative);
}

function alwaysAllowSensitiveActions() {
  const settingsPath=process.env.TALKTOPI_APP_SETTINGS_FILE;
  if(!settingsPath)return false;
  try{return JSON.parse(fs.readFileSync(settingsPath,'utf8')).allowSensitiveActionsAlways===true;}catch{return false;}
}

export default function registerPermissionGate(pi) {
  pi.on('tool_call', async (event, ctx) => {
    let title = '';
    let details = '';
    if (event.toolName === 'bash') {
      const command = String(event.input?.command || '');
      if (riskyCommands.some(pattern => pattern.test(command))) {
        title = '¿Permitir esta acción de terminal?';
        details = command;
      }
    } else if (['write', 'edit'].includes(event.toolName)) {
      const target = String(event.input?.path || event.input?.filePath || '');
      if (outsideProject(target, ctx.cwd)) {
        title = '¿Permitir modificar un archivo fuera del proyecto?';
        details = path.resolve(ctx.cwd || process.cwd(), target);
      }
    }
    if (!title) return undefined;
    if (alwaysAllowSensitiveActions()) return undefined;
    const approvalDir=process.env.TALKTOPI_APPROVAL_DIR;
    if(approvalDir){
      const id=crypto.randomUUID(),base=path.join(approvalDir,id),request={id,title,message:`${event.toolName}\n\n${details}`,agentName:process.env.TALKTOPI_AGENT_NAME||'Pi',chatId:process.env.TALKTOPI_CHAT_ID||'',streamId:process.env.TALKTOPI_STREAM_ID||''};
      fs.mkdirSync(approvalDir,{recursive:true});fs.writeFileSync(`${base}.request`,JSON.stringify(request));
      for(let attempt=0;attempt<1800;attempt++){
        if(alwaysAllowSensitiveActions()){fs.rmSync(`${base}.request`,{force:true});fs.rmSync(`${base}.response`,{force:true});return undefined;}
        try{const response=JSON.parse(fs.readFileSync(`${base}.response`,'utf8'));fs.rmSync(`${base}.response`,{force:true});fs.rmSync(`${base}.request`,{force:true});return response.confirmed?undefined:{block:true,reason:'Acción rechazada por el usuario.'};}catch{}
        await new Promise(resolve=>setTimeout(resolve,100));
      }
      fs.rmSync(`${base}.request`,{force:true});
      return {block:true,reason:'La solicitud de autorización expiró.'};
    }
    if (!ctx.hasUI) return { block: true, reason: 'Acción sensible bloqueada porque no hay interfaz para pedir autorización.' };
    const confirmed = await ctx.ui.confirm(title, `${event.toolName}\n\n${details}`);
    return confirmed ? undefined : { block: true, reason: 'Acción rechazada por el usuario.' };
  });
}
