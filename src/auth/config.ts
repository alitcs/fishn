import { Amplify } from "aws-amplify";

// These are public browser identifiers, never AWS access keys or client secrets.
export const userPoolId = import.meta.env.VITE_COGNITO_USER_POOL_ID?.trim() ?? "";
export const userPoolClientId = import.meta.env.VITE_COGNITO_CLIENT_ID?.trim() ?? "";
export const adminGroup = "Admins";
export const authConfigured = Boolean(userPoolId && userPoolClientId);
export const issuer = userPoolId
  ? `https://cognito-idp.${userPoolId.split("_")[0]}.amazonaws.com/${userPoolId}`
  : "";

if (authConfigured) {
  Amplify.configure({
    Auth: {
      Cognito: {
        userPoolId,
        userPoolClientId,
        loginWith: { email: true },
      },
    },
  });
}
