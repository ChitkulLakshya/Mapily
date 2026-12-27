import { useQuery } from "@tanstack/react-query";
import { useStored } from "@/hooks/use-stored";

export interface Place {
  id: string;
  name: string;
  category: string;
  kind: string;
  lat: number;
  lng: number;
  confidence: number;
  address?: string;
  postcode?: string;
  area?: string;
  phone?: string;
  website?: string;
}

export interface PlacesFile {
  city: string;
  release: string;
  places: Place[];
}

export const CITIES = [
  { id: "hyderabad", name: "Hyderabad", centre: [17.42, 78.45] as [number, number] },
  { id: "bengaluru", name: "Bengaluru", centre: [12.97, 77.6] as [number, number] },
];

export const CATEGORIES = [
  { name: "Restaurants", image: "/images/restaurants.jpg" },
  { name: "Cafes", image: "/images/cafes.jpg" },
  { name: "Breakfast", image: "/images/breakfast.jpg" },
  { name: "Fast Food", image: "/images/fastfood.jpg" },
  { name: "Desserts", image: "/images/desserts.jpg" },
  { name: "Snacks", image: "/images/snacks.jpg" },
  { name: "Food Trucks", image: "/images/foodtrucks.jpg" },
  { name: "Bars", image: undefined },
];

export function useCity() {
  const [id, setCity] = useStored("mapily.city", CITIES[0].id);
  return { city: CITIES.find((c) => c.id === id) ?? CITIES[0], setCity };
}

export async function loadPlaces(city: string): Promise<PlacesFile> {
  const res = await fetch(`/data/places-${city}.json`);
  if (!res.ok) throw new Error(`Places answered ${res.status}`);
  return res.json();
}

export const placesQuery = (city: string) => ({ queryKey: ["places", city], queryFn: () => loadPlaces(city), staleTime: Infinity });
export const usePlaces = (city: string) => useQuery(placesQuery(city));

export function distanceKm(a: [number, number], b: [number, number]): number {
  const rad = Math.PI / 180;
  const x = (b[1] - a[1]) * rad * Math.cos(((a[0] + b[0]) / 2) * rad);
  const y = (b[0] - a[0]) * rad;
  return Math.hypot(x, y) * 6371;
}

export const formatKm = (km: number) => (km < 1 ? `${Math.max(50, Math.round(km * 20) * 50)} m` : `${km.toFixed(1)} km`);

/** "south_indian_restaurant" → "South Indian" */
export function kindLabel(kind: string): string {
  const words = kind.replace(/_restaurant$/, "").replace(/_/g, " ");
  return words.replace(/\b(indian|chinese|italian|asian|arabian|thai|korean|japanese|mexican|lebanese|hyderabadi|punjabi)\b/g,
    (w) => w[0].toUpperCase() + w.slice(1)).replace(/^./, (c) => c.toUpperCase());
}

/** Without an address, a name alone could lead to another branch, so the exact point is used. */
export const directionsUrl = (p: Place) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    p.address ? [p.name, p.address, p.area].filter(Boolean).join(", ") : `${p.lat},${p.lng}`,
  )}`;

export const mapsUrl = (p: Pick<Place, "name" | "lat" | "lng">) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.name} ${p.lat},${p.lng}`)}`;
