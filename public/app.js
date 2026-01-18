const itemsEl = document.getElementById('items');
const searchEl = document.getElementById('search');
const modal = document.getElementById('modal');
const modalBody = document.getElementById('modalBody');
const modalClose = document.getElementById('modalClose');
const modalOverlay = document.getElementById('modalOverlay');

let items = [];
let recipes = [];
function normImgPath(raw) {
  // If no image, return placeholder adjusted for current path
  const servingFromPublic = typeof window !== 'undefined' && window.location && window.location.pathname && window.location.pathname.indexOf('/public/') !== -1;
  if (!raw) return servingFromPublic ? '../pngs/placeholder.png' : 'pngs/placeholder.png';
  if (raw.startsWith('data:') || raw.startsWith('http')) return raw;
  // remove any leading ./ or ../ then prefix appropriately so images resolve
  const p = raw.replace(/^(?:\.\/|\.\.\/)+/, '');
  return servingFromPublic ? ('../' + p) : p;
}

async function fetchAnyJSON(candidates) {
  for (const p of candidates) {
    try {
      const r = await fetch(p);
      if (r.ok) {
        console.log('fetchAnyJSON: loaded', p);
        return await r.json();
      }
    } catch (e) {
      // try next
    }
  }
  throw new Error('All fetch attempts failed');
}

async function loadData() {
  const itemsCandidates = ['data/items.json', '../data/items.json', './data/items.json', '/data/items.json'];
  const recipesCandidates = ['data/recipes.json', '../data/recipes.json', './data/recipes.json', '/data/recipes.json'];
  try {
    const [itemsData, recipesData] = await Promise.all([
      fetchAnyJSON(itemsCandidates),
      fetchAnyJSON(recipesCandidates)
    ]);
    // base data from files
    const baseItems = itemsData.items || [];
    const baseRecipes = recipesData.recipes || [];

    // merge with any saved data in localStorage (saved entries override base ones)
    let savedItems = null;
    let savedRecipes = null;
    try {
      savedItems = JSON.parse(localStorage.getItem('rmc_items') || 'null');
      savedRecipes = JSON.parse(localStorage.getItem('rmc_recipes') || 'null');
    } catch (e) { savedItems = null; savedRecipes = null; }

      const itemMap = Object.create(null);
      baseItems.forEach(i => { if (i && i.id) itemMap[i.id] = i; });
    if (Array.isArray(savedItems)) {
      savedItems.forEach(si => { if (si && si.id) itemMap[si.id] = si; });
    }
    items = Object.values(itemMap);

    const recipeMap = Object.create(null);
    baseRecipes.forEach(r => { if (r && r.id) recipeMap[r.id] = r; });
    if (Array.isArray(savedRecipes)) {
      savedRecipes.forEach(sr => { if (sr && sr.id) recipeMap[sr.id] = sr; });
    }
    recipes = Object.values(recipeMap);
    console.log('Loaded items:', items.length, 'recipes:', recipes.length);
    renderItems(items);
  } catch (err) {
    itemsEl.innerHTML = '<div class="error">Failed to load data files</div>';
    console.error(err);
  }
}

function renderItems(list) {
  if (!list || !list.length) {
    itemsEl.innerHTML = '<div class="empty">No items found</div>';
    return;
  }
  itemsEl.innerHTML = list.map(it => {
    const raw = it.image || '';
    const safeImg = (raw && raw.startsWith('data:')) ? raw : (normImgPath(raw).replace(/ /g, '%20'));
    const name = it.name || it.id;
    return `<div class="item" data-id="${it.id}">
      <img src="${safeImg}" alt="${name}">
      <div class="name">${name}</div>
    </div>`;
  }).join('');
}

function findRecipeFor(itemId) {
  return recipes.find(r => r.id === itemId);
}

function findRecipesProducing(itemId) {
  return recipes.filter(r => {
    if (r.output && r.output.id) return r.output.id === itemId;
    if (r.components) {
      // some recipes use id == product id (legacy), treat those as producing that id
      if (r.id === itemId) return true;
    }
    return false;
  });
}

function findItemById(id) {
  return items.find(i => i.id === id) || { name: id };
}

