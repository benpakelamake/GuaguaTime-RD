/* ================================================================
   GuaguaTime RD — app.js
   Carga datos desde archivos .json y orquesta toda la lógica.
   ================================================================ */

'use strict';

/* ================================================================
   DATA — Contenedor global (se llena con fetch en initData)
   ================================================================ */
const DATA = {
  sectores:    [],
  tramos:      [],
  tramosBidi:  [],
  condiciones: {},
  adj:         {},
};

/**
 * Carga los tres archivos JSON en paralelo y construye
 * las estructuras derivadas (tramos bidireccionales + lista de adyacencia).
 * @returns {Promise<void>}
 */
async function initData() {
  const [sectores, tramos, condiciones] = await Promise.all([
    fetch('sectores.json').then(r => { if (!r.ok) throw new Error(`sectores.json: ${r.status}`); return r.json(); }),
    fetch('tramos.json').then(r =>   { if (!r.ok) throw new Error(`tramos.json: ${r.status}`);   return r.json(); }),
    fetch('condiciones.json').then(r =>{ if (!r.ok) throw new Error(`condiciones.json: ${r.status}`); return r.json(); }),
  ]);

  DATA.sectores    = sectores;
  DATA.tramos      = tramos;
  DATA.condiciones = condiciones;

  // Construir tramos bidireccionales
  DATA.tramosBidi = [];
  tramos.forEach(t => {
    DATA.tramosBidi.push(t);
    DATA.tramosBidi.push({ ...t, id: t.id + '_r', origen: t.destino, destino: t.origen });
  });

  // Construir lista de adyacencia
  DATA.adj = {};
  sectores.forEach(s => { DATA.adj[s.id] = []; });
  DATA.tramosBidi.forEach(t => {
    if (DATA.adj[t.origen]) DATA.adj[t.origen].push(t);
  });
}

/* ================================================================
   ROUTER — BFS para encontrar rutas (máx. 2 transbordos = 3 tramos)
   ================================================================ */
const Router = {
  findRoutes(origenId, destinoId, maxHops = 3) {
    if (origenId === destinoId) return [];
    const results = [];
    const queue = [{ node: origenId, path: [], visited: new Set([origenId]) }];

    while (queue.length > 0) {
      const { node, path, visited } = queue.shift();
      if (node === destinoId && path.length > 0) {
        results.push(path);
        continue;
      }
      if (path.length >= maxHops) continue;

      (DATA.adj[node] || []).forEach(tramo => {
        if (!visited.has(tramo.destino)) {
          const v2 = new Set(visited);
          v2.add(tramo.destino);
          queue.push({ node: tramo.destino, path: [...path, tramo], visited: v2 });
        }
      });
    }

    return results.map(tramos => ({
      tramos,
      tiempo_base: tramos.reduce((s, t) => s + t.tiempo_min, 0),
      costo_base:  tramos.reduce((s, t) => s + t.costo, 0),
      transbordos: tramos.length - 1,
    }));
  },
};

/* ================================================================
   CALCULATOR — Aplicar condiciones activas
   Reglas:
     Tiempo_total = ROUND( Tiempo_base × Π(1 + cond.tiempo_pct/100) )
     Costo_total  = Costo_base + Σ cond.costo_extra
   ================================================================ */
const Calculator = {
  apply(route, activeConds) {
    let tiempo = route.tiempo_base;
    let costo  = route.costo_base;

    activeConds.forEach(id => {
      const c = DATA.condiciones[id];
      if (c) {
        tiempo *= 1 + c.tiempo_pct / 100;   // multiplicativo en cascada
        costo  += c.costo_extra;             // aditivo por condición
      }
    });

    return {
      ...route,
      tiempo_total: Math.round(tiempo),
      costo_total:  costo,
    };
  },
};

/* ================================================================
   STORE — localStorage para favoritos
   ================================================================ */
