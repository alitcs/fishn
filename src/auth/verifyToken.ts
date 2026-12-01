import { createRemoteJWKSet, jwtVerify } from "jose";
import { adminGroup, issuer, userPoolClientId } from "./config";

const keys = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));

export async function verifyToken(token: string) {
  const { payload } = await jwtVerify(token, keys, {
    issuer,
    algorithms: ["RS256"],
    requiredClaims: ["exp", "iat", "sub", "client_id", "token_use"],
  });
  if (payload.token_use !== "access" || payload.client_id !== userPoolClientId) {
    throw new Error("Unexpected token type or application");
  }
  const groups = payload["cognito:groups"];
  return {
    isAdmin: Array.isArray(groups) && groups.includes(adminGroup),
    expiresAt: payload.exp! * 1000,
  };
}
