import L from 'leaflet';
import { HOTEL } from '../config';

/** Pin fijo del Hotel del Oso con el nombre siempre visible. */
export function anadirHotel(mapa: L.Map): L.Marker {
  const icono = L.divIcon({
    className: 'pin-hotel',
    html: `
      <svg class="pin-hotel__icono" viewBox="0 0 32 42" aria-hidden="true">
        <path d="M16 1C7.7 1 1 7.6 1 15.8 1 27 16 41 16 41s15-14 15-25.2C31 7.6 24.3 1 16 1z"
              fill="#7a3e1d" stroke="#fff" stroke-width="2"/>
        <path d="M9 22v-7l7-5 7 5v7h-4.5v-4.5h-5V22z" fill="#fff"/>
      </svg>
      <span class="pin-hotel__nombre">${HOTEL.nombre}</span>`,
    iconSize: [32, 42],
    iconAnchor: [16, 41],
    popupAnchor: [0, -38],
  });

  return L.marker([HOTEL.lat, HOTEL.lon], {
    icon: icono,
    title: `${HOTEL.nombre}, ${HOTEL.lugar}`,
    alt: `${HOTEL.nombre}, ${HOTEL.lugar}`,
    zIndexOffset: 1000,
    keyboard: true,
  })
    .bindPopup(`<strong>${HOTEL.nombre}</strong><br>${HOTEL.lugar} · base del viaje`)
    .addTo(mapa);
}
