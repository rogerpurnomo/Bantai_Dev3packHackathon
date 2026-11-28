/** An error that maps to an HTTP response `{error:{code,message}}` (design §7.8). */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export const badRequest = (code: string, message: string) => new HttpError(400, code, message);
export const unauthorized = (message = "Missing or invalid credentials") => new HttpError(401, "Unauthorized", message);
export const notFound = (code: string, message: string) => new HttpError(404, code, message);
export const conflict = (code: string, message: string) => new HttpError(409, code, message);
export const gone = (code: string, message: string) => new HttpError(410, code, message);
export const internal = (code: string, message: string) => new HttpError(500, code, message);
export const badGateway = (code: string, message: string) => new HttpError(502, code, message);
export const unavailable = (code: string, message: string) => new HttpError(503, code, message);
