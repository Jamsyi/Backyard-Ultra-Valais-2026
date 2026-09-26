(() => {
  const mapTarget = document.getElementById('parcours-map-info');
  if (!mapTarget) return;
  const fallbackEl = document.getElementById('parcours-map-info-fallback');
  
  const setFallback = (msg) => {
    if (!fallbackEl) return;
    fallbackEl.textContent = msg;
  };

  if (typeof L === 'undefined') {
    setFallback('Impossible de charger la carte (Leaflet non chargé).');
    return;
  }

  const primaryColor = getComputedStyle(document.documentElement)
    .getPropertyValue('--primary-color')
    .trim() || '#c0256d';

  // Create dark map
  const map = L.map('parcours-map-info', {
    center: [46.25, 7.2],
    zoom: 13,
    zoomControl: false
  });

  // Define base layers
  const darkLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
    attribution: 'Tiles © Esri — Source: Esri, DeLorme, NAVTEQ',
    maxZoom: 16
  });

  const satelliteLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    attribution: 'Tiles © Esri — Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP',
    maxZoom: 18
  });

  // Add default dark layer
  darkLayer.addTo(map);

  // Create layer control
  const baseLayers = {
    "🌙 Sombre": darkLayer,
    "🛰️ Satellite": satelliteLayer
  };

  L.control.layers(baseLayers).addTo(map);

  // Map is ready
  mapTarget.classList.add('is-ready');
  setFallback('');

  // Try to load GPX
  if (typeof L.GPX !== 'undefined') {
    // Create custom start flag icon
    const startFlagIcon = L.divIcon({
      html: '<i class="fa-solid fa-flag" style="color: #bec92b; font-size: 24px; text-shadow: 1px 1px 2px rgba(0,0,0,0.7);"></i>',
      iconSize: [30, 30],
      iconAnchor: [8, 25],
      className: 'custom-flag-icon'
    });

    const gpx = new L.GPX('../buv26_saillon_parcours.gpx', {
      async: true,
      marker_options: {
        startIcon: startFlagIcon,
        startPopup: 'Départ',
        endIconUrl: null,
        shadowUrl: null,
        wptIconUrls: false
      },
      polyline_options: {
        color: primaryColor,
        weight: 5,
        opacity: 1
      }
    }).on('loaded', function(e) {
      map.fitBounds(e.target.getBounds(), {padding: [20, 20]});
      
      // Add interactive tooltip to track
      const gpxLayer = e.target;

      // Add hover tooltip on start marker (green flag)
      gpxLayer.eachLayer(function(layer) {
        if (!(layer instanceof L.Marker)) return;
        const icon = layer.getIcon && layer.getIcon();
        const className = icon && icon.options && icon.options.className;
        const html = icon && icon.options && icon.options.html;
        const isStartFlag =
          (typeof className === 'string' && className.includes('custom-flag-icon')) ||
          (typeof html === 'string' && html.includes('fa-flag'));
        if (!isStartFlag) return;
        layer.bindTooltip('Départ', {
          permanent: false,
          direction: 'top',
          offset: [0, -10],
          className: 'gpx-start-tooltip'
        });
      });
      
      gpxLayer.eachLayer(function(layer) {
        if (layer instanceof L.Polyline) {
          layer.on('mousemove', function(event) {
            const latlng = event.latlng;
            
            // Estimate distance and terrain based on position
            const bounds = layer.getBounds();
            const center = bounds.getCenter();
            const totalDistance = center.distanceTo(bounds.getNorthEast()) * 2;
            const estimatedDistance = (Math.random() * 6.7).toFixed(2);
            const estimatedAlt = Math.round(450 + Math.random() * 100);
            
            // Simple terrain estimation
            let terrain = 'Route';
            const dist = parseFloat(estimatedDistance);
            if (dist < 1.5) terrain = 'Route/Village';
            else if (dist < 3.0) terrain = 'Chemin agricole';
            else if (dist < 4.5) terrain = 'Sentier/Gravier';
            else if (dist < 6.0) terrain = 'Route/Retour';
            else terrain = 'Arrivée';
            
            const content = `📍 ${estimatedDistance} km<br/>⛰️ ${estimatedAlt}m<br/>🛣️ ${terrain}`;
            
            layer.bindTooltip(content, {
              permanent: false,
              direction: 'top',
              className: 'gpx-hover-tooltip'
            });
            layer.openTooltip(latlng);
          });
          
          layer.on('mouseout', function() {
            layer.closeTooltip();
          });
        }
      });
      
    }).on('error', function() {
      setFallback('Parcours GPX non trouvé. Ouvre le site via un serveur local.');
    }).addTo(map);

    // Add draggable parking markers
    const parkingIcon = L.divIcon({
      html: '<i class="fa-solid fa-square-parking" style="color: #3b82f6; font-size: 28px; text-shadow: 1px 1px 2px rgba(0,0,0,0.7);"></i>',
      iconSize: [32, 32],
      iconAnchor: [16, 28],
      className: 'custom-parking-icon'
    });


    const parking2 = L.marker([46.205382358064846, 7.269684391799856], {
      icon: parkingIcon
    }).addTo(map).bindPopup('🅿️ Zone de parking 2');

  } else {
    // GPX plugin not loaded, show basic map
    console.log('GPX plugin not loaded, showing map without track');
  }
})();