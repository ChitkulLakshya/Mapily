import { useOffers } from "@/lib/offers";
import { useCity, usePlaces } from "@/lib/places";

const link = "font-semibold underline underline-offset-4";

const About = () => {
  const { city } = useCity();
  const release = usePlaces(city.id).data?.release.slice(0, 10);
  const sources = useOffers().data?.sources ?? [];
  return (
    <div className="mx-auto max-w-2xl space-y-10 px-4 pt-10 text-lg sm:px-6">
      <header>
        <h1 className="display text-5xl sm:text-6xl">About Mapily</h1>
        <p className="mt-5 text-xl">
          Mapily helps you find somewhere to eat and the offer that takes the most off the bill.
        </p>
      </header>
      <section className="space-y-3">
        <h2 className="text-2xl font-bold">Where offers come from</h2>
        <p>
          Mapily reads the public offer pages of the banks below and refreshes them about every half hour. Each offer links to the page it
          came from. If a page can't be read, you see the last saved copy with its age, never a made-up offer.
        </p>
        <ul className="list-disc space-y-1 pl-6">
          {sources.map((s) => (
            <li key={s.id}>
              <a className={link} href={s.url} target="_blank" rel="noopener noreferrer">
                {s.name}
              </a>
            </li>
          ))}
        </ul>
        <p>
          Savings are worked out from the wording of each offer. Some offers leave out limits, and the bank has the final say, so check the terms before
          you pay.
        </p>
      </section>
      <section className="space-y-3">
        <h2 className="text-2xl font-bold">Where places come from</h2>
        <p>
          Places are from the{" "}
          <a className={link} href="https://overturemaps.org" target="_blank" rel="noopener noreferrer">
            Overture Maps Foundation
          </a>
          {release && `, ${release} release`}, which combines open data from Meta, Foursquare, Microsoft and others. Some may have
          moved or closed. Map tiles are from{" "}
          <a className={link} href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
            OpenStreetMap
          </a>{" "}
          contributors.
        </p>
      </section>
      <section className="space-y-3">
        <h2 className="text-2xl font-bold">What stays private</h2>
        <p>
          Your list, with its dates and notes, and the payment methods you pick stay in this browser. A Google export you
          bring in is read on your device and never uploaded. When you add a visit to a calendar, that calendar gets
          its details. The link for the calendar of offer end dates holds your city, banks and cards, never your list. A plan made
          with friends travels inside the link you send, and anyone with that link can see it; Mapily's server never gets it. Your location is never sent to
          Mapily. If you use "Near me", places are sorted on your device and the map opens where you are, so OpenStreetMap, which
          sends the map images, can tell roughly which area you are viewing.
        </p>
      </section>
    </div>
  );
};

export default About;