const Store = {
  KEY: 'guaguatime_favs',

  getAll() {
    try { return JSON.parse(localStorage.getItem(this.KEY) || '[]'); }
    catch { return []; }
  },

  save(fav) {
    const all = this.getAll();
    if (all.some(f => f.origen === fav.origen && f.destino === fav.destino && f.key === fav.key)) return false;
    all.push({ ...fav, ts: Date.now() });
    localStorage.setItem(this.KEY, JSON.stringify(all));
    return true;
  },

  remove(origen, destino, key) {
    const all = this.getAll().filter(
      f => !(f.origen === origen && f.destino === destino && f.key === key)
    );
    localStorage.setItem(this.KEY, JSON.stringify(all));
  },

  has(origen, destino, key) {
    return this.getAll().some(f => f.origen === origen && f.destino === destino && f.key === key);
  },
};

/* ================================================================
   I18N — Diccionario ES / EN
   ================================================================ */
const I18N = {
  lang: 'es',

  dict: {
    es: {
      alerts_label:'⚠️ Condiciones:', lluvia:'Lluvia', hora_pico:'Hora pico', paro:'Paro / Huelga',
      plan_route:'Planificar Ruta', origin_lbl:'Origen', dest_lbl:'Destino',
      select_ph:'Selecciona un sector...', swap_lbl:'Intercambiar origen/destino',
      search_btn:'Buscar Rutas', cond_title:'Condiciones Activas',
      no_cond:'Sin condiciones activas. Tiempos y costos normales.',
      legend_title:'Leyenda', t_guagua:'Guagua', t_concho:'Concho',
      t_carro:'Carro Público', t_moto:'Motoconcho',
      calc_title:'Reglas de cálculo:',
      calc_rule1:'⏱ Tiempo = Σ tramos × (1 + %condición)',
      calc_rule2:'💰 Costo = Σ tramos + Σ extras por condición',
      tab_routes:'Rutas', tab_map:'Mapa', tab_favs:'Favoritos',
      empty_search:'Selecciona origen y destino para ver rutas disponibles.',
      empty_favs:'No tienes rutas favoritas. Guarda una con ⭐.',
      map_note:'Mapa esquemático — posiciones aproximadas. Haz clic en un nodo para seleccionarlo.',
      footer1:'Simulador educativo de transporte público dominicano.',
      footer2:'Tiempos y costos son estimados. No representa tarifas ni horarios oficiales.',
      sort_lbl:'Ordenar por:', sort_time:'⏱ Tiempo', sort_cost:'💰 Costo', sort_trans:'🔄 Transbordos',
      best_badge:'✦ MEJOR', direct:'Directo', transfers_one:'1 transbordo',
      transfers_n:'transbordos', min_lbl:'min', cost_lbl:'costo',
      show_map:'🗺️ Mapa', save_btn:'⭐ Guardar', saved_btn:'✓ Guardado',
      no_routes:'No se encontraron rutas. Intenta con sectores más cercanos.',
      loading:'Buscando rutas...', use_btn:'Usar', remove_btn:'✕',
      cond_more_time:'tiempo adicional', cond_more_cost:'costo extra',
    },
    en: {
      alerts_label:'⚠️ Conditions:', lluvia:'Rain', hora_pico:'Rush Hour', paro:'Strike',
      plan_route:'Plan Route', origin_lbl:'Origin', dest_lbl:'Destination',
      select_ph:'Select a sector...', swap_lbl:'Swap origin/destination',
      search_btn:'Search Routes', cond_title:'Active Conditions',
      no_cond:'No active conditions. Times and costs are normal.',
      legend_title:'Legend', t_guagua:'Guagua (Bus)', t_concho:'Concho',
      t_carro:'Shared Car', t_moto:'Motoconcho',
      calc_title:'Calculation rules:',
      calc_rule1:'⏱ Time = Σ segments × (1 + %condition)',
      calc_rule2:'💰 Cost = Σ segments + Σ condition extras',
      tab_routes:'Routes', tab_map:'Map', tab_favs:'Favorites',
      empty_search:'Select origin and destination to see available routes.',
      empty_favs:"No favorite routes saved. Search and save one with ⭐.",
      map_note:'Schematic map — positions are approximate. Click a node to select it.',
      footer1:'Educational Dominican public transport simulator.',
      footer2:'Times and costs are estimates. Does not represent official fares or schedules.',
      sort_lbl:'Sort by:', sort_time:'⏱ Time', sort_cost:'💰 Cost', sort_trans:'🔄 Transfers',
      best_badge:'✦ BEST', direct:'Direct', transfers_one:'1 transfer',
      transfers_n:'transfers', min_lbl:'min', cost_lbl:'cost',
      show_map:'🗺️ Map', save_btn:'⭐ Save', saved_btn:'✓ Saved',
      no_routes:'No routes found. Try nearby sectors.',
      loading:'Searching routes...', use_btn:'Use', remove_btn:'✕',
      cond_more_time:'extra time', cond_more_cost:'extra cost',
    },
  },

  t(k) { return (this.dict[this.lang] || this.dict.es)[k] || this.dict.es[k] || k; },

  toggle() {
    this.lang = this.lang === 'es' ? 'en' : 'es';
    document.documentElement.lang = this.lang;
    document.getElementById('lang-btn').textContent = this.lang === 'es' ? 'EN' : 'ES';
    this.applyAll();
    document.getElementById('hd-sub').textContent =
      this.lang === 'es' ? 'Transporte Público Dominicano' : 'Dominican Public Transport';
  },

  applyAll() {
    document.querySelectorAll('[data-i18n]').forEach(el => {
      el.textContent = this.t(el.dataset.i18n);
    });
    document.querySelectorAll('[data-i18n-ph]').forEach(el => {
      el.placeholder = this.t(el.dataset.i18nPh);
    });
  },
};

