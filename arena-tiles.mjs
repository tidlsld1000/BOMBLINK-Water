// A constant pitch keeps near and far lanes usable at the narrow ends of the Z.
// Row centers in the original 772×579 photograph start at y=176, pitch 24.25.
export const SPACE_RIDGE=Object.freeze(Array.from({length:16},(_,y)=>Math.round((494-22.2*y-66)/27.5)));
export const dividerAt=(map,y)=>map==='space'?SPACE_RIDGE[y]:11;
const space=[
 ...Array.from({length:8},(_,i)=>[8+i,0,'crystal']),
 ...Array.from({length:11},(_,i)=>[4+i,15,'crystal']),
 [19,1],[8,3],[15,3],[3,5],[9,5],[21,5],[6,6],[16,6],
 [2,7],[20,7],[14,8],[2,10],[6,9],[15,9],[19,10],[17,12],[21,12],[14,14],[15,14]
];
const aqua=[
 [5,3,'reef'],[18,3,'reef'],[3,7,'reef'],[20,7,'reef'],
 [7,6,'pillar'],[16,6,'pillar'],[7,10,'chest'],[16,10,'chest'],
 [5,13,'shell'],[17,13,'shell']
];
const cells=rows=>Object.freeze(rows.map(([x,y,type='rock'])=>Object.freeze({x,y,w:1,h:1,type})));
export const FIELD_OBJECTS=Object.freeze({space:cells(space),aqua:cells(aqua)});
export const isNewArena=map=>map==='space'||map==='aqua';
const masks=new Map(Object.entries(FIELD_OBJECTS).map(([map,objects])=>
 [map,new Map(objects.map(o=>[o.y*24+o.x,o]))]));
export const fieldObject=(map,x,y)=>x>=0&&x<24&&Number.isInteger(x)&&Number.isInteger(y)?masks.get(map)?.get(y*24+x):undefined;
