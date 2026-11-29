// Keep one native text input for typing, paste, IME, selection and form submission.
// Its four visual cells expose the same value and selection at display size.
export function initCodeField() {
  const input=document.getElementById('room-code-input');
  const cells=[...document.querySelectorAll('#private-address>[data-tile]')];
  function selection() {
    const focused=document.activeElement===input, start=input.selectionStart??0, end=input.selectionEnd??start;
    cells.forEach((cell,index)=> {
      cell.classList.toggle('is-current',focused&&start===end&&index===Math.min(start,3));
      cell.classList.toggle('is-selected',focused&&start!==end&&index>=start&&index<end);
    });
  }
  const click=event=> {
    if(!event.detail) return;
    const box=input.getBoundingClientRect(), index=Math.min(3,Math.max(0,Math.floor((event.clientX-box.left)/box.width*4)));
    const start=Math.min(index,input.value.length);
    input.setSelectionRange(start,Math.min(start+1,input.value.length)); selection();
  };
  for(const name of ['input','keyup','focus','blur','select']) input.addEventListener(name,selection);
  input.addEventListener('click',click);
  return ()=> {for(const name of ['input','keyup','focus','blur','select']) input.removeEventListener(name,selection);input.removeEventListener('click',click);};
}
