// A local nickname list. Names are labels, not verified game identities.
const KEY='bomblink-friend-bookmarks-v1';
export function listFriends(storage){
 try{const data=JSON.parse(storage.getItem(KEY)||'[]');return Array.isArray(data)?data.filter(x=>typeof x==='string'&&x.length<=16).slice(0,30):[];}catch{return [];}
}
export function addFriend(storage,name){
 const clean=String(name??'').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,16);
 if(!clean)throw Error('친구 이름을 입력하세요.');
 const names=listFriends(storage);if(names.includes(clean))throw Error('이미 저장된 이름입니다.');
 if(names.length>=30)throw Error('최대 30명까지 저장할 수 있습니다.');
 names.push(clean);storage.setItem(KEY,JSON.stringify(names));return names;
}
export function removeFriend(storage,name){
 const names=listFriends(storage).filter(n=>n!==name);storage.setItem(KEY,JSON.stringify(names));return names;
}
