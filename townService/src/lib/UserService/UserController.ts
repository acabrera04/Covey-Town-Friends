import { Body, Controller, Post, Route, Tags, Get, Query, Path } from 'tsoa';
import UserService from './UserService';

interface CreateUserRequest {
  userId: string;
  displayName: string;
  email: string;
  photoURL?: string;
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
  ): Promise<boolean> {
    const isTaken = await this._userService.isUsernameTaken(username, excludeUserId);
    return isTaken;
  }

  @Get('checkAndReserve/{username}')
  public async checkAndReserve(
    @Path() username: string,
    @Query() userId: string,
    @Query() oldUsername?: string,
  ): Promise<boolean> {
    const successfullyReserved = await this._userService.checkAndReserve(
      username,
      userId,
      oldUsername,
    );
    return successfullyReserved;
  }

  @Get('username/{userId}')
  public async getUsernameById(@Path() userId: string): Promise<string | null> {
    const username = await this._userService.getUsernameById(userId);
    return username;
  }

  @Post('profile')
  public async saveUserProfile(@Body() requestBody: CreateUserRequest): Promise<void> {
    const { userId, displayName, email, photoURL } = requestBody;
    await this._userService.saveUserProfile(userId, { displayName, email, photoURL });
  }

  @Get('userId/{username}')
  public async getUserId(@Path() username: string): Promise<string | undefined> {
    const userId = await this._userService.getUserId(username);
    return userId;
  }
}
