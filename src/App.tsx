import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { useEffect } from "react";
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { Footer, Header, TabBar } from "@/components/Chrome";
import About from "@/pages/About";
import Home from "@/pages/Home";
import NotFound from "@/pages/NotFound";
import Offers from "@/pages/Offers";
import Places from "@/pages/Places";
import Saved from "@/pages/Saved";
import Together from "@/pages/Together";

const queryClient = new QueryClient();

const TITLES: Record<string, string> = { offers: "Offers", places: "Places", saved: "My list", together: "Together", about: "About" };

const Layout = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    const title = TITLES[pathname.split("/")[1]];
    document.title = title ? `${title} · Mapily` : "Mapily: food offers and places near you";
  }, [pathname]);

  return (
    <div className="flex min-h-dvh flex-col pb-16 md:pb-0">
      <Header />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <TabBar />
    </div>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Home />} />
            <Route path="/offers" element={<Offers />} />
            <Route path="/places" element={<Places />} />
            <Route path="/places/:category" element={<Places />} />
            <Route path="/saved" element={<Saved />} />
            <Route path="/together" element={<Together />} />
            <Route path="/about" element={<About />} />
            {/* Old address for the phone version. */}
            <Route path="/mobileview" element={<Navigate to="/" replace />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </BrowserRouter>
      <Toaster position="top-center" />
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
