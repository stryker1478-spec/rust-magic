const itemsEl = document.getElementById('items');
const searchEl = document.getElementById('search');
const modal = document.getElementById('modal');
const modalBody = document.getElementById('modalBody');
const modalClose = document.getElementById('modalClose');
const modalOverlay = document.getElementById('modalOverlay');

let items = [];
let recipes = [];

function loadData() {
  Promise.all([
    fetch('data/items.json').then(r => r.json()),
    fetch('data/recipes.json').then(r => r.json())
  ]).then(([itemsData, recipesData]) => {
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

    console.log('loadData: items count =', items.length, 'recipes count =', recipes.length);
    renderItems(items);
  }).catch(err => {
    itemsEl.innerHTML = '<div class="error">Failed to load data files</div>';
    console.error(err);
  });
}

function renderItems(list) {
  if (!list || !list.length) {
    itemsEl.innerHTML = '<div class="empty">No items found</div>';
    return;
  }
  itemsEl.innerHTML = list.map(it => {
    const raw = it.image || '';
    const safeImg = (raw && raw.startsWith('data:')) ? raw : ((raw || 'pngs/placeholder.png').replace(/ /g, '%20'));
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
  const imgRaw = (item.image || recipe && recipe.image) || '';
  const imgPath = imgRaw.replace(/^public\//, '');
  const safeImg = (imgPath || '../pngs/placeholder.png').replace(/ /g, '%20');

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
    compsOut += '<ul class="components-list'