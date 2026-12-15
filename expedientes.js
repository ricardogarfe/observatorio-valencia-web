(() => {
  const get = id => document.getElementById(id);
  const district = get('expedientes-distrito');
  const year = get('expedientes-anio');
  const neighborhood = get('expedientes-barrio');
  const coverage = get('expedientes-cobertura');
  const list = get('expedientes-casos');

  function links(container, entries) {
    container.replaceChildren();
    entries.forEach(([label,url], i) => {
      if (i) container.append(' · ');
      const link = document.createElement('a');
      link.href = url;
      link.textContent = label;
      container.append(link);
    });
  }

  function casePanel(item, standalone=false) {
    const panel = document.createElement('details');
    const summary = document.createElement('summary');
    const meta = document.createElement('span');
    meta.textContent = `${item.barrio} · ${item.tipo}`;
    summary.append(item.titulo, meta);
    const reference = document.createElement('p');
    reference.className = 'note';
    reference.textContent = `Referencia documental ${item.id}`;
    const timeline = document.createElement('dl');
    for (const stage of item.hitos) {
      const row = document.createElement('div');
      const title = document.createElement('dt');
      const body = document.createElement('dd');
      title.textContent = stage.nombre;
      body.textContent = stage.dato ?? 'No disponible';
      if (stage.fuentes?.length) {
        const sources = document.createElement('p');
        sources.className = 'source-note';
        links(sources, stage.fuentes.map(key => [key,item.fuentes[key]]));
        body.append(sources);
      }
      row.append(title,body);
      timeline.append(row);
    }
    panel.append(summary, reference, timeline);
    if (standalone !== true) {
      const link = document.createElement('a');
      link.href = Observatorio.link('investigacion.html?ref='+encodeURIComponent(item.id)+'#registro');
      link.textContent = 'Abrir ficha unificada';
      panel.append(link);
    }
    return panel;
  }

  function initialize(works,historical) {
    const status = get('expedientes-estado');
    const result = get('expedientes-resultado');
    const retry = get('expedientes-reintentar');
    const available = get('expedientes-disponibles');
    const date = new Intl.DateTimeFormat('es-ES',{dateStyle:'long',timeZone:'UTC'});
    const format = new Intl.NumberFormat('es-ES',{useGrouping:'always'});
    const annual = works.licencias.filter(row => row.distrito_id != null && row.mes == null && row.desglose === 'Total');
    const districts = new Map(annual.map(row => [row.distrito_id,row.territorio]));
    const neighborhoods = new Map(historical.padron.filter(row => row.codigo_barrio != null).map(row => [row.codigo_barrio,row]));
    const reviews = new Map();
    let phase = 'loading';
    let cut;
    let featured;

    district.replaceChildren(...[...districts].sort((a,b) => a[0]-b[0]).map(([code,name]) => new Option(name,code)));

    function setYears(entries) {
      const previous = year.value;
      const years = [...new Set([...annual.map(row => row.periodo),...entries.map(entry => entry.periodo)])].sort((a,b) => b-a);
      year.replaceChildren(...years.map(value => new Option(value,value)));
      if (years.includes(Number(previous))) year.value = previous;
    }

    let reviewYear = Number(new URLSearchParams(location.search).get('revision'));
    function chooseReview(d,b,period) {
      reviewYear = period;
      const url = new URL(location.href);
      url.searchParams.set('revision',period);
      history.replaceState(null,'',url);
      const hasAnnual = annual.some(row => row.periodo === period);
      Observatorio.set(hasAnnual ? {d,b,year:period} : {d,b},'review');
    }
    function showFeatured() {
      district.value = featured.distrito_id;
      year.value = featured.periodo;
      neighborhood.value = '';
      chooseReview(+district.value,0,+year.value);
    }

    function updateCases(current, districtName, period) {
      const matches = (current?.casos ?? []).filter(item => !neighborhood.value || item.codigo_barrio === Number(neighborhood.value));
      list.replaceChildren(...matches.map(casePanel));
      if (matches.length === 1) list.firstElementChild.open = true;
      status.dataset.state = phase === 'ready' ? (current ? 'reviewed' : 'pending') : phase;
      retry.hidden = phase !== 'error';
      available.hidden = phase !== 'ready' || !featured || matches.length > 0;
      const place = neighborhood.value ? `${neighborhood.selectedOptions[0].textContent} (${districtName})` : districtName;
      if (phase === 'loading') {
        result.textContent = 'Cargando fichas documentales…';
      } else if (phase === 'error') {
        result.textContent = 'No se pudieron cargar las fichas documentales. Puedes reintentar o seguir consultando los filtros y la cifra del Anuario cuando esté disponible.';
      } else if (!current) {
        result.textContent = `Pendiente de revisión documental · ${place} · ${period}`;
      } else if (!matches.length) {
        result.textContent = `La revisión disponible no incluye fichas para ${place} · ${period}.`;
      } else {
        result.textContent = `${matches.length} ${matches.length === 1 ? 'ficha disponible' : 'fichas disponibles'} · ${place} · ${period}`;
      }
    }

    function updateReview() {
      const districtCode = Number(district.value), period = Number(year.value);
      const current = reviews.get(`${districtCode}|${period}`);
      const names = [...neighborhoods.values()].filter(row => row.distrito_id === districtCode).sort((a,b) => a.nombre.localeCompare(b.nombre,'es'));
      const previous = neighborhood.value;
      neighborhood.replaceChildren(new Option('Todos los barrios',''),...names.map(row => new Option(row.nombre,row.codigo_barrio)));
      if (names.some(row => String(row.codigo_barrio) === previous)) neighborhood.value = previous;

      const districtName = districts.get(districtCode);
      const reviewedAt = current && (current.corte ?? cut);
      get('expedientes-corte').textContent = reviewedAt ? `Revisión al ${date.format(new Date(reviewedAt))}` : '';
      coverage.textContent = current?.cobertura ?? (phase === 'ready'
        ? 'La revisión documental de este distrito y año está pendiente. La cobertura de las fichas es independiente de la serie del Anuario.'
        : '');
      const units = annual.find(row => row.distrito_id === districtCode && row.periodo === period && row.tabla === 3 && row.indicador === 'Viviendas');
      get('expedientes-anuario').textContent = units?.valor != null
        ? `Anuario municipal · ${districtName}, ${period} · ${format.format(units.valor)} viviendas con licencia en todo el distrito. El Anuario no desglosa esta cifra por barrio.`
        : `Anuario municipal · ${districtName}, ${period} · No disponible`;
      const sources = [...(current?.fuentes ?? [])];
      if (units?.fuente && !sources.some(source => source.url === units.fuente)) {
        sources.push({nombre:'Tabla del Anuario municipal',url:units.fuente});
      }
      links(get('expedientes-fuentes'), sources.map(source => [source.nombre,source.url]));
      updateCases(current, districtName, period);
    }

    async function loadReviews() {
      phase = 'loading';
      updateReview();
      try {
        const response = await fetch('datos_expedientes.json', {cache:'no-cache'});
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        const entries = data.revisiones.filter(entry => districts.has(entry.distrito_id));
        entries.forEach(entry => reviews.set(`${entry.distrito_id}|${entry.periodo}`,entry));
        cut = data.corte;
        featured = entries.find(entry => entry.casos.length);
        if (featured) available.textContent = `Ver fichas de ${districts.get(featured.distrito_id)} · ${featured.periodo}`;
        const shortcuts = get('review-shortcuts');
        shortcuts.replaceChildren('Revisiones parciales');
        for (const entry of entries.filter(row => row.casos.length)) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'secondary';
          button.textContent = districts.get(entry.distrito_id)+' · '+entry.periodo+' ('+entry.casos.length+')';
          button.onclick = () => chooseReview(entry.distrito_id,0,entry.periodo);
          shortcuts.append(button);
        }
        setYears(entries);
        phase = 'ready';
        if (entries.some(r => r.periodo === reviewYear)) year.value = reviewYear;
        if (!Observatorio.state.d && featured) {
          const selected = entries.find(entry => entry.periodo === reviewYear && entry.casos.length);
          district.value = (selected || featured).distrito_id;
          year.value = selected?.periodo || Observatorio.state.year;
        }
      } catch (error) {
        phase = 'error';
        console.error('Error al cargar las fichas documentales', error);
      }
      updateReview();
    }

    district.onchange = () => chooseReview(+district.value,0,+year.value);
    year.onchange = () => chooseReview(+district.value,+neighborhood.value,+year.value);
    neighborhood.onchange = () => chooseReview(+district.value,+neighborhood.value,+year.value);
    Observatorio.subscribe(({d,b,year:annualYear},origin) => {
      if (origin === 'annual' || origin === 'reset') {
        reviewYear = 0;
        const url = new URL(location.href);
        url.searchParams.delete('revision');
        history.replaceState(null,'',url);
      }
      const period = [...year.options].some(o => +o.value === reviewYear) ? reviewYear : annualYear;
      district.value = d || featured?.distrito_id || district.options[0].value;
      year.value = period;
      updateReview();
      neighborhood.value = b || '';
      updateCases(reviews.get(district.value+'|'+period),districts.get(+district.value),period);
    });
    retry.addEventListener('click',loadReviews);
    available.addEventListener('click',showFeatured);
    setYears([]);
    get('expedientes-controles').disabled = false;
    loadReviews();
  }
  window.casePanel = casePanel;
  window.initializeExpedientes = initialize;
})();
