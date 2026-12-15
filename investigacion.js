const get = id => document.getElementById(id);
function tag(name,text,href) {
  const el=document.createElement(name);
  el.textContent=text;
  if (href) el.href=href;
  return el;
}
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function ficha({id,c,p,h},open) {
  const panel=c ? window.casePanel(c,true) : tag('details','');
  if (!c) panel.append(tag('summary',id+' · '+(p?.titulo || h.ubicacion)));
  panel.open=open;
  if(c) panel.append(tag('p','Corte documental · '+c.corte),tag('p',[c.estado,c.fecha_evidencia,c.destino,c.viviendas && c.viviendas+' viviendas'].filter(Boolean).join(' · ')));
  if(c){
    const extra=tag('details','');
    extra.append(tag('summary','Identificación y presupuesto'));
    for(const [label,value] of [['Dirección normalizada',c.direccion],['Referencia catastral',c.referencia_catastral],
      ['Licencia identificada',c.licencia],['Presupuesto individualizado (€)',c.presupuesto],
      ['Uso anterior acreditado',c.uso_anterior],['Uso final acreditado',c.uso_final]]){
      extra.append(tag('p',label+' · '+(value??'No disponible')));
    }
    extra.append(tag('p','Campos estructurados. Consulta los hitos para leer las direcciones, importes y usos que las fuentes describen en texto libre.'));
    panel.append(extra);
  }
  if(h) panel.append(tag('a',h.ubicacion+' · '+h.fecha,h.fuente),tag('p','Resolución posterior · '+(h.posterior ?? 'No disponible')));
  if(p){
    panel.append(tag('p','VLCParticipa · '+p.id+' · '+p.grupo));
    panel.append(tag('a',p.titulo+' · '+p.ambito,p.seguimiento),tag('p',p.consulta+' · '+p.hitos.join(' · ')),
      tag('p',p.revision?.lectura ?? 'Revisión material no disponible'));
    for(const x of p.contrastes){
      panel.append(tag('a',[x.fecha,x.hito,x.expediente,x.tipo,x.vinculo].filter(Boolean).join(' · '),x.url),tag('p',x.detalle));
      if(x.propuestas?.length>1) panel.append(tag('p','Contrato colectivo · '+x.propuestas.join(', ')+'. Alcance individual pendiente de precisar.'));
    }
  }
  panel.append(tag('a','Enlace a esta ficha',Observatorio.link('investigacion.html?ref='+encodeURIComponent(id)+'#registro')));
  return panel;
}
async function init(){
  const [base,docs,part]=await Promise.all([Observatorio.ready,...['datos_expedientes','datos_participa'].map(x=>Observatorio.load(x+'.json'))]);
  const rows=Modelos.registro(Observatorio.projects(docs),part.propuestas,docs.seguimiento_hotelero.filas);
  const tags=['uso','tramite','fin','ocupada','pendiente'];
  for(const row of rows){
    const c=row.c;
    row.uso=!!(c?.uso_anterior && c.uso_final && c.uso_anterior!==c.uso_final);
    row.tramite=!!(c?.tramite_uso || (c?.actuacion==='Cambio de uso' && !row.uso));
    row.fin=['Fin comunicado','Recepción'].includes(c?.estado);
    row.ocupada=c?.primera_ocupacion==='Obtenida';
    row.pendiente=['Preparación','Tramitación','Pendiente'].includes(c?.primera_ocupacion);
  }
  const filter=new URLSearchParams(location.search).get('hito');
  if(tags.includes(filter)) get('kind').value=filter;
  const audit=docs.revision_junta;
  get('sessions').append(tag('a','Junta de Gobierno Local',audit.fuente),' · '+audit.sesiones+' sesiones entre '+audit.primera+' y '+audit.ultima+' · '+audit.actas+' actas completas y '+(audit.sesiones-audit.actas)+' resúmenes. Búsqueda por términos, con revisión individual de las fichas añadidas.');
  for(const r of docs.sin_barrio){
    const p=tag('p',r.fecha+' · '+r.titulo+' · '+r.detalle+' ');
    r.fuentes.forEach((url,i)=>p.append(tag('a',i?' · Resolución':r.id,url)));
    get('unplaced').append(p);
  }
  for(const row of rows) row.m=['Obra e instalación','Señalización'].includes(row.p?.revision?.resultado);
  let ref=new URLSearchParams(location.search).get('ref'),limit=15;
  function render(){
    const {b,d}=Observatorio.state;

    const scoped=rows.filter(({c,p,h})=>b ? c?.codigo_barrio===b || p?.barrios.includes(b) || h?.barrio===b :
      !d || c?.distrito_id===d || p?.distrito===d || base.areas.get(h?.barrio)?.distrito_id===d);
    get('place').textContent=base.areas.get(b)?.nombre ?? base.districts.get(d) ?? 'València';
    get('info').textContent='Cobertura parcial · '+scoped.length+' referencias. Se unen solo identificadores exactos. El ámbito de votación puede diferir del lugar de obra. Las fichas conservan su propio corte.';
    const actuaciones=rows.filter(({c})=>c && (b ? c.codigo_barrio===b : !d || c.distrito_id===d)).map(r=>r.c);
    const propuestas=rows.filter(({p})=>p && (b ? p.barrios.includes(b) : !d || p.distrito===d));
    const grupos=Modelos.cartera(actuaciones,2030);
    const conContrato=propuestas.filter(r=>r.e);
    const materiales=propuestas.filter(r=>r.m);
    const refs=new Set(conContrato.flatMap(r=>r.p.contrastes.map(x=>x.expediente).filter(Boolean)));
    const {from,to}=Observatorio.state;
    const series=base.history.padron.filter(r=>r.codigo_barrio && (b ? r.codigo_barrio===b : !d || r.distrito_id===d));
    function sum(year){
      const values=series.filter(r=>r.anio===year);
      return values.length && values.every(r=>r.poblacion!=null) ? values.reduce((n,r)=>n+r.poblacion,0) : null;
    }
    const change=Modelos.cambio(sum(from),sum(to));
    const cards=[
      ['Cambio de población',change,from+'–'+to+' · personas','analisis.html#barrios'],
      ['Fin comunicado o recepción',grupos[0].total,'Viviendas nuevas documentadas','proyeccion.html#escenarios'],
      ['Inicio o ejecución',grupos[1].hasta,'Viviendas con fin previsto hasta 2030','proyeccion.html?horizon=2030#escenarios'],
      ['Intervención material',materiales.length||null,'Propuestas · ámbito de votación','proyeccion.html?fase=Material#participa']
    ];
    get('signals').replaceChildren(...cards.map(([label,value,note,path])=>{
      const a=tag('a',label,Observatorio.link(path));
      a.append(tag('strong',value==null?'No disponible':fmt(value)),tag('small',note+' ↗'));
      return a;
    }));
    get('reading').textContent=actuaciones.length+' fichas de actuaciones. '+(grupos[1].sinFecha==null?'':fmt(grupos[1].sinFecha)+' viviendas con inicio o ejecución documentados quedan fuera de la previsión por falta de fecha. ')+
      'Los grupos reflejan el último hito conocido. Las viviendas previstas no se suman a las terminadas.';
    get('contracts').textContent='VLCParticipa · '+part.propuestas[0].consulta+' · '+propuestas.length+' propuestas en el ámbito de votación, '+conContrato.length+' vinculadas a '+refs.size+' expedientes distintos. '+materiales.length+' con intervención material acreditada, de las que '+materiales.filter(r=>r.p.revision.resultado==='Señalización').length+' son de señalización.';
    get('scope-note').textContent=get('place').textContent+' · Todas las fechas del inventario · '+actuaciones.length+' fichas de actuaciones. La apertura por sí sola no acredita una fecha de fin de obra.';
    get('city-only').hidden=!!d;
    get('milestones').replaceChildren(...tags.map(key=>{
      const n=scoped.filter(r=>r[key]).length;
      const link=tag('a',get('kind').querySelector('[value="'+key+'"]').textContent,Observatorio.link('investigacion.html?hito='+key+'#registro'));
      link.append(tag('strong',n || 'Sin ficha'));
      return link;
    }));
    get('matrix').replaceChildren();
    for(const [code,area] of base.areas){
      if(b ? code!==b : d && area.distrito_id!==d) continue;
      const tr=get('matrix').insertRow();
      const btn=tag('button',area.nombre);
      btn.className='secondary';
      btn.onclick=()=>{Observatorio.set({b:code});get('hitos').scrollIntoView();};
      tr.insertCell().append(btn);
      for(const key of tags.slice(0,4))
        tr.insertCell().textContent=scoped.filter(r=>r.c?.codigo_barrio===code && r[key]).length || '—';
    }
    const k=get('kind').value,q=norm(get('q').value);
    const list=scoped.filter(row=>{const {id,c,p,h}=row;return (!ref || id===ref) && (!k || row[k]) &&
      norm([id,c?.titulo,c?.barrio,c?.direccion,c?.licencia,c?.referencia_catastral,p?.titulo,p?.ambito,h?.ubicacion,...(p?.contrastes || []).map(x=>x.expediente)].join(' ')).includes(q);});
    get('count').textContent=list.length ? list.length+' resultados · '+Math.min(limit,list.length)+' visibles' : 'Sin coincidencias en este ámbito. Prueba a restablecer el territorio.';
    get('rows').replaceChildren(...list.slice(0,limit).map(r=>ficha(r,!!ref || list.length===1)));
    get('more').hidden=list.length<=limit;
  }
  function reset(){
    ref=null;limit=15;
    const url=new URL(location.href);
    url.searchParams.delete('ref');
    url.searchParams.delete('hito');
    if(tags.includes(get('kind').value)) url.searchParams.set('hito',get('kind').value);
    history.replaceState(null,'',url);
    render();
  }
  get('q').oninput=get('kind').onchange=reset;
  get('clear').onclick=()=>{get('q').value=get('kind').value='';reset();};
  get('more').onclick=()=>{limit+=15;render();};
  let last;
  Observatorio.subscribe(({b,d})=>{
    const scope=b+'-'+d;
    if(last && last!==scope) reset();
    else render();
    last=scope;
  });
  if(ref || location.hash==='#registro') requestAnimationFrame(()=>get('registro').scrollIntoView());
}
init().catch(err=>{get('info').textContent='Error al cargar los datos. Recarga para reintentar.';console.error(err);});

