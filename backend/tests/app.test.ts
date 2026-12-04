import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

import { createApp } from "../src/app.ts";

const allowedOrigin = "http://localhost:5173";

let server: Server;
let baseUrl: string;

beforeAll(() => {
  server = createApp({ corsOrigins: [allowedOrigin] }).listen(0);
  const { port } = server.address() as AddressInfo;
  baseUrl = `http://localhost:${port}`;
});

afterAll(() => {
  server.close();
});

describe("app", () => {
  test("GET /health returns ok", async () => {
    const res = await fetch(`${baseUrl}/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });

  test("serves the OpenAPI specification and Swagger UI", async () => {
    const specification = await fetch(`${baseUrl}/openapi.yaml`);
    expect(specification.status).toBe(200);
    expect(specification.headers.get("content-type")).toContain("yaml");
    const yaml = await specification.text();
    expect(yaml).toContain("/auth/login:");
    expect(yaml).toContain("/movies/{type}/{id}/rating:");
    expect(yaml).toContain("bearerAuth:");

    const redirect = await fetch(`${baseUrl}/docs`, { redirect: "manual" });
    expect(redirect.status).toBe(302);
    expect(redirect.headers.get("location")).toBe("/docs/");

    const docs = await fetch(`${baseUrl}/docs/`);
    expect(docs.status).toBe(200);
    expect(await docs.text()).toContain("Swagger UI");

    const uiInit = await fetch(`${baseUrl}/docs/swagger-ui-init.js`);
    expect(uiInit.status).toBe(200);
    expect(await uiInit.text()).toContain('"url":"/openapi.yaml"');

    const uiBundle = await fetch(`${baseUrl}/docs/swagger-ui-bundle.js`);
    expect(uiBundle.status).toBe(200);
  });

  test("validation errors use the standard error shape and status 422", async () => {
    const res = await fetch(`${baseUrl}/movies/search?q=%20`);

    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({
      error: {
        message: "q: Query parameter 'q' is required",
        code: "VALIDATION_ERROR",
      },
    });
  });

  test("validates request bodies before calling route handlers", async () => {
    const res = await fetch(`${baseUrl}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "not-an-email", password: "", confirmPassword: "" }),
    });

    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({
      error: { code: "VALIDATION_ERROR" },
    });
  });

  test("validates route parameters", async () => {
    const res = await fetch(`${baseUrl}/movies/movie/not-a-number`);

    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({
      error: {
        message: "id: Parameter 'id' must be a positive integer",
        code: "VALIDATION_ERROR",
      },
    });
  });

  test("unknown routes use the standard error shape", async () => {
    const res = await fetch(`${baseUrl}/missing`);

    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({
      error: { code: "ROUTE_NOT_FOUND" },
    });
  });
});

describe("cors", () => {
  test("allows the configured frontend origin", async () => {
    const res = await fetch(`${baseUrl}/health`, { headers: { Origin: allowedOrigin } });
    expect(res.headers.get("access-control-allow-origin")).toBe(allowedOrigin);
  });

  test("answers preflight requests for the configured origin", async () => {
    const res = await fetch(`${baseUrl}/health`, {
      method: "OPTIONS",
      headers: {
        Origin: allowedOrigin,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "Authorization, Content-Type",
      },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe(allowedOrigin);
    expect(res.headers.get("access-control-allow-headers")).toContain("Authorization");
  });

  test("does not allow other origins", async () => {
    const res = await fetch(`${baseUrl}/health`, { headers: { Origin: "http://evil.example" } });
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });
});
