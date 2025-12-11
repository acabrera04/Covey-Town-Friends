import { Body, Controller, Get, Path, Post, Route, Tags } from 'tsoa';
import FriendService from './FriendService';
import { FriendRequestSerialized } from './FriendRequest';
import { FriendshipSerialized } from './Friendship';
import { UserSerialized } from '../User';

interface FriendRequestCreateRequest {
  senderId: string;
  receiverId: string;
}

/**
 * This is the friends route
 */
@Route('friends')
@Tags('friends')
// TSOA (which we use to generate the REST API from this file) does not support default exports, so the controller can't be a default export.
// eslint-disable-next-line import/prefer-default-export
export class FriendController extends Controller {
  private _friendService: FriendService = new FriendService();

  /**
   * Create a friend request.
   * @param requestBody Interface containing the UIDs for the sender and receiver.
   * @returns {FriendRequestSerialized}.
   */
  @Post('requests')
  public async sendFriendRequest(
    @Body() requestBody: FriendRequestCreateRequest,
  ): Promise<FriendRequestSerialized> {
    const { senderId, receiverId } = requestBody;
    const result = await this._friendService.sendFriendRequest(senderId, receiverId);
    return result.toJSON();
  }

  /**
   * Gets all pending friend requests.
   * @param userId The ID of the user we are checking for incoming requests.
   * @returns {FriendRequestSerialized[]}
   */
  @Get('requests/{userId}')
  public async getPendingRequests(@Path() userId: string): Promise<FriendRequestSerialized[]> {
    const requests = await this._friendService.getPendingRequests(userId);
    return requests.map(f => f.toJSON());
  }

  /**
   * Accepts a friend request
   * @param requestId The ID of the friend request
   * @returns {FriendshipSerialized}
   */
  @Post('requests/{requestId}/accept')
  public async acceptFriendRequest(@Path() requestId: string): Promise<FriendshipSerialized> {
    const result = await this._friendService.acceptFriendRequest(requestId);
    return result.toJSON();
  }

  /**
   * Rejects a friend request
   * @param requestId The ID of the friend request
   */
  @Post('requests/{requestId}/reject')
  public async rejectFriendRequest(@Path() requestId: string): Promise<void> {
    await this._friendService.rejectFriendRequest(requestId);
  }

  /**
   * Cancels a friend request
   * @param requestId The ID of the friend request
   */
  @Post('requests/{requestId}/cancel')
  public async cancelFriendRequest(@Path() requestId: string): Promise<void> {
    await this._friendService.cancelFriendRequest(requestId);
  }

  /**
   * Removes an existing friend relationship.
   * @param userId The ID of the primary user.
   * @param friendId The ID of the secondary user.
   */
  @Post('{userId}/remove/{friendId}')
  public async removeFriend(@Path() userId: string, @Path() friendId: string): Promise<void> {
    await this._friendService.removeFriend(userId, friendId);
  }

  /**
   * Gets the friends of a user.
   * @param userId The ID of the user.
   * @returns {UserSerialized[]}
   */
  @Get('{userId}')
  public async getFriends(@Path() userId: string): Promise<UserSerialized[]> {
    const friends = await this._friendService.getFriends(userId);
    return friends.map(f => f.toJSON());
  }
}
