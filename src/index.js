import './styles.css';

const STORAGE_KEY = 'ahj.board.state.v1';

const defaultState = [
  [{ id: genId(), text: 'Card A1' }, { id: genId(), text: 'Card A2' }],
  [{ id: genId(), text: 'Card B1' }],
  [{ id: genId(), text: 'Card C1' }, { id: genId(), text: 'Card C2' }]
];

function genId(){
  return Math.random().toString(36).slice(2,9);
}

// Fallback-aware state load/save: use localStorage when available,
// otherwise keep state in memory (useful for environments without localStorage).
let __inMemoryState = null;

function hasLocalStorage(){
  try{
    const testKey = '__ls_test__';
    localStorage.setItem(testKey, testKey);
    localStorage.removeItem(testKey);
    return true;
  }catch(e){
    return false;
  }
}

function loadState(){
  try{
    if(hasLocalStorage()){
      const raw = localStorage.getItem(STORAGE_KEY);
      if(!raw) return defaultState;
      return JSON.parse(raw);
    } else {
      return __inMemoryState || defaultState;
    }
  }catch(e){
    console.error('Failed to load state', e);
    return __inMemoryState || defaultState;
  }
}

function saveState(s){
  try{
    if(hasLocalStorage()){
      localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    } else {
      __inMemoryState = s;
      // Informational log for environments without localStorage
      // (state will not persist across full page reloads)
      console.info('State saved in-memory (no localStorage available)');
    }
  }catch(e){
    console.error('Failed to save state', e);
    __inMemoryState = s;
  }
}

let state = loadState();

const app = document.getElementById('app');

function render(){
  app.innerHTML = '';
  const board = document.createElement('div');
  board.className = 'board';

  state.forEach((col, colIndex) => {
    const column = document.createElement('div');
    column.className = 'column';

    const header = document.createElement('div');
    header.className = 'column-header';
    header.textContent = ['To do','In progress','Done'][colIndex] || `Column ${colIndex+1}`;
    column.appendChild(header);

    const cardsWrap = document.createElement('div');
    cardsWrap.className = 'cards';
    cardsWrap.dataset.colIndex = colIndex;

    col.forEach(card => {
      const el = createCardElement(card, colIndex);
      cardsWrap.appendChild(el);
    });

    const addBtn = document.createElement('button');
    addBtn.className = 'add-btn';
    addBtn.textContent = 'Add another card';
    addBtn.addEventListener('click', ()=>{
      showAddInput(column, colIndex);
    });

    column.appendChild(cardsWrap);
    column.appendChild(addBtn);
    board.appendChild(column);
  });

  app.appendChild(board);
}

function createCardElement(card, colIndex){
  const el = document.createElement('div');
  el.className = 'card';
  el.draggable = false;
  el.dataset.id = card.id;
  el.textContent = card.text;

  const del = document.createElement('span');
  del.className = 'del';
  del.innerHTML = '\u2716';
  del.title = 'Delete';
  del.addEventListener('click', (e)=>{
    e.stopPropagation();
    deleteCard(card.id);
  });
  el.appendChild(del);

  // DnD handlers (pointer events)
  el.addEventListener('pointerdown', onPointerDown);

  return el;
}

function showAddInput(columnEl, colIndex){
  // prevent multiple inputs
  if(columnEl.querySelector('.input-area')) return;
  const area = document.createElement('div');
  area.className = 'input-area';
  const ta = document.createElement('textarea');
  ta.rows = 2;
  const add = document.createElement('button');
  add.textContent = 'Add';
  add.addEventListener('click', ()=>{
    const text = ta.value.trim();
    if(!text) return;
    state[colIndex].push({ id: genId(), text });
    saveState(state);
    render();
  });
  const cancel = document.createElement('button');
  cancel.textContent = 'Cancel';
  cancel.addEventListener('click', ()=>{
    area.remove();
  });
  area.appendChild(ta);
  area.appendChild(add);
  area.appendChild(cancel);
  columnEl.appendChild(area);
  ta.focus();
}

