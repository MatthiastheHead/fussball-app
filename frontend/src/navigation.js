// Use explicit in-app navigation, not browser history. No login or saved data resets.
export function navigateSafely({busy=false,dirty=false,confirmDiscard=()=>window.confirm('Ungespeicherte Änderungen verwerfen?')}={},navigate){
  if(busy||typeof navigate!=='function')return false;
  if(dirty&&!confirmDiscard())return false;
  navigate();return true;
}
export function backDestination({section='home',category=null,hasDraft=false,surface='grass',hasPanel=false}={}){
  if(section==='settings'&&category)return 'settings';
  if(['squads','tasks','notes'].includes(section)&&hasDraft)return 'list';
  if(section==='squads'&&surface==='hall')return 'grass';
  if(section==='cash'&&hasPanel)return 'panel';
  return 'home';
}
export const scrollToTop=()=>{if(typeof window!=='undefined')window.scrollTo(0,0);};

// An explicit game shortcut always wins over a prior publication.
export function selectPresentationEvent(events,current,selection,today){
  const match=(id,surface)=>events.find(e=>e._id===id&&e.surface===surface);
  if(selection)return match(selection.eventId,selection.surface);
  return match(current?.eventId,current?.surface||'hall')||events.find(e=>e.surface==='hall'&&e.date>=today&&/hattorf/i.test(e.title))||events.find(e=>e.date>=today)||events.at(-1);
}
