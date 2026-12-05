// Same shape check as the backend: one @, no spaces, a dot in the domain.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

export const EMAIL_MAX_LENGTH = 254;

export function isValidEmail(email: string): boolean {
  return email.length <= EMAIL_MAX_LENGTH && EMAIL_PATTERN.test(email);
}

const providerNames: Record<string, string> = {
  "google-oauth2": "Google",
  facebook: "Facebook",
  apple: "Apple",
  github: "GitHub",
  twitter: "X",
  linkedin: "LinkedIn",
  windowslive: "Microsoft",
  "microsoft-account": "Microsoft",
};

export type LoginMethod =
  { kind: "password" } | { kind: "social"; provider: string };

// Auth0 ids look like `<connection>|<id>`; only the database connection (`auth0`) has a password to change.
export function loginMethod(sub: string): LoginMethod {
  const connection = sub.split("|")[0] ?? "";
  if (connection === "auth0") return { kind: "password" };
  const name =
    providerNames[connection] ??
    (connection ? connection[0].toUpperCase() + connection.slice(1) : "");
  return { kind: "social", provider: name || "your provider" };
}