/* ================================================================
   MAP MODULE — SVG esquemático
   ================================================================ */
const MapMod = {
  render(highlightTramos = []) {
    const svg = document.getElementById('route-map');
    const hiIds   = new Set(highlightTramos.map(t => t.id.replace(/_r$/, '')));
    const hasHi   = highlightTramos.length > 0;
    const hiNodes = new Set();

    if (hasHi) highlightTramos.forEach(t => { hiNodes.add(t.origen); hiNodes.add(t.destino); });

    const colorMap = {
      guagua:        '#006847',
      concho:        '#B45309',
      carro_publico: '#1D4ED8',
      motoconcho:    '#B91C1C',
    };

    let edges = '';
    let nodes = '';

    // Aristas
    DATA.tramos.forEach(t => {
      const from = DATA.sectores.find(s => s.id === t.origen);
      const to   = DATA.sectores.find(s => s.id === t.destino);
      if (!from || !to) return;
      const isHi   = hiIds.has(t.id);
      const opacity = hasHi ? (isHi ? '1' : '.12') : '.55';
      const sw      = isHi ? '3' : '1.8';
      const col     = colorMap[t.tipo] || '#888';
      const dash    = t.tipo === 'motoconcho' ? '4,3' : 'none';
      edges += `<line x1="${from.x}" y1="${from.y}" x2="${to.x}" y2="${to.y}"
        stroke="${col}" stroke-width="${sw}" opacity="${opacity}"
        stroke-linecap="round" stroke-dasharray="${dash}"/>`;
    });

    // Nodos
    DATA.sectores.forEach(s => {
      const onPath = hiNodes.has(s.id);
      const fill   = onPath ? '#006847' : '#94A3B8';
      const r      = onPath ? '7' : '5';
      const stroke = onPath ? '#FFFFFF'
        : (document.documentElement.dataset.theme === 'dark' ? '#1D2E23' : '#FFFFFF');
      const fw     = onPath ? '700' : '400';
      const anchor = s.x > 380 ? 'end' : 'start';
      const tx     = anchor === 'end' ? s.x - 10 : s.x + 10;
      const label  = s.nombre
        .replace('Zona ', '').replace('Av. ', '').replace('Ensanche ', '')
        .replace(' Autopista', '').replace('/ V. Duarte', '')
        .replace(' Consuelo', '').replace('Arroyo ', '')
        .replace('Villa ', 'V. ').split('/')[0].trim();

      nodes += `
        <g class="map-node" data-id="${s.id}" style="cursor:pointer">
          <circle cx="${s.x}" cy="${s.y}" r="${parseFloat(r) + 4}" fill="transparent"/>
          <circle cx="${s.x}" cy="${s.y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>
          <text x="${tx}" y="${s.y + 3}" text-anchor="${anchor}"
            font-size="7.5" font-family="Trebuchet MS, sans-serif"
            font-weight="${fw}" fill="currentColor" opacity="${onPath ? 1 : 0.7}">
            ${label}
          </text>
        </g>`;
    });

    svg.innerHTML = edges + nodes;

    // Clic en nodo → prellenar campos
    svg.querySelectorAll('.map-node').forEach(node => {
      node.addEventListener('click', () => {
        const id  = node.dataset.id;
        const sec = DATA.sectores.find(s => s.id === id);
        if (!sec) return;
        if (!State.origenId) {
          document.getElementById('origen-input').value = sec.nombre;
          State.origenId = id;
        } else if (!State.destinoId && id !== State.origenId) {
          document.getElementById('destino-input').value = sec.nombre;
          State.destinoId = id;
        }
      });
    });
  },
};

