import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import express from "express";
import jwt from "jsonwebtoken";

// Run with "npm test". No database needed: a tiny app with one protected route stands in for the API.
// The same cases as the Postman scenarios of the exercise, plus a few ways of cheating.

const SECRET = "test-secret-test-secret-test-secret-0123456789";
const user = { id: "5f0c2a3e-8d41-4c3f-9a7b-1d2e3f4a5b6c", firstName: "Alice", lastName: "Dupont", email: "alice@example.test" };

let server: Server;
let baseUrl: string;
let generateToken: typeof import("../src/utils/jwt").generateToken;

// Calls the protected route, with the given Authorization header (none if undefined)
async function call(authorization?: string) {
  const response = await fetch(`${baseUrl}/protected`, { headers: authorization ? { Authorization: authorization } : {} });
  return { response, body: (await response.json()) as Record<string, unknown> };
}

before(async () => {
  // The configuration reads the environment when it is imported: set it first
  process.env.DATABASE_URL ??= "postgres://unused:unused@127.0.0.1:5432/unused";
  process.env.JWT_SECRET = SECRET;
  delete process.env.JWT_EXPIRES_IN;

  ({ generateToken } = await import("../src/utils/jwt"));
  const { checkJwt } = await import("../src/routes/jwtMiddleware");

  const app = express();
  app.get("/protected", checkJwt, (req, res) => {
    res.json({ sub: req.token?.sub, email: req.token?.email });
  });
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(() => {
  server.close();
});

describe("generateToken", () => {
  it("signs a token holding the user id, name and email, and expiring in 30 minutes by default", () => {
    const payload = jwt.verify(generateToken(user), SECRET) as jwt.JwtPayload;

    assert.equal(payload.sub, user.id);
    assert.equal(payload["name"], "Alice Dupont");
    assert.equal(payload["email"], user.email);
    assert.equal(payload.exp! - payload.iat!, 1800);
  });

  it("holds nothing but those claims: no password", () => {
    const payload = jwt.decode(generateToken(user)) as jwt.JwtPayload;

    assert.deepEqual(Object.keys(payload).sort(), ["email", "exp", "iat", "name", "sub"]);
  });
});

describe("checkJwt", () => {
  it("case 2: lets a request with a valid Bearer token through, and gives the claims to the route", async () => {
    const { response, body } = await call(`Bearer ${generateToken(user)}`);

    assert.equal(response.status, 200);
    assert.deepEqual(body, { sub: user.id, email: user.email });
  });

  it("case 3: refuses a request without Authorization header, saying which scheme is expected", async () => {
    const { response, body } = await call();

    assert.equal(response.status, 401);
    assert.equal(response.headers.get("WWW-Authenticate"), "Bearer");
    assert.equal(body["message"], "Authentification requise.");
  });

  it("case 4: refuses a header that is not 'Bearer <token>'", async () => {
    const token = generateToken(user);

    for (const header of [token, `Token ${token}`, "Bearer", `Bearer ${token} ${token}`, `Basic ${token}`]) {
      const { response } = await call(header);
      assert.equal(response.status, 401, header.slice(0, 20));
    }
  });

  it("case 4: refuses a token that has been modified", async () => {
    const [header, payload, signature] = generateToken(user).split(".");
    const forgedPayload = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(payload, "base64url").toString()), sub: "someone-else" })).toString("base64url");

    for (const token of [`${header}.${forgedPayload}.${signature}`, `${header}.${payload}.${signature.slice(0, -2)}xx`]) {
      const { response, body } = await call(`Bearer ${token}`);
      assert.equal(response.status, 401);
      assert.equal(body["message"], "Le jeton est invalide.");
    }
  });

  it("case 5: refuses an expired token, and says so", async () => {
    const expired = jwt.sign({ name: "Alice Dupont", email: user.email }, SECRET, { subject: user.id, expiresIn: -10 });

    const { response, body } = await call(`Bearer ${expired}`);

    assert.equal(response.status, 401);
    assert.equal(body["message"], "Le jeton a expiré.");
  });

  it("refuses a token signed with another secret", async () => {
    const { response } = await call(`Bearer ${jwt.sign({ email: user.email }, "another-secret-another-secret-0123456789", { subject: user.id })}`);

    assert.equal(response.status, 401);
  });

  it("refuses a token announcing another algorithm, even 'none'", async () => {
    const hs384 = jwt.sign({ email: user.email }, SECRET, { algorithm: "HS384", subject: user.id });
    const unsigned = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString("base64url")}.${Buffer.from(JSON.stringify({ sub: user.id, email: user.email })).toString("base64url")}.`;

    for (const token of [hs384, unsigned]) {
      const { response } = await call(`Bearer ${token}`);
      assert.equal(response.status, 401);
    }
  });
});
