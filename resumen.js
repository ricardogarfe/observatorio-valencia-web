(() => {
  const get = id => document.getElementById(id);
  const number = new Intl.NumberFormat('es-ES',{useGrouping:'always',maximumFractionDigits:2});
  const fmt = value => value == null ? 'No disponible' : number.format(value);
  function table(id,headers,rows) {
    const target = get(id);
    target.replaceChildren();
    const head = target.createTHead().insertRow();
    for (const label of headers) {
      const cell = document.createElement('th');
      cell.scope = 'col';
      cell.textContent = label;
      head.append(cell);
    }
    const body = target.createTBody();
    for (const [label,...values] of rows) {
      const row = body.insertRow();
      const title = document.createElement('th');
      title.scope = 'row';
      title.textContent = label;
      row.append(title);
      for (const value of values) row.insertCell().textContent = value;
    }
  }

  function initialize([{history,works,areas,districts,years,periods},geo,documents,stock,university,participa]) {
    const {profile,scopes,receipts,cut} = Observatorio.profiles({history,works,areas,districts},geo,university);
    const compare = get('compare');
    const mode = get('compare-mode');
    const params = new URLSearchParams(location.search);
    if (['areas','districts'].includes(params.get('modo'))) mode.value = params.get('modo');
    const selected = new Set((params.get('comparar') || '').split(',').filter(id => scopes.has(id) && id !== 'city'));

    function directory() {
      const normalize = value => value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
      const query = normalize(get('find-area').value.trim());
      const list = get('area-list');
      list.replaceChildren();
      let count = 0;
      for (const [d,name] of [...districts].sort((a,b) => a[0]-b[0])) {
        const group = document.createElement('section');
        const title = document.createElement('h3');
        title.textContent = name;
        group.append(title);
        for (const [b,row] of areas) {
          if (row.distrito_id !== d || !normalize(name+' '+row.nombre).includes(query)) continue;
          const button = document.createElement('button');
          button.type = 'button';
          const reviews = documents?.revisiones.filter(r => r.casos.some(c => c.codigo_barrio === b)) || [];
          button.textContent = [row.nombre,...reviews.map(r => r.periodo)].join(' · ');
          button.onclick = () => {
            mode.value = 'profile';
            selected.clear();
            Observatorio.set({b});
            get('directory').open = false;
            get('place').scrollIntoView();
          };
          group.append(button);
          count++;
        }
        if (group.children.length > 1) list.append(group);
      }
      get('area-count').textContent = count+' de '+areas.size+' barrios';
    }
    get('find-area').oninput = directory;
    directory();

    function comparisonKeys({d,b},key) {
      const base = mode.value === 'districts' ? (d ? ['d'+d] : []) :
        mode.value === 'areas' ? (b ? ['b'+b] : []) : [...new Set([key,d ? 'd'+d : 'city','city'])];
      const accepts = id => mode.value === 'profile' || id.startsWith(mode.value === 'areas' ? 'b' : 'd');
      for (const id of selected) {
        if (!accepts(id) || base.includes(id)) selected.delete(id);
      }
      const keys = [...base,...selected];
      compare.replaceChildren(new Option('Seleccionar territorio',''));
      for (const [id,item] of scopes) {
        if (id !== 'city' && accepts(id) && !keys.includes(id)) {
          compare.add(new Option((item.b ? 'Barrio · ' : 'Distrito · ')+item.name,id));
        }
      }
      compare.disabled = compare.options.length === 1;
      get('all-districts').hidden = mode.value !== 'districts';
      get('chosen').replaceChildren(...[...selected].map(id => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = scopes.get(id).name+' ×';
        button.setAttribute('aria-label','Quitar '+(id.startsWith('b') ? 'barrio ' : 'distrito ')+scopes.get(id).name);
        button.onclick = () => { selected.delete(id); render(Observatorio.state); };
        return button;
      }));
      get('compare-info').textContent = mode.value === 'profile' ? '' :
        (keys.length < 2 ? 'Elige al menos dos territorios para comparar.' : keys.length+' territorios seleccionados.')+
        (base.length ? ' La ficha activa aporta '+scopes.get(base[0]).name+'.' : '');
      const url = new URL(location.href);
      if (selected.size) url.searchParams.set('comparar',[...selected].join(','));
      else url.searchParams.delete('comparar');
      if (mode.value !== 'profile') url.searchParams.set('modo',mode.value);
      else url.searchParams.delete('modo');
      window.history.replaceState(null,'',url);
      get('export').disabled = keys.length === 0;
      return keys;
    }

    function showDocuments({d,b,year}) {
      const target = get('reviews');
      target.replaceChildren();
      const reviews = documents?.revisiones.filter(r => r.periodo === year && (!d || d === r.distrito_id)) ?? [];
      const count = reviews.reduce((sum,r) => sum+r.casos.filter(c => !b || c.codigo_barrio === b).length,0);
      get('documents').textContent = !documents ? 'Fichas no disponibles por un error de carga.' :
        !reviews.length ? 'Pendiente de revisión documental para este ámbito y año.' :
        !count ? 'La revisión parcial del distrito todavía no incluye fichas de este barrio.' :
        count+(count === 1 ? ' ficha en la revisión parcial de ' : ' fichas en la revisión parcial de ')+year+'. Incluyen distintos tipos de actuación y pueden recoger hitos de otros años.';
      for (const review of reviews) {
        const anchor = document.createElement('a');
        const url = new URL(Observatorio.link('analisis.html#expedientes'));
        url.searchParams.set('distrito',review.distrito_id);
        anchor.href = url.href;
        anchor.textContent = 'Abrir seguimiento · '+review.distrito+(b ? ' · '+areas.get(b).nombre : '');
        target.append(anchor);
      }
      for (const other of documents?.revisiones ?? []) {
        if (other.periodo === year || (d && d !== other.distrito_id)) continue;
        if (b && !other.casos.some(item => item.codigo_barrio === b)) continue;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'secondary';
        button.textContent = 'Ver revisión de '+other.distrito+' · '+other.periodo;
        button.onclick = () => {
          const url = new URL(Observatorio.link('analisis.html#expedientes'));
          url.searchParams.set('distrito',other.distrito_id);
          url.searchParams.set('revision',other.periodo);
          location.assign(url);
        };
        target.append(button);
      }
      if (!reviews.length) {
        const anchor = document.createElement('a');
        anchor.href = Observatorio.link('analisis.html#expedientes');
        anchor.textContent = 'Consultar cobertura y expedientes';
        target.append(anchor);
      }
    }

    function chart(columns,{from,to,year}) {
      const mode = get('chart-metric').value;
      function measure(item) {
        if (mode === 'tourism') return item.units ? item.rate : null;
        if (mode === 'housing') {
          if (item.b || !item.population(year) || item.licence(year) == null) return null;
          return 1000*item.licence(year)/item.population(year);
        }
        const initial = item.population(from);
        return initial ? 100*(item.population(to)-initial)/initial : null;
      }
      const values = columns.map(measure);
      const min = Math.min(0,...values.filter(v => v != null));
      const max = Math.max(0,...values.filter(v => v != null));
      const range = max-min || 1;
      const origin = -100*min/range;
      get('comparison-chart').replaceChildren(...columns.map((item,index) => {
        const value = values[index];
        const line = document.createElement('div');
        const name = document.createElement('span');
        name.textContent = item.name;
        const track = document.createElement('div');
        const bar = document.createElement('div');
        track.style.setProperty('--origin',origin+'%');
        bar.style.marginLeft = (origin+100*Math.min(0,value)/range)+'%';
        bar.style.width = 100*Math.abs(value)/range+'%';
        if (value < 0) bar.className = 'negative';
        track.append(bar);
        const label = document.createElement('strong');
        if (item.b || item.d) name.textContent = (item.b ? 'Barrio · ' : 'Distrito · ')+item.name;
        label.textContent = value == null && item.b && mode === 'housing' ? 'Solo distrito' :
          value == null && mode === 'tourism' && item.units === 0 ? 'Sin asignación' : fmt(value)+(mode === 'population' ? ' %' : '');
        line.append(name,track,label);
        return line;
      }));
      get('chart-note').textContent = {
        population:'Variación del padrón entre '+from+' y '+to+'. Las caídas se representan a la izquierda del cero.',
        tourism:'Asignaciones parciales del registro GVA por cada 1.000 personas empadronadas en 2025.',
        housing:'Viviendas con licencia en '+year+' por cada 1.000 personas empadronadas el 1 de enero de ese año.'
      }[mode];
    }

    function render(state) {
      const {d,b,from,to,year} = state;
      const key = b ? 'b'+b : d ? 'd'+d : 'city';
      const current = profile(key);
      const columns = comparisonKeys(state,key).map(profile);
      const chartMetric = get('chart-metric');
      chartMetric.querySelector('[value="housing"]').disabled = mode.value === 'areas';
      if (mode.value === 'areas' && chartMetric.value === 'housing') chartMetric.value = 'population';
      chart(columns,state);
      get('chart-metric').onchange = () => chart(columns,state);
      const districtName = districts.get(d) || 'València';
      get('level').textContent = b ? 'Barrio · '+districtName : d ? 'Distrito · València' : 'Municipio · Visión general';
      get('place').textContent = current.name;
      const delta = item => item.population(to)-item.population(from);
      const relative = item => item.population(from) ? fmt(delta(item)*100/item.population(from))+' %' : 'No disponible';
      const change = delta(current);
      get('reading').textContent = `Entre enero de ${from} y enero de ${to}, la población empadronada ${change === 0 ? 'se mantuvo estable' : (change > 0 ? 'aumentó en ' : 'disminuyó en ')+fmt(Math.abs(change))+' personas ('+relative(current)+')'}.`;
      const cards = [
        ['Residentes',fmt(current.population(to)),'Padrón · '+to,'analisis.html#barrios'],
        ['VUT asignadas',current.units === 0 ? 'Sin asignación' : fmt(current.units),'GVA · parcial · 2025','index.html'],
        ['Recibos IAE',fmt(current.fiscal(2025).total),'2025 · '+current.fiscal(2025).coverage+' barrios','analisis.html#iae'],
        ['Viviendas con licencia',fmt(current.licence(year)),districtName+' · '+year,'obras.html#mapa']
      ];
      get('highlights').replaceChildren(...cards.map(([label,value,note,path]) => {
        const anchor = document.createElement('a');
        anchor.className = 'surface';
        anchor.href = Observatorio.link(path);
        const strong = document.createElement('strong');
        strong.textContent = value;
        const small = document.createElement('small');
        small.textContent = note;
        anchor.append(label,strong,small);
        return anchor;
      }));
      const metrics = [
        ['Residentes · '+from,p => fmt(p.population(from))],
        ['Residentes · '+to,p => fmt(p.population(to))],
        ['Cambio de población',relative],
        ['VUT asignadas · 2025',p => p.units === 0 ? 'Sin asignación' : fmt(p.units)],
        ['De confianza alta',p => fmt(p.tourism('u_confianza_alta'))],
        ['Plazas asignadas en VUT',p => fmt(p.tourism('plazas_u'))],
        ['VUT por 1.000 residentes · 2025',p => p.units === 0 ? 'Sin asignación' : fmt(p.rate)],
        ['Recibos IAE · 2025',p => fmt(p.fiscal(2025).total)],
        ['De actividad local',p => fmt(p.fiscal(2025).local)],
        ['Cobertura IAE · barrios',p => p.fiscal(2025).coverage],
        ['Hoteles · concedida',p => fmt(p.catav('HOTEL','CONCEDIDA'))],
        ['Hoteles · en trámite',p => fmt(p.catav('HOTEL','EN TRÁMITE'))],
        ['Hostales · concedida',p => fmt(p.catav('HOSTAL','CONCEDIDA'))],
        ['Hostales · en trámite',p => fmt(p.catav('HOSTAL','EN TRÁMITE'))],
        ['Entradas del directorio UPV',p => fmt(p.universityCount)],
        ['Residencias identificadas · parcial',p => fmt(p.residences.length || null)],
        ['Plazas anunciadas en residencias',p => fmt(p.residenceSeats)],
        ['Colegios mayores identificados',p => fmt(p.colleges.length || null)]
      ];
      if (mode.value !== 'areas') {
        metrics.push(['Viviendas autorizadas · '+year,p => p.b ? 'Solo distrito' : fmt(p.licence(year))]);
      }
      get('lodging-note').textContent = 'CATAV · '+cut+'. Registros de hotel y hostal por estado, con cobertura parcial fuera del Plan Especial de Ciutat Vella. UPV · '+(university?.corte || 'sin fecha')+'. Entradas de distintas modalidades. Una fila ausente se muestra como no disponible.';
      if (stock) {
        metrics.push(
          ['Inmuebles residenciales · 2025',p => fmt(stock.catastro[p.key]?.residencial)],
          ['Edad media · años',p => fmt(stock.catastro[p.key]?.edad)],
          ['Viviendas colectivas alquiladas · 2023',p => fmt(stock.alquiler[p.key]?.viviendas)],
          ['Mediana mensual · €',p => fmt(stock.alquiler[p.key]?.mensual)],
          ['Mediana mensual · €/m²',p => fmt(stock.alquiler[p.key]?.metro)]
        );
      }
      get('housing-note').textContent = stock
        ? 'Catastro cuenta inmuebles residenciales. La edad media usa una selección por superficie y antigüedad. El alquiler corresponde a vivienda colectiva en 2023. Se omiten las medianas de grupos de barrios y las que la fuente reserva por baja cobertura.'
        : 'No se pudo cargar el archivo de Catastro, alquiler y licencias históricas.';

      get('comparison').hidden = columns.length === 0;
      const columnName = p => p.b ? 'Barrio · '+p.name : p.d ? 'Distrito · '+p.name : 'València';
      table('comparison',['Indicador',...columns.map(columnName)],metrics.map(([label,value]) => [label,...columns.map(value)]));
      get('trend-title').textContent = 'Evolución · '+current.name;
      get('trend-description').textContent = 'Serie completa. Padrón a 1 de enero e IAE por ejercicio. Las tres últimas columnas corresponden a '+(d ? 'todo el distrito de '+districtName : 'València')+'. Una licencia de construcción puede autorizar varias viviendas. La serie de licencias por uso cubre 2015–2025 y el Anuario de viviendas autorizadas cubre 2022–2024.';
      const dates = [...new Set([...years,...periods,...history.iae.map(r => r.anio)])].sort();
      table('trends',['Año','Residentes','Recibos IAE','Barrios IAE','Licencias · uso vivienda','Viviendas autorizadas','Licencias de rehab. integral'],dates.map(y => {
        const tax = current.fiscal(y);
        const count = Observatorio.housingPermits(stock,y,d);
        return [y,fmt(current.population(y)),fmt(tax.total),tax.coverage,fmt(count),fmt(current.licence(y)),fmt(current.licence(y,'Rehabilitación Integral'))];
      }));
      const observed = periods.filter(y => current.licence(y) != null);
      const first = observed[0],last = observed.at(-1);
      const paired = [...areas].filter(([code,row]) => (!d || row.distrito_id === d) && (!b || b === code) &&
        receipts.has(from+'/'+code) && receipts.has(to+'/'+code)).map(([code]) => code);
      const sum = y => paired.reduce((acc,code) => acc+receipts.get(y+'/'+code).total,0);
      const fiscal = paired.length ? `En ${b ? current.name : paired.length+" barrios con datos en ambos ejercicios"}, los recibos IAE pasaron de ${fmt(sum(from))} en ${from} a ${fmt(sum(to))} en ${to}.` : 'Faltan datos de IAE comparables para los dos años seleccionados.';
      const housing = observed.length >= 2 ? `En ${districtName} se autorizaron ${fmt(current.licence(first))} viviendas en ${first} y ${fmt(current.licence(last))} en ${last}.` : 'Faltan dos cortes de licencias para comparar.';
      get('finding').textContent = fiscal+' '+housing+' El registro turístico aporta un único corte parcial. Estas series por sí solas no acreditan cambios de uso.';
      const chosen = participa?.propuestas.filter(r => b ? r.barrios.includes(b) : !d || r.distrito === d);
      get('public-works').textContent = chosen ? chosen.length+' propuestas identificadas en las tablas · '+
        chosen.filter(p=>p.contrastes.some(e=>e.expediente)).length+' con expediente vinculado · '+
        chosen.filter(p=>['Obra e instalación','Señalización'].includes(p.revision?.resultado)).length+
        ' con intervención física confirmada. La búsqueda documental es parcial. El territorio corresponde a la votación.' : 'Seguimiento no disponible.';
      showDocuments(state);
      get('overview-data').hidden = false;
    }
    mode.onchange = () => { selected.clear(); render(Observatorio.state); };
    compare.onchange = () => {
      if (compare.value) selected.add(compare.value);
      render(Observatorio.state);
    };
    get('all-districts').onclick = () => {
      for (const d of districts.keys()) selected.add('d'+d);
      render(Observatorio.state);
    };
    get('clear-compare').onclick = () => { selected.clear(); render(Observatorio.state); };
    get('export').onclick = () => {
      const lines = [...get('comparison').rows].map(row => [...row.cells].map(cell =>
        '"'+cell.textContent.replaceAll('"','""')+'"').join(';'));
      const file = new Blob(['\uFEFF'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'});
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      link.download = 'valencia-'+mode.value+'.csv';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href),1000);
    };
    if (stock?.mercado) {
      const {alquiler,trimestres,total} = stock.mercado;
      table('rental-history',['Año','Viviendas','Mediana €/mes','Mediana €/m² al mes'],
        alquiler.map(row => [row.anio,fmt(row.viviendas),fmt(row.mensual),fmt(row.metro)]));
      table('sales',['Trimestre','Transacciones','Nueva','Segunda mano','Tasación media libre €/m²'],
        trimestres.map((row,index) => [index+1,fmt(row.total),fmt(row.nueva),fmt(row.usada),fmt(row.tasacion)]));
      get('market-reading').textContent = 'En 2024 se registraron '+fmt(total)+' transacciones en València. La tasación media se refiere al valor estimado de la vivienda libre.';
      get('market').hidden = false;
    }
    Observatorio.subscribe(render);
  }

  Promise.all([Observatorio.ready,Observatorio.load('datos_barrios.geojson'),
    Observatorio.load('datos_expedientes.json').catch(() => null),
    Observatorio.load('datos_parque.json').catch(() => null),
    Observatorio.load('datos_universitarios.json').catch(() => null),
    Observatorio.load('datos_participa.json').catch(() => null)]).then(initialize).catch(error => {
      console.error(error);
      get('reading').textContent = 'No se pudieron cargar los datos de la ficha. Recarga la página para reintentar.';
    });
})();
