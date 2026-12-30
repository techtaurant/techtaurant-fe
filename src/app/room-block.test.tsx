import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';

import { BLOCK_TARGET as author, setUpBlockableServer } from '@/entities/message/testing/blockable-conversation';
import { useGetMyRooms } from '@/entities/room';
import { createJoinedRoom } from '@/entities/room/testing/create-joined-room';
import { useMessageAuthorBlock } from '@/features/message-interactions/model/use-message-author-block';
import { useCommentAuthorBlock } from '@/features/post-comments/model/use-comment-author-block';
import { BannedUsersContent } from '@/features/setting/ui/banned-users-content';
import { useUserBlock } from '@/features/user-block';
import { getMyBannedUsersApi } from '@/shared/api/generated';
import { ReactQueryProvider as wrapper } from '@/shared/api/react-query-provider';

const server = setUpBlockableServer();

function useActions() {
  const { canBlockAuthor, blockAuthor } = useMessageAuthorBlock({ author, onBlocked: jest.fn() });
  const { blockCommentAuthor } = useCommentAuthorBlock();
  const { blockUser } = useUserBlock({ userId: author.id, onSuccess: jest.fn(), onError: jest.fn() });
  return { canBlockAuthor, blockAuthor, blockCommentAuthor, blockUser, count: useGetMyRooms().data?.[0].unreadCount };
}

it.each(['메시지 차단', '댓글 차단', '설정에서 차단 해제', '프로필 차단', '첫 조회 중 메시지 차단'])(
  '%s 후 참여한 방을 다시 읽어 안 읽은 수가 바뀐다',
  async (action) => {
    const unblock = action === '설정에서 차단 해제';
    server.setTargetBlocked(unblock);
    const fetchOther = global.fetch;
    const readRooms = jest.fn(async () => {
      const { data } = await getMyBannedUsersApi();
      const room = createJoinedRoom({ unreadCount: data?.length ? 0 : 1 });
      const headers = new Headers({ 'content-type': 'application/json' });
      return { ok: true, status: 200, headers, json: async () => ({ data: [room] }) } as Response;
    });
    const pending = action === '첫 조회 중 메시지 차단';
    if (pending) readRooms.mockReturnValueOnce(new Promise(() => {}));
    global.fetch = (url, init) => (String(url).endsWith('/api/users/me/rooms') ? readRooms() : fetchOther(url, init));
    const { result } = renderHook(useActions, { wrapper });
    await waitFor(() => expect(result.current.canBlockAuthor).toBe(true));
    if (!pending) await waitFor(() => expect(result.current.count).toBe(unblock ? 0 : 1));
    expect(readRooms).toHaveBeenCalledTimes(1);

    if (unblock) {
      render(<BannedUsersContent />, { wrapper });
      fireEvent.click(await screen.findByRole('button', { name: '차단 해제' }));
    } else if (action === '댓글 차단') act(() => result.current.blockCommentAuthor({ targetUserId: author.id }));
    else if (action === '프로필 차단') await act(result.current.blockUser);
    else act(result.current.blockAuthor);

    await waitFor(() => expect(result.current.count).toBe(unblock ? 1 : 0));
    expect(readRooms).toHaveBeenCalledTimes(2);
  },
);
