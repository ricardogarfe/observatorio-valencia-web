const Modelos = (() => {
  function registro(casos, propuestas, hoteles) {
    const filas = new Map();
    function add(id, key, value) {
      if (!filas.has(id)) filas.set(id,{id});
      const row = filas.get(id);
      if (row[key]) throw Error('Referencia duplicada '+id);
      row[key] = value;
    }
    casos.forEach(c => add(c.id,'c',c));
    propuestas.forEach(p => add('VLCParticipa · '+p.id,'p',p));
    hoteles.forEach(h => add(h.id,'h',h));
    return [...filas.values()].map(row => ({...row,e:row.p?.contrastes.filter(x => x.expediente).length || 0}));
  }
  function cambio(a,b) {
    return a==null || b==null ? null : b-a;
  }
  function barrio(profile,from,to) {
    const a=profile.population(from), b=profile.population(to);
    const delta=cambio(a,b);
    return {nombre:profile.name,id:profile.b,delta,
      tasa:a>0 && delta!=null ? delta*100/a : null,
      iae:cambio(profile.fiscal(from).local,profile.fiscal(to).local),
      vut:profile.rate, hoteles:profile.catav('HOTEL','CONCEDIDA'),
      hostales:profile.catav('HOSTAL','CONCEDIDA'),residencias:profile.residences.length || null};
  }
  function distrito(rows,id,year) {
    const values=rows.filter(r=>r.periodo===year && r.distrito_id===id && r.desglose==='Total' && r.mes==null);
    const value=(tabla,label)=>values.find(r=>r.tabla===tabla && r.indicador===label)?.valor ?? null;
    const total=value(2,'Total'), lic=value(2,'Viviendas');
    return {lic,total,unidades:value(3,'Viviendas'),cuota:total>0 && lic!=null ? lic*100/total : null};
  }
  const etapas = [
    ['Fin comunicado o recepción',['Fin comunicado','Recepción']],
    ['Inicio o ejecución',['Inicio comunicado','Ejecución comunicada','Obras documentadas']],
    ['Autorización o adjudicación',['Autorización comunicada','Adjudicación']],
    ['Proyecto y tramitación',['Proyecto aprobado','En trámite','Proyecto visado','Proyecto en revisión','Licitación','Planeamiento aprobado']]
  ];
  function cartera(casos,horizonte) {
    const viviendas=casos.filter(r=>r.destino==='Vivienda' && r.actuacion==='Nueva planta' && r.viviendas!=null);
    const suma=rows=>rows.length ? rows.reduce((a,r)=>a+r.viviendas,0) : null;
    return etapas.map(([nombre,estados],i)=>{
      const rows=viviendas.filter(r=>estados.includes(r.estado));
      const hasta=rows.filter(r=>r.fin_previsto!=null && r.fin_previsto<=horizonte);
      return {nombre,rows,total:suma(rows),hasta:i ? suma(hasta) : null,
        sinFecha:i ? suma(rows.filter(r=>r.fin_previsto==null)) : null};
    });
  }
  function plazos(pai){
    return pai.filter(x=>x.capa===296 && x.fecha_replanteo && x.fecha_recepcion)
      .map(x=>({...x,dias:(Date.parse(x.fecha_recepcion)-Date.parse(x.fecha_replanteo))/86400000}))
      .filter(x=>x.dias>=0);
  }
  return {registro,barrio,distrito,cambio,cartera,plazos};
})();
if (typeof module !== 'undefined') module.exports = Modelos;
