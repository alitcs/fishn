import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import type { JWTPayload } from "jose";

// Local, signed fixtures only. These tests do not access live AWS accounts.
const client = "5c5rrdb97oj4cfu2sufviufi0f";
const issuer = "https://cognito-idp.us-east-2.amazonaws.com/us-east-2_2x7jYWImd";
const pair = generateKeyPair("RS256");

async function mockCognito(page: Page, options: {
  groups?: string[];
  claims?: JWTPayload;
  challenge?: boolean;
  reject?: boolean;
  unavailableKeys?: boolean;
} = {}) {
  const { privateKey, publicKey } = await pair;
  const jwk = { ...await exportJWK(publicKey), alg: "RS256", kid: "fishn-test", use: "sig" };
  const sign = (claims: JWTPayload) => new SignJWT({
    sub: "11111111-1111-4111-8111-111111111111",
    auth_time: Math.floor(Date.now() / 1000),
    ...claims,
  }).setProtectedHeader({ alg: "RS256", kid: jwk.kid })
    .setIssuer(issuer).setIssuedAt().setExpirationTime(claims.exp ?? "1h").sign(privateKey);
  const result = {
    AccessToken: await sign({
      username: "owner", client_id: client, token_use: "access",
      "cognito:groups": options.groups ?? ["Admins"], ...options.claims,
    }),
    IdToken: await sign({ "cognito:username": "owner", email: "owner@example.test", aud: client, token_use: "id" }),
    RefreshToken: "local-test-refresh",
    ExpiresIn: 3600,
    TokenType: "Bearer",
  };
  const operations: string[] = [];
  await page.context().route("https://cognito-idp.us-east-2.amazonaws.com/**", async (route) => {
    const request = route.request();
    if (request.url().endsWith("/.well-known/jwks.json")) {
      return route.fulfill(options.unavailableKeys
        ? { status: 503, json: {} }
        : { json: { keys: [jwk] } });
    }
    const operation = request.headers()["x-amz-target"]?.split(".").at(-1) ?? "";
    operations.push(operation);
    if (operation === "InitiateAuth" && options.reject) {
      return route.fulfill({ status: 400, json: { __type: "NotAuthorizedException", message: "Incorrect username or password." } });
    }
    if (operation === "InitiateAuth" && options.challenge) {
      return route.fulfill({ json: {
        ChallengeName: "NEW_PASSWORD_REQUIRED", Session: "local-test-challenge",
        ChallengeParameters: {
          USER_ID_FOR_SRP: "owner", userAttributes: JSON.stringify({ email: "owner@example.test" }), requiredAttributes: "[]",
        },
      } });
    }
    if (["InitiateAuth", "RespondToAuthChallenge", "GetTokensFromRefreshToken"].includes(operation)) {
      return route.fulfill({ json: { AuthenticationResult: result } });
    }
    if (operation === "RevokeToken") return route.fulfill({ json: {} });
    throw new Error(`Unexpected Cognito operation: ${operation}`);
  });
  return operations;
}

async function login(page: Page) {
  await page.goto("/admin");
  await page.getByLabel("Email address", { exact: true }).fill("owner@example.test");
  await page.getByLabel("Password", { exact: true }).fill("Temporary-test-123!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

test("direct owner route is pre-rendered without indexing or public admin controls", async ({ page, request }) => {
  const operations = await mockCognito(page);
  const response = await request.get("/admin");
  expect(response.status()).toBe(200);
  expect(await response.text()).toContain('name="robots" content="noindex"');
  expect(await (await request.get("/sitemap.xml")).text()).not.toContain("/admin");
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/admin");
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /sign up|upload|delete|add image/i })).toHaveCount(0);
  await page.setViewportSize({ width: 375, height: 812 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("link", { name: "fishn home", exact: true }).click();
  await page.getByRole("link", { name: "Journal", exact: true }).first().click();
  await page.getByRole("button", { name: "View Lake Simcoe", exact: true }).click();
  await expect(page.locator(".journal-detail")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /upload|delete|add image/i })).toHaveCount(0);
  expect(operations).toEqual([]);
  expect(errors).toEqual([]);
});

test("owner changes temporary password, restores session, and signs out across tabs", async ({ page, context }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await mockCognito(page, { challenge: true });
  await login(page);
  await expect(page.getByRole("heading", { name: "Choose your password" })).toBeVisible();
  await page.getByLabel("New password", { exact: true }).fill("Permanent-test-123!");
  await page.getByLabel("Confirm new password", { exact: true }).fill("Mismatch-test-123!");
  await page.getByRole("button", { name: "Set password and sign in" }).click();
  await expect(page.getByRole("alert")).toContainText("don’t match");
  await page.getByLabel("Confirm new password", { exact: true }).fill("Permanent-test-123!");
  await page.getByRole("button", { name: "Set password and sign in" }).click();
  await expect(page.getByRole("heading", { name: "You’re signed in." })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "You’re signed in." })).toBeVisible();
  const other = await context.newPage();
  await other.goto("/admin");
  await expect(other.getByRole("heading", { name: "You’re signed in." })).toBeVisible();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await expect(other.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("authenticated accounts without Admins membership are denied", async ({ page }) => {
  await mockCognito(page, { groups: [] });
  await login(page);
  await expect(page.getByRole("heading", { name: "Admin access required" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "You’re signed in." })).toHaveCount(0);
});

test("invalid credentials show a retryable error", async ({ page }) => {
  await mockCognito(page, { reject: true });
  await login(page);
  await expect(page.getByRole("alert")).toContainText("Unable to sign in");
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeEnabled();
});

for (const [name, options] of [
  ["wrong application", { claims: { client_id: "another-site" } }],
  ["wrong token type", { claims: { token_use: "id" } }],
  ["expired token", { claims: { exp: Math.floor(Date.now() / 1000) - 60 } }],
  ["unavailable verification keys", { unavailableKeys: true }],
] as const) {
  test(`owner access fails closed for ${name}`, async ({ page }) => {
    await mockCognito(page, options);
    await login(page);
    await expect(page.getByRole("heading", { name: "Session could not be verified" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "You’re signed in." })).toHaveCount(0);
  });
}

test("changing a stored group claim invalidates the token signature", async ({ page }) => {
  await mockCognito(page);
  await login(page);
  await expect(page.getByRole("heading", { name: "You’re signed in." })).toBeVisible();
  await page.evaluate((clientId) => {
    const key = Object.keys(localStorage).find((key) => key.startsWith(`CognitoIdentityServiceProvider.${clientId}.`) && key.endsWith(".accessToken"))!;
    const [header, payload, signature] = localStorage.getItem(key)!.split(".");
    const claims = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    claims["cognito:groups"] = ["Admins", "Tampered"];
    const changed = btoa(JSON.stringify(claims)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
    localStorage.setItem(key, `${header}.${changed}.${signature}`);
  }, client);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Session could not be verified" })).toBeVisible();
});