function openModalFor(itemId) {
  const item = findItemById(itemId);
  let recipe = findRecipeFor(itemId);
  let producedBy = null;
  if (!recipe) {
    const producers = findRecipesProducing(itemId);
    if (producers && producers.length) {
      producedBy = producers[0];
      recipe = producedBy;
    }
  }
  const imgRaw = (item.image || (recipe && recipe.image)) || '';
  const safeImg = (imgRaw && imgRaw.startsWith('data:')) ? imgRaw : (normImgPath(imgRaw).replace(/ /g, '%20'));

  let html = `<div>
    <img class="modal-body-image" src="${safeImg}" alt="${item.name}">
    <div class="modal-title">${item.name}</div>`;

  // quantity controls placeholder (default 1)
  html += `<div class="qty-controls" style="float:right; margin-top:-36px;"><button id="qtyMinus">-</button><input id="qtyInput" type="number" min="1" value="1"><button id="qtyPlus">+</button></div>`;

  if (recipe) {
    if (producedBy) {
      html += `<div style="color:#bbb;margin-top:6px">Produced by: ${producedBy.name}</div>`;
    }
    const usesNeutral = Array.isArray(recipe.components) && recipe.components.some(c => c.id === 'neutral_essence');
    if (usesNeutral) {
      html += `<div style="color:#bbb;margin-top:6px">Uses: NEUTRAL ESSENCE</div>`;
    } else {
      if (recipe.time_seconds) {
        html += `<div style="color:#bbb;margin-top:6px">Time: ${recipe.time_seconds}s</div>`;
      }
      if (recipe.output && recipe.output.id) {
        html += `<div style="color:#bbb">Yields: ${recipe.output.count} × ${findItemById(recipe.output.id).name}</div>`;
      } else if (recipe.output_count) {
        html += `<div style="color:#bbb">Yields: ${recipe.output_count}</div>`;
      }

      if (recipe.tool) {
        const toolItem = findItemById(recipe.tool.id);
        const toolImg = (toolItem.image || '').replace(/^public\//, '').replace(/ /g, '%20') || '../pngs/placeholder.png';
        const consumedText = recipe.tool.consumed ? ' (consumed)' : ' (returned)';
        html += `<div style="margin-top:8px">Tool: <img src="${toolImg}" style="width:28px;height:28px;vertical-align:middle;margin-right:6px"> ${toolItem.name}${consumedText}</div>`;
      }
    }

    // placeholder for dynamic Components area (will be filled based on quantity)
    html += '<div style="margin-top:8px">Components:</div><div id="componentsArea"></div>';
  } else {
    html += '<div style="color:#bbb;margin-top:8px">No recipe available</div>';
  }
  // placeholder where base components will be rendered dynamically
  html += '<div id="baseArea"></div>';
  html += '</div>';
  modalBody.innerHTML = html;
  modal.classList.remove('hidden');

  // function to compute base totals for a given quantity and render into #baseArea
  function computeAndRenderBase(desiredOutputCount) {
    const baseTotals = {};

    if (!recipe || !Array.isArray(recipe.components)) return;

    const mainOutCount = (recipe.output && recipe.output.count) || recipe.output_count || 1;
    const craftsNeeded = Math.ceil(desiredOutputCount / mainOutCount);

    function expandToBase(itemId, unitsNeeded) {
      const prodRecipe = findRecipeFor(itemId) || (findRecipesProducing(itemId)[0] || null);
      if (!prodRecipe || !Array.isArray(prodRecipe.components)) {
        baseTotals[itemId] = (baseTotals[itemId] || 0) + unitsNeeded;
        return;
      }
      const outCount = (prodRecipe.output && prodRecipe.output.count) || prodRecipe.output_count || 1;
      const subCrafts = Math.ceil(unitsNeeded / outCount);
      prodRecipe.components.forEach(sc => {
        expandToBase(sc.id, sc.count * subCrafts);
      });
    }

    const compAreaEl = document.getElementById('componentsArea');
    let compsOut = '';
    compsOut += '<ul class="components-list">';
    recipe.components.forEach(c => {
      const compItem = findItemById(c.id);
      const compImg = (normImgPath(compItem.image || '').replace(/ /g, '%20')) || 'pngs/placeholder.png';
      const neededUnits = c.count * craftsNeeded;

      let subHtml = '';
      const subRecipe = findRecipeFor(c.id) || (findRecipesProducing(c.id)[0] || null);
      if (subRecipe && Array.isArray(subRecipe.components)) {
        const subOut = (subRecipe.output && subRecipe.output.count) || subRecipe.output_count || 1;
        const subCraftsNeeded = Math.ceil(neededUnits / subOut);
        subHtml = subRecipe.components.map(s => {
          const subItem = findItemById(s.id);
          const subImg = (normImgPath(subItem.image || '').replace(/ /g, '%20')) || 'pngs/placeholder.png';
          const subNeeded = s.count * subCraftsNeeded;
          expandToBase(s.id, subNeeded);
          return `<span class="subcomp"><img data-id="${s.id}" class="clickable-img" src="${subImg}" alt="${subItem.name}"><span class="subcount">x${subNeeded}</span></span>`;
        }).join('');
      } else {
        expandToBase(c.id, neededUnits);
      }

      compsOut += `<li><img data-id="${c.id}" class="clickable-img" src="${compImg}" alt="${compItem.name}"><div style="flex:1"><div>${compItem.name}</div><div style="color:#999">x${neededUnits}</div></div>${subHtml ? `<div class="subcomponents">${subHtml}</div>` : ''}</li>`;
    });
    compsOut += '</ul>';
    if (compAreaEl) compAreaEl.innerHTML = compsOut;

    const baseKeys = Object.keys(baseTotals || {});
    let out = '';
    if (baseKeys.length) {
      out += `<div style="margin-top:10px"><strong>Base components (for ${desiredOutputCount} output${desiredOutputCount>1?'s':''}; crafts: ${craftsNeeded})</strong></div>`;
      out += '<div class="base-components">';
      baseKeys.forEach(k => {
        const count = Math.ceil(baseTotals[k]);
        const it = findItemById(k);
        const img = (normImgPath(it.image || '').replace(/ /g, '%20')) || 'pngs/placeholder.png';
        out += `<div class="base-item"><img data-id="${k}" class="clickable-img" src="${img}" alt="${it.name}"><div><div class="base-name">${it.name}</div><div class="base-count">x${count}</div></div></div>`;
      });
      out += '</div>';
    }
    const baseEl = document.getElementById('baseArea');
    if (baseEl) baseEl.innerHTML = out;
  }

  // wire quantity controls
  const qtyInput = document.getElementById('qtyInput');
  const qtyMinus = document.getElementById('qtyMinus');
  const qtyPlus = document.getElementById('qtyPlus');
  function getQty() { return Math.max(1, Math.floor(Number(qtyInput.value) || 1)); }
  qtyMinus.addEventListener('click', () => { qtyInput.value = Math.max(1, getQty() - 1); computeAndRenderBase(getQty()); });
  qtyPlus.addEventListener('click', () => { qtyInput.value = getQty() + 1; computeAndRenderBase(getQty()); });
  qtyInput.addEventListener('change', () => { qtyInput.value = getQty(); computeAndRenderBase(getQty()); });
  // initial render
  computeAndRenderBase(1);

  // make images in modal clickable to open that item's modal
  modalBody.addEventListener('click', (e) => {
    const img = e.target.closest('img[data-id]');
    if (!img) return;
    const id = img.getAttribute('data-id');
    if (!id) return;
    // open the clicked item's modal
    openModalFor(id);
  });
}

function closeModal() {
  modal.classList.add('hidden');
  modalBody.innerHTML = '';
}

itemsEl.addEventListener('click', (e) => {
  const tile = e.target.closest('.item');
  if (!tile) return;
  const id = tile.getAttribute('data-id');
  if (id) openModalFor(id);
});

modalClose.addEventListener('click', closeModal);
modalOverlay.addEventListener('click', closeModal);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

searchEl.addEventListener('input', e => {
  const q = e.target.value.trim().toLowerCase();
  if (!q) renderItems(items);
  else renderItems(items.filter(it => (it.name || it.id).toLowerCase().includes(q)));
});

loadData();

// ----- Add recipe UI -----
const addBtn = document.getElementById('addRecipeBtn');
const exportBtn = document.getElementById('exportBtn');

function slugify(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

function openAddRecipeModal() {
  // build form
  const allItems = items.slice();
  let formHtml = `<div>
    <div class="modal-title">Create Recipe</div>
    <div class="form-row"><label>Name</label><input id="newName" class="form-input"/></div>
    <div class="form-row"><label>PNG</label><input id="newImage" type="file" accept="image/*"/></div>
    <div class="form-row"><label>Output count</label><input id="newOutputCount" type="number" min="1" value="1"/></div>
    <div style="margin-top:8px"><strong>Components</strong></div>
    <div class="components-rows" id="componentsRows"></div>
    <div style="margin-top:8px"><button id="addCompRow" class="small-btn">Add component</button></div>
    <div style="margin-top:12px;display:flex;gap:8px;justify-content:flex-end;"><button id="saveRecipe" class="small-btn">Save</button><button id="cancelSave" class="small-btn">Cancel</button></div>
  </div>`;

  modalBody.innerHTML = formHtml;
  modal.classList.remove('hidden');

  const componentsRows = document.getElementById('componentsRows');
  function addCompRow(prefId) {
    const sel = document.createElement('select');
    sel.innerHTML = allItems.map(it => `<option value="${it.id}">${it.name}</option>`).join('');
    if (prefId) sel.value = prefId;

    const imgEl = document.createElement('img');
    imgEl.className = 'comp-preview';
    // set initial preview src
    const initialItem = findItemById(sel.value);
    const initialImgRaw = (initialItem.image || '');
    imgEl.src = (initialImgRaw && initialImgRaw.startsWith('data:')) ? initialImgRaw : normImgPath(initialImgRaw).replace(/ /g, '%20');

    sel.addEventListener('change', () => {
      const it = findItemById(sel.value);
      const raw = (it.image || '');
      imgEl.src = (raw && raw.startsWith('data:')) ? raw : normImgPath(raw).replace(/ /g, '%20');
    });

    const cnt = document.createElement('input'); cnt.type = 'number'; cnt.min = 0; cnt.value = 0; cnt.style.width = '70px';
    const remove = document.createElement('button'); remove.textContent = '✕'; remove.className = 'small-btn';
    const row = document.createElement('div'); row.className = 'comp-row';
    row.appendChild(imgEl);
    row.appendChild(sel);
    row.appendChild(cnt);
    row.appendChild(remove);
    remove.addEventListener('click', () => row.remove());
    componentsRows.appendChild(row);
  }

  document.getElementById('addCompRow').addEventListener('click', () => addCompRow());

  document.getElementById('cancelSave').addEventListener('click', () => { modal.classList.add('hidden'); modalBody.innerHTML = ''; });

  document.getElementById('saveRecipe').addEventListener('click', async () => {
    const name = document.getElementById('newName').value.trim();
    if (!name) return alert('Enter a name');
    const id = slugify(name);
    const outCount = Math.max(1, parseInt(document.getElementById('newOutputCount').value || '1', 10));
    const compNodes = Array.from(componentsRows.querySelectorAll('.comp-row'));
    // allow zero components (empty recipes) and component counts of 0
    const components = compNodes.map(r => {
      const sel = r.querySelector('select');
      const num = r.querySelector('input[type="number"]');
      return { id: sel ? sel.value : '', count: Math.max(0, parseInt((num && num.value) || '0', 10)) };
    }).filter(c => c.id);

    const fileInput = document.getElementById('newImage');
    let imgData = '';
    if (fileInput.files && fileInput.files[0]) {
      imgData = await new Promise((res) => {
        const fr = new FileReader(); fr.onload = e => res(e.target.result); fr.readAsDataURL(fileInput.files[0]);
      });
    }

    // create recipe object
    const recipeObj = {
      id: id,
      name: name,
      components: components,
      time_seconds: 0,
      output: { id: id, count: outCount },
      image: imgData || ''
    };
    recipes.push(recipeObj);

    // create item entry so it appears in item list
    const itemObj = { id: id, name: name, type: 'product', image: imgData || '' };
    items.push(itemObj);

    // persist to localStorage
    try { localStorage.setItem('rmc_items', JSON.stringify(items)); localStorage.setItem('rmc_recipes', JSON.stringify(recipes)); } catch (e) { /* ignore */ }

    renderItems(items);
    modal.classList.add('hidden'); modalBody.innerHTML = '';
  });

  // seed with one component row
  addCompRow();
}

addBtn.addEventListener('click', openAddRecipeModal);

exportBtn.addEventListener('click', () => {
  const data = { items: items, recipes: recipes };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'rmc_export.json'; a.click(); URL.revokeObjectURL(url);
});

// localStorage merging is handled inside loadData()

