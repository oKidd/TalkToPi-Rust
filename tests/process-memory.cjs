const {test}=require('node:test');
const assert=require('node:assert/strict');
const {parseWindowsProcessRows,findProjectProcessRoots,measureProcessTree}=require('../electron/process-memory.cjs');

test('normaliza instantáneas Windows tanto de un proceso como de una lista',()=>{
  assert.deepEqual(parseWindowsProcessRows('{"ProcessId":12,"ParentProcessId":1,"Name":"node.exe","WorkingSetSize":1048576}'),[
    {pid:12,parentPid:1,name:'node.exe',commandLine:'',workingSetBytes:1048576},
  ]);
  assert.deepEqual(parseWindowsProcessRows('[{"ProcessId":0},{"ProcessId":13,"ParentProcessId":2,"Name":"python.exe","WorkingSetSize":2097152,"CommandLine":"python worker.py"}]'),[
    {pid:13,parentPid:2,name:'python.exe',commandLine:'python worker.py',workingSetBytes:2097152},
  ]);
});

test('detecta procesos externos cuyo comando apunta a una carpeta de proyecto',()=>{
  const rows=[
    {pid:99,parentPid:1,name:'node.exe',commandLine:'node electron-cli.js'},
    {pid:100,parentPid:99,name:'electron.exe',commandLine:'electron .'},
    {pid:200,parentPid:2,name:'node.exe',commandLine:'node "C:/work/demo/node_modules/vite/bin/vite.js" --host'},
    {pid:201,parentPid:2,name:'node.exe',commandLine:'node C:/work/unrelated/server.js'},
  ];
  assert.deepEqual(findProjectProcessRoots(rows,['C:\\work\\demo'],[{pid:100,kind:'electron'}]),[{pid:99,kind:'project'},{pid:200,kind:'project'}]);
});

test('suma solo Electron y los árboles de hijos registrados, por PID y categoría',()=>{
  const mib=1024*1024,rows=[
    {pid:100,parentPid:1,name:'TalkToPi.exe',workingSetBytes:100*mib},
    {pid:101,parentPid:100,name:'electron.exe',workingSetBytes:50*mib},
    {pid:200,parentPid:100,name:'python.exe',workingSetBytes:300*mib},
    {pid:201,parentPid:200,name:'python.exe',workingSetBytes:20*mib},
    {pid:300,parentPid:100,name:'cmd.exe',workingSetBytes:10*mib},
    {pid:301,parentPid:300,name:'node.exe',workingSetBytes:400*mib},
    {pid:900,parentPid:1,name:'node.exe',workingSetBytes:900*mib},
    {pid:910,parentPid:100,name:'powershell.exe',workingSetBytes:80*mib},
    {pid:911,parentPid:910,name:'conhost.exe',workingSetBytes:5*mib},
  ];
  const measured=measureProcessTree(rows,[{pid:100,kind:'electron'},{pid:101,kind:'electron'},{pid:200,kind:'moonshine'},{pid:300,kind:'project'}],[910]);
  assert.equal(measured.totalMB,880);
  assert.equal(measured.electronMemoryMB,150);
  assert.equal(measured.childMemoryMB,730);
  assert.deepEqual(measured.byCategoryMB,{electron:150,pi:0,projects:410,voice:320,tts:0,auxiliary:0});
  assert.deepEqual(measured.missingPids,[]);
  assert.ok(!measured.processes.some(process=>process.pid===900||process.pid===910||process.pid===911));
  assert.equal(measured.processes.find(process=>process.pid===301).category,'projects');
});
