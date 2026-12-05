/** 业务错误：status 对应 HTTP 状态码，code 为机器可读的错误码 */
export class AppError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message); }
}
