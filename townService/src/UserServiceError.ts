/**
 * ApiError class to cleanly propogate errors from backend to frontend
 */
export default class UserServiceError extends Error {
  public status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
