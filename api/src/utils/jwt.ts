import jwt, { JwtPayload, SignOptions } from "jsonwebtoken";
import config from "../config";

// Claims of an access token. "sub" is the id of the user.
// Never put a password or anything secret here: the payload is only encoded, anyone holding the token can read it.
export interface TokenPayload extends JwtPayload {
  name: string;
  email: string;
}

// HMAC with a shared secret. The same algorithm is imposed when a token is verified.
const ALGORITHM = "HS256";

export function generateToken(user: { id: string; firstName: string; lastName: string; email: string }): string {
  return jwt.sign({ name: `${user.firstName} ${user.lastName}`, email: user.email }, config.jwtSecret, {
    algorithm: ALGORITHM,
    subject: user.id,
    expiresIn: config.jwtExpiresIn as SignOptions["expiresIn"]
  });
}

// Throws if the signature does not match, if the token has expired or if it announces another algorithm (even "none")
export function verifyToken(token: string): TokenPayload {
  return jwt.verify(token, config.jwtSecret, { algorithms: [ALGORITHM] }) as TokenPayload;
}
