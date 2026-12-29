import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { getMessagesQueryKey } from '@/entities/message';
import { getPostListQueryKey } from '@/entities/post-list';
import { getMeQueryKey, getUserProfileImageQueryKey, getUserProfileQueryKey } from '@/entities/user';
import { ProfileEditButton } from '@/features/profile-edit/ui/profile-edit-button';
import type { UserResponse } from '@/shared/api/generated';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { ThemeProvider } from '@/shared/ui/theme-provider';
import { Toaster } from '@/shared/ui/toast';

const me: UserResponse = {
  id: 'my-id',
  name: '김하나',
  handle: 'hana.dev',
  email: 'me@example.com',
  bio: 'DB를 봅니다',
  profileImageUrl: '',
};
const SAVE_FAILED_MESSAGE = '프로필을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.';
const NAME_TAKEN_MESSAGE = '이미 사용 중인 이름이에요.';

const createResponse = (httpStatus: number, data: unknown = null, customStatusCode = httpStatus) =>
  ({
    ok: httpStatus < 400,
    status: httpStatus,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ status: customStatusCode, data, message: '' }),
  }) as unknown as Response;

const saveMe = jest.fn<Promise<Response>, [request: unknown]>();
const readMe = jest.fn<Promise<Response>, []>();

const openEditor = async (savedMe = me) => {
  const user = userEvent.setup();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  queryClient.setQueryData(getMeQueryKey(), { data: savedMe });
  render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ProfileEditButton />
        <Toaster />
      </ThemeProvider>
    </QueryClientProvider>,
  );

  await user.click(screen.getByRole('button', { name: '프로필 편집' }));
  const editor = within(await screen.findByRole('dialog', { name: '프로필 편집' }));

  return {
    user,
    queryClient,
    nameInput: editor.getByRole('textbox', { name: '이름' }),
    bioInput: editor.getByRole('textbox', { name: '소개' }),
    saveButton: editor.getByRole('button', { name: '저장' }),
  };
};

const replaceText = async (user: ReturnType<typeof userEvent.setup>, input: HTMLElement, text: string) => {
  await user.clear(input);
  await user.type(input, text);
};

const waitForEditorToClose = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

