import './styles.css';

const STORAGE_KEY = 'ahj.board.state.v1';

const defaultState = [
  [{ id: genId(), text: 'Card A1' }, { id: genId(), text: 'Card A2' }],
  [{ id: genId(), text: 'Card B1' }],
  [{ id: genId(), text: 'Card C1' }, { id: genId(), text: 'Card C2' }]
];

function genId() {
  return Math.random().toString(36).slice(2, 9);
}

// localStorage fallback (без изменений)
let __inMemoryState = null;

function hasLocalStorage() {
  try {
    const testKey = '__ls_test__';
    localStorage.setItem(testKey, testKey);
    localStorage.removeItem(testKey);
    return true;
  } catch (e) {
    return false;
  }
}

function loadState() {
  try {
    if (hasLocalStorage()) {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState;
      return JSON.parse(raw);
    } else {
      return __inMemoryState || defaultState;
    }
  } catch (e) {
    console.error('Failed to load state', e);
    return __inMemoryState || defaultState;
  }
}

function saveState(s) {
  try {
    if (hasLocalStorage()) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    } else {
      __inMemoryState = s;
      console.info('State saved in-memory (no localStorage available)');
    }
  } catch (e) {
    console.error('Failed to save state', e);
    __inMemoryState = s;
  }
}

let state = loadState();

const app = document.getElementById('app');

function render() {
  app.innerHTML = '';
  const board = document.createElement('div');
  board.className = 'board';

  state.forEach((col, colIndex) => {
    const column = document.createElement('div');
    column.className = 'column';

    const header = document.createElement('div');
    header.className = 'column-header';
    header.textContent = ['To do', 'In progress', 'Done'][colIndex] || `Column ${colIndex + 1}`;
    column.append(header);

    const cardsWrap = document.createElement('div');
    cardsWrap.className = 'cards';
    cardsWrap.dataset.colIndex = colIndex;

    col.forEach(card => {
      cardsWrap.append(createCardElement(card, colIndex));
    });

    const addBtn = document.createElement('button');
    addBtn.className = 'add-btn';
    addBtn.textContent = 'Add another card';
    addBtn.addEventListener('click', () => showAddInput(column, colIndex));

    column.append(cardsWrap, addBtn);
    board.append(column);
  });

  app.append(board);
}

function createCardElement(card, colIndex) {
  const el = document.createElement('div');
  el.className = 'card';
  el.draggable = false;
  el.dataset.id = card.id;
  el.textContent = card.text;

  const del = document.createElement('span');
  del.className = 'del';
  del.innerHTML = '\u2716';
  del.title = 'Delete';
  del.addEventListener('click', e => {
    e.stopPropagation();
    deleteCard(card.id);
  });
  el.append(del);

  el.addEventListener('pointerdown', onPointerDown);

  return el;
}

function showAddInput(columnEl, colIndex) {
  if (columnEl.querySelector('.input-area')) return;

  const area = document.createElement('div');
  area.className = 'input-area';

  const ta = document.createElement('textarea');
  ta.rows = 2;

  const add = document.createElement('button');
  add.textContent = 'Add';
  add.addEventListener('click', () => {
    const text = ta.value.trim();
    if (!text) return;
    state[colIndex].push({ id: genId(), text });
    saveState(state);
    render();
  });

  const cancel = document.createElement('button');
  cancel.textContent = 'Cancel';
  cancel.addEventListener('click', () => area.remove());

  area.append(ta, add, cancel);
  columnEl.append(area);
  ta.focus();
}

function deleteCard(id) {
  state = state.map(col => col.filter(c => c.id !== id));
  saveState(state);
  render();
}

// ------------------- DnD -------------------
let dragging = null;
let placeholder = null;
let dragLayer = null;
let dragStartPos = null; // координаты начала клика

function onPointerDown(e) {
  if (e.target.classList.contains('del')) return;

  const cardEl = e.currentTarget;
  cardEl.setPointerCapture(e.pointerId);
  const id = cardEl.dataset.id;

  let fromCol = null, fromIndex = null;
  state.forEach((col, ci) => {
    col.forEach((c, idx) => {
      if (c.id === id) {
        fromCol = ci;
        fromIndex = idx;
      }
    });
  });
  if (fromCol === null) return;

  const rect = cardEl.getBoundingClientRect();
  const offsetX = e.clientX - rect.left;
  const offsetY = e.clientY - rect.top;

  dragStartPos = { x: e.clientX, y: e.clientY };

  dragging = {
    id,
    el: cardEl,
    fromCol,
    fromIndex,
    offsetX,
    offsetY,
    started: false // ещё не начали настоящее перетаскивание
  };

  cardEl.style.cursor = 'grab';

  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
}

