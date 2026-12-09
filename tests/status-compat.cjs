const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ts=require('typescript');

const source=fs.readFileSync(path.join(__dirname,'../src/status-compat.ts'),'utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const api={};vm.runInNewContext(compiled,{exports:api});
const {normalizeStatus,normalizeMessages}=api;

test('la vista de llamada acepta estados de procesos anteriores sin listas nuevas',()=>{
  const defaults={chats:[],groups:[],promptQueue:[],activePrompts:[],participantIds:[],deafenedIds:[],inputDevices:[],activity:'Listo'};
  const legacy={chats:[{id:'uno',name:'Luna'}],groups:[{id:'grupo',memberIds:['uno'],busy:true}],participantIds:['uno'],activity:'En llamada'};
  const value=normalizeStatus(legacy,defaults);
  assert.equal(value.groups[0].busyMemberIds.length,0);
  assert.equal(value.promptQueue.length,0);
  assert.equal(value.activePrompts.length,0);
  assert.equal(value.deafenedIds.length,0);
  assert.equal(value.participantIds[0],'uno');
  assert.equal(value.activity,'En llamada');
  assert.equal(normalizeStatus(null,defaults).chats.length,0);
});

test('mensajes antiguos incompletos no rompen la vista de llamada',()=>{
  const messages=normalizeMessages('grupo',[null,{id:'x',who:'pi',name:undefined,text:undefined,time:undefined,images:{bad:true}}]);
  assert.equal(messages.length,1);
  assert.equal(messages[0].name,'Pi');
  assert.equal(messages[0].text,'');
  assert.ok(Number.isFinite(messages[0].time));
  assert.equal(messages[0].images,undefined);
});

test('los eventos de llamada se conservan al normalizar el historial del chat',()=>{
  const call={initiator:'Riley',startedAt:1000,endedAt:3601000,durationMs:3600000};
  const [message]=normalizeMessages('chat',[{id:'call-1',chatId:'chat',who:'call',name:'Riley',text:'Llamada finalizada',time:1000,call}]);
  assert.equal(message.who,'call');
  assert.equal(message.name,'Riley');
  assert.deepEqual(JSON.parse(JSON.stringify(message.call)),call);
});
