import { Controller, Path, Post, Route, Tags, Query } from 'tsoa';
import UserServiceError from '../../UserServiceError';
import UserService from './UserService';

@Route('user')
@Tags('users')
// TSOA (which we use to generate the REST API from this file) does not support default exports, so the controller can't be a default export.
// eslint-disable-next-line import/prefer-default-export
export class UserController extends Controller {
  @Post('updateUsername/{userId}')
  public async updateUsername(
    @Path() userId: string,
    @Query() newUsername: string,
    @Query() oldUsername: string,
  ) {
    try {
      await UserService.updateUsername(newUsername, userId, oldUsername);
    } catch (err) {
      this.setStatus(400);
      if (err instanceof Error) {
        throw new UserServiceError(400, err.message);
      }
      throw new Error('Unexpected failure when trying to update username');
    }
  }

  @Post('reserveUsername/{newUsername}')
  public async reserveUsername(
    @Path() newUsername: string,
    @Query() userId: string,
    @Query() oldUsername?: string,
  ) {
    try {
      await UserService.reserveUsername(newUsername, userId, oldUsername);
      return;
    } catch (err) {
      this.setStatus(400);
      if (err instanceof Error) {
        throw new UserServiceError(400, err.message);
      }
      throw new Error('Unexpected failure when trying to reserve username');
    }
  }

  @Post('validateUsername/{username}')
  public async validateUsername(@Path() username: string, @Query() userId?: string) {
    try {
      await UserService.validateUsername(username, userId);
      return { valid: true };
    } catch (err) {
      this.setStatus(400);
      if (err instanceof Error) {
        throw new UserServiceError(400, err.message);
      }
      throw new Error('Unexpected failure when trying to validate username');
    }
  }
}
