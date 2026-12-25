import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import type { Place } from "@/lib/places";

interface Props {
  places: Place[];
  centre: [number, number];
  activeId?: string;
  me?: [number, number];
  onPick: (id: string) => void;
}

const DOT = { radius: 6, weight: 1.5, color: "#2b1335", fillColor: "#ffc31a", fillOpacity: 0.95 };

const PlacesMap = ({ places, centre, activeId, me, onPick }: Props) => {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map>();
  const layer = useRef<L.LayerGroup>();
  const dots = useRef(new Map<string, L.CircleMarker>());
  const frame = useRef<() => void>(() => {});
  const pick = useRef(onPick);
  pick.current = onPick;

  useEffect(() => {
    const m = L.map(box.current!, { preferCanvas: true, scrollWheelZoom: true });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    const resize = new ResizeObserver(() => {
      // On phones the map starts hidden, with no size to fit the pins into.
      const wasHidden = m.getSize().x === 0;
      m.invalidateSize();
      if (wasHidden) frame.current();
    });
    resize.observe(box.current!);
    return () => {
      resize.disconnect();
      m.remove();
    };
  }, []);

  useEffect(() => {
    const m = map.current!;
    layer.current!.clearLayers();
    dots.current.clear();
    for (const p of places) {
      const label = document.createElement("span");
      label.textContent = p.name;
      const dot = L.circleMarker([p.lat, p.lng], DOT)
        .bindTooltip(label)
        .on("click", () => pick.current(p.id));
      dots.current.set(p.id, dot);
      layer.current!.addLayer(dot);
    }
    if (me) {
      layer.current!.addLayer(
        L.circleMarker(me, { radius: 8, weight: 3, color: "#fff", fillColor: "#1d62d8", fillOpacity: 1 }).bindTooltip("You are here"),
      );
    }
    frame.current = () => {
      if (me) m.setView(me, 15);
      else if (places.length && places.length < 1500)
        m.fitBounds(L.latLngBounds(places.map((p) => [p.lat, p.lng])), { padding: [24, 24], maxZoom: 16 });
      else m.setView(centre, 12);
    };
    frame.current();
  }, [places, centre, me]);

  useEffect(() => {
    const dot = activeId ? dots.current.get(activeId) : undefined;
    if (!dot) return;
    dot.setStyle({ radius: 11, fillColor: "#b81f2b" } as L.CircleMarkerOptions).setRadius(11).bringToFront().openTooltip();
    return () => {
      dot.setStyle(DOT).setRadius(DOT.radius).closeTooltip();
    };
  }, [activeId, places]);

  return <div ref={box} className="h-full w-full" role="region" aria-label="Map of places" />;
};

export default PlacesMap;
