(() => {
  const svgNS = 'http://www.w3.org/2000/svg';

  function group(features, keyOf) {
    const groups = new Map();
    for (const feature of features) {
      const key = String(keyOf(feature.properties));
      if (!groups.has(key)) groups.set(key, {key, properties:feature.properties, geometries:[]});
      groups.get(key).geometries.push(feature.geometry);
    }
    return [...groups.values()];
  }

  function projection(geometries, width, height, padding=16) {
    const points = [];
    function collect(coords) {
      if (typeof coords[0] === 'number') points.push(coords);
      else for (const part of coords) collect(part);
    }
    geometries.forEach(geometry => collect(geometry.coordinates));
    const latitude = points.reduce((sum, point) => sum + point[1], 0) / points.length;
    const ratio = Math.cos(latitude * Math.PI / 180);
    const xs = points.map(point => point[0] * ratio), ys = points.map(point => point[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const scale = Math.min((width-2*padding)/(maxX-minX), (height-2*padding)/(maxY-minY));
    function point([lon,lat]) {
      return [(lon*ratio-minX)*scale+(width-(maxX-minX)*scale)/2,
              height-(lat-minY)*scale-(height-(maxY-minY)*scale)/2];
    }
    function ringsPath(rings) {
      return rings.map(ring => ring.map((coords,i) => {
        const [x,y] = point(coords);
        return `${i ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`;
      }).join(' ') + ' Z').join(' ');
    }
    function geometryPath(geometry) {
      const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
      return polygons.map(ringsPath).join(' ');
    }
    return {point, ringsPath, geometryPath};
  }

  window.ValenciaMap = {group, projection, svgNS};
})();
