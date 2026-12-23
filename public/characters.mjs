// A character's zodiac identity is independent of its team and player slot.
export const GUARDIANS=Object.freeze([
 ['쥐','Rat'],['소','Ox'],['호랑이','Tiger'],['토끼','Rabbit'],['용','Dragon'],['뱀','Snake'],
 ['말','Horse'],['양','Goat'],['원숭이','Monkey'],['닭','Rooster'],['개','Dog'],['돼지','Pig']
].map(Object.freeze));
export const ZODIAC_SIGNS=Object.freeze(['자','축','인','묘','진','사','오','미','신','유','술','해']);
export const DEFAULT_CHARACTERS=Object.freeze([1,3,0,4,5,6,2,7,8,9,10,11]);
export const validCharacter=id=>Number.isInteger(id)&&id>=0&&id<GUARDIANS.length;

// Preserve unique human choices. Assign AI slots
// distinct remaining characters whenever possible, prioritizing active players.
export function assignCharacters(teamSize,choices={}){
 const result=Array(12).fill(null),used=new Set();
 const active=id=>id%6<teamSize;
 for(let id=0;id<12;id++)if(active(id)&&validCharacter(choices[id])){
  if(used.has(choices[id]))throw Error("이미 선택된 캐릭터입니다.");
  result[id]=choices[id];used.add(choices[id]);
 }
 for(const id of [...Array(12).keys()].sort((a,b)=>Number(active(b))-Number(active(a)))){
  if(result[id]!==null)continue;
  const preferred=DEFAULT_CHARACTERS[id];
  const character=used.has(preferred)?DEFAULT_CHARACTERS.find(c=>!used.has(c)):preferred;
  result[id]=character;used.add(character);
 }
 return result;
}
