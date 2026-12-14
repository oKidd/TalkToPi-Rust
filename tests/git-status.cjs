const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { readGitStatus, readGitHistory, readGitPendingCount, runGitAction, readGitDiff, readGitChangeSummary, validateGitHubRepositoryName } = require('../electron/git-status.cjs');

function git(repo, ...args) { execFileSync('git', ['-C', repo, ...args], { stdio: 'ignore' }); }

test('Git portátil busca el helper HTTPS en el directorio de ejecución correcto',()=>{
  const root=path.join(__dirname,'../runtime-assets/win/git');
  const ucrt=path.join(root,'ucrt64/libexec/git-core/git-remote-https.exe');
  if(!fs.existsSync(ucrt))return; // Runtime descargado solo en instalaciones Windows.
  assert.match(fs.readFileSync(path.join(__dirname,'../electron/git-status.cjs'),'utf8'),/ucrt64.*git-remote-https\.exe/);
  assert.match(fs.readFileSync(path.join(__dirname,'../src-tauri/src/lib.rs'),'utf8'),/ucrt64\/libexec\/git-core\/git-remote-https\.exe/);
  const execPath=path.join(root,'ucrt64/libexec/git-core');
  assert.equal(execFileSync(path.join(root,'cmd/git.exe'),['--exec-path'],{encoding:'utf8',env:{...process.env,GIT_EXEC_PATH:execPath}}).trim().replaceAll('\\','/').toLowerCase(),execPath.replaceAll('\\','/').toLowerCase());
});

test('el panel no llama limpio a un repositorio con cambios preparados y enumera archivos nuevos',()=>{
  const panel=fs.readFileSync(path.join(__dirname,'../src/GitSourcePanel.tsx'),'utf8');
  const native=fs.readFileSync(path.join(__dirname,'../src-tauri/src/lib.rs'),'utf8');
  assert.match(panel,/staged\.length\?'Todos los cambios están preparados'/);
  assert.match(native,/"--untracked-files=all"/);
});