Observatorio.load('vigilancia.json').then(({control,cambios})=>{
  get('watch').textContent=control.sin_contrato+' propuestas sin contrato vinculado · '+control.hoteles+' suspensiones del grupo inicial sin resolución posterior localizada · '+control.actas+' actas indexadas.';
  for(const x of cambios){
    const row=tag('p',x.fecha.slice(0,10)+' · '+x.fuente+' · ');
    row.append(tag('a',x.ref,'investigacion.html?ref='+encodeURIComponent(x.ref)+'#registro'),
      ' · '+x.campos.join(', ')+(x.antes!==x.ahora?' · '+(x.antes||'—')+' → '+(x.ahora||'—'):''));
    row.querySelector('a').dataset.city='true';
    get('events').append(row);
  }
  if(!cambios.length) get('events').textContent='Sin cambios documentales entre versiones disponibles.';
}).catch(()=>get('watch').textContent='Seguimiento no disponible.');

const fmt=n=>n==null?'—':n.toLocaleString('es-ES',{maximumFractionDigits:2});
function addRow(body,name,path,values){
  const row=body.insertRow();
  row.insertCell().append(tag('a',name,Observatorio.link(path)));
  for(const value of values) row.insertCell().textContent=fmt(value);
  return row;
}
async function tendencias(){
  const [base,geo,uni]=await Promise.all([Observatorio.ready,Observatorio.load('datos_barrios.geojson'),Observatorio.load('datos_universitarios.json')]);
  const {profile,cut}=Observatorio.profiles(base,geo,uni);
  function paint(){
    const {b,d,from,to,year}=Observatorio.state;
    const metric=get('order').value;
    const areas=[...base.areas].filter(([code,r])=>b ? code===b : !d || d===r.distrito_id)
      .map(([code])=>Modelos.barrio(profile('b'+code),from,to))
      .sort((a,b)=>(b[metric]??-Infinity)-(a[metric]??-Infinity)||a.nombre.localeCompare(b.nombre,'es'));
    get('periods').textContent='Padrón e IAE '+from+'–'+to+' · VUT 2025 · CATAV '+cut+' · Residencias '+uni.corte+' · Indicador disponible en '+areas.filter(r=>r[metric]!=null).length+' de '+areas.length+' barrios.';
    get('areas').replaceChildren();
    for(const r of areas){
      const tr=addRow(get('areas'),r.nombre,'resumen.html',[r.delta,r.tasa,r.iae,r.vut,r.hoteles,r.hostales,r.residencias]);
      tr.cells[0].firstChild.href='resumen.html?barrio='+r.id+'&desde='+from+'&hasta='+to+'&anio='+year;
      tr.cells[['','delta','tasa','iae','vut','hoteles','hostales','residencias'].indexOf(metric)].style.background='#f9efef';
    }
    get('mix').textContent='Peso del uso residencial en las licencias · '+year;
    get('districts').replaceChildren();
    for(const [id,name] of base.districts){
      if(d && id!==d) continue;
      const r=Modelos.distrito(base.works.licencias,id,year);
      const old=Modelos.distrito(base.works.licencias,id,year-1);
      const tr=addRow(get('districts'),name,'obras.html',[r.lic,r.total,r.cuota,Modelos.cambio(old.cuota,r.cuota),r.unidades]);
      tr.cells[0].firstChild.href='obras.html?distrito='+id+'&anio='+year+'&desde='+from+'&hasta='+to;
    }
  }
  get('order').onchange=paint;
  Observatorio.subscribe(paint);
}
tendencias().catch(()=>get('periods').textContent='Series no disponibles.');

Promise.all([Observatorio.ready,Observatorio.load('datos_ocupacion.json')]).then(([base,serie])=>{
  Observatorio.subscribe(({d,b})=>{
    get('occ-label').textContent=(d?'Distrito de '+base.districts.get(d):'València')+
      (b?' · El Ayuntamiento no desglosa esta tabla por barrio.':'')+' Los enlaces abren los CSV municipales.';
    get('occupation').replaceChildren();
    for(const x of [...serie].reverse()){
      const tr=get('occupation').insertRow();
      tr.insertCell().append(tag('a',x.anio,x.fuentes[0].url));
      tr.insertCell().textContent=fmt(d?x.distritos[d]:x.total);
      tr.insertCell().append(tag('a',x.meses===12?'12 meses · total contrastado':'Solo 6 meses · contraste parcial',x.fuentes[1].url));
    }
  });
}).catch(()=>get('occ-label').textContent='Serie no disponible.');
