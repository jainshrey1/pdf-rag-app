import "dotenv/config";
import cors from "cors";
import express from "express";
import pinoHttp from "pino-http";

const app = express();
const port = Number(process.env.API_PORT ?? 4000);

app.disable("x-powered-by");
app.use(cors({ origin: process.env.WEB_ORIGIN ?? "http://localhost:3000", credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use(pinoHttp({ redact: ["req.headers.cookie", "req.headers.authorization"] }));

app.get("/api/health", (_request, response) => {
  response.json({ status: "ok", service: "pdf-rag-api" });
});

app.listen(port, "127.0.0.1", () => {
  console.log(`API listening on http://127.0.0.1:${port}`);
});