describe('프로필 편집 창', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    stubViewportWidth(1440);
    saveMe.mockReset().mockResolvedValue(createResponse(200, me));
    readMe.mockReset().mockResolvedValue(createResponse(200, me));
    global.fetch = async (input, init) => {
      const { pathname } = new URL(String(input));
      if (pathname !== '/api/users/me') throw new Error(`부르지 않아야 할 주소: ${pathname}`);

      return init?.method === 'PATCH' ? saveMe(JSON.parse(String(init.body))) : readMe();
    };
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('소개만 바꿔 저장하면 소개만 보내고, 알린 뒤 창을 닫는다', async () => {
    const { user, nameInput, bioInput, saveButton } = await openEditor();
    await user.type(nameInput, '  ');
    await replaceText(user, bioInput, ' 로그를 봅니다 ');

    await user.click(saveButton);

    expect(await screen.findByText('프로필을 저장했어요')).toBeInTheDocument();
    await waitForEditorToClose();
    expect(saveMe.mock.calls).toEqual([[{ bio: '로그를 봅니다' }]]);
  });

  it('소개를 비우면 빈 글자를 보내 소개를 지운다', async () => {
    const { user, bioInput, saveButton } = await openEditor();
    await user.clear(bioInput);

    await user.click(saveButton);

    await waitForEditorToClose();
    expect(saveMe.mock.calls).toEqual([[{ bio: '' }]]);
  });

  it('바뀐 것이 없으면 요청 없이 창을 닫는다', async () => {
    const { user, saveButton } = await openEditor();

    await user.click(saveButton);

    await waitForEditorToClose();
    expect(saveMe).not.toHaveBeenCalled();
  });

  it('저장된 이름이 30자를 넘어도 이름을 그대로 두면 소개를 저장할 수 있다', async () => {
    const { user, bioInput, saveButton } = await openEditor({ ...me, name: '가'.repeat(40) });
    await replaceText(user, bioInput, '로그를 봅니다');
    expect(saveButton).toBeEnabled();

    await user.click(saveButton);

    await waitForEditorToClose();
    expect(saveMe.mock.calls).toEqual([[{ bio: '로그를 봅니다' }]]);
  });

  it('바꾼 이름이 30자를 넘으면 이름 칸 아래에 이유가 보이고 저장할 수 없다', async () => {
    const { user, nameInput, saveButton } = await openEditor({ ...me, name: '가'.repeat(40) });

    await user.type(nameInput, '{Backspace}');

    expect(nameInput).toHaveAccessibleDescription('이름은 30자까지 쓸 수 있어요.');
    expect(saveButton).toBeDisabled();
  });

  it('다른 사람이 쓰는 이름이면 이름 칸 아래에 알리고 쓴 값을 남기며, 이름을 고치면 사라진다', async () => {
    saveMe.mockResolvedValue(createResponse(409, null, 1009));
    const { user, nameInput, bioInput, saveButton } = await openEditor();
    await replaceText(user, nameInput, '로키');
    await replaceText(user, bioInput, '새 소개');

    await user.click(saveButton);

    await waitFor(() => expect(nameInput).toHaveAccessibleDescription(NAME_TAKEN_MESSAGE));
    expect(nameInput).toHaveValue('로키');
    expect(bioInput).toHaveValue('새 소개');
    expect(screen.queryByText(SAVE_FAILED_MESSAGE)).not.toBeInTheDocument();

    await user.type(nameInput, '2');

    expect(screen.queryByText(NAME_TAKEN_MESSAGE)).not.toBeInTheDocument();
  });

  it('서버가 실패하면 토스트로 알리고 창과 쓴 값을 남긴다', async () => {
    saveMe.mockResolvedValue(createResponse(500));
    const { user, nameInput, bioInput, saveButton } = await openEditor();
    await replaceText(user, nameInput, '로키');
    await replaceText(user, bioInput, '새 소개');

    await user.click(saveButton);

    expect(await screen.findByText(SAVE_FAILED_MESSAGE)).toBeInTheDocument();
    // 알림이 보인 뒤에 창이 닫히는 구현도 잡도록, 남은 처리가 끝날 때까지 기다린다.
    await act(async () => new Promise<void>((resolve) => setTimeout(resolve)));
    expect(screen.getByRole('dialog', { name: '프로필 편집' })).toBeInTheDocument();
    expect(nameInput).toHaveValue('로키');
    expect(bioInput).toHaveValue('새 소개');
    expect(saveButton).toBeEnabled();
  });

  it('저장하는 동안에는 다시 저장하거나, 값을 고치거나, 창을 닫을 수 없다', async () => {
    const { promise, resolve: respondToSave } = Promise.withResolvers<Response>();
    saveMe.mockReturnValue(promise);
    const { user, nameInput, bioInput, saveButton } = await openEditor();
    await replaceText(user, bioInput, '새 소개');

    // 두 번 누르기처럼 화면이 바뀔 틈 없이 이어 누른다.
    fireEvent.click(saveButton);
    fireEvent.click(saveButton);
    await user.type(nameInput, '2{Escape}');

    expect(saveMe).toHaveBeenCalledTimes(1);
    expect(nameInput).toHaveValue(me.name);
    expect(screen.getByRole('dialog', { name: '프로필 편집' })).toBeInTheDocument();

    await act(async () => respondToSave(createResponse(200, me)));

    await waitForEditorToClose();
  });

  it('저장하면 내 이름이 보이는 조회를 모두 다시 읽게 한다', async () => {
    const { user, queryClient, nameInput, saveButton } = await openEditor();
    const queryKeysShowingMyName = [
      getUserProfileQueryKey(me.id),
      getUserProfileImageQueryKey(me.id),
      [...getMessagesQueryKey(), 'replies'],
      getPostListQueryKey({ authorId: me.id }),
    ];
    queryKeysShowingMyName.forEach((queryKey) => queryClient.setQueryData(queryKey, {}));
    await replaceText(user, nameInput, '로키');

    await user.click(saveButton);

    await waitForEditorToClose();
    expect(readMe).toHaveBeenCalledTimes(1);
    const invalidatedStates = queryKeysShowingMyName.map(
      (queryKey) => queryClient.getQueryState(queryKey)?.isInvalidated,
    );
    expect(invalidatedStates).toEqual([true, true, true, true]);
  });
});
