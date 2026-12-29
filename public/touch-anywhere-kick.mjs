// Single-pointer touch charge. Other fingers can control the joystick or ability.
export function createTouchKick({canStart,begin,release,cancel}){
 let owner=null;
 return {
  down(e){
   if(e.pointerType!=='touch'||owner!==null||e.excluded||!canStart())return false;
   if(!begin())return false;
   owner=e.pointerId;return true;
  },
  up(e){if(owner!==e.pointerId)return false;owner=null;release();return true;},
  cancel(e){if(owner!==e.pointerId)return false;owner=null;cancel();return true;},
  clear(){if(owner!==null){owner=null;cancel();}},
  get active(){return owner!==null;}
 };
}
