// Domain-level error carrying an HTTP status and a stable machine code. The
// HTTP layer maps these straight to responses; the domain stays HTTP-agnostic
// apart from the numeric status hint.
export class AppError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}
