import { NextFunction, Request, Response } from "express";
import { TokenExpiredError } from "jsonwebtoken";
import { TokenPayload, verifyToken } from "../utils/jwt";

declare global {
  namespace Express {
    interface Request {
      // Claims of the token, set by checkJwt once it has been verified
      token?: TokenPayload;
    }
  }
}

// 401 with the scheme the client is expected to use (RFC 6750)
function reject(res: Response, message: string): void {
  res.set("WWW-Authenticate", "Bearer").status(401).json({ message });
}

// Lets a request through only if it carries a valid, unexpired "Authorization: Bearer <token>" header
export function checkJwt(req: Request, res: Response, next: NextFunction): void {
  const header = req.get("Authorization");
  if (!header) {
    reject(res, "Authentification requise.");
    return;
  }

  const [scheme, token, ...rest] = header.split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !token || rest.length > 0) {
    reject(res, "L'en-tête Authorization doit avoir la forme « Bearer <jeton> ».");
    return;
  }

  try {
    req.token = verifyToken(token);
    next();
  } catch (err: unknown) {
    reject(res, err instanceof TokenExpiredError ? "Le jeton a expiré." : "Le jeton est invalide.");
  }
}
