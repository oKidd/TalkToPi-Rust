import { useEffect } from 'react';

type Axis = 'vertical' | 'horizontal';
type ScrollRecord = {
  element: HTMLElement;
  axis: Axis;
  track: HTMLDivElement;
  thumb: HTMLDivElement;
  observer: ResizeObserver;
  hideTimer: number | null;
  dragging: { pointer: number; start: number; scroll: number } | null;
  onScroll:()=>void;
  onEnter:()=>void;
  onLeave:(event:PointerEvent)=>void;
};

export default function CustomScrollbars(){
  useEffect(()=>{
    const records=new Map<HTMLElement,Map<Axis,ScrollRecord>>();
    let scanFrame=0,positionFrame=0,nextId=0;
    const pendingScrollTargets=new Set<HTMLElement>();

    function range(record:ScrollRecord){return record.axis==='vertical'?record.element.scrollHeight-record.element.clientHeight:record.element.scrollWidth-record.element.clientWidth;}
    function position(record:ScrollRecord){return record.axis==='vertical'?record.element.scrollTop:record.element.scrollLeft;}
    function setPosition(record:ScrollRecord,value:number){if(record.axis==='vertical')record.element.scrollTop=value;else record.element.scrollLeft=value;}
    function setVisible(record:ScrollRecord,visible:boolean){record.track.classList.toggle('visible',visible);}
    function showWhileScrolling(record:ScrollRecord){
      setVisible(record,true);
      if(record.hideTimer!==null)window.clearTimeout(record.hideTimer);
      record.hideTimer=window.setTimeout(()=>{record.hideTimer=null;setVisible(record,record.element.matches(':hover')||record.track.matches(':hover')||record.thumb===document.activeElement||!!record.dragging);},850);
    }
    function sync(record:ScrollRecord){
      const element=record.element,rect=element.getBoundingClientRect(),scrollRange=Math.max(0,range(record));
      const trackLength=record.axis==='vertical'?rect.height:rect.width;
      const clientLength=record.axis==='vertical'?element.clientHeight:element.clientWidth;
      const scrollLength=record.axis==='vertical'?element.scrollHeight:element.scrollWidth;
      const thumbLength=Math.min(trackLength,Math.max(22,trackLength*clientLength/Math.max(1,scrollLength)));
      const travel=Math.max(0,trackLength-thumbLength),offset=scrollRange?travel*position(record)/scrollRange:0;
      if(record.axis==='vertical'){
        record.track.style.left=`${rect.right-5}px`;record.track.style.top=`${rect.top}px`;record.track.style.width='5px';record.track.style.height=`${rect.height}px`;
        record.thumb.style.left='1px';record.thumb.style.top=`${offset}px`;record.thumb.style.width='3px';record.thumb.style.height=`${thumbLength}px`;
      }else{
        record.track.style.left=`${rect.left}px`;record.track.style.top=`${rect.bottom-5}px`;record.track.style.width=`${rect.width}px`;record.track.style.height='5px';
        record.thumb.style.left=`${offset}px`;record.thumb.style.top='1px';record.thumb.style.width=`${thumbLength}px`;record.thumb.style.height='3px';
      }
      record.thumb.setAttribute('aria-valuemax',String(Math.round(scrollRange)));
      record.thumb.setAttribute('aria-valuenow',String(Math.round(position(record))));
      record.track.hidden=trackLength<=0||scrollRange<=0;
      if(!record.track.hidden)setVisible(record,record.element.matches(':hover')||record.track.matches(':hover')||record.thumb===document.activeElement||!!record.dragging);
    }
    function dispose(record:ScrollRecord){
      record.observer.disconnect();record.element.removeEventListener('scroll',record.onScroll);record.element.removeEventListener('pointerenter',record.onEnter);record.element.removeEventListener('pointerleave',record.onLeave);
      record.track.remove();if(record.hideTimer!==null)window.clearTimeout(record.hideTimer);
    }
    function createRecord(element:HTMLElement,axis:Axis):ScrollRecord{
      const track=document.createElement('div'),thumb=document.createElement('div'),id=element.id||`talktopi-scroll-${++nextId}`;
      if(!element.id)element.id=id;
      track.className=`custom-scrollbar-track ${axis}`;track.dataset.axis=axis;thumb.className='custom-scrollbar-thumb';thumb.tabIndex=0;thumb.setAttribute('role','scrollbar');thumb.setAttribute('aria-controls',id);thumb.setAttribute('aria-orientation',axis);thumb.setAttribute('aria-valuemin','0');thumb.setAttribute('aria-label',axis==='vertical'?'Desplazamiento vertical':'Desplazamiento horizontal');track.append(thumb);document.body.append(track);
      const record={element,axis,track,thumb,observer:null as unknown as ResizeObserver,hideTimer:null,dragging:null,onScroll:()=>{},onEnter:()=>{},onLeave:()=>{}} as ScrollRecord;
      record.observer=new ResizeObserver(()=>sync(record));
      record.onScroll=()=>{showWhileScrolling(record);};
      record.onEnter=()=>{sync(record);setVisible(record,true);};
      record.onLeave=event=>{if(record.track.contains(event.relatedTarget as Node)||record.dragging||record.thumb===document.activeElement)return;setVisible(record,false);};
      element.addEventListener('scroll',record.onScroll,{passive:true});element.addEventListener('pointerenter',record.onEnter);element.addEventListener('pointerleave',record.onLeave);
      record.observer.observe(element);for(const child of Array.from(element.children))record.observer.observe(child);
      track.addEventListener('pointerenter',()=>setVisible(record,true));
      track.addEventListener('pointerleave',()=>{if(!element.matches(':hover')&&!record.dragging&&record.thumb!==document.activeElement)setVisible(record,false);});
      track.addEventListener('pointerdown',event=>{
        if(event.target===thumb||track.hidden)return;event.preventDefault();const bounds=track.getBoundingClientRect(),thumbBounds=thumb.getBoundingClientRect(),scrollRange=range(record),travel=(axis==='vertical'?bounds.height-thumbBounds.height:bounds.width-thumbBounds.width);
        const coordinate=axis==='vertical'?event.clientY-bounds.top:event.clientX-bounds.left,thumbSize=axis==='vertical'?thumbBounds.height:thumbBounds.width;
        setPosition(record,Math.max(0,Math.min(scrollRange,(coordinate-thumbSize/2)/Math.max(1,travel)*scrollRange)));sync(record);showWhileScrolling(record);
      });
      thumb.addEventListener('pointerdown',event=>{event.preventDefault();event.stopPropagation();record.dragging={pointer:event.pointerId,start:axis==='vertical'?event.clientY:event.clientX,scroll:position(record)};thumb.setPointerCapture(event.pointerId);setVisible(record,true);});
      thumb.addEventListener('pointermove',event=>{const drag=record.dragging;if(!drag||drag.pointer!==event.pointerId)return;const bounds=track.getBoundingClientRect(),thumbBounds=thumb.getBoundingClientRect(),trackLength=axis==='vertical'?bounds.height:bounds.width,thumbLength=axis==='vertical'?thumbBounds.height:thumbBounds.width,travel=Math.max(1,trackLength-thumbLength),delta=(axis==='vertical'?event.clientY:event.clientX)-drag.start;setPosition(record,drag.scroll+delta/ travel*range(record));sync(record);});
      const stopDrag=(event:PointerEvent)=>{if(record.dragging?.pointer!==event.pointerId)return;record.dragging=null;showWhileScrolling(record);};
      thumb.addEventListener('pointerup',stopDrag);thumb.addEventListener('pointercancel',stopDrag);
      thumb.addEventListener('keydown',event=>{const page=axis==='vertical'?element.clientHeight:element.clientWidth,current=position(record);let next:number|null=null;if(event.key==='Home')next=0;else if(event.key==='End')next=range(record);else if(event.key==='PageDown')next=current+page;else if(event.key==='PageUp')next=current-page;else if(axis==='vertical'&&event.key==='ArrowDown')next=current+36;else if(axis==='vertical'&&event.key==='ArrowUp')next=current-36;else if(axis==='horizontal'&&event.key==='ArrowRight')next=current+36;else if(axis==='horizontal'&&event.key==='ArrowLeft')next=current-36;if(next===null)return;event.preventDefault();setPosition(record,Math.max(0,Math.min(range(record),next)));sync(record);showWhileScrolling(record);});
      thumb.addEventListener('focus',()=>setVisible(record,true));thumb.addEventListener('blur',()=>setVisible(record,record.element.matches(':hover')));
      sync(record);return record;
    }
    function scan(){
      const seen=new Map<HTMLElement,Set<Axis>>();
      for(const element of Array.from(document.body.querySelectorAll<HTMLElement>('*'))){
        if(element.classList.contains('custom-scrollbar-track')||element.matches('.dm-composer textarea'))continue;
        const style=getComputedStyle(element),axes:Axis[]=[];
        if(/^(auto|scroll|overlay)$/.test(style.overflowY)&&element.scrollHeight>element.clientHeight+1)axes.push('vertical');
        if(/^(auto|scroll|overlay)$/.test(style.overflowX)&&element.scrollWidth>element.clientWidth+1)axes.push('horizontal');
        if(!axes.length)continue;
        const active=new Set(axes);seen.set(element,active);let existing=records.get(element);if(!existing){existing=new Map();records.set(element,existing);}
        for(const axis of axes)if(!existing.has(axis))existing.set(axis,createRecord(element,axis));else sync(existing.get(axis)!);
      }
      for(const [element,axes] of records){
        const active=seen.get(element);
        for(const [axis,record] of axes)if(!active?.has(axis)){dispose(record);axes.delete(axis);}
        if(!axes.size)records.delete(element);
      }
    }
    const scheduleScan=()=>{if(scanFrame)return;scanFrame=requestAnimationFrame(()=>{scanFrame=0;scan();});};
    const schedulePositionSync=(event:Event)=>{const target=event.target;if(target instanceof HTMLElement)pendingScrollTargets.add(target);if(positionFrame)return;positionFrame=requestAnimationFrame(()=>{positionFrame=0;const targets=[...pendingScrollTargets];pendingScrollTargets.clear();const syncAll=targets.length===0||targets.some(target=>target===document.body||target===document.documentElement);for(const axes of records.values())for(const record of axes.values())if(syncAll||targets.some(target=>target===record.element||target.contains(record.element)))sync(record);});};
    const mutation=new MutationObserver(scheduleScan);mutation.observe(document.body,{childList:true,subtree:true});
    document.addEventListener('scroll',schedulePositionSync,true);window.addEventListener('scroll',schedulePositionSync,{passive:true});window.addEventListener('resize',scheduleScan);scan();
    return()=>{mutation.disconnect();document.removeEventListener('scroll',schedulePositionSync,true);window.removeEventListener('scroll',schedulePositionSync);window.removeEventListener('resize',scheduleScan);if(scanFrame)cancelAnimationFrame(scanFrame);if(positionFrame)cancelAnimationFrame(positionFrame);pendingScrollTargets.clear();for(const axes of records.values())for(const record of axes.values())dispose(record);records.clear();};
  },[]);
  return null;
}
