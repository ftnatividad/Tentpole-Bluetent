/** An error whose message is safe to show staff (validation, conflicts). Route handlers turn it into JSON. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}
