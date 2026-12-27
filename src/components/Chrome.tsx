import { Heart, Home, MapPin, Moon, Sun, Ticket, Users } from "lucide-react";
import { useTheme } from "next-themes";
import { Link, NavLink } from "react-router-dom";
import { CITIES, useCity } from "@/lib/places";
import { cn } from "@/lib/utils";

const LINKS = [
  { to: "/", label: "Home", icon: Home },
  { to: "/offers", label: "Offers", icon: Ticket },
  { to: "/places", label: "Places", icon: MapPin },
  { to: "/saved", label: "My list", icon: Heart },
  { to: "/together", label: "Together", icon: Users },
];

export const CityPicker = ({ className }: { className?: string }) => {
  const { city, setCity } = useCity();
  return (
    <select aria-label="City" value={city.id} onChange={(e) => setCity(e.target.value)} className={cn("field", className)}>
      {CITIES.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
        </option>
      ))}
    </select>
  );
};

export const Header = () => {
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  return (
    <header className="sticky top-0 z-40 border-b bg-background">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:px-6">
        <Link to="/" className="display mr-auto text-3xl">
          Mapily
        </Link>
        <nav aria-label="Main" className="mr-2 hidden gap-1 md:flex">
          {LINKS.slice(1).map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              className={({ isActive }) =>
                cn("rounded-lg px-3 py-2 font-medium hover:bg-accent", isActive && "underline decoration-turmeric decoration-4 underline-offset-8")
              }
            >
              {l.label}
            </NavLink>
          ))}
        </nav>
        <CityPicker />
        <button
          type="button"
          onClick={() => setTheme(dark ? "light" : "dark")}
          aria-label={dark ? "Use light colours" : "Use dark colours"}
          className="grid h-11 w-11 place-items-center rounded-lg hover:bg-accent"
        >
          {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </button>
      </div>
    </header>
  );
};

export const TabBar = () => (
  <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden">
    {LINKS.map(({ to, label, icon: Icon }) => (
      <NavLink
        key={to}
        to={to}
        end={to === "/"}
        className={({ isActive }) =>
          cn("flex h-16 flex-col items-center justify-center gap-0.5 text-sm text-muted-foreground", isActive && "font-semibold text-foreground")
        }
      >
        <Icon className="h-5 w-5" aria-hidden />
        {label}
      </NavLink>
    ))}
  </nav>
);

export const Footer = () => (
  <footer className="mt-16 border-t">
    <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-x-8 gap-y-2 px-4 py-6 text-base text-muted-foreground sm:px-6">
      <p>Offers belong to the brands and banks that run them. Check their terms before you pay.</p>
      <Link to="/about" className="underline underline-offset-4 hover:text-foreground">
        Where this data comes from
      </Link>
    </div>
  </footer>
);
