(() => {
  const get = id => document.getElementById(id);
  const number = new Intl.NumberFormat('es-ES',{useGrouping:'always'});
  const fmt = n => n == null ? 'No disponible' : number.format(n);
  const date = day => day ? day.split('-').reverse().join('/') : 'No disponible';
  const params = new URLSearchParams(location.search);
  const fields = {stage:'estado', kind:'actuacion', use:'destino', period:'periodo'};
  const ranks = new Map([['Inicio comunicado',1],['Autorización comunicada',2],['En trámite',3],
    ['Proyecto aprobado',3],['Licitación',3],['Proyecto en revisión',3],['Proyecto visado',3]]);
  const normalize = value => value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
  const sources = item => [...new Set(Object.values(item.fuentes).map(url => new URL(url).hostname))];
  const sum = rows => rows.length ? rows.reduce((acc,row) => acc+row.viviendas,0) : null;
  let scoped = [];
  let visible = [];

  function fill(id,values) {
    const choices = [...new Set(values)].sort();
    get(id).replaceChildren(new Option('Todos',''),...choices.map(value => new Option(value,value)));
    if (choices.includes(params.get(id))) get(id).value = params.get(id);
  }

  function inventory() {
    const query = normalize(get('search').value.trim());
    const source = get('source').value;
    visible = scoped.filter(row => Object.entries(fields).every(([id,key]) =>
      !get(id).value || get(id).value === String(row[key])) && (!source || sources(row).includes(source)) &&
      normalize([row.titulo,row.id,row.barrio,row.distrito].join(' ')).includes(query));
    get('count').textContent = scoped.length ? visible.length+' de '+scoped.length+' fichas del territorio' :
      'Sin fichas localizadas para este ámbito. La revisión es parcial.';
    get('filters-used').textContent = [...Object.keys(fields),'source','search'].map(id => get(id).value).filter(Boolean).join(' · ');
    get('csv').disabled = !visible.length;
    get('cases').replaceChildren(...visible.map(item => {
      const panel = window.casePanel(item);
      panel.dataset.reference = item.id;
      const meta = panel.querySelector('summary span');
      meta.textContent = [item.barrio,item.actuacion,item.destino,item.estado,date(item.fecha_evidencia)].join(' · ');
      panel.open = visible.length === 1;
      return panel;
    }));
    const url = new URL(location.href);
    for (const id of [...Object.keys(fields),'source','search','horizon']) {
      if (get(id).value) url.searchParams.set(id,get(id).value);
      else url.searchParams.delete(id);
    }
    history.replaceState(null,'',url);
  }

  function clear() {
    for (const id of [...Object.keys(fields),'source','search']) get(id).value = '';
    inventory();
  }

  Observatorio.ready.then(({works})=>{
    const data=Modelos.plazos(works.pai);
    get('plazos').textContent=data.length?'':'No disponible';
    for(const x of data){
      const p=document.createElement('p');
      p.textContent=x.nombre+' · '+date(x.fecha_replanteo)+' → '+date(x.fecha_recepcion)+' · '+fmt(x.dias)+' días';
      get('plazos').append(p);
    }
  });
  function scenarios() {
    const horizon = +get('horizon').value;
    get('hitos-cartera').replaceChildren();
    for(const group of Modelos.cartera(scoped,horizon)){
      const tr=get('hitos-cartera').insertRow();
      const cell=tr.insertCell();
      cell.append(group.nombre);
      for(const row of group.rows){
        const link=document.createElement('a');
        link.href=Observatorio.link('investigacion.html?ref='+encodeURIComponent(row.id)+'#registro');
        link.textContent=row.titulo;
        cell.append(document.createElement('br'),link);
      }
      for(const n of [group.rows.length,group.total,group.hasta,group.sinFecha])
        tr.insertCell().textContent=n==null?'—':fmt(n);
    }
    const plans = scoped.filter(row => row.actuacion === 'Nueva planta' && row.destino === 'Vivienda' &&
      row.viviendas != null && ranks.has(row.estado));
    const dated = plans.filter(row => row.fin_previsto != null && row.fin_previsto <= horizon);
    const undated = plans.filter(row => row.fin_previsto == null);
    const titles = ['Inicio comunicado','Con autorizaciones','Con propuestas'];
    get('scenarios').replaceChildren(...titles.map((title,i) => {
      const group = plans.filter(row => ranks.get(row.estado) <= i+1);
      const card = document.createElement('div');
      card.className = 'finding';
      const total = document.createElement('strong');
      total.textContent = fmt(sum(dated.filter(row => ranks.get(row.estado) <= i+1)));
      const note = document.createElement('small');
      note.textContent = 'Sin año de fin · '+fmt(sum(group.filter(row => row.fin_previsto == null)));
      card.append(title+' · hasta '+horizon,total,note);
      return card;
    }));
    get('outlook').textContent = plans.length ?
      'Fichas dentro del horizonte · '+dated.length+' · Sin año de fin · '+undated.length+' · Con fin posterior · '+(plans.length-dated.length-undated.length)+'. Pulsa un proyecto para consultar su evidencia.' :
      'Sin capacidad residencial cuantificada en este ámbito. La cobertura parcial impide interpretar este vacío como cero viviendas.';
    const body = get('portfolio').tBodies[0];
    body.replaceChildren();
    get('portfolio').hidden = !plans.length;
    for (const item of plans.sort((a,b) => (a.fin_previsto ?? Infinity)-(b.fin_previsto ?? Infinity))) {
      const row = body.insertRow();
      const button = document.createElement('button');
      button.textContent = item.titulo;
      button.onclick = () => {
        clear();
        const panel = [...get('cases').children].find(p => p.dataset.reference === item.id);
        panel.open = true;
        panel.querySelector('summary').focus();
        panel.scrollIntoView({block:'center'});
      };
      row.insertCell().append(button);
      for (const value of [item.barrio,item.estado,fmt(item.viviendas),item.fin_previsto ?? 'Sin horizonte']) {
        row.insertCell().textContent = value;
      }
    }
  }

  function sourceRow(target,ref,url,...cells) {
    const row = target.insertRow();
    const link = document.createElement('a');
    link.href = url;
    link.textContent = ref;
    row.insertCell().append(link);
    for (const cell of cells) row.insertCell().textContent = cell;
  }

  const groups = ['Ejecutado','En ejecución','Ejecución con revisión','Tramitación','Redacción','No disponible'];
  const filterRules = {
    'Contratación':r => r.contrastes.some(e => e.expediente),
    'Obras':r => r.contrastes.some(e => e.tipo === 'Obras'),
    'Servicios':r => r.contrastes.some(e => e.tipo === 'Servicios'),
    'Revisadas':r => !!r.revision,
    'Material':r => ['Obra e instalación','Señalización'].includes(r.revision?.resultado),
    'Pendientes':r => r.revision?.resultado === 'Sin prueba material adicional'
  };
  function proposalView(data,proposals,name) {
    const target = get('proposal-list');
    const select = get('proposal-phase');
    const search = get('proposal-search');
    const exportButton = get('proposal-csv');
    const counts = get('proposal-counts');
    counts.replaceChildren();
    get('contract-summary').replaceChildren();
    get('contract-period').textContent = '';
    target.replaceChildren();
    exportButton.disabled = true;
    if (!proposals) {
      get('participa-summary').textContent = 'Seguimiento no disponible.';
      return;
    }
    const phase = select.value || new URLSearchParams(location.search).get('fase') || '';
    const options = [['','Todas'],['Material','Intervención confirmada'],['Revisadas','Revisión material'],['Pendientes','Sin prueba adicional'],
      ['Contratación','Con expediente'],['Obras','Contrato de obras'],['Servicios','Contrato de servicios'],...groups.map(g => [g,g])];
    const refs = new Set(proposals.flatMap(r=>r.contrastes.map(e=>e.expediente).filter(Boolean)));
    const material = proposals.filter(filterRules.Material);
    const metrics = [['Propuestas con expediente',proposals.filter(filterRules.Contratación).length,refs.size+' expedientes distintos'],
      ['Intervenciones confirmadas',material.length,material.filter(r=>r.revision.resultado==='Obra e instalación').length+' de obra e instalación · '+material.filter(r=>r.revision.resultado==='Señalización').length+' de señalización'],
      ['Propuestas revisadas por ejecución',proposals.filter(filterRules.Revisadas).length,proposals.filter(filterRules.Pendientes).length+' sin prueba material adicional']];
    for (const [label,value,note] of metrics) {
      const card = document.createElement('div');
      card.className = 'finding';
      const n = document.createElement('strong');
      n.textContent = value;
      const small = document.createElement('small');
      small.textContent = note;
      card.append(label,n,small);
      get('contract-summary').append(card);
    }
    get('contract-period').textContent = name+' · Revisión del '+date(data.cruce.corte)+' · '+data.cruce.fuentes.map(f =>
      f.filas+(f.nombre==='menores'?' adjudicaciones menores':' filas de formalización')+' hasta '+date(f.hasta)).join(' · ')+'. Las cifras superiores corresponden al territorio completo. Los filtros siguientes afectan a la tabla y al CSV.';
    const matches = (r,g) => !g || (filterRules[g] ? filterRules[g](r) : r.grupo === g);
    select.replaceChildren(...options.map(([g,label]) => new Option(label+' ('+proposals.filter(r => matches(r,g)).length+')',g)));
    if (options.some(([g]) => g === phase)) select.value = phase;
    const all = [...proposals].sort((a,b) => groups.indexOf(a.grupo)-groups.indexOf(b.grupo) || a.id-b.id);
    for (const [g,label] of options.slice(1)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'secondary';
      button.value = g;
      const n = proposals.filter(r => matches(r,g)).length;
      button.textContent = n+' · '+label;
      button.disabled = !n;
      button.onclick = () => {
        select.value = select.value === g ? '' : g;
        search.value = '';
        renderList();
      };
      counts.append(button);
    }
    function renderList() {
      const input = normalize(search.value.trim());
      const list = all.filter(r => matches(r,select.value) &&
        normalize([r.titulo,r.ambito,r.id,...r.contrastes.map(c => c.expediente)].join(' ')).includes(input));
      for (const button of counts.children) button.setAttribute('aria-pressed',String(button.value === select.value));
      const contracts = new Set(list.flatMap(r => r.contrastes.map(e => e.expediente).filter(Boolean)));
      get('participa-summary').textContent = name+' · '+list.length+' de '+proposals.length+' propuestas · '+contracts.size+' expedientes vinculados en la selección · VLCParticipa al '+date(data.propuestas[0].consulta);
      target.replaceChildren();
      for (const r of list) {
        const tr = target.insertRow();
        const link = (parent,text,url) => {
          const a = document.createElement('a');
          a.textContent = text;
          a.href = url;
          parent.append(a);
        };
        const proposal = tr.insertCell();
        link(proposal,r.id+' · '+r.titulo,r.seguimiento);
        proposal.append(document.createElement('br'));
        link(proposal,r.ambito+' · pág. '+r.pagina,data.fuente+'#page='+r.pagina);
        proposal.append(document.createElement('br'));
        link(proposal,'Ficha unificada',Observatorio.link('investigacion.html?ref='+encodeURIComponent('VLCParticipa · '+r.id)+'#registro'));
        const status = tr.insertCell();
        const label = document.createElement('strong');
        label.textContent = r.grupo;
        status.append(label);
        if (r.hitos.length>1) {
          const history = document.createElement('details');
          const summary = document.createElement('summary');
          summary.textContent = 'Ver hitos del portal';
          history.append(summary,r.hitos.join(' · '));
          status.append(history);
        }
        const check = tr.insertCell();
        if (r.revision) {
          const outcome = document.createElement('strong');
          outcome.textContent = r.revision.resultado;
          const note = document.createElement('p');
          note.textContent = r.revision.lectura;
          check.append(outcome,note);
        }
        for (const e of r.contrastes) {
          const p = document.createElement('p');
          link(p,e.hito+' · '+date(e.fecha),e.url);
          if (e.expediente) {
            const code = document.createElement('strong');
            code.textContent = e.expediente;
            p.append(document.createElement('br'),code,' · '+e.tipo+' · '+e.vinculo+'. ');
            if (e.propuestas?.length>1) p.append('Compartido entre '+e.propuestas.length+' propuestas. ');
            if (e.expediente==='E03401202600079500' && [7316,9081].includes(r.id))
              p.append('El contrato cita la propuesta, pero su objeto agrupa pasos peatonales. Falta precisar qué parte de la pavimentación solicitada cubre. ');
          }
          p.append(' '+e.detalle);
          check.append(p);
        }
        if (!r.contrastes.length && !r.revision) check.textContent = 'Sin contraste adicional';
      }
      get('proposal-list').closest('.table-scroll').scrollTop = 0;
      exportButton.disabled = !list.length;
      exportButton.onclick = () => downloadCsv('seguimiento-participa.csv',[
        ['numero','titulo','ambito','distrito','barrios','grupo','hitos_publicados','consulta','seguimiento','tabla','revision_material','lectura','fecha_revision','expedientes','contrastes'],
        ...list.map(r=>[r.id,r.titulo,r.ambito,r.distrito,r.barrios.join(', '),r.grupo,r.hitos.join(' | '),r.consulta,r.seguimiento,
          data.fuente+'#page='+r.pagina,r.revision?.resultado,r.revision?.lectura,r.revision?.corte,
          r.contrastes.map(e=>e.expediente).filter(Boolean).join(' | '),r.contrastes.map(e=>[e.fecha,e.hito,e.tipo,e.expediente,e.vinculo,e.detalle,e.url].join(' · ')).join(' | ')])
      ]);
      const url = new URL(location.href);
      for (const [key,value] of [['fase',select.value],['propuesta',search.value]]) {
        if (value) url.searchParams.set(key,value);
        else url.searchParams.delete(key);
      }
      history.replaceState(null,'',url);
    }
    search.oninput = select.onchange = renderList;
    get('proposal-clear').onclick = () => { select.value = search.value = ''; renderList(); };
    renderList();
  }
  function report(base,data,stock,geo,university,participa) {
    const {areas,districts} = base;
    const {profile,cut,receipts} = Observatorio.profiles(base,geo,university);
    get('proposal-search').value = params.get('propuesta') || '';
    const audit = data.revision_actas;
    get('revision').hidden = !audit;
    if (audit) {
      const counts = new Map();
      for (const entry of audit.filas) {
        counts.set(entry.resultado,(counts.get(entry.resultado) || 0)+1);
        const row = get('audit').insertRow();
        const link = document.createElement('a');
        link.href = entry.fuente;
        link.textContent = entry.id;
        row.insertCell().append(link);
        row.insertCell().textContent = entry.resultado;
        row.insertCell().textContent = entry.detalle;
      }
      get('audit-count').textContent = 'Ver '+audit.filas.length+' referencias · '+date(audit.fecha)+' · '+
        [...counts].map(([label,n]) => label+' ('+n+')').join(' · ');
    }
    const rows = Observatorio.projects(data).sort((a,b) => b.fecha_evidencia.localeCompare(a.fecha_evidencia));
    const covered = new Set(rows.map(r => r.codigo_barrio));
    get('coverage-title').textContent = 'Cobertura de València · '+covered.size+' de '+areas.size+' barrios con ficha · '+(areas.size-covered.size)+' pendientes';
    function directory() {
      const body = get('coverage-rows');
      body.replaceChildren();
      for (const [code,area] of areas) {
        if (get('pending-only').checked && covered.has(code)) continue;
        const row = body.insertRow();
        const button = document.createElement('button');
        button.className = 'secondary';
        button.textContent = area.nombre;
        const count = rows.filter(r => r.codigo_barrio === code).length;
        button.onclick = () => {
          get('cobertura').open = false;
          get('proposal-search').value = '';
          clear();
          Observatorio.set({b:code});
          const section = get(count ? 'inventario' : 'participa');
          if (!count) section.querySelector('details').open = true;
          section.scrollIntoView();
        };
        row.insertCell().append(button);
        row.insertCell().textContent = districts.get(area.distrito_id);
        row.insertCell().textContent = count || 'Sin ficha';
        row.insertCell().textContent = participa?.propuestas.filter(r => r.barrios.includes(code)).length || 'No disponible';
      }
    }
    if (location.hash === '#cobertura') get('cobertura').open = true;
    document.querySelector('a[href="#cobertura"]').onclick = () => { get('cobertura').open = true; };
    get('pending-only').parentElement.hidden = covered.size === areas.size;
    get('pending-only').onchange = directory;
    directory();
    for (const [id,key] of Object.entries(fields)) fill(id,rows.map(row => String(row[key])));
    fill('source',rows.flatMap(sources));
    get('search').value = params.get('search') || '';
    if (['2027','2030','2035'].includes(params.get('horizon'))) get('horizon').value = params.get('horizon');
    get('horizon').onchange = () => { scenarios(); inventory(); };
    get('inventario').oninput = inventory;
    get('reset').onclick = clear;
    get('print').onclick = () => window.print();
    Observatorio.subscribe(({d,b,from,to,year}) => {
      const name = b ? 'Barrio de '+areas.get(b).nombre : d ? 'Distrito de '+districts.get(d) : 'València';
      scoped = rows.filter(row => (!d || row.distrito_id === d) && (!b || row.codigo_barrio === b));
      const monitoring = data.seguimiento_hotelero;
      const hotels = monitoring.filas.filter(r => b ? r.barrio === b : !d || areas.get(r.barrio)?.distrito_id === d);
      get('hotel-count').textContent = name+' · '+hotels.length+' referencias en la revisión del '+date(monitoring.corte)+'. Los casos sin barrio verificado solo se ven al seleccionar toda València.';
      get('hotel-list').replaceChildren();
      for (const h of hotels) sourceRow(get('hotel-list'),h.id,h.fuente,h.ubicacion,date(h.fecha),h.posterior ?? 'No disponible');
      const proposals = participa?.propuestas.filter(r => b ? r.barrios.includes(b) : !d || r.distrito === d);
      proposalView(participa,proposals,name);
      get('place').textContent = name+' · Revisión parcial al '+date(data.corte)+' · '+scoped.length+' fichas';
      const codes = [...areas].filter(([code,item]) => (!d || item.distrito_id === d) && (!b || code === b)).map(([code]) => code);
      const item = profile(b ? 'b'+b : d ? 'd'+d : 'city');
      const changes = codes.map(code => {
        const area = profile('b'+code);
        const first = area.population(from), last = area.population(to);
        return first == null || last == null ? null : last-first;
      });
      const delta = changes.includes(null) ? null : changes.reduce((value,n) => value+n,0);
      get('context').textContent = name+' · Cambio de población '+from+'–'+to+' · '+(delta > 0 ? '+' : '')+fmt(delta)+
        (delta == null ? '' : ' residentes. '+(b ? '' : changes.filter(n => n>0).length+' barrios ganan población y '+changes.filter(n => n<0).length+' la pierden.'));
      const permits = y => Observatorio.housingPermits(stock,y,d);
      get('patterns').textContent = (d ? 'Distrito de '+districts.get(d) : 'València')+' · Licencias de uso vivienda en '+from+' y '+to+' · '+fmt(permits(from))+' y '+fmt(permits(to))+'. Viviendas autorizadas según el Anuario de '+year+' · '+fmt(item.licence(year))+'.';
      const catav = 'CATAV · '+date(cut)+' · cobertura parcial fuera de Ciutat Vella';
      const common = codes.filter(code => [from,to].every(y => Number.isFinite(receipts.get(y+'/'+code)?.total)));
      const fiscal = y => common.length ? common.reduce((sum,code) => sum+receipts.get(y+'/'+code).total,0) : null;
      const body = get('evidence');
      body.replaceChildren();
      for (const cells of [
        ['Inmuebles residenciales',fmt(stock?.catastro[item.key]?.residencial),'Catastro · 2025'],
        ...[...new Set([from,to])].map(y => ['Recibos IAE · '+y,fmt(fiscal(y)),'IAE · '+common.length+'/'+codes.length+' barrios con datos en ambos años']),
        ['Viviendas turísticas asignadas',item.units === 0 ? 'Sin asignación' : fmt(item.units),'GVA · 2025 · parcial'],
        ['Hoteles · registros concedidos',fmt(item.catav('HOTEL','CONCEDIDA')),catav],
        ['Hostales · registros concedidos',fmt(item.catav('HOSTAL','CONCEDIDA')),catav],
        ['Residencias de estudiantes',fmt(item.residences.length || null),'Directorio UPV · '+date(university?.corte)+' · parcial, sin colegios mayores']
      ]) {
        const row = body.insertRow();
        for (const value of cells) row.insertCell().textContent = value;
      }
      scenarios();
      inventory();
      if (get('report').hidden) {
        get('report').hidden = false;
        if (location.hash) get(location.hash.slice(1))?.scrollIntoView();
      }
    });
  }

  get('csv').onclick = () => {
    const keys = ['id','titulo','distrito','barrio','codigo_barrio','periodo','actuacion','destino','estado','fecha_evidencia','viviendas','fin_previsto','corte'];
    const rows = [keys.concat('hitos','fuentes'),...visible.map(row => keys.map(k => row[k]).concat(
      row.hitos.map(h => h.nombre+' · '+(h.dato ?? 'No disponible')).join(' | '),Object.values(row.fuentes).join(' | ')))];
    downloadCsv('actuaciones-valencia.csv',rows);
  };
  function downloadCsv(filename,rows) {
    const csv = rows.map(row => row.map(value => '"'+String(value ?? 'No disponible').replaceAll('"','""')+'"').join(';')).join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}));
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href),1000);
  };
  let closed = [];
  window.onbeforeprint = () => {
    closed = [...document.querySelectorAll('#cases details:not([open])')];
    closed.forEach(panel => panel.open = true);
  };
  window.onafterprint = () => closed.forEach(panel => panel.open = false);
  Promise.all([Observatorio.ready,Observatorio.load('datos_expedientes.json'),...['datos_parque.json','datos_barrios.geojson','datos_universitarios.json','datos_participa.json'].map(path => Observatorio.load(path).catch(() => null))])
    .then(args => report(...args)).catch(error => {
      console.error(error);
      get('place').textContent = 'Inventario no disponible. Recarga para reintentar.';
    });
  Observatorio.load('historial.json').then(data => {
    for (const entry of data.versiones) {
      const row = get('versions').insertRow();
      for (const value of [entry.fecha,entry.fuente,entry.cobertura,entry.cambios]) row.insertCell().textContent = value;
    }
    get('health').textContent = 'Última validación local · '+data.validacion;
  }).catch(() => { get('health').textContent = 'Historial no disponible.'; });
})();
