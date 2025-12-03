import { Controller, Path, Post, Route, Tags, Query } from 'tsoa';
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
    await UserService.updateUsername(newUsername, userId, oldUsername);
  }

  @Post('reserveUsername/{userId}')
  public async reserveUsername(
    @Path() userId: string,
    @Query() newUsername: string,
    @Query() oldUsername?: string,
  ) {
    await UserService.reserveUsername(userId, newUsername, oldUsername);
  }

  @Post('validateUsername/{username}')
  public async validateUsername(@Path() username: string, @Query() userId?: string) {
    await UserService.validateUsername(username, userId);
  }
}
