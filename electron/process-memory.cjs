function parseWindowsProcessRows(raw){
  if(!String(raw||'').trim())return [];
  const parsed=JSON.parse(String(raw));
  const rows=Array.isArray(parsed)?parsed:[parsed];
  return rows.map(row=>({
    pid:Number(row.ProcessId??row.pid),
    parentPid:Number(row.ParentProcessId??row.parentPid),
    name:String(row.Name??row.name??'Proceso desconocido'),
    commandLine:String(row.CommandLine??row.commandLine??''),
    workingSetBytes:Number(row.WorkingSetSize??row.workingSetBytes),
  })).filter(row=>Number.isInteger(row.pid)&&row.pid>0&&Number.isInteger(row.parentPid)&&Number.isFinite(row.workingSetBytes)&&row.workingSetBytes>=0);
}

function findProjectProcessRoots(rows,projectPaths,knownRoots=[]){
  const normalize=value=>String(value||'').trim().replace(/[\\/]+/g,'\\').replace(/\\+$/,'').toLowerCase();
  const tokens=[...new Set(projectPaths.map(normalize).filter(value=>value.length>=8))],known=new Set(knownRoots.map(root=>Number(root.pid))),byPid=new Map(rows.map(row=>[row.pid,row])),related=[];
  const add=row=>{if(row&&!known.has(row.pid)){known.add(row.pid);related.push({pid:row.pid,kind:'project'});}};
  for(const root of knownRoots.filter(item=>item.kind==='electron')){let current=byPid.get(Number(root.pid));for(let depth=0;current&&depth<4;depth++){current=byPid.get(current.parentPid);if(current&&/^(node|electron)\.exe$/i.test(current.name))add(current);}}
  for(const row of rows)if(tokens.some(token=>normalize(row.commandLine).includes(token)))add(row);
  return related;
}

function processCategory(kind){
  if(kind==='electron')return 'electron';
  if(kind==='pi'||kind==='pi-utility'||kind==='pi-login')return 'pi';
  if(kind==='project')return 'projects';
  if(kind==='moonshine'||kind==='dictation')return 'voice';
  if(kind==='tts'||kind==='tts-oneshot')return 'tts';
  return 'auxiliary';
}

function measureProcessTree(rows,roots,excludedPids=[]){
  const byPid=new Map(rows.map(row=>[row.pid,row])),childrenByParent=new Map();
  for(const row of rows){const siblings=childrenByParent.get(row.parentPid)||[];siblings.push(row);childrenByParent.set(row.parentPid,siblings);}
  const excluded=new Set(excludedPids.map(Number)),owned=new Map(),queue=[];
  for(const root of roots){const pid=Number(root.pid);if(!Number.isInteger(pid)||pid<=0||excluded.has(pid))continue;if(!owned.has(pid)||root.kind==='electron')owned.set(pid,root.kind);queue.push(pid);}
  while(queue.length){const parentPid=queue.shift(),kind=owned.get(parentPid);for(const child of childrenByParent.get(parentPid)||[]){if(excluded.has(child.pid))continue;if(!owned.has(child.pid)){owned.set(child.pid,kind);queue.push(child.pid);}}}
  const missingPids=roots.map(root=>Number(root.pid)).filter(pid=>Number.isInteger(pid)&&pid>0&&!byPid.has(pid));
  const processes=[];
  for(const [pid,kind] of owned){const row=byPid.get(pid);if(!row)continue;processes.push({pid,parentPid:row.parentPid,name:row.name,kind,category:processCategory(kind),memoryMB:Math.round(row.workingSetBytes/1024/1024*10)/10});}
  processes.sort((a,b)=>b.memoryMB-a.memoryMB);
  const sums={electron:0,pi:0,projects:0,voice:0,tts:0,auxiliary:0};
  for(const item of processes)sums[item.category]+=item.memoryMB;
  const totalMB=Math.round(processes.reduce((sum,item)=>sum+item.memoryMB,0)*10)/10;
  return {totalMB,electronMemoryMB:Math.round(sums.electron*10)/10,childMemoryMB:Math.round((totalMB-sums.electron)*10)/10,byCategoryMB:Object.fromEntries(Object.entries(sums).map(([kind,value])=>[kind,Math.round(value*10)/10])),processes,missingPids:[...new Set(missingPids)]};
}

module.exports={parseWindowsProcessRows,findProjectProcessRoots,measureProcessTree};
