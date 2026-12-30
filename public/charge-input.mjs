// A charge belongs to the input that started it. Other pointers and keys
// cannot release or cancel it.
export function createChargeInput({now,eligible,fire}){
 let current=null;
 return {
  get current(){return current;},
  begin(owner){
   if(current||owner==null)return false;
   const id=eligible();
   if(id==null)return false;
   current={id,owner,at:now()};return true;
  },
  release(owner){
   if(!current||current.owner!==owner)return false;
   const charge=current;current=null;
   fire(charge,Math.max(0,(now()-charge.at)/1000));return true;
  },
  cancel(owner){
   if(!current||(owner!==undefined&&current.owner!==owner))return false;
   current=null;return true;
  }
 };
}
