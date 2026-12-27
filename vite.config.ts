import path from "node:path";
import react from "@vitejs/plugin-react-swc";
import { componentTagger } from "lovable-tagger";
import { defineConfig, type Plugin } from "vite";

/** Serves /api in development with the same code Vercel runs in production. */
const localApi = (): Plugin => ({
  name: "local-api",
  configureServer(server) {
    server.middlewares.use("/api/calendar", async (req, res) => {
      const { calendarResponse } = await server.ssrLoadModule("/server/offers/calendar.ts");
      const reply: Response = await calendarResponse(req.originalUrl);
      res.statusCode = reply.status;
      res.setHeader("content-type", reply.headers.get("content-type") ?? "text/plain");
      res.end(await reply.text());
    });
    server.middlewares.use("/api/offers", async (_req, res) => {
      try {
        const { offersResponse } = await server.ssrLoadModule("/server/offers/handler.ts");
        const reply: Response = await offersResponse();
        res.setHeader("content-type", "application/json");
        res.end(await reply.text());
      } catch (err) {
        server.config.logger.error(String(err));
        res.statusCode = 500;
        res.end();
      }
    });
  },
});

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: { host: "::", port: 8080 },
  plugins: [react(), localApi(), mode === "development" && componentTagger()].filter(Boolean),
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
}));
