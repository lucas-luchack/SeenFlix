import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

import type { RequestHandler } from "express";

interface OpenApiMiddleware {
  swaggerui(options?: { url?: string }): RequestHandler[];
}

type OpenApiFactory = () => OpenApiMiddleware;

const openapi = createRequire(import.meta.url)("@wesleytodd/openapi") as OpenApiFactory;
const openApiYaml = readFileSync(new URL("../openapi.yaml", import.meta.url), "utf8");

export const openApiSpecHandler: RequestHandler = (_req, res) => {
  res.type("application/yaml").send(openApiYaml);
};

export const swaggerUiHandlers = openapi().swaggerui({ url: "/openapi.yaml" });
