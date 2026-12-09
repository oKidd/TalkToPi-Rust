const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { readGitStatus, readGitPendingCount, runGitAction, readGitDiff, readGitChangeSummary, validateGitHubRepositoryName } = require('../electron/git-status.cjs');

function git(repo, ...args) { execFileSync('git', ['-C', repo, ...args], { stdio: 'ignore' }); }

test('valida nombres de repositorio GitHub sin permitir opciones ni rutas',()=>{
  assert.equal(validateGitHubRepositoryName(' my-project_2.0 '),'my-project_2.0');
  for(const name of ['','..','.','../project','repo name','--upload-pack=bad','a'.repeat(101)])assert.throws(()=>validateGitHubRepositoryName(name),/Nombre de repositorio no válido/);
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
