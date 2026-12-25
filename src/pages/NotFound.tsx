import { Link } from "react-router-dom";

const NotFound = () => (
  <div className="mx-auto max-w-2xl px-4 py-24 sm:px-6">
    <h1 className="display text-6xl">That page isn't here</h1>
    <p className="mt-4 text-xl">
      Try the{" "}
      <Link to="/offers" className="font-semibold underline underline-offset-4">
        offers
      </Link>{" "}
      or{" "}
      <Link to="/places" className="font-semibold underline underline-offset-4">
        places to eat
      </Link>
      .
    </p>
  </div>
);

export default NotFound;
