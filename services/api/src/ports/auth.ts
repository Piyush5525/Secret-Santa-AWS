/** Who a valid token belongs to. `userId` is stable for an email and is never sent to other members. */
export interface TokenClaims {
  userId: string;
  email: string;
  /** "ops" for fulfilment staff. Empty for everyone else. */
  groups: string[];
}

export interface Session {
  token: string;
  /** ISO time the token stops working. */
  expiresAt: string;
}

/**
 * Passwordless email login. The local adapter prints the code in the terminal; a Cognito adapter
 * (passwordless email OTP) can replace it later without touching any handler.
 *
 * Errors are AppErrors: VALIDATION_ERROR for a malformed email or code, UNAUTHORIZED for
 * anything wrong with a code or token. The messages are generic on purpose.
 */
export interface AuthProvider {
  /** Sends a one-time code to the email. Always succeeds for a valid email (no account probing). */
  startOtp(email: string): Promise<void>;
  verifyOtp(email: string, code: string): Promise<Session>;
  verifyToken(token: string): Promise<TokenClaims>;
}
