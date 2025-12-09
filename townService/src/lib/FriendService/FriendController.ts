import { Body, Controller, Get, Path, Post, Route, Tags } from 'tsoa';
import FriendService from './FriendService';
import { FriendRequestSerialized } from './FriendRequest';
import { FriendshipSerialized } from './Friendship';
import { UserSerialized } from '../User';

interface FriendRequestCreateRequest {
  senderId: string;
  receiverId: string;
}

@Route('friends')
@Tags('friends')
// TSOA (which we use to generate the REST API from this file) does not support default exports, so the controller can't be a default export.
// eslint-disable-next-line import/prefer-default-export
export class FriendController extends Controller {
  private _friendService: FriendService = new FriendService();

  @Post('requests')
  public async sendFriendRequest(
    @Body() requestBody: FriendRequestCreateRequest,
  ): Promise<FriendRequestSerialized> {
    const { senderId, receiverId } = requestBody;
    const result = await this._friendService.sendFriendRequest(senderId, receiverId);
    return result.toJSON();
  }

  @Get('requests/{userId}')
  public async getPendingRequests(@Path() userId: string): Promise<FriendRequestSerialized[]> {
    const requests = await this._friendService.getPendingRequests(userId);
    return requests.map(f => f.toJSON());
  }

  @Post('requests/{requestId}/accept')
  public async acceptFriendRequest(@Path() requestId: string): Promise<FriendshipSerialized> {
    const result = await this._friendService.acceptFriendRequest(requestId);
    return result.toJSON();
  }

  @Post('requests/{requestId}/reject')
  public async rejectFriendRequest(@Path() requestId: string): Promise<void> {
    await this._friendService.rejectFriendRequest(requestId);
  }

  @Post('requests/{requestId}/cancel')
  public async cancelFriendRequest(@Path() requestId: string): Promise<void> {
    await this._friendService.cancelFriendRequest(requestId);
  }

  @Post('{userId}/remove/{friendId}')
  public async removeFriend(@Path() userId: string, @Path() friendId: string): Promise<void> {
    await this._friendService.removeFriend(userId, friendId);
  }

  @Get('{userId}')
  public async getFriends(@Path() userId: string): Promise<UserSerialized[]> {
    const friends = await this._friendService.getFriends(userId);
    return friends.map(f => f.toJSON());
  }
}