function moveDragLayer(clientX, clientY) {
  if (!dragLayer) return;
  dragLayer.style.left = (clientX - dragging.offsetX) + 'px';
  dragLayer.style.top = (clientY - dragging.offsetY) + 'px';
}

function onPointerMove(e) {
  if (!dragging) return;

  // Если drag ещё не начат — проверяем расстояние
  if (!dragging.started) {
    const dx = e.clientX - dragStartPos.x;
    const dy = e.clientY - dragStartPos.y;
    const distance = Math.hypot(dx, dy);

    if (distance < 10) {
      dragging.el.style.cursor = 'grabbing';
      return;
    }

    // Начинаем настоящее перетаскивание
    dragging.started = true;
    dragging.el.style.cursor = 'grabbing';

    const rect = dragging.el.getBoundingClientRect();

    // drag layer
    dragLayer = document.createElement('div');
    dragLayer.className = 'drag-layer';
    const clone = dragging.el.cloneNode(true);
    clone.classList.add('dragging');
    clone.style.width = rect.width + 'px';
    clone.style.height = rect.height + 'px';
    clone.style.boxSizing = 'border-box';
    dragLayer.append(clone);
    document.body.append(dragLayer);

    // скрываем оригинал
    dragging.el.style.visibility = 'hidden';

    // placeholder
    placeholder = document.createElement('div');
    placeholder.className = 'placeholder';
    placeholder.style.height = rect.height + 'px';

    const cardsWrap = dragging.el.closest('.cards');
    cardsWrap.insertBefore(placeholder, dragging.el.nextSibling);
  }

  moveDragLayer(e.clientX, e.clientY);

  // Поиск колонки и позиции для placeholder
  const cols = Array.from(document.querySelectorAll('.cards'));
  let found = false;
  for (const colEl of cols) {
    const rect = colEl.getBoundingClientRect();
    if (
      e.clientX >= rect.left &&
      e.clientX <= rect.right &&
      e.clientY >= rect.top &&
      e.clientY <= rect.bottom
    ) {
      found = true;
      const children = Array.from(colEl.querySelectorAll('.card'));
      let placed = false;

      if (children.length === 0) {
        colEl.append(placeholder);
        placed = true;
      } else {
        for (const child of children) {
          const r = child.getBoundingClientRect();
          const mid = r.top + r.height / 2;
          if (e.clientY < mid) {
            child.before(placeholder);
            placed = true;
            break;
          }
        }
        if (!placed) colEl.append(placeholder);
      }
      break;
    }
  }
}

function onPointerUp(e) {
  if (!dragging) return;

  // Если перетаскивание так и не началось — просто клик, ничего не делаем
  if (!dragging.started) {
    dragging.el.style.cursor = '';
    dragging = null;
    dragStartPos = null;
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    return;
  }

  // Было настоящее перетаскивание
  if (dragging.el) {
    dragging.el.style.visibility = '';
    dragging.el.style.cursor = '';
  }

  const phParent = placeholder.parentElement;
  let toColIndex = Number(phParent.dataset.colIndex);
  const nodes = Array.from(phParent.querySelectorAll('.card, .placeholder'));
  const toIndex = nodes.indexOf(placeholder);

  const cardObj = state[dragging.fromCol][dragging.fromIndex];
  state[dragging.fromCol].splice(dragging.fromIndex, 1);
  state[toColIndex].splice(toIndex, 0, cardObj);

  saveState(state);

  if (dragLayer) {
    dragLayer.remove();
    dragLayer = null;
  }
  if (placeholder) {
    placeholder.remove();
    placeholder = null;
  }

  dragging = null;
  dragStartPos = null;

  window.removeEventListener('pointermove', onPointerMove);
  window.removeEventListener('pointerup', onPointerUp);

  render();
}

// initial render
render();

window.__AHJ_STATE = state;