/* ================================================================
   STATE
   ================================================================ */
const State = {
  origenId:    null,
  destinoId:   null,
  activeConds: new Set(),
  sortBy:      'tiempo',
  routes:      [],
  currentTab:  'results',
};

/* ================================================================
   AUTOCOMPLETE — debounce + listado de sectores
   ================================================================ */
function debounce(fn, ms) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), ms); };
}

function setupAC(inputId, listId, onPick) {
  const input = document.getElementById(inputId);
  const list  = document.getElementById(listId);

  function showItems(items) {
    if (!items.length) { list.style.display = 'none'; return; }
    list.innerHTML = items.map(s =>
      `<div class="ac-item" data-id="${s.id}" data-nombre="${s.nombre}">
        <span class="ac-icon">📍</span>${s.nombre}
      </div>`
    ).join('');
    list.style.display = 'block';
    list.querySelectorAll('.ac-item').forEach(item => {
      item.addEventListener('mousedown', e => {
        e.preventDefault();
        input.value = item.dataset.nombre;
        onPick(item.dataset.id);
        list.style.display = 'none';
      });
    });
  }

  const doSearch = debounce(q => {
    const lq   = q.trim().toLowerCase();
    const hits = lq
      ? DATA.sectores.filter(s => s.nombre.toLowerCase().includes(lq))
      : DATA.sectores;
    showItems(hits.slice(0, 10));
  }, 180);

  input.addEventListener('input',  () => { onPick(null); doSearch(input.value); });
  input.addEventListener('focus',  () => doSearch(input.value));
  input.addEventListener('blur',   () => setTimeout(() => { list.style.display = 'none'; }, 200));
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { list.style.display = 'none'; UI.search(); }
  });
}

/* ================================================================
   UI — Capa de presentación
   ================================================================ */
