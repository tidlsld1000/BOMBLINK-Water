// A charge belongs to the input that started it. Other pointers and keys
// cannot release or cancel it.
export function createChargeInput({now,eligible,fire,observe}){
 let current=null,shown=null;
 const report=event=>observe?.(event);
 return {
  get current(){return current;},
  begin(owner){
   if(current||owner==null){report('chargeRejected');return false;}
   const id=eligible();
   if(id==null){report('chargeRejected');return false;}
   current={id,owner,at:now()};shown=null;report('chargeStarted');return true;
  },
  // Mark the exact charge phase used by the visible frame. A short tap
  // before the first rendered frame still uses the actual release time.
  present(){
   if(!current){shown=null;return 0}
   shown={at:now(),seconds:0};
   shown.seconds=Math.max(0,(shown.at-current.at)/1000);
   return shown.seconds;
  },
  displayed(){return current?(shown?.seconds??Math.max(0,(now()-current.at)/1000)):0},
  release(owner,useShown=false){
   if(!current||current.owner!==owner)return false;
   const charge=current,at=now();
   const seconds=useShown&&shown&&at>=shown.at&&at-shown.at<=75
    ?shown.seconds:Math.max(0,(at-charge.at)/1000);
   current=null;shown=null;report('chargeReleased');fire(charge,seconds);return true;
  },
  cancel(owner){
   if(!current||(owner!==undefined&&current.owner!==owner))return false;
   current=null;shown=null;report('chargeCancelled');return true;
  }
 };
}