test('el envío Git no queda esperando una ventana de credenciales indefinidamente',()=>{
  const native=fs.readFileSync(path.join(__dirname,'../src-tauri/src/lib.rs'),'utf8');
  const electron=fs.readFileSync(path.join(__dirname,'../electron/git-status.cjs'),'utf8');
  assert.match(native,/fn git_transport_output[\s\S]*?GIT_TERMINAL_PROMPT[\s\S]*?GCM_INTERACTIVE[\s\S]*?from_secs\(45\)/);
  assert.match(electron,/transport\?\{\.\.\.runtime\.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'never'/);
});

test('valida nombres de repositorio GitHub sin permitir opciones ni rutas',()=>{
  assert.equal(validateGitHubRepositoryName(' my-project_2.0 '),'my-project_2.0');
  for(const name of ['','..','.','../project','repo name','--upload-pack=bad','a'.repeat(101)])assert.throws(()=>validateGitHubRepositoryName(name),/Nombre de repositorio no válido/);
});

test('el botón superior de actualizar descarga referencias remotas y renueva las ramas visibles',()=>{
  const panel=fs.readFileSync(path.join(__dirname,'../src/GitSourcePanel.tsx'),'utf8');
  assert.match(panel,/fetchRemotes=false/);
  assert.match(panel,/if\(fetchRemotes\)await window\.talk\.invoke\('gitAction',\{id:chatId,action:'fetch'\}\)/);
  assert.match(panel,/onClick=\{\(\)=>void refresh\(undefined,true\)\}/);
  assert.match(panel,/status\.remoteBranches\.map\(branch/);
  assert.doesNotMatch(panel,/Actualizar ramas remotas/);
});

test('El panel muestra tres commits al inicio y permite desplegar y paginar el resto', () => {
  const panel=fs.readFileSync(path.join(__dirname,'../src/GitSourcePanel.tsx'),'utf8');
  assert.match(panel,/HISTORY_PREVIEW_SIZE=3/);
  assert.match(panel,/historyExpanded\?history:history.slice\(0,HISTORY_PREVIEW_SIZE\)/);
  assert.match(panel,/offset:history.length/);
  assert.match(panel,/setHistoryExpanded\(value=>!value\)/);
});

test('El historial se pagina sin perder commits anteriores al límite inicial', async () => {
  const repo=fs.mkdtempSync(path.join(os.tmpdir(),'talktopi-git-history-'));
  try{
    git(repo,'init');git(repo,'config','user.name','TalkToPi Test');git(repo,'config','user.email','test@talktopi.local');
    for(let i=0;i<43;i++)git(repo,'commit','--allow-empty','-m',`commit ${i}`);
    const first=await readGitHistory(repo,0),second=await readGitHistory(repo,40);
    assert.equal(first.length,40);assert.equal(second.length,3);
    assert.equal(first[0].subject,'commit 42');assert.equal(second[2].subject,'commit 0');
    assert.deepEqual(await readGitHistory(repo,43),[]);
  }finally{fs.rmSync(repo,{recursive:true,force:true});}
});

test('Git Source Control devuelve rama, commits y archivos cambiados', async () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'talktopi-git-'));
  try {
    git(repo, 'init');
    git(repo, 'config', 'user.name', 'TalkToPi Test');
    git(repo, 'config', 'user.email', 'test@talktopi.local');
    fs.writeFileSync(path.join(repo, 'readme.md'), 'initial\n');
    git(repo, 'add', 'readme.md');
    git(repo, 'commit', '-m', 'initial commit');
    fs.writeFileSync(path.join(repo, 'readme.md'), 'updated\n');
    fs.writeFileSync(path.join(repo, 'new.txt'), 'new\n');

    const status = await readGitStatus(repo);
    assert.equal(status.available, true);
    assert.ok(status.branch);
    assert.equal(status.head.subject, 'initial commit');
    assert.equal(status.history[0].subject, 'initial commit');
    assert.equal(status.history.length, 1);
    assert.deepEqual(status.changes.map(change => change.path).sort(), ['new.txt', 'readme.md']);
    assert.deepEqual(await readGitPendingCount(repo),{available:true,count:2,changes:2,ahead:0});
    assert.equal(status.changes.find(change => change.path === 'new.txt').kind, 'untracked');
    assert.equal(status.changes.find(change => change.path === 'readme.md').kind, 'modified');
    assert.match((await readGitDiff(repo,'readme.md')).working,/\+updated/);
    const summary=await readGitChangeSummary(repo);
    assert.match(summary.diff,/\+updated/);
    assert.match(summary.diff,/### new\.txt\nnew/);
    assert.ok(summary.files.length===2);
    await assert.rejects(runGitAction(repo,'stage',{paths:['../outside.txt']}),/selección de archivos cambió/i);
    let updated=await runGitAction(repo,'stage',{paths:['readme.md']});
    assert.equal(updated.changes.find(change=>change.path==='readme.md').staged,true);
    assert.match((await readGitDiff(repo,'readme.md')).staged,/\+updated/);
    updated=await runGitAction(repo,'unstage',{paths:['readme.md']});
    assert.equal(updated.changes.find(change=>change.path==='readme.md').staged,false);
    updated=await runGitAction(repo,'stageAll');
    assert.equal(updated.changes.every(change=>change.staged),true);
    updated=await runGitAction(repo,'unstageAll');
    assert.equal(updated.changes.every(change=>!change.staged),true);
    await runGitAction(repo,'stageAll');
    updated=await runGitAction(repo,'commit',{message:'Reviewable commit'});
    assert.equal(updated.head.subject,'Reviewable commit');
    assert.equal(updated.changes.length,0);
    assert.equal((await readGitPendingCount(repo)).count,0);
    const baseBranch=updated.branch;
    updated=await runGitAction(repo,'createBranch',{branch:'talktopi-feature'});
    assert.equal(updated.branch,'talktopi-feature');
    assert.ok(updated.branches.includes('talktopi-feature'));
    updated=await runGitAction(repo,'checkout',{branch:baseBranch});
    assert.equal(updated.branch,baseBranch);
    fs.writeFileSync(path.join(repo,'stash.txt'),'stash me\n');
    updated=await runGitAction(repo,'stash');
    assert.equal(updated.changes.length,0);
    assert.equal(updated.stashes.length,1);
    updated=await runGitAction(repo,'stashPop');
    assert.equal(updated.changes[0].path,'stash.txt');
    fs.rmSync(path.join(repo,'stash.txt'));
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test('Preparar todo omite el nombre reservado NUL sin dejar de preparar el resto',async()=>{
  const repo=fs.mkdtempSync(path.join(os.tmpdir(),'talktopi-git-reserved-'));
  try{
    git(repo,'init');fs.writeFileSync(path.join(repo,'ready.txt'),'ready');fs.writeFileSync(path.join(repo,'NUL'),'accidental artifact');
    const status=await runGitAction(repo,'stageAll');
    assert.equal(status.changes.find(change=>change.path==='ready.txt').staged,true);
    assert.equal(status.changes.find(change=>change.path==='NUL').staged,false);
  }finally{fs.rmSync(repo,{recursive:true,force:true});}
});

test('Git Source Control muestra repositorios vacíos y detecta carpetas sin Git', async () => {
  const emptyRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'talktopi-git-empty-'));
  const plainFolder = fs.mkdtempSync(path.join(os.tmpdir(), 'talktopi-no-git-'));
  try {
    git(emptyRepo, 'init');
    fs.writeFileSync(path.join(emptyRepo,'first.txt'),'first\n');
    let emptyStatus = await runGitAction(emptyRepo,'stageAll');
    assert.equal(emptyStatus.changes[0].staged,true);
    emptyStatus=await runGitAction(emptyRepo,'unstageAll');
    assert.equal(emptyStatus.changes[0].staged,false);
    fs.rmSync(path.join(emptyRepo,'first.txt'));
    emptyStatus = await readGitStatus(emptyRepo);
    assert.equal(emptyStatus.available, true);
    assert.equal(emptyStatus.head, null);
    assert.deepEqual(emptyStatus.history, []);
    assert.deepEqual(emptyStatus.changes, []);
    const noRepoStatus = await readGitStatus(plainFolder);
    assert.equal(noRepoStatus.available, false);
  } finally {
    fs.rmSync(emptyRepo, { recursive: true, force: true });
    fs.rmSync(plainFolder, { recursive: true, force: true });
  }
});
