// Carte interactive des régions (changement OpenSpec carte-des-appels, 2026-12-07) : Leaflet sur le fond « Plan IGN »
// de la Géoplateforme (service public gratuit, sans clé), régions colorées d'après le nombre d'appels ouverts.
// Pourquoi Leaflet et l'IGN : décision de Monsieur DUCOUT (« une intégration avec une API gratuite ») ; l'IGN est
// hébergé en France et n'impose pas de clé (design.md, décision 2). Les contours viennent de public/data/regions.geojson,
// produit par scripts/contours_regions.py.
import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { classeDe, libelleNombre, OPTIONS_CARTE, OPTIONS_FOND_IGN, TEINTES, VUES } from '../../utils/carte';
import { libelleTerritoire } from '../../utils/territoires';

// Fond « Plan IGN v2 » en tuiles WMTS de la Géoplateforme
const FOND_IGN =
  'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2' +
  '&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/png';

interface CarteLeafletProps {
  comptes: Record<string, number>;
  onChoisir: (region: string) => void;
}

export default function CarteLeaflet({ comptes, onChoisir }: CarteLeafletProps) {
  const conteneur = useRef<HTMLDivElement>(null);
  const carte = useRef<L.Map | null>(null);
  const choisir = useRef(onChoisir);
  choisir.current = onChoisir;
  const [contoursEnEchec, setContoursEnEchec] = useState(false);

  useEffect(() => {
    if (!conteneur.current || carte.current) return;
    const m = L.map(conteneur.current, { center: VUES[0].centre, zoom: VUES[0].zoom, ...OPTIONS_CARTE });
    carte.current = m;
    L.tileLayer(FOND_IGN, {
      attribution: '&copy; <a href="https://www.ign.fr/">IGN</a> – Plan IGN, Géoplateforme',
      ...OPTIONS_FOND_IGN,
    }).addTo(m);
    let annule = false;
    fetch('/data/regions.geojson')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`contours : ${r.status}`))))
      .then((donnees: GeoJSON.FeatureCollection) => {
        if (annule) return;
        const couche = L.geoJSON(donnees, {
          style: (f) => {
            const n = comptes[String(f?.properties?.id ?? '')] ?? 0;
            return { fillColor: TEINTES[classeDe(n)], fillOpacity: 0.7, color: '#334155', weight: 1 };
          },
          onEachFeature: (f, couche) => {
            const id = String(f.properties?.id ?? '');
            const nom = `${libelleTerritoire(id)} : ${libelleNombre(comptes[id] ?? 0)}`;
            couche.bindTooltip(nom, { sticky: true });
            couche.on('click', () => choisir.current(id));
            couche.on('add', () => {
              // Région atteignable au clavier : Tab puis Entrée ou Espace ouvrent son détail, comme un clic
              const el = (couche as L.Path).getElement();
              if (!el) return;
              el.setAttribute('tabindex', '0');
              el.setAttribute('role', 'button');
              el.setAttribute('aria-label', nom);
              el.addEventListener('keydown', (e) => {
                if ((e as KeyboardEvent).key === 'Enter' || (e as KeyboardEvent).key === ' ') {
                  e.preventDefault();
                  choisir.current(id);
                }
              });
            });
          },
        });
        couche.addTo(m);
      })
      .catch((err) => {
        console.error('Contours des régions non chargés :', err);
        if (!annule) setContoursEnEchec(true);
      });
    return () => {
      annule = true;
      m.remove();
      carte.current = null;
    };
    // Les comptes sont lus une fois, la vitrine ne change pas pendant la visite
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-2" aria-label="Centrer la carte">
        {VUES.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => carte.current?.setView(v.centre, v.zoom)}
            className="px-3 py-1 text-sm rounded-full border border-gray-300 bg-white hover:bg-gray-50"
          >
            {v.libelle}
          </button>
        ))}
      </div>
      <div ref={conteneur} className="h-[420px] md:h-[560px] w-full rounded-lg border border-gray-200 z-0" />
      {contoursEnEchec && (
        <p role="alert" className="mt-2 text-sm text-error-700">
          Les contours des régions n'ont pas pu être chargés : la liste des régions ci-dessous reste disponible.
        </p>
      )}
    </div>
  );
}
