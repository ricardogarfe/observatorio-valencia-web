const Observatorio = (() => {
  const files = new Map();
  function load(path) {
    if (!files.has(path)) {
      const request = fetch(path, {cache:'no-cache'}).then(response => {
        if (!response.ok) throw new Error(path);
        return response.json();
      });
      files.set(path,request);
    }
    return files.get(path);
  }

  const nav = document.querySelector('.site-nav');
  const bar = document.createElement('div');
  bar.className = 'scope';
  bar.innerHTML = `<label>Distrito<select id="scope-district"></select></label>
    <label>Barrio<select id="scope-area"></select></label>
    <label>Padrón desde<select id="scope-from"></select></label>
    <label>Hasta<select id="scope-to"></select></label>
    <label>Anuario de obras<select id="scope-year"></select></label>
    <button type="button">Restablecer</button>
    <a href="resumen.html">Ver ficha territorial →</a>`;
  nav.after(bar);
  if (location.pathname.endsWith('/resumen.html')) bar.querySelector('a').remove();
  const [district,area,start,end,year] = bar.querySelectorAll('select');
  const query = new URLSearchParams(location.search);
  const listeners = [];
  let state = {};
  let districts, areas, years, periods;
  function choices(control, items, selected) {
    control.replaceChildren(...items.map(([id,label]) => new Option(label,id)));
    if (items.some(([id]) => id === selected)) control.value = selected;
  }
  function link(path) {
    const url = new URL(path,location.href);
    const params = {distrito:state.d,barrio:state.b,desde:state.from,hasta:state.to,anio:state.year};
    for (const [name,value] of Object.entries(params)) {
      if (value) url.searchParams.set(name,value);
      else url.searchParams.delete(name);
    }
    return url.href;
  }
  function set(change, origin) {
    const next = {...state,...change};
    if ('d' in change && !('b' in change)) next.b = 0;
    if (next.b && areas.has(next.b)) next.d = areas.get(next.b).distrito_id;
    else next.b = 0;
    if (!districts.has(next.d)) next.d = 0;
    if (!years.slice(0,-1).includes(next.from)) {
      next.from = years.slice(0,-1).includes(periods[0]) ? periods[0] : years[0];
    }
    if (!years.includes(next.to) || next.to <= next.from) next.to = years.at(-1);
    if (!periods.includes(next.year)) next.year = periods.at(-1);
    state = next;
    district.value = state.d;
    choices(area,[[0,'Todos los barrios'],...[...areas].filter(([,row]) => !state.d || row.distrito_id === state.d)
      .map(([id,row]) => [id,row.nombre])],state.b);
    start.value = state.from;
    choices(end,years.filter(y => y > state.from).map(y => [y,y]),state.to);
    year.value = state.year;
    history.replaceState(null,'',link(location.href));
    for (const anchor of document.querySelectorAll('a[href*=".html"]')) {
      if (!anchor.dataset.city && anchor.origin === location.origin) anchor.href = link(anchor.href);
    }
    listeners.forEach(fn => fn(state,origin));
  }
  const ready = Promise.all([load('datos_obras.json'),load('datos_analisis.json')]).then(([works,history]) => {
    districts = new Map(works.licencias.filter(r => r.distrito_id).map(r => [r.distrito_id,r.territorio]));
    areas = new Map(history.padron.filter(r => r.codigo_barrio).sort((a,b) => a.nombre.localeCompare(b.nombre,'es')).map(r => [r.codigo_barrio,r]));
    years = [...new Set(history.padron.map(r => r.anio))].sort();
    periods = works.anuario_fuentes.map(r => r.periodo).sort();
    choices(district,[[0,'València · todos'],...[...districts].sort((a,b) => a[0]-b[0])]);
    choices(start,years.slice(0,-1).map(y => [y,y]));
    choices(year,periods.map(y => [y,y]));
    set({d:+query.get('distrito'),b:+query.get('barrio'),from:+query.get('desde'),to:+query.get('hasta'),year:+query.get('anio')});
    district.onchange = () => set({d:+district.value});
    area.onchange = () => set({b:+area.value});
    start.onchange = () => set({from:+start.value});
    end.onchange = () => set({to:+end.value});
    year.onchange = () => set({year:+year.value},'annual');
    bar.querySelector('button').onclick = () => set({d:0,b:0,from:0,to:years.at(-1),year:periods.at(-1)},'reset');
    return {works,history,districts,areas,years,periods};
  });
  ready.catch(() => { bar.textContent = 'Selección territorial no disponible. Recarga la página para volver a intentarlo.'; });
  function subscribe(fn) {
    ready.then(() => { listeners.push(fn); fn(state); });
  }
  function housingPermits(stock,year,district) {
    const rows = stock?.licencias[year];
    if (!rows) return null;
    return district ? rows[district] : Object.values(rows).reduce((sum,value) => sum+value,0);
  }
  function catavType(label) {
    const type = label?.trim() || 'Sin clasificar';
    return type === 'PENSION' ? 'PENSIÓN' : type;
  }
  function projects(data) {
    return data.revisiones.flatMap(review => review.casos.map(item => ({
      ...item, distrito:review.distrito, distrito_id:review.distrito_id, periodo:review.periodo,
      corte:item.corte ?? review.corte ?? data.corte
    })));
  }
  function profiles({history,works,areas,districts},geo,university) {
    const properties = new Map(geo?.features.map(({properties:p}) => [p.codigo_barrio,p]));
    const people = new Map(history.padron.map(r => [[r.anio,r.codigo_barrio].join('/'),r.poblacion]));
    const receipts = new Map(history.iae.map(r => [[r.anio,r.codigo_barrio].join('/'),r]));
    const annual = works.licencias.filter(r => r.mes == null && r.desglose === 'Total');
    const scopes = new Map([['city',{name:'València'}]]);
    for (const [d,name] of [...districts].sort((a,b) => a[0]-b[0])) scopes.set('d'+d,{name,d});
    for (const [b,row] of areas) scopes.set('b'+b,{name:row.nombre,d:row.distrito_id,b});
    const cut = works.catav.map(row => row.corte).sort().at(-1);
    function profile(key) {
      const {name,d,b} = scopes.get(key);
      const codes = [...areas].filter(([code,row]) => b ? code === b : !d || row.distrito_id === d).map(([code]) => code);
      function total(values) {
        return values.length && values.every(value => value != null) ? values.reduce((a,v) => a+v,0) : null;
      }
      const population = year => total(codes.map(code => people.get(year+'/'+code)));
      const tourism = field => total(codes.map(code => properties.get(code)?.[field]));
      const fiscal = year => {
        const rows = codes.map(code => receipts.get(year+'/'+code)).filter(Boolean);
        return {total:total(rows.map(r => r.total)),local:total(rows.map(r => r.local)),coverage:rows.length+'/'+codes.length};
      };
      const licence = (year,indicator='Viviendas') => annual.find(r => r.periodo === year &&
        r.distrito_id === (d ?? null) && r.tabla === (indicator === 'Viviendas' ? 3 : 5) && r.indicador === indicator)?.valor;
      const units = tourism('u_asignadas');
      const residents = population(2025);
      const rate = residents && units != null ? units*1000/residents : null;
      const matches = code => !d || codes.includes(code);
      const lodging = works.catav.filter(row => row.corte === cut && matches(row.codigo_barrio));
      function catav(type,status) {
        const subset = lodging.filter(row => Observatorio.catavType(row.tipo) === type && row.estado === status);
        return total(subset.map(row => row.registros));
      }
      const entries = university?.centros.filter(row => matches(row.codigo_barrio));
      const universityCount = entries?.length || null;
      const residences = entries?.filter(row => row.tipo === 'Residencia') || [];
      const colleges = entries?.filter(row => row.tipo.startsWith('Colegio mayor')) || [];
      const residenceSeats = total(residences.map(row => row.plazas));
      return {key,name,d,b,population,tourism,fiscal,licence,units,rate,catav,universityCount,residences,colleges,residenceSeats};
    }

    return {profile,scopes,receipts,cut};
  }
  return {profiles,load,ready,set,subscribe,link,housingPermits,catavType,projects,get state() { return state; }};
})();
