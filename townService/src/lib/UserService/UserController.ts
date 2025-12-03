import { Body, Controller, Post, Route, Tags, Get, Query, Path } from 'tsoa';
import UserService from './UserService';

interface CreateUserRequest {
  userId: string;
  displayName: string;
  email: string;
  photoURL?: string;
}

interface UsernameCheckResponse {
  isTaken: boolean;
}

@Route('users')
@Tags('users')
// TSOA (which we use to generate the REST API from this file) does not support default exports, so the controller can't be a default export.
// eslint-disable-next-line import/prefer-default-export
export class UserController extends Controller {
  private _userService: UserService = new UserService();

  @Get('exists/{username}')
  public async checkUsername(
    @Path() username: string,
    @Query() excludeUserId?: string,
  ): Promise<UsernameCheckResponse> {
    const isTaken = await this._userService.isUsernameTaken(username, excludeUserId);
    return { isTaken };
  }

  @Post('profile')
  public async saveUserProfile(@Body() requestBody: CreateUserRequest): Promise<void> {
    const { userId, displayName, email, photoURL } = requestBody;
    await this._userService.saveUserProfile(userId, { displayName, email, photoURL });
  }
}
