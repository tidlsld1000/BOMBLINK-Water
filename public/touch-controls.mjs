// Each finger owns a direction. Releasing one finger preserves other inputs.
export function createTouchDirections(onChange){
 const held=new Map();
 const sync=()=>onChange([...held.values()].at(-1));
 return {
  down(pointerId,direction){held.delete(pointerId);held.set(pointerId,direction);sync();},
  up(pointerId){if(held.delete(pointerId))sync();},
  clear(){if(held.size){held.clear();sync();}}
 };
}
