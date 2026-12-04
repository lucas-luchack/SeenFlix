import cors from "cors";
import express, { type Express } from "express";
import morgan from "morgan";

import { openApiSpecHandler, swaggerUiHandlers } from "./docs.ts";
import { logger } from "./logger.ts";
import { caseConverter } from "./middlewares/case-converter.middleware.ts";
import { errorHandler, notFoundHandler } from "./middlewares/error.middleware.ts";
import { router } from "./routes/index.ts";

export interface AppOptions {
  corsOrigins: string[];
}

export function createApp({ corsOrigins }: AppOptions): Express {
  const app = express();

  app.disable("x-powered-by");
  app.use(
    morgan(":method :status :response-time ms - :res[content-length]", {
      stream: { write: (message) => logger.info(message.trim()) },
    }),
  );
  app.use(cors({ origin: corsOrigins }));
  app.use(express.json());
  app.use(caseConverter);

  app.get("/openapi.yaml", openApiSpecHandler);
  app.get("/docs", (req, res, next) => {
    if (req.path === "/docs") return res.redirect("/docs/");
    next();
  });
  app.use("/docs/", ...swaggerUiHandlers);

  app.use(router);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
