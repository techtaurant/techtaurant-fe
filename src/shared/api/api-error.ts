type Params = { httpStatus: number; customStatusCode?: number; message?: string };

export class ApiError extends Error {
  readonly httpStatus: number;
  readonly customStatusCode?: number;

  constructor({ httpStatus, customStatusCode, message }: Params) {
    super(message ?? `API Error: ${httpStatus}`);
    this.httpStatus = httpStatus;
    this.customStatusCode = customStatusCode;
  }
}
