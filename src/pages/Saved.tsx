import { Link } from "react-router-dom";
import { PlaceRow } from "@/components/PlaceRow";
import { useSavedPlaces } from "@/hooks/use-stored";
import { CITIES, usePlaces } from "@/lib/places";

const CityList = ({ city, name, ids }: { city: string; name: string; ids: string[] }) => {
  const query = usePlaces(city);
  const places = query.data?.places.filter((p) => ids.includes(p.id)) ?? [];
  return (
    <section className="mt-8">
      <h2 className="text-2xl font-bold">{name}</h2>
      <ul className="mt-2 border-t">
        {query.isLoading && <li className="my-3 h-24 animate-pulse rounded-lg bg-muted" />}
        {places.map((p) => (
          <PlaceRow key={p.id} place={p} city={city} />
        ))}
      </ul>
    </section>
  );
};

const Saved = () => {
  const [saved] = useSavedPlaces();
  const ids = Object.keys(saved);
  return (
    <div className="mx-auto max-w-3xl px-4 pt-10 sm:px-6">
      <h1 className="display text-5xl sm:text-6xl">Saved places</h1>
      {ids.length ? (
        CITIES.map((c) => ({ ...c, ids: ids.filter((id) => saved[id] === c.id) }))
          .filter((c) => c.ids.length)
          .map((c) => <CityList key={c.id} city={c.id} name={c.name} ids={c.ids} />)
      ) : (
        <p className="mt-6 text-xl">
          Nothing saved yet. Tap the heart on any{" "}
          <Link to="/places" className="font-semibold underline underline-offset-4">
            place to eat
          </Link>{" "}
          and it will wait for you here, on this device.
        </p>
      )}
    </div>
  );
};

export default Saved;
