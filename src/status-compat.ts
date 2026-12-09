// IPC and stored chats can outlive a hot-reloaded renderer. Keep older payloads
// usable instead of letting an omitted list crash the entire conversation view.
const list = (value:unknown):any[] => Array.isArray(value) ? value : [];

export function normalizeStatus<T extends Record<string,any>>(received:T|null|undefined, defaults:T):T {
  const value=received&&typeof received==='object'?received:defaults;
  return {
    ...defaults,...value,
    chats:list(value.chats).filter(chat=>chat&&typeof chat.id==='string').map(chat=>({
      ...chat,name:typeof chat.name==='string'?chat.name:'Agente Pi',
      project:typeof chat.project==='string'?chat.project:'',
      model:typeof chat.model==='string'?chat.model:'',
      activity:typeof chat.activity==='string'?chat.activity:'',
    })),
    groups:list(value.groups).filter(group=>group&&typeof group.id==='string').map(group=>({
      ...group,name:typeof group.name==='string'?group.name:'Grupo',
      memberIds:list(group.memberIds).filter(id=>typeof id==='string'),
      busyMemberIds:list(group.busyMemberIds).filter(id=>typeof id==='string'),
      sessionIds:group.sessionIds&&typeof group.sessionIds==='object'?group.sessionIds:{},
    })),
    promptQueue:list(value.promptQueue).filter(item=>item&&typeof item==='object'),
    activePrompts:list(value.activePrompts).filter(item=>item&&typeof item==='object'),
    participantIds:list(value.participantIds).filter(id=>typeof id==='string'),
    deafenedIds:list(value.deafenedIds).filter(id=>typeof id==='string'),
    inputDevices:list(value.inputDevices).filter(device=>device&&typeof device==='object'),
    activity:typeof value.activity==='string'?value.activity:defaults.activity,
  } as T;
}

export function normalizeMessages<T extends {id:string;chatId:string;who:'you'|'pi'|'call';name:string;text:string;time:number;images?:unknown[]}>(conversationId:string,received:unknown):T[] {
  return list(received).flatMap((item,index)=>{
    if(!item||typeof item!=='object')return [];
    const message=item as Record<string,unknown>;
    const who=message.who==='pi'?'pi':message.who==='call'?'call':'you';
    return [{...message,
      id:typeof message.id==='string'?message.id:`${conversationId}-recovered-${index}`,
      chatId:conversationId,who,
      name:typeof message.name==='string'?message.name:(who==='pi'?'Pi':who==='call'?'Llamada':'Tú'),
      text:typeof message.text==='string'?message.text:'',
      time:typeof message.time==='number'&&Number.isFinite(message.time)?message.time:Date.now(),
      images:Array.isArray(message.images)?message.images.filter(image=>image&&typeof image==='object'&&typeof image.data==='string'&&typeof image.mimeType==='string'):undefined,
    } as T];
  });
}
