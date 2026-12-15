(() => {
  const width = 760, height = 840;
  const colors = ['var(--map-1)','var(--map-2)','var(--map-3)','var(--map-4)'];
  const contextMetrics = new Map([
    ['poblacion_2025', 'Población empadronada'],
    ['u_asignadas', 'VUT GVA asignadas'],
    ['plazas_u', 'Plazas de VUT GVA asignadas'],
    ['iae_recibos_actividad_local_2025', 'Recibos IAE de actividad local'],
  ]);
  const catavMetrics = new Map([['registros','Registros CATAV'],['plazas','Plazas informadas']]);
  const paiLayers = new Map([['296','Registro municipal'],['298','Seguimiento municipal']]);
  const summaries = {
    actuaciones:'Fichas por barrio y último estado documentado. El gris indica que no hay fichas en la selección. Los polígonos delimitan barrios, sin atribuir una posición exacta a cada obra.',
    population:'Cambio de residentes entre los dos cortes del padrón elegidos en la barra superior. Los colores indican el sentido de la variación.',
    licenses:'Anuario municipal. Las cifras se publican por distrito y año. La escala de colores de cada indicador se mantiene al cambiar de año.',
    catav:'Censo municipal. Su cobertura excluye el ámbito del Plan Especial de Ciutat Vella. Las plazas cuentan solo donde el censo informa ese campo.',
    context:'Padrón a 1 de enero de 2025, registro GVA de enero de 2025 e IAE del ejercicio 2025. Las VUT GVA son asignaciones parciales por interpolación. Los recibos IAE de actividad local corresponden a actividades en locales físicos.',
    pai:'Polígonos oficiales del Geoportal. Cada capa puede incluir varios ámbitos de un mismo programa. Los hitos se refieren a la urbanización.',
  };
  const get = id => document.getElementById(id);
  const unique = values => [...new Set(values)];
  const format = new Intl.NumberFormat('es-ES');
  const number = value => value == null ? 'Sin dato publicado' : format.format(value);
  const day = value => value ? new Date(`${value}T12:00:00`).toLocaleDateString('es-ES', {dateStyle:'medium'}) : 'Sin fecha publicada';

  function setOptions(select, entries, fallback) {
    const current = select.value;
    select.replaceChildren(...entries.map(([key,label]) => new Option(label, key)));
    if (entries.some(([key]) => String(key) === current)) select.value = current;
    else if (fallback && entries.some(([key]) => String(key) === fallback)) select.value = fallback;
  }

  function classify(observations) {
    const values = observations.filter(value => value > 0).sort((a,b) => a-b);
    const stops = unique([.25,.5,.75,1].map(q => values[Math.ceil(q*values.length)-1]).filter(value => value != null));
    return {
      color(value) {
        if (value == null) return 'var(--missing)';
        if (value === 0) return 'var(--zero)';
        const index = stops.findIndex(stop => value <= stop);
        return colors[stops.length === 1 ? 3 : Math.round(3*index/(stops.length-1))];
      },
      stops,
    };
  }

  function createMap(data, neighborhoods, districtShapes, callbacks) {
    const svg = get('works-map');
    const layer = get('map-layer'), period = get('map-period'), metric = get('map-metric'), state = get('map-state');
    const {group, projection, svgNS} = ValenciaMap;
    const districts = group(districtShapes.features, props => props.distrito_id);
    const barrios = group(neighborhoods.features, props => props.codigo_barrio);
    const names = new Map(data.licencias.filter(row => row.distrito_id).map(row => [row.distrito_id,row.territorio]));
    const districtContext = new Map(data.contexto.map(item => [item.distrito_id,item]));
    const {geometryPath, ringsPath, point} = projection(districts.flatMap(item => item.geometries), width, height, 25);
    const townPaths = districts.map(item => item.geometries.map(geometryPath).join(' '));
    const licenses = data.licencias.filter(row => row.distrito_id != null && [2,3,5].includes(row.tabla) && row.desglose === 'Total');
    const years = unique(licenses.map(row => row.periodo)).sort((a,b) => b-a);
    const licenceMetrics = new Map(licenses.map(row => [`${row.tabla}|${row.indicador}`,
      row.tabla === 2 ? `Licencias · ${row.indicador}` : row.tabla === 3 ? `${row.indicador} con licencia` : row.indicador]));
    const cuts = unique(data.catav.map(row => row.corte)).sort().reverse();
    let items = [], selected = null;
    let zoom = 1;
    const urbanPoints = districts.filter(item => Number(item.key) <= 16)
      .flatMap(item => item.geometries.flatMap(geometry => geometry.coordinates.flat().map(point)));
    const urbanX = urbanPoints.map(coords => coords[0]), urbanY = urbanPoints.map(coords => coords[1]);
    const urbanBounds = {left:Math.min(...urbanX), top:Math.min(...urbanY), right:Math.max(...urbanX), bottom:Math.max(...urbanY)};
    const urbanCenter = [(urbanBounds.left+urbanBounds.right)/2, (urbanBounds.top+urbanBounds.bottom)/2];
    const urbanZoom = Math.min(width/(urbanBounds.right-urbanBounds.left+80),height/(urbanBounds.bottom-urbanBounds.top+80));
    let center = urbanCenter;
    const paths = new Map();

    let projects = [];
    let reviewDate = 'Cargando…';
    const projectUse = get('project-use');
    const requested = new URLSearchParams(location.search);
    if (requested.get('capa') === 'actuaciones') layer.value = 'actuaciones';
    Observatorio.load('datos_expedientes.json').then(data => {
      projects = Observatorio.projects(data);
      reviewDate = data.corte;
      setOptions(projectUse,[['','Todos los destinos'],...unique(projects.map(p => p.destino)).sort().map(v => [v,v])]);
      if (layer.value === 'actuaciones') { updateControls(); render(); }
    }).catch(() => {
      reviewDate = 'Inventario no disponible';
      if (layer.value === 'actuaciones') render();
    });
    projectUse.onchange = render;
    const residents = new Map();
    Observatorio.ready.then(({history}) => {
      for (const row of history.padron) residents.set(row.codigo_barrio+'/'+row.anio,row.poblacion);
      if (layer.value === 'population') render();
    });
    function updateControls() {
      const catav = layer.value === 'catav';
      const licensesLayer = layer.value === 'licenses';
      const programs = layer.value === 'pai';
      const entries = licensesLayer ? licenceMetrics : catav ? catavMetrics : programs ? paiLayers : contextMetrics;
      const inventory = layer.value === 'actuaciones';
      get('project-use-wrap').hidden = !inventory;
      const indicators = inventory ? [['','Todos los estados'],...unique(projects.map(p => p.estado)).sort().map(v => [v,v])] :
        layer.value === 'population' ? [['delta','Cambio de residentes']] : [...entries];
      get('map-type-wrap').hidden = !catav;
      setOptions(metric, indicators, licensesLayer ? '3|Viviendas' : null);
      setOptions(period, licensesLayer ? years.map(year => [year, year]) : cuts.map(cut => [cut,day(cut)]));
      get('map-period-wrap').hidden = !licensesLayer && !catav;
      get('map-state-wrap').hidden = !catav;
      if (catav) {
        const states = unique(data.catav.filter(row => row.corte === period.value).map(row => row.estado || ''));
        setOptions(state, [['all','Todos los estados'], ...states.sort().map(value => [value,value || 'Sin estado informado'])]);
      }
    }

    function recordsForMap() {
      if (layer.value === 'licenses') {
        const values = new Map(licenses.filter(row => row.periodo === Number(period.value) && `${row.tabla}|${row.indicador}` === metric.value)
          .map(row => [row.distrito_id,row.valor]));
        return districts.map(item => ({...item, name:names.get(Number(item.key)) || item.properties.nombre,
          value:values.get(Number(item.key)) ?? null, context:districtContext.get(Number(item.key))}));
      }
      if (layer.value === 'pai') {
        return data.pai.filter(row => String(row.capa) === metric.value).map(row => ({
          key:String(row.id_programa),name:row.nombre || 'Programa sin nombre publicado',status:row.estado || 'Sin estado publicado',program:row,
        }));
      }
      if (layer.value === 'population') {
        const {from,to} = Observatorio.state;
        return barrios.map(item => {
          const start = residents.get(item.key+'/'+from);
          const end = residents.get(item.key+'/'+to);
          const value = start == null || end == null ? null : end-start;
          return {...item,name:item.properties.barrio,value,start,end};
        });
      }
      if (layer.value === 'actuaciones') {
        return barrios.map(item => {
          const cases = projects.filter(p => p.codigo_barrio === Number(item.key) &&
            (!metric.value || p.estado === metric.value) && (!projectUse.value || p.destino === projectUse.value));
          return {...item,name:item.properties.barrio,value:cases.length || null,cases};
        });
      }
      const totals = new Map();
      if (layer.value === 'catav') {
        for (const row of data.catav) {
          if (row.corte !== period.value || row.codigo_barrio == null || (state.value !== 'all' && state.value !== (row.estado || ''))) continue;
          const type = get('map-type').value;
          if (type && Observatorio.catavType(row.tipo) !== type) continue;
          const count = totals.get(row.codigo_barrio) || {records:0, seats:0, reported:0};
          count.records += row.registros;
          count.seats += row.plazas ?? 0;
          count.reported += row.registros_con_plazas;
          totals.set(row.codigo_barrio, count);
        }
      }
      return barrios.map(item => {
        const count = totals.get(Number(item.key));
        const value = layer.value === 'context' ? item.properties[metric.value]
          : metric.value === 'plazas' ? (count?.reported ? count.seats : null) : count?.records;
        return {...item, name:item.properties.barrio, value:value ?? null, count, context:item.properties};
      });
    }

    function path(d, fill) {
      const node = document.createElementNS(svgNS,'path');
      node.setAttribute('d',d);
      node.setAttribute('class','map-shape');
      node.setAttribute('fill',fill);
      return node;
    }

    function updateLegend(classes) {
      const legend = get('map-legend');
      legend.replaceChildren();
      function add(color,label) {
        const entry = document.createElement('span');
        const swatch = document.createElement('i');
        swatch.style.background = color;
        swatch.setAttribute('aria-hidden','true');
        entry.append(swatch, label);
        legend.append(entry);
      }
      if (layer.value === 'pai') {
        add('var(--map-3)', 'Ámbito con geometría publicada');
        return;
      }
      if (items.some(item => item.value === null)) add('var(--missing)', 'Sin dato publicado');
      if (layer.value === 'population') {
        add('#356473','Pierde residentes');
        add('var(--zero)','Sin cambio');
        add('#87354d','Gana residentes');
        return;
      }
      if (items.some(item => item.value === 0)) add('var(--zero)', '0');
      classes.stops.forEach((value,i) => {
        const min = i ? classes.stops[i-1]+1 : 1;
        add(classes.color(value), min === value ? number(value) : `${number(min)}–${number(value)}`);
      });
    }

    function render() {
      items = recordsForMap();
      if (!items.some(item => item.key === selected)) selected = null;
      const programs = layer.value === 'pai';
      const distribution = layer.value === 'licenses'
        ? licenses.filter(row => `${row.tabla}|${row.indicador}` === metric.value).map(row => row.valor)
        : items.map(item => item.value);
      const classes = classify(distribution);
      if (layer.value === 'population') {
        classes.color = value => {
          if (value == null) return 'var(--missing)';
          if (value === 0) return 'var(--zero)';
          return value < 0 ? '#356473' : '#87354d';
        };
      }
      const periodLabel = get('map-period-wrap').hidden ? (programs ? day(data.pai[0]?.corte) : '2025') : period.selectedOptions[0]?.text;
      get('map-caption').textContent = [metric.selectedOptions[0]?.text,periodLabel].filter(Boolean).join(' · ');
      if (layer.value === 'population') {
        const {from,to} = Observatorio.state;
        get('map-caption').textContent = 'Cambio de residentes · '+from+'–'+to;
      }
      if (layer.value === 'catav' && get('map-type').value) {
        get('map-caption').textContent += ' · '+get('map-type').value;
      }
      if (layer.value === 'actuaciones') {
        get('map-caption').textContent = ['Fichas por barrio',metric.value,projectUse.value,reviewDate].filter(Boolean).join(' · ');
      }
      get('map-note').textContent = summaries[layer.value];
      get('map-list-title').textContent = programs ? 'Programas' : layer.value === 'licenses' ? 'Distritos' : 'Barrios';
      get('map-value-head').textContent = programs ? 'Estado' : 'Valor';
      svg.replaceChildren();
      paths.clear();
      if (programs) townPaths.forEach(d => svg.append(path(d,'var(--zero)')));
      for (const item of items) {
        const d = programs ? ringsPath(item.program.anillos || []) : item.geometries.map(geometryPath).join(' ');
        if (!d) continue;
        const node = path(d, programs ? 'var(--map-3)' : classes.color(item.value));
        const label = `${item.name} · ${programs ? item.status : number(item.value)}`;
        const title = document.createElementNS(svgNS,'title');
        title.textContent = label;
        node.append(title);
        if (programs) node.classList.add('pai-shape');
        node.setAttribute('role','button');
        node.setAttribute('tabindex','0');
        node.setAttribute('aria-label',label);
        node.addEventListener('click', () => select(item.key));
        node.addEventListener('keydown', event => {
          if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); select(item.key); }
        });
        paths.set(item.key,node);
        svg.append(node);
      }
      updateLegend(classes);
      updateSelection();
      drawList();
    }

    function drawList() {
      const terms = get('map-search').value.trim().normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
      const list = items.filter(item => item.name.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().includes(terms));
      list.sort((a,b) => (b.value ?? -1) - (a.value ?? -1) || a.name.localeCompare(b.name,'es'));
      const body = get('map-rows');
      body.replaceChildren();
      if (!list.length) body.insertRow().insertCell().textContent = 'Sin resultados.';
      for (const item of list) {
        const row = body.insertRow();
        row.dataset.key = item.key;
        row.classList.toggle('is-selected',item.key === selected);
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = item.name;
        button.addEventListener('click', () => select(item.key));
        row.insertCell().append(button);
        const value = row.insertCell();
        value.className = 'number';
        value.textContent = item.status || number(item.value);
      }
    }

    function updateSelection() {
      const detail = get('map-detail');
      const item = items.find(row => row.key === selected);
      paths.forEach((node,key) => {
        node.classList.toggle('is-selected',key === selected);
        node.setAttribute('aria-pressed',String(key === selected));
      });
      const title = document.createElement('h2');
      title.textContent = item?.name || 'Detalle territorial';
      detail.replaceChildren(title);
      if (!item) {
        const note = document.createElement('p');
        note.className = 'note';
        note.textContent = 'Selecciona un territorio o programa en el mapa o en la lista.';
        detail.append(note);
        return;
      }
      const value = document.createElement('p');
      value.className = 'selected-value';
      value.textContent = item.status || number(item.value);
      detail.append(value);
      const rows = [];
      if (layer.value === 'population') {
        const {from,to} = Observatorio.state;
        rows.push(['Residentes '+from,number(item.start)],['Residentes '+to,number(item.end)]);
      } else if (item.program) {
        rows.push(['Aprobación',day(item.program.fecha_aprobacion)],['Replanteo',day(item.program.fecha_replanteo)],['Recepción',day(item.program.fecha_recepcion)]);
      } else {
        const ctx = item.context;
        if (item.count && metric.value === 'plazas') rows.push(['Registros con plazas informadas',`${item.count.reported} de ${item.count.records}`]);
        if (ctx && metric.value !== 'poblacion_2025') rows.push(['Población · 2025',number(ctx.poblacion_2025)]);
        if (ctx && metric.value !== 'u_asignadas') rows.push(['VUT GVA asignadas · 2025',number(ctx.vut_gva_asignadas_2025 ?? ctx.u_asignadas)]);
        if (ctx && metric.value !== 'iae_recibos_actividad_local_2025') {
          const coverage = ctx.barrios ? ` · ${ctx.barrios_iae}/${ctx.barrios} barrios` : '';
          rows.push([`Recibos IAE · 2025${coverage}`,number(ctx.recibos_iae_2025 ?? ctx.iae_recibos_total_2025)]);
        }
      }
      const list = document.createElement('dl');
      for (const [label,datum] of rows) {
        const pair = document.createElement('div');
        const term = document.createElement('dt'), definition = document.createElement('dd');
        term.textContent = label;
        definition.textContent = datum;
        pair.append(term,definition);
        list.append(pair);
      }
      if (rows.length) detail.append(list);
      if (item.cases) {
        value.textContent = item.cases.length ? item.cases.length+' fichas documentales' : 'Sin fichas en esta selección';
        for (const project of item.cases) {
          const line = document.createElement('p');
          const anchor = document.createElement('a');
          const url = new URL(Observatorio.link('proyeccion.html#inventario'));
          url.searchParams.set('search',project.id);
          anchor.href = url.href;
          anchor.textContent = project.titulo+' · '+project.estado;
          line.append(anchor);
          detail.append(line);
        }
      }
      if (layer.value === 'licenses') {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'secondary';
        button.textContent = 'Ver evolución del distrito';
        button.addEventListener('click', () => callbacks.trend(item.key,metric.value));
        detail.append(button);
      }
    }

    function select(key) {
      if (layer.value === 'licenses') Observatorio.set({d:+key},'map');
      else if (layer.value !== 'pai') Observatorio.set({b:+key},'map');
      selected = key;
      updateSelection();
      get('map-rows').querySelectorAll('tr[data-key]').forEach(row => row.classList.toggle('is-selected',row.dataset.key === key));
      const box = paths.get(selected)?.getBBox();
      if (box && zoom > 1) setZoom(zoom,[box.x+box.width/2, box.y+box.height/2]);
    }

    function setZoom(level, target = center) {
      zoom = Math.max(1,Math.min(5,level));
      const w = width/zoom, h = height/zoom;
      const left = Math.max(0,Math.min(width-w,target[0]-w/2));
      const top = Math.max(0,Math.min(height-h,target[1]-h/2));
      center = [left+w/2,top+h/2];
      svg.setAttribute('viewBox',`${left} ${top} ${w} ${h}`);
      get('map-in').disabled = zoom === 5;
      get('map-out').disabled = zoom === 1;
    }

    function syncMap({d,b,year},origin) {
      if (origin === 'map' || layer.value === 'pai') return;
      const licences = layer.value === 'licenses';
      if (licences) period.value = year;
      selected = String(licences ? d : b);
      render();
      const box = paths.get(selected)?.getBBox();
      if (box && zoom > 1) setZoom(zoom,[box.x+box.width/2,box.y+box.height/2]);
    }
    layer.addEventListener('change', () => {
      selected = null;
      const url = new URL(location.href);
      if (layer.value === 'actuaciones') url.searchParams.set('capa','actuaciones');
      else url.searchParams.delete('capa');
      history.replaceState(null,'',url);
      get('map-search').value = '';
      updateControls();
      if (layer.value === 'pai') render();
      else syncMap(Observatorio.state);
    });
    metric.addEventListener('change', () => { if (layer.value === 'pai') selected = null; render(); });
    period.addEventListener('change', () => {
      if (layer.value === 'licenses') Observatorio.set({year:+period.value});
      else { updateControls(); render(); }
    });
    state.addEventListener('change',render);
    get('map-type').addEventListener('change',() => {
      if (layer.value === 'catav') render();
    });
    get('map-search').addEventListener('input',drawList);
    get('map-in').addEventListener('click',() => setZoom(zoom + 1));
    get('map-out').addEventListener('click',() => setZoom(zoom - 1));
    get('map-home').addEventListener('click',() => setZoom(1,[width/2,height/2]));
    get('map-urban').addEventListener('click',() => setZoom(urbanZoom,urbanCenter));
    updateControls();
    render();
    setZoom(urbanZoom,urbanCenter);
    Observatorio.subscribe(syncMap);
  }

  window.initializeWorksMap = createMap;
})();
