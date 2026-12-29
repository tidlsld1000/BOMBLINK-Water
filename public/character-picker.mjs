import { GUARDIANS, ZODIAC_SIGNS, validCharacter } from './characters.mjs';
import { portrait } from './character-art.mjs?v=0920';

export function createCharacterPicker(container,onChoose){
 container.classList.add('character-grid');container.setAttribute('role','group');
 container.setAttribute('aria-label','십이지 캐릭터 선택');
 const buttons=GUARDIANS.map(([name],id)=>{
  const button=document.createElement('button');button.type='button';button.className='character-choice';
  button.setAttribute('aria-pressed','false');button.setAttribute('aria-label',ZODIAC_SIGNS[id]+' · '+name);
  const canvas=document.createElement('canvas');canvas.width=112;canvas.height=112;canvas.setAttribute('aria-hidden','true');
  const label=document.createElement('span');label.textContent=ZODIAC_SIGNS[id]+' · '+name;
  button.append(canvas,label);portrait(canvas,id);button.onclick=()=>onChoose(id);container.append(button);return button;
 });
 let enabled=true,unavailable=new Set();
 const refresh=()=>buttons.forEach((button,i)=>{
  button.disabled=!enabled||unavailable.has(i);
  button.title=unavailable.has(i)?'다른 참가자가 선택한 캐릭터입니다.':'';
 });
 return {
  setUnavailable(ids){unavailable=new Set(ids);refresh();},
  setSelected(id){for(let i=0;i<buttons.length;i++)buttons[i].setAttribute('aria-pressed',String(validCharacter(id)&&i===id));},
  setEnabled(value){enabled=value;refresh();}
 };
}
