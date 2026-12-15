(() => {
  const get = id => document.getElementById(id);
  const format = new Intl.NumberFormat('es-ES',{useGrouping:'always'});
  const decimal = new Intl.NumberFormat('es-ES',{maximumFractionDigits:1});
  const n = value => value == null ? '—' : format.format(value);
  const signed = value => value == null ? '—' : `${value > 0 ? '+' : ''}${n(value)}`;
  const percentage = (part,total) => total > 0 && part != null ? 100*part/total : null;
  const percent = value => value == null ? '—' : `${value > 0 ? '+' : ''}${decimal.format(value)} %`;
  const change = (a,b) => a != null && b != null ? b-a : null;
  const yearsOf = items => [...new Set(items.map(item => item.anio))].sort((a,b) => a-b);

  function options(select, choices, fallback) {
    const previous = select.value;
    select.replaceChildren(...choices.map(([value,name]) => new Option(name,value)));
    if (choices.some(([value]) => String(value) === previous)) select.value = previous;
    else if (fallback != null) select.value = fallback;
  }

  function drawTable(table, headers, rows, {nameButton, highlight} = {}) {
    const head = document.createElement('thead');
    const header = head.insertRow();
    headers.forEach((value,i) => {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = value;
      if (i) th.className = 'number';
      header.append(th);
    });
    const body = document.createElement('tbody');
    for (const [label,values,key] of rows) {
      const row = body.insertRow();
      const first = row.insertCell();
      if (nameButton) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.setAttribute('aria-pressed',String(key === highlight));
        button.addEventListener('click',() => nameButton(key));
        first.append(button);
      } else first.textContent = label;
      values.forEach(value => {
        const cell = row.insertCell();
        cell.className = 'number';
        cell.textContent = value;
      });
    }
    table.replaceChildren(head,body);
  }

  function bars(container, rows) {
    const max = Math.max(1,...rows.map(row => row[1] ?? 0));
    container.replaceChildren();
    for (const [year,value] of rows) {
      const row = document.createElement('div');
      row.className = 'bar-row';
      const label = document.createElement('span');
      label.textContent = year;
      const track = document.createElement('div');
      track.className = 'track';
      track.setAttribute('aria-hidden','true');
      const bar = document.createElement('div');
      bar.className = 'bar';
      bar.style.width = `${100*(value ?? 0)/max}%`;
      const text = document.createElement('strong');
      text.textContent = value == null ? 'Sin dato' : n(value);
      track.append(bar);
      row.append(label,track,text);
      container.append(row);
    }
  }

  function analysis(works, historical) {
    const annual = works.licencias.filter(row => row.mes === null && row.desglose === 'Total' && [1,3,5].includes(row.tabla));
    const values = new Map(annual.map(row => [[row.periodo,row.distrito_id,row.tabla,row.indicador].join('|'),row.valor]));
    const licence = (year,district,table,name) => values.get([year,district,table,name].join('|')) ?? null;
    const names = new Map(annual.filter(row => row.distrito_id).map(row => [row.distrito_id,row.territorio]));
    const years = [...new Set(annual.map(row => row.periodo))].sort((a,b) => a-b);
    const first = years[0], last = years.at(-1);
    const populationYears = yearsOf(historical.padron);
    const population = new Map(historical.padron.map(row => [`${row.anio}|${row.codigo_barrio ?? 'city'}`,row.poblacion]));
    const barrios = new Map(historical.padron.filter(row => row.codigo_barrio != null).map(row => [row.codigo_barrio,row]));
    const receipts = new Map(historical.iae.map(row => [`${row.anio}|${row.codigo_barrio}`,row]));
    const receiptsYears = yearsOf(historical.iae);
    const areaOptions = [['','Todos los distritos'], ...[...names].sort((a,b) => a[0]-b[0])];
    const people = (year,code) => population.get(`${year}|${code}`) ?? null;
    const cityMetric = get('city-metric');
    const metrics = new Map([
      ['3|Viviendas','Viviendas con licencia'],['3|Edificios','Edificios con licencia'],
      ['1|Total','Licencias de construcción'],['5|Rehabilitación Integral','Licencias de rehabilitación integral'],
      ['5|Rehabilitación Parcial','Licencias de rehabilitación parcial'],['3|Garajes','Garajes con licencia'],
      ['1|Apartamentos turísticos','Licencias de apartamentos turísticos'],['1|Hoteles/Pensiones/Residencias','Licencias de hoteles, pensiones y residencias'],
      ['padron','Personas empadronadas'],
    ]);
    const housing = (year, district = null) => licence(year,district,3,'Viviendas');
    const integral = year => licence(year,null,5,'Rehabilitación Integral');
    const cityPopulation = year => people(year,'city');
    const from = populationYears.find(year => year >= first) ?? populationYears[0], to = populationYears.at(-1);
    const p0 = cityPopulation(from), p1 = cityPopulation(to);
    const h0 = housing(first), h1 = housing(last);
    const r0 = integral(first), r1 = integral(last);
    const partial = year => licence(year,null,5,'Rehabilitación Parcial');
    get('city-range').textContent = `Anuario municipal · ${first}–${last}`;
    const findings = [
      [percent(percentage(change(h0,h1),h0)),`Viviendas con licencia · ${first}–${last} · ${n(h0)} → ${n(h1)}`],
      [`${n(r0)} → ${n(r1)}`,`Licencias de rehabilitación integral · ${first}–${last}`],
      [signed(change(p0,p1)),`Personas empadronadas · ${from}–${to} · ${n(p0)} → ${n(p1)}`],
    ];
    findings.forEach(([value,label]) => {
      const card = document.createElement('div');
      card.className = 'finding';
      const data = document.createElement('strong'), title = document.createElement('span');
      data.textContent = value;
      title.textContent = label;
      card.append(data,title);
      get('city-findings').append(card);
    });
    if ([h0,h1,r0,r1,partial(first),partial(last)].every(value => value != null)) {
      get('city-reading').textContent = `Entre ${first} y ${last}, las viviendas autorizadas pasaron de ${n(h0)} a ${n(h1)}. En el mismo periodo aumentaron las licencias de rehabilitación integral (${n(r0)} → ${n(r1)}) y descendieron las de rehabilitación parcial (${n(partial(first))} → ${n(partial(last))}). Son cambios en la actividad autorizada que se pueden contrastar con certificados de obra terminada y cambios de uso ejecutados.`;
    }
    options(cityMetric,[...metrics]);
    function drawCityChart() {
      if (cityMetric.value === 'padron') {
        bars(get('city-chart'),populationYears.map(year => [year,cityPopulation(year)]));
        get('city-units').textContent = 'Personas empadronadas a 1 de enero de cada corte municipal publicado en esta serie.';
        return;
      }
      const [table,...parts] = cityMetric.value.split('|');
      const label = parts.join('|');
      const rows = years.map(year => [year,licence(year,null,Number(table),label)]);
      bars(get('city-chart'),rows);
      get('city-units').textContent = Number(table) === 3
        ? 'Unidades recogidas en las licencias concedidas en cada año. El final de obra requiere otra fuente.'
        : 'Número de licencias concedidas en cada año de la serie.';
    }
    cityMetric.addEventListener('change',drawCityChart);
    drawCityChart();
    const types = [...new Set(annual.filter(row => row.tabla === 1 && row.indicador !== 'Total' && row.valor > 0).map(row => row.indicador))];
    types.sort((a,b) => (licence(last,null,1,b) ?? -1) - (licence(last,null,1,a) ?? -1) || a.localeCompare(b,'es'));
    drawTable(get('uses'),['Uso',...years],['Total',...types].map(type => [type,years.map(year => n(licence(year,null,1,type)))]));
    const usesRows = get('uses').closest('.surface');
    const split = document.createElement('p');
    split.className = 'note';
    const tourism = years.map(year => licence(year,null,1,'Apartamentos turísticos'));
    const maxTourism = Math.max(...tourism.map(value => value ?? -1));
    const maxYears = years.filter((year,i) => tourism[i] === maxTourism);
    const firstShare = percentage(licence(first,null,1,'Viviendas'),licence(first,null,1,'Total'));
    const lastShare = percentage(licence(last,null,1,'Viviendas'),licence(last,null,1,'Total'));
    if (firstShare != null && lastShare != null && maxYears.length) {
      split.textContent = `La categoría «Viviendas» pasa del ${decimal.format(firstShare)} % al ${decimal.format(lastShare)} % de las licencias de construcción. El máximo de apartamentos turísticos en la serie es ${n(maxTourism)} licencias (${maxYears.join(', ')}). La tabla muestra las categorías con alguna licencia en el periodo.`;
      usesRows.append(split);
    }

    const overlap = years.filter(year => populationYears.includes(year));
    const popStart = overlap[0], popEnd = overlap.at(-1);
    const districts = [...names].map(([district,name]) => {
      const subset = [...barrios.values()].filter(row => row.distrito_id === district);
      function districtPopulation(year) {
        const counts = subset.map(row => people(year,row.codigo_barrio));
        return counts.length && counts.every(value => value != null) ? counts.reduce((sum,value) => sum+value,0) : null;
      }
      const initial = housing(first,district), latest = housing(last,district);
      return {district,name,initial,latest,delta:change(initial,latest),residents:change(districtPopulation(popStart),districtPopulation(popEnd))};
    });
    get('district-range').textContent = `Viviendas autorizadas ${first}–${last} · padrón ${popStart ?? 'sin corte'}–${popEnd ?? 'sin corte'}`;
    const top = [...districts].filter(row => row.latest != null).sort((a,b) => b.latest-a.latest).slice(0,3);
    const share = percentage(top.reduce((sum,row) => sum+row.latest,0),housing(last));
    if (share != null && top.length === 3) {
      const lead = top[0];
      get('district-finding').textContent = `En ${last}, ${top.map(row => row.name).join(', ')} concentraron el ${decimal.format(share)} % de las viviendas autorizadas. ${lead.name} registró ${n(lead.initial)} en ${first} y ${n(lead.latest)} en ${last}.`;
    }
    function drawDistricts() {
      const metric = get('district-order').value;
      const key = metric === 'population' ? 'residents' : metric === 'change' ? 'delta' : 'latest';
      const rows = [...districts].sort((a,b) => (b[key] ?? -Infinity)-(a[key] ?? -Infinity) || a.name.localeCompare(b.name,'es'));
      drawTable(get('district-table'),['Distrito',`Viviendas ${first}`,`Viviendas ${last}`,'Cambio en viviendas','Cambio de padrón'],
        rows.map(row => [row.name,[n(row.initial),n(row.latest),signed(row.delta),signed(row.residents)],row.district]), {
          highlight:Observatorio.state.d,
          nameButton:code => Observatorio.set({d:code})
        });
    }
    get('district-order').addEventListener('change',drawDistricts);
    drawDistricts();

    const area = get('population-district'), start = get('population-start'), end = get('population-end');
    const barrio = get('population-barrio'), iaeBarrio = get('iae-barrio');
    const allBarrios = [...barrios.values()].sort((a,b) => a.nombre.localeCompare(b.nombre,'es'));
    options(area,areaOptions);
    options(start,populationYears.slice(0,-1).map(year => [year,year]),from);
    options(end,populationYears.filter(year => year > Number(start.value)).map(year => [year,year]),to);
    options(iaeBarrio,allBarrios.map(row => [row.codigo_barrio,row.nombre]));

    function updateIae() {
      const code = Number(iaeBarrio.value);
      const observed = receiptsYears.filter(year => receipts.has(`${year}|${code}`));
      drawTable(get('iae-table'),['Ejercicio','Recibos totales','De actividad local'],receiptsYears.map(year => {
        const row = receipts.get(`${year}|${code}`);
        return [year,[n(row?.total),n(row?.local)]];
      }));
      const coverage = receiptsYears.map(year => `${year}: ${historical.iae.filter(row => row.anio === year).length}`).join(' · ');
      get('iae-coverage').textContent = `El panel incluye ${observed.length} de ${receiptsYears.length} ejercicios para este barrio. El guion indica una fila ausente. Barrios con datos por ejercicio en toda la ciudad: ${coverage}.`;
    }

    function updateBarrio(sync = true) {
      const code = Number(barrio.value);
      bars(get('population-chart'),populationYears.map(year => [year,people(year,code)]));
      if (sync) iaeBarrio.value = barrio.value;
      updateIae();
    }

    function updatePopulation() {
      const fromYear = Number(start.value);
      options(end,populationYears.filter(year => year > fromYear).map(year => [year,year]),to);
      const toYear = Number(end.value), district = Number(area.value);
      const scoped = allBarrios.filter(row => !district || row.distrito_id === district);
      const ordering = get('population-order').value;
      const rows = scoped.map(row => {
        const initial = people(fromYear,row.codigo_barrio), latest = people(toYear,row.codigo_barrio);
        const delta = change(initial,latest);
        return {...row,initial,latest,delta,relative:percentage(delta,initial)};
      });
      rows.sort((a,b) => (ordering === 'relative' ? (b.relative ?? -Infinity)-(a.relative ?? -Infinity)
        : ordering === 'fall' ? (a.delta ?? Infinity)-(b.delta ?? Infinity) : (b.delta ?? -Infinity)-(a.delta ?? -Infinity))
        || a.nombre.localeCompare(b.nombre,'es'));
      options(barrio,scoped.map(row => [row.codigo_barrio,row.nombre]),rows[0]?.codigo_barrio);
      const leader = rows[0];
      const rise = rows.filter(row => row.delta > 0).length;
      const fall = rows.filter(row => row.delta < 0).length;
      get('population-finding').textContent = `${rise} barrios ganan población y ${fall} pierden entre ambos cortes. ${leader ? `${leader.nombre}: ${signed(leader.delta)} personas (${percent(leader.relative)}).` : ''}`;
      drawTable(get('population-table'),['Barrio',fromYear,toYear,'Cambio','Variación'],rows.map(row => [row.nombre,
        [n(row.initial),n(row.latest),signed(row.delta),percent(row.relative)],row.codigo_barrio]),{
        highlight:Number(barrio.value),nameButton(code) { Observatorio.set({b:+code}); },
      });
      updateBarrio();
    }
    area.onchange = () => Observatorio.set({d:+area.value});
    start.onchange = () => Observatorio.set({from:+start.value});
    end.onchange = () => Observatorio.set({to:+end.value});
    barrio.onchange = () => Observatorio.set({b:+barrio.value});
    iaeBarrio.onchange = () => Observatorio.set({b:+iaeBarrio.value});
    get('population-order').onchange = updatePopulation;
    Observatorio.subscribe(({d,b,from,to}) => {
      drawDistricts();
      area.value = d || '';
      start.value = from;
      options(end,populationYears.filter(y => y > from).map(y => [y,y]),to);
      end.value = to;
      updatePopulation();
      if (b) {
        barrio.value = b;
        updatePopulation();
      }
    });
    updatePopulation();
    get('status').hidden = true;
    get('analysis-data').hidden = false;
  }

  Observatorio.ready.then(({works,history:historical}) => {
    analysis(works,historical);
    initializeExpedientes(works,historical);
  }).catch(() => {
    get('status').textContent = 'No se pudieron cargar las series históricas del observatorio.';
    get('expedientes-estado').dataset.state = 'error';
    get('expedientes-resultado').textContent = 'No se pudo cargar el catálogo de distritos y barrios.';
    const retry = get('expedientes-reintentar');
    retry.hidden = false;
    retry.addEventListener('click', () => location.reload());
  });
})();