function deleteCard(id){
  state = state.map(col => col.filter(c => c.id !== id));
  saveState(state);
  render();
}

// DnD implementation
let dragging = null; // {id, el, fromCol, fromIndex, offsetX, offsetY}
let placeholder = null;
let dragLayer = null;

function onPointerDown(e){
  const cardEl = e.currentTarget;
  cardEl.setPointerCapture(e.pointerId);
  const id = cardEl.dataset.id;

  // find position in state
  let fromCol = null, fromIndex = null;
  state.forEach((col, ci) => {
    col.forEach((c, idx) => {
      if(c.id === id){ fromCol = ci; fromIndex = idx; }
    });
  });
  if(fromCol === null) return;

  const rect = cardEl.getBoundingClientRect();
  const offsetX = e.clientX - rect.left;
  const offsetY = e.clientY - rect.top;

  dragging = { id, el: cardEl, fromCol, fromIndex, offsetX, offsetY };

  // create drag layer element
  dragLayer = document.createElement('div');
  dragLayer.className = 'drag-layer';
  const clone = cardEl.cloneNode(true);
  clone.classList.add('dragging');
  clone.style.width = rect.width + 'px';
  clone.style.height = rect.height + 'px';
  clone.style.boxSizing = 'border-box';
  dragLayer.appendChild(clone);
  document.body.appendChild(dragLayer);
  moveDragLayer(e.clientX, e.clientY);

  // remove original from DOM (visual effect)
  cardEl.style.visibility = 'hidden';

  // placeholder
  placeholder = document.createElement('div');
  placeholder.className = 'placeholder';
  placeholder.style.height = rect.height + 'px';

  const cardsWrap = cardEl.closest('.cards');
  cardsWrap.insertBefore(placeholder, cardEl.nextSibling);

  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
}

function moveDragLayer(clientX, clientY){
  if(!dragLayer) return;
  const el = dragLayer.firstChild;
  dragLayer.style.left = (clientX - dragging.offsetX) + 'px';
  dragLayer.style.top = (clientY - dragging.offsetY) + 'px';
}

function onPointerMove(e){
  if(!dragging) return;
  moveDragLayer(e.clientX, e.clientY);

  // find column under pointer
  const cols = Array.from(document.querySelectorAll('.cards'));
  let found = false;
  for(const colEl of cols){
    const rect = colEl.getBoundingClientRect();
    if(e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom){
      // inside this column
      found = true;
      // find position among cards
      const children = Array.from(colEl.querySelectorAll('.card'));
      let placed = false;
      if(children.length === 0){
        colEl.appendChild(placeholder);
        placed = true;
      } else {
        for(const child of children){
          const r = child.getBoundingClientRect();
          const mid = r.top + r.height/2;
          if(e.clientY < mid){
            colEl.insertBefore(placeholder, child);
            placed = true;
            break;
          }
        }
        if(!placed) colEl.appendChild(placeholder);
      }
      break;
    }
  }

  if(!found){
    // not over any column -> keep placeholder where it was
  }
}

function onPointerUp(e){
  if(!dragging) return;
  window.removeEventListener('pointermove', onPointerMove);
  window.removeEventListener('pointerup', onPointerUp);

  // determine final column/index
  const phParent = placeholder.parentElement;
  let toColIndex = Number(phParent.dataset.colIndex);
  const nodes = Array.from(phParent.querySelectorAll('.card, .placeholder'));
  const toIndex = nodes.indexOf(placeholder);

  // remove from source in state
  const cardObj = state[dragging.fromCol][dragging.fromIndex];
  // remove original occurrence
  state[dragging.fromCol].splice(dragging.fromIndex,1);

  // insert into new place
  state[toColIndex].splice(toIndex,0,cardObj);

  saveState(state);

  // cleanup DOM
  const originalEl = dragging.el;
  if(originalEl){
    originalEl.style.visibility = '';
  }
  if(dragLayer){ dragLayer.remove(); dragLayer = null; }
  if(placeholder){ placeholder.remove(); placeholder = null; }

  dragging = null;
  render();
}

// initial render
render();

// expose for dev
window.__AHJ_STATE = state;
