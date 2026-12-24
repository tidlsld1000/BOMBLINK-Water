// Match settings are deliberately pointer-only. Native select menus can
// capture arrows and Space even after selection, so retain their values for
// the game/server but use a pointer-controlled dropdown instead.
export function pointerOnlyButton(button){
 button.tabIndex=-1;
 button.addEventListener('mousedown',e=>e.preventDefault());
 button.addEventListener('click',e=>{
  if(e.detail===0){e.preventDefault();e.stopImmediatePropagation();return;}
  document.activeElement?.blur?.();
 },true);
 return button;
}
export function createPointerSelect(select){
 const wrap=document.createElement('span');wrap.className='pointer-select';
 const trigger=pointerOnlyButton(document.createElement('button'));trigger.type='button';
 trigger.className='pointer-select-button';trigger.setAttribute('aria-haspopup','listbox');
 trigger.setAttribute('aria-expanded','false');
 trigger.setAttribute('aria-label',select.getAttribute('aria-label')||select.parentElement?.textContent.trim().split('\n')[0]||'설정');
 const menu=document.createElement('span');menu.className='pointer-select-menu';menu.setAttribute('role','listbox');menu.hidden=true;
 const choices=[...select.options].map(option=>{
  const button=pointerOnlyButton(document.createElement('button'));
  button.type='button';button.textContent=option.textContent;button.setAttribute('role','option');
  button.addEventListener('click',()=>{
   if(select.disabled||option.disabled)return;
   if(select.value!==option.value){
    select.value=option.value;select.dispatchEvent(new Event('change',{bubbles:true}));
   }
   close();sync();
  });
  menu.append(button);return [option,button];
 });
 function close(){menu.hidden=true;trigger.setAttribute('aria-expanded','false');}
 function sync(){
  trigger.disabled=select.disabled;
  const current=select.selectedOptions[0];trigger.textContent=current?.textContent||'선택';
  for(const [option,button] of choices){button.disabled=!!option.disabled;button.setAttribute('aria-selected',String(option.selected));}
  if(select.disabled)close();
 }
 trigger.onclick=()=>{if(select.disabled)return;menu.hidden=!menu.hidden;trigger.setAttribute('aria-expanded',String(!menu.hidden));};
 document.addEventListener('pointerdown',e=>{if(!wrap.contains(e.target))close();});
 select.addEventListener('change',sync);
 wrap.append(trigger,menu);select.hidden=true;select.style.display='none';select.tabIndex=-1;select.insertAdjacentElement('afterend',wrap);
 sync();return {sync,close};
}
