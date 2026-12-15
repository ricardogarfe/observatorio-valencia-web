  const get = id => document.getElementById(id);
  const format = new Intl.NumberFormat('es-ES');
  const date = new Intl.DateTimeFormat('es-ES', {dateStyle:'medium', timeZone:'UTC'});
  const monthDate = new Intl.DateTimeFormat('es-ES', {month:'short', year:'numeric', timeZone:'UTC'});
  const number = value => value == null ? '—' : format.format(value);
  const day = value => value ? date.format(new Date(value)) : '—';

  const tabs = [...document.querySelectorAll('[role="tab"]')];

  function showTab(id, focus = false) {
    const active = tabs.find(tab => tab.getAttribute('aria-controls') === id) || tabs[0];
    for (const tab of tabs) {
      const selected = tab === active;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      get(tab.getAttribute('aria-controls')).hidden = !selected;
    }
    if (focus) active.focus();
  }

  function selectTab(id) {
    if (location.hash !== `#${id}`) history.pushState(null, '', `#${id}`);
    showTab(id, true);
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectTab(tab.getAttribute('aria-controls')));
    tab.addEventListener('keydown', event => {
      const targets = {ArrowLeft:(index-1+tabs.length)%tabs.length, ArrowRight:(index+1)%tabs.length, Home:0, End:tabs.length-1};
      if (!(event.key in targets)) return;
      event.preventDefault();
      selectTab(tabs[targets[event.key]].getAttribute('aria-controls'));
    });
  });
  window.addEventListener('hashchange', () => showTab(location.hash.slice(1)));
  showTab(location.hash.slice(1));

  function options(select, choices) {
    const previous = select.value;
    select.replaceChildren(...choices.map(([value, name]) => new Option(name, value)));
    if (choices.some(([key]) => String(key) === previous)) select.value = previous;
  }

  function drawRows(container, rows, numeric = []) {
    container.replaceChildren(...rows.map(values => {
      const row = document.createElement('tr');
      values.forEach((value, index) => {
        const cell = row.insertCell();
        cell.textContent = value;
        if (numeric.includes(index)) cell.className = 'number';
      });
      return row;
    }));
  }

  function drawChart(rows) {
    const values = rows.map(row => row.valor ?? 0);
    const max = Math.max(1, ...values);
    const chart = get('licence-chart');
    chart.replaceChildren();
    if (!rows.length) chart.textContent = 'Sin observaciones para la selección.';
    for (const row of rows) {
      const barRow = document.createElement('div');
      barRow.className = 'bar-row';
      const label = document.createElement('span');
      label.textContent = row.mes ? monthDate.format(Date.UTC(row.periodo, row.mes - 1, 1)) : row.periodo;
      const track = document.createElement('div');
      track.className = 'track';
      track.setAttribute('aria-hidden', 'true');
      const bar = document.createElement('div');
      bar.className = 'bar';
      bar.style.width = `${100 * (row.valor ?? 0) / max}%`;
      track.append(bar);
      const value = document.createElement('strong');
      value.textContent = row.valor == null ? 'Sin dato' : number(row.valor);
      barRow.append(label, track, value);
      chart.append(barRow);
    }
  }

  function initialize(data) {
    const districts = new Map(data.licencias.filter(row => row.distrito_id).map(row => [row.distrito_id, row.territorio]));
    const territory = get('territory');
    const interval = get('interval');
    const metric = get('metric');
    const districtOptions = [['', 'València'], ...[...districts].sort((a,b) => a[0] - b[0])];
    options(territory, districtOptions);
    options(get('tourism-territory'), districtOptions);
    const cuts = [...new Set(data.catav.map(row => row.corte))].sort().reverse();
    options(get('cut'), cuts.map(cut => [cut, day(cut)]));
    get('cut').disabled = cuts.length === 0;

    let stock;
    Observatorio.load('datos_parque.json').then(data => {
      stock = data;
      updateLicences();
    }).catch(() => console.warn('Serie ampliada de licencias no disponible'));

    function updateLicences() {
      const district = Number(territory.value) || null;
      interval.options[1].disabled = district !== null;
      if (district !== null) interval.value = 'year';
      const monthly = interval.value === 'month';
      const rows = data.licencias.filter(row => {
        if (row.distrito_id !== district || row.desglose !== 'Total') return false;
        if (monthly) return [4,6].includes(row.tabla) && row.mes !== null;
        return (district ? [2,3,5] : [1,3,5]).includes(row.tabla);
      });
      const choices = new Map(rows.map(row => {
        const name = row.indicador;
        let label = name;
        if (row.tabla === 1 || row.tabla === 2) label = `Licencias · ${name}`;
        if (row.tabla === 3 || (row.tabla === 4 && row.unidad !== 'licencias')) label = `${name} con licencia`;
        return [`${row.tabla}|${name}`, label];
      }));
      const housingKey = district ? '2|Viviendas' : '1|Viviendas';
      if (stock && !monthly) choices.set(housingKey,'Licencias · Viviendas · 2015–2025');
      options(metric, [...choices]);
      if (!metric.dataset.initialized) {
        if (choices.has('3|Viviendas')) metric.value = '3|Viviendas';
        metric.dataset.initialized = 'true';
      }
      if (stock && metric.value === housingKey) {
        drawChart(Object.keys(stock.licencias).map(periodo => ({
          periodo,valor:Observatorio.housingPermits(stock,periodo,district)
        })));
      } else {
        drawChart(rows.filter(row => `${row.tabla}|${row.indicador}` === metric.value));
      }
      const context = get('context');
      context.replaceChildren();
      const item = data.contexto.find(row => row.distrito_id === district);
      get('context-note').hidden = !item;
      if (!item) return;
      const labels = [['Población 2025', item.poblacion_2025], ['VUT GVA asignadas · 2025', item.vut_gva_asignadas_2025],
                      [`Recibos IAE · ${item.barrios_iae}/${item.barrios} barrios`, item.recibos_iae_2025]];
      for (const [label, value] of labels) {
        const box = document.createElement('div');
        const name = document.createElement('span');
        const count = document.createElement('strong');
        name.textContent = label;
        count.textContent = number(value);
        box.append(name, count);
        context.append(box);
      }
    }

    const types = [...new Set(data.catav.map(row => Observatorio.catavType(row.tipo)))].sort();
    for (const id of ['catav-type','map-type']) {
      options(get(id),[['','Todos los tipos'],...types.map(type => [type,type])]);
    }
    get('catav-type').onchange = () => {
      get('map-type').value = get('catav-type').value;
      get('map-type').dispatchEvent(new Event('change'));
      updateCatav();
    };
    get('map-type').addEventListener('change',() => {
      get('catav-type').value = get('map-type').value;
      updateCatav();
    });

    let students;
    let names;
    function updateDirectory() {
      if (!students) return;
      const {b,d} = Observatorio.state;
      const kind = get('student-type').value;
      const rows = students.centros.filter(row => {
        if (kind && row.tipo !== kind) return false;
        if (b) return row.codigo_barrio === b;
        return !d || names.get(row.codigo_barrio)?.distrito_id === d;
      });
      const seats = rows.reduce((sum,row) => sum+row.plazas,0);
      const assigned = students.centros.filter(row => row.codigo_barrio != null).length;
      const place = names.get(b)?.nombre || districts.get(d) || 'València';
      get('student-summary').textContent = place+' · '+rows.length+' entradas en la selección'+(rows.length ? ' · '+number(seats)+' plazas anunciadas' : '')+'. '+assigned+' de '+students.centros.length+' ubicadas por barrio en la ciudad · '+day(students.corte);
      drawRows(get('student-rows'),rows.length ? rows.map(row => [
        row.nombre,row.tipo,row.direccion,names.get(row.codigo_barrio)?.nombre || 'No disponible',number(row.plazas)
      ]) : [['Sin entradas localizadas en esta selección','—','—','—','—']], [4]);
      rows.forEach((row,index) => {
        const link = document.createElement('a');
        link.href = row.referencia;
        link.textContent = row.nombre;
        get('student-rows').rows[index].cells[0].replaceChildren(link);
      });
    }
    get('student-type').onchange = updateDirectory;
    Promise.all([Observatorio.ready,Observatorio.load('datos_universitarios.json')]).then(([catalog,source]) => {
      students = source;
      names = catalog.areas;
      const kinds = [...new Set(source.centros.map(r => r.tipo))].sort();
      options(get('student-type'),[['','Todos los tipos'],...kinds.map(kind => [kind,kind])]);
      updateDirectory();
      updateCatav();
    }).catch(() => { get('student-summary').textContent = 'Directorio universitario no disponible.'; });

    function updateCatav() {
      const district = Number(get('tourism-territory').value) || null;
      const groups = new Map();
      const barrio = Observatorio.state.b;
      get('catav-scope').textContent = barrio ? 'Barrio · '+(names?.get(barrio)?.nombre || barrio) :
        district ? 'Distrito · '+districts.get(district) : 'València · cobertura parcial';
      for (const row of data.catav) {
        if (row.corte !== get('cut').value || (district && district !== row.distrito_id)) continue;
        if (barrio && row.codigo_barrio !== barrio) continue;
        const type = Observatorio.catavType(row.tipo);
        if (get('catav-type').value && type !== get('catav-type').value) continue;
        const key = JSON.stringify([type,row.estado]);
        const item = groups.get(key) ?? {type, state:row.estado, records:0, seats:0, reported:0};
        item.records += row.registros;
        item.seats += row.plazas ?? 0;
        item.reported += row.registros_con_plazas;
        groups.set(key, item);
      }
      const rows = [...groups.values()].sort((a,b) => b.records - a.records);
      drawRows(get('catav'), rows.length ? rows.map(item => [item.type || 'Sin clasificar', item.state || 'Sin estado',
        number(item.records), item.reported ? `${number(item.seats)}${item.reported < item.records ? ` (${item.reported}/${item.records})` : ''}` : '—'])
        : [['Sin registros publicados para el ámbito o corte', '—', '—', '—']], [2,3]);
    }

    for (const control of [territory,get('tourism-territory')]) {
      control.addEventListener('change', () => Observatorio.set({d:+control.value}));
    }
    Observatorio.subscribe(({d}) => {
      territory.value = d || '';
      get('tourism-territory').value = d || '';
      updateLicences();
      updateCatav();
      updateDirectory();
    });
    interval.addEventListener('change', updateLicences);
    metric.addEventListener('change', updateLicences);
    get('cut').addEventListener('change', updateCatav);
    updateLicences();
    updateCatav();

    function updatePai() {
      const pai = data.pai.filter(row => row.capa === Number(get('pai-table-layer').value));
      get('pai-summary').textContent = pai.length ? `${day(pai[0].corte)} · ${pai.length} registros en esta capa.` : 'Sin corte publicado para esta capa.';
      drawRows(get('pai'), pai.map(row => [row.nombre || 'Sin nombre',row.estado || '—',day(row.fecha_aprobacion),day(row.fecha_replanteo),day(row.fecha_recepcion)]));
    }
    get('pai-table-layer').addEventListener('change', updatePai);
    updatePai();

    Promise.all([Observatorio.load('datos_barrios.geojson'),Observatorio.load('distritos.geojson')])
      .then(([barrios,distritos]) => initializeWorksMap(data,barrios,distritos,{
        trend(district,key) {
          territory.value = district;
          interval.value = 'year';
          updateLicences();
          if ([...metric.options].some(option => option.value === key)) metric.value = key;
          updateLicences();
          selectTab('tendencias');
        },
      })).catch(() => {
        get('map-note').textContent = 'No se pudo cargar la cartografía local.';
        document.querySelectorAll('#mapa select, #mapa input, #mapa button').forEach(control => { control.disabled = true; });
      });
    const sources = [...data.anuario_fuentes.map(source => [`Anuario · licencias ${source.periodo}`, source.fuente]),
      ['Geoportal · límites oficiales de distritos', 'https://geoportal.valencia.es/server/rest/services/OPENDATA/UrbanismoEInfraestructuras/MapServer/225'],
      ['Geoportal · límites oficiales de barrios', 'https://geoportal.valencia.es/server/rest/services/OPENDATA/UrbanismoEInfraestructuras/MapServer/224'],
      ['Observatorio · contexto local de Padrón, GVA e IAE', 'index.html'],
      ['Geoportal · CATAV', 'https://geoportal.valencia.es/server/rest/services/SERTIC/CATVAL/MapServer'],
      ['Geoportal · registro PAI', 'https://geoportal.valencia.es/server/rest/services/OPENDATA/UrbanismoEInfraestructuras/MapServer/296'],
      ['Geoportal · seguimiento PAI', 'https://geoportal.valencia.es/server/rest/services/OPENDATA/UrbanismoEInfraestructuras/MapServer/298']];
    get('sources').replaceChildren(...sources.map(([label, url]) => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = url;
      link.textContent = label;
      item.append(link);
      return item;
    }));
    get('status').hidden = true;
    get('content').hidden = false;
  }

  Observatorio.load('datos_obras.json').then(initialize).catch(() => {
    get('status').textContent = 'No se pudieron cargar los datos. Abre el visor desde el servidor local de visualización.';
  });