const UI = {
  init() {
    setupAC('origen-input',  'origen-list',  id => { State.origenId  = id; });
    setupAC('destino-input', 'destino-list', id => { State.destinoId = id; });

    document.getElementById('swap-btn').addEventListener('click', this.swap);
    document.getElementById('search-btn').addEventListener('click', () => this.search());

    document.querySelectorAll('.cond-chip').forEach(c =>
      c.addEventListener('click', () => this.toggleCond(c.dataset.condition, c))
    );
    document.querySelectorAll('.tab-btn').forEach(b =>
      b.addEventListener('click', () => this.switchTab(b.dataset.tab))
    );
    document.getElementById('lang-btn').addEventListener('click', () => I18N.toggle());

    this.initTheme();
    MapMod.render();
    this.renderFavs();
    this.updateFavCount();
  },

  swap() {
    const oI = document.getElementById('origen-input');
    const dI = document.getElementById('destino-input');
    [oI.value, dI.value] = [dI.value, oI.value];
    [State.origenId, State.destinoId] = [State.destinoId, State.origenId];
  },

  search() {
    // Fuzzy match si el usuario escribió sin seleccionar del AC
    if (!State.origenId) {
      const v = document.getElementById('origen-input').value.toLowerCase();
      const m = DATA.sectores.find(s => s.nombre.toLowerCase().includes(v));
      if (m) { State.origenId = m.id; document.getElementById('origen-input').value = m.nombre; }
    }
    if (!State.destinoId) {
      const v = document.getElementById('destino-input').value.toLowerCase();
      const m = DATA.sectores.find(s => s.nombre.toLowerCase().includes(v));
      if (m) { State.destinoId = m.id; document.getElementById('destino-input').value = m.nombre; }
    }
    if (!State.origenId || !State.destinoId || State.origenId === State.destinoId) return;

    document.getElementById('results-container').innerHTML =
      `<div class="loading"><div class="spin"></div>${I18N.t('loading')}</div>`;
    this.switchTab('results');

    // setTimeout para dejar que el spinner se renderice antes del cálculo
    setTimeout(() => {
      const raw = Router.findRoutes(State.origenId, State.destinoId);
      State.routes = raw.map(r => Calculator.apply(r, Array.from(State.activeConds)));
      this.renderResults();
    }, 280);
  },

  toggleCond(id, chip) {
    if (State.activeConds.has(id)) {
      State.activeConds.delete(id);
      chip.classList.remove('active');
    } else {
      State.activeConds.add(id);
      chip.classList.add('active');
    }
    this.renderCondSummary();
    // Recalcular si ya hay resultados
    if (State.origenId && State.destinoId) this.search();
  },

  renderCondSummary() {
    const body   = document.getElementById('cond-summary-body');
    const active = Array.from(State.activeConds);
    if (!active.length) {
      body.innerHTML = `<p style="font-size:.82rem; color:var(--c-muted)">${I18N.t('no_cond')}</p>`;
      return;
    }
    body.innerHTML = active.map(id => {
      const c    = DATA.condiciones[id];
      const name = I18N.lang === 'en' ? c.nombreEn : c.nombre;
      return `<div class="cond-summary-item">
        <span class="cond-emoji">${c.emoji}</span>
        <div class="cond-info">
          <strong>${name}</strong>
          <span>+${c.tiempo_pct}% ${I18N.t('cond_more_time')}${c.costo_extra > 0 ? ` · +RD$${c.costo_extra} ${I18N.t('cond_more_cost')}` : ''}</span>
        </div>
      </div>`;
    }).join('');
  },

  switchTab(id) {
    State.currentTab = id;
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === id));
    document.getElementById('tab-results').style.display   = id === 'results'   ? '' : 'none';
    document.getElementById('tab-map').style.display       = id === 'map'       ? '' : 'none';
    document.getElementById('tab-favorites').style.display = id === 'favorites' ? '' : 'none';
    if (id === 'favorites') this.renderFavs();
  },

  sorted() {
    const s = [...State.routes];
    if      (State.sortBy === 'tiempo')      s.sort((a, b) => a.tiempo_total - b.tiempo_total);
    else if (State.sortBy === 'costo')       s.sort((a, b) => a.costo_total  - b.costo_total);
    else if (State.sortBy === 'transbordos') s.sort((a, b) => a.transbordos  - b.transbordos);
    return s;
  },

  transTxt(n) {
    if (n === 0) return I18N.t('direct');
    if (n === 1) return I18N.t('transfers_one');
    return `${n} ${I18N.t('transfers_n')}`;
  },

  icon(tipo) {
    return { guagua:'🚌', concho:'🚗', carro_publico:'🚙', motoconcho:'🏍️' }[tipo] || '🚌';
  },

  sectorName(id) {
    return (DATA.sectores.find(s => s.id === id) || {}).nombre || id;
  },

  renderResults() {
    const cnt    = document.getElementById('results-container');
    const sorted = this.sorted();

    // Actualizar contador de la pestaña
    const rc = document.getElementById('results-count');
    if (sorted.length > 0) { rc.textContent = sorted.length; rc.style.display = ''; }
    else rc.style.display = 'none';

    if (!sorted.length) {
      cnt.innerHTML = `<div class="empty-state"><div class="e-icon">🤔</div><p>${I18N.t('no_routes')}</p></div>`;
      return;
    }

    const oNom       = this.sectorName(State.origenId);
    const dNom       = this.sectorName(State.destinoId);
    const condActive = Array.from(State.activeConds);

    let html = `
      <div class="result-summary">
        <div>
          <div class="result-title">📍 ${oNom} → 🏁 ${dNom}</div>
          <div class="result-sub">${sorted.length} ruta${sorted.length !== 1 ? 's' : ''} encontrada${sorted.length !== 1 ? 's' : ''}</div>
        </div>
      </div>`;

    if (condActive.length) {
      html += `<div class="cond-badges">`;
      condActive.forEach(id => {
        const c = DATA.condiciones[id];
        html += `<span class="cond-badge ${id}">${c.emoji} ${I18N.lang === 'en' ? c.nombreEn : c.nombre} +${c.tiempo_pct}%</span>`;
      });
      html += `</div>`;
    }

    html += `<div class="sort-bar">
      <label>${I18N.t('sort_lbl')}</label>
      <button class="sort-btn${State.sortBy === 'tiempo'      ? ' active' : ''}" data-sort="tiempo">${I18N.t('sort_time')}</button>
      <button class="sort-btn${State.sortBy === 'costo'       ? ' active' : ''}" data-sort="costo">${I18N.t('sort_cost')}</button>
      <button class="sort-btn${State.sortBy === 'transbordos' ? ' active' : ''}" data-sort="transbordos">${I18N.t('sort_trans')}</button>
    </div>`;

    sorted.forEach((route, i) => {
      const isBest    = i === 0;
      const key       = route.tramos.map(t => t.tipo).join('-');
      const isSaved   = Store.has(State.origenId, State.destinoId, key);
      const hasCond   = condActive.length > 0 && route.tiempo_total !== route.tiempo_base;

      // Chips de pasos
      let stepsHtml = '';
      route.tramos.forEach((t, idx) => {
        const fromSh = this.sectorName(t.origen).split(' ').slice(0, 2).join(' ');
        if (idx > 0) stepsHtml += `<span class="step-arr">→</span>`;
        stepsHtml += `<span class="step-chip ${t.tipo}">${this.icon(t.tipo)} ${fromSh}</span>`;
      });
      const lastSh = this.sectorName(route.tramos[route.tramos.length - 1].destino).split(' ').slice(0, 2).join(' ');
      stepsHtml += `<span class="step-arr">→</span><span class="step-dest">🏁 ${lastSh}</span>`;

      html += `
        <div class="route-card${isBest ? ' best' : ''}" data-ridx="${i}">
          <div class="route-card__top">
            <div class="route-card__labels">
              ${isBest ? `<span class="best-badge">${I18N.t('best_badge')}</span>` : ''}
              <span class="route-tag">${this.transTxt(route.transbordos)}</span>
            </div>
            <div class="route-card__stats">
              <div class="rstat">
                ${hasCond ? `<div class="rstat__base">${route.tiempo_base} ${I18N.t('min_lbl')}</div>` : ''}
                <div class="rstat__val">${route.tiempo_total}</div>
                <div class="rstat__lbl">${I18N.t('min_lbl')}</div>
              </div>
              <div class="rstat">
                ${condActive.some(id => DATA.condiciones[id].costo_extra > 0)
                  ? `<div class="rstat__base">RD$${route.costo_base}</div>` : ''}
                <div class="rstat__val" style="font-size:1rem">RD$${route.costo_total}</div>
                <div class="rstat__lbl">${I18N.t('cost_lbl')}</div>
              </div>
            </div>
          </div>
          <div class="route-steps">${stepsHtml}</div>
          <div class="route-card__btns">
            <button class="btn-sm ghost map-btn" data-ridx="${i}">${I18N.t('show_map')}</button>
            <button class="btn-sm ${isSaved ? 'saved' : 'ghost'} save-btn"
              data-o="${State.origenId}" data-d="${State.destinoId}" data-k="${key}"
              data-onom="${oNom}" data-dnom="${dNom}"
              data-ti="${route.tiempo_total}" data-co="${route.costo_total}">
              ${isSaved ? I18N.t('saved_btn') : I18N.t('save_btn')}
            </button>
          </div>
        </div>`;
    });

    cnt.innerHTML = html;

    // Botones de ordenamiento
    cnt.querySelectorAll('.sort-btn').forEach(b => {
      b.addEventListener('click', () => { State.sortBy = b.dataset.sort; this.renderResults(); });
    });

    // Botones de guardar
    cnt.querySelectorAll('.save-btn').forEach(b => {
      b.addEventListener('click', () => {
        if (Store.save({
          origen: b.dataset.o, destino: b.dataset.d, key: b.dataset.k,
          origenNom: b.dataset.onom, destinoNom: b.dataset.dnom,
          tiempo: +b.dataset.ti, costo: +b.dataset.co,
        })) {
          b.textContent = I18N.t('saved_btn');
          b.className   = 'btn-sm saved save-btn';
          this.updateFavCount();
        }
      });
    });

    // Botones de mapa
    cnt.querySelectorAll('.map-btn').forEach(b => {
      b.addEventListener('click', () => {
        MapMod.render(sorted[+b.dataset.ridx].tramos);
        this.switchTab('map');
      });
    });
  },

  renderFavs() {
    const cnt  = document.getElementById('favs-container');
    const favs = Store.getAll().sort((a, b) => b.ts - a.ts);

    if (!favs.length) {
      cnt.innerHTML = `<div class="empty-state"><div class="e-icon">⭐</div><p>${I18N.t('empty_favs')}</p></div>`;
      return;
    }

    cnt.innerHTML = favs.map(f => `
      <div class="fav-item">
        <div>
          <div class="fav-route-name">📍 ${f.origenNom} → 🏁 ${f.destinoNom}</div>
          <div class="fav-meta">⏱ ${f.tiempo} min · 💰 RD$${f.costo}</div>
        </div>
        <div class="fav-btns">
          <button class="btn-sm ghost fav-use"
            data-o="${f.origen}" data-d="${f.destino}"
            data-onom="${f.origenNom}" data-dnom="${f.destinoNom}">
            ${I18N.t('use_btn')}
          </button>
          <button class="btn-sm ghost fav-del"
            data-o="${f.origen}" data-d="${f.destino}" data-k="${f.key}"
            style="border-color:var(--c-red);color:var(--c-red)">
            ${I18N.t('remove_btn')}
          </button>
        </div>
      </div>`
    ).join('');

    cnt.querySelectorAll('.fav-use').forEach(b => {
      b.addEventListener('click', () => {
        document.getElementById('origen-input').value  = b.dataset.onom;
        document.getElementById('destino-input').value = b.dataset.dnom;
        State.origenId  = b.dataset.o;
        State.destinoId = b.dataset.d;
        this.switchTab('results');
        this.search();
      });
    });

    cnt.querySelectorAll('.fav-del').forEach(b => {
      b.addEventListener('click', () => {
        Store.remove(b.dataset.o, b.dataset.d, b.dataset.k);
        this.renderFavs();
        this.updateFavCount();
      });
    });
  },

  updateFavCount() {
    document.getElementById('favs-count').textContent = Store.getAll().length;
  },

  initTheme() {
    const btn    = document.getElementById('theme-btn');
    const stored = localStorage.getItem('guaguatime_theme');
    if (stored) {
      document.documentElement.dataset.theme = stored;
      btn.textContent = stored === 'dark' ? '☀️' : '🌙';
    }
    btn.addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      btn.textContent = next === 'dark' ? '☀️' : '🌙';
      localStorage.setItem('guaguatime_theme', next);
      MapMod.render();
    });
  },
};

/* ================================================================
   BOOT — Carga datos y arranca la UI
   ================================================================ */
document.addEventListener('DOMContentLoaded', async () => {
  try {
    await initData();          // 1. Fetch de los tres JSON en paralelo
    I18N.applyAll();           // 2. Traducción inicial
    UI.init();                 // 3. Eventos e interfaz
  } catch (err) {
    console.error('Error al cargar los datos:', err);
    document.getElementById('results-container').innerHTML = `
      <div class="empty-state">
        <div class="e-icon">⚠️</div>
        <p><strong>Error al cargar los datos.</strong><br>
        Asegúrate de usar un servidor local (python -m http.server) y de que la carpeta <code>data/</code> exista junto a <code>index.html</code>.</p>
      </div>`;
  }
  
});
