import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { getAgentTokenListQueryKey } from '@/entities/agent-token';
import { getMessagesQueryKey } from '@/entities/message';
import { getPostListQueryKey } from '@/entities/post-list';
import { getSearchPostListQueryKey, getSearchSummaryQueryKey, getSearchUserListQueryKey } from '@/entities/search';
import {
  getMeQueryKey,
  getUserFollowersQueryKey,
  getUserFollowingsQueryKey,
  getUserProfileImageQueryKey,
  getUserProfileQueryKey,
} from '@/entities/user';
import { createUserProfile } from '@/entities/user/testing/create-user-profile';
import { ProfileEditButton } from '@/features/profile-edit/ui/profile-edit-button';
import type { UserResponse } from '@/shared/api/generated';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { ThemeProvider } from '@/shared/ui/theme-provider';
import { toast, Toaster } from '@/shared/ui/toast';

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
const HANDLE_TAKEN_MESSAGE = '이미 사용 중인 아이디예요.';
const HANDLE_NOT_ALLOWED_MESSAGE = '쓸 수 없는 아이디예요.';

const createResponse = (httpStatus: number, data: unknown = null, customStatusCode = httpStatus, message = '') =>
  ({
    ok: httpStatus < 400,
    status: httpStatus,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ status: customStatusCode, data, message }),
  }) as unknown as Response;

const saveMe = jest.fn<Promise<Response>, [request: unknown]>();
const readMe = jest.fn<Promise<Response>, []>();
const issueUploadUrl = jest.fn<Promise<Response>, [request: unknown]>();
const uploadPhoto = jest.fn<Promise<Response>, [file: unknown]>();

const PREVIEW_URL = 'blob:http://localhost/preview';
const PNG = new File(['사진'], 'me.png', { type: 'image/png' });

const createLargePng = () => {
  const file = new File(['사진'], 'large.png', { type: 'image/png' });
  Object.defineProperty(file, 'size', { value: 31 * 1024 * 1024 });
  return file;
};

const openEditor = async (savedMe = me) => {
  // 파일 고르기 창에서 "모든 파일"로 바꾸면 accept 밖의 파일도 고를 수 있다.
  const user = userEvent.setup({ applyAccept: false });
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

// "사진 바꾸기"를 눌러 열린 파일 고르기 창에서 파일을 고른다.
const selectPhoto = async (user: ReturnType<typeof userEvent.setup>, file: File) => {
  const openFilePicker = jest.spyOn(HTMLInputElement.prototype, 'click');
  await user.click(screen.getByRole('button', { name: '사진 바꾸기' }));
  const [fileInput] = openFilePicker.mock.contexts;
  openFilePicker.mockRestore();
  await user.upload(fileInput, file);
};

const getShownPhotoUrl = () => screen.getByRole('dialog').querySelector('img')?.getAttribute('src') ?? null;

const getHandleInput = () => screen.getByRole('textbox', { name: '아이디' });

const placeHandleCursor = (user: ReturnType<typeof userEvent.setup>, offset: number) =>
  user.pointer({ keys: '[MouseLeft]', target: getHandleInput(), offset });

const findNameInput = () => screen.findByRole('textbox', { name: '이름' });

// stubViewportWidth는 폭이 바뀐 것을 알리지 않으므로, 화면이 듣는 함수를 모아 두었다가 부른다.
const stubResizableViewport = (initialWidth: number) => {
  const notifyWidthChanges = new Set<() => void>();
  const setWidth = (width: number) => {
    stubViewportWidth(width);
    const { matchMedia } = window;
    window.matchMedia = (query) =>
      Object.assign(matchMedia(query), {
        addEventListener: (_type: string, notify: () => void) => notifyWidthChanges.add(notify),
      });
  };
  setWidth(initialWidth);

  return {
    resizeTo: (width: number) => {
      setWidth(width);
      act(() => notifyWidthChanges.forEach((notify) => notify()));
    },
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
    issueUploadUrl
      .mockReset()
      .mockResolvedValue(createResponse(200, { attachmentId: 'photo-id', presignedUrl: 'https://storage.test/photo' }));
    uploadPhoto.mockReset().mockResolvedValue(createResponse(200));
    Object.assign(URL, { createObjectURL: () => PREVIEW_URL, revokeObjectURL: () => {} });
    global.fetch = async (input, init) => {
      const { origin, pathname } = new URL(String(input));
      if (pathname === '/api/attachments/presigned-url') return issueUploadUrl(JSON.parse(String(init?.body)));
      if (origin === 'https://storage.test') return uploadPhoto(init?.body);
      if (pathname !== '/api/users/me') throw new Error(`부르지 않아야 할 주소: ${pathname}`);

      return init?.method === 'PATCH' ? saveMe(JSON.parse(String(init.body))) : readMe();
    };
  });

  afterEach(() => {
    onlineManager.setOnline(true);
    // 띄운 토스트는 다음 테스트의 화면에도 남으므로 지운다.
    toast.dismiss();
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
    expect(screen.getByRole('button', { name: '사진 바꾸기' })).toBeDisabled();
    expect(screen.getByRole('dialog', { name: '프로필 편집' })).toBeInTheDocument();

    await act(async () => respondToSave(createResponse(200, me)));

    await waitForEditorToClose();
  });

  it('저장하면 내 이름이 보이는 조회를 모두 다시 읽게 한다', async () => {
    const { user, queryClient, nameInput, saveButton } = await openEditor();
    const queryKeysShowingMyName = [
      getAgentTokenListQueryKey(me.id),
      getUserProfileQueryKey(me.id),
      getUserProfileImageQueryKey(me.id),
      [...getMessagesQueryKey(), 'replies'],
      getPostListQueryKey({ authorId: me.id }),
      getSearchPostListQueryKey({ keyword: '인덱스', size: 20 }),
      getSearchUserListQueryKey({ keyword: me.name, size: 20 }),
      getSearchSummaryQueryKey(me.name),
    ];
    queryKeysShowingMyName.forEach((queryKey) => queryClient.setQueryData(queryKey, {}));
    await replaceText(user, nameInput, '로키');

    await user.click(saveButton);

    await waitForEditorToClose();
    expect(readMe).toHaveBeenCalledTimes(1);
    const invalidatedStates = queryKeysShowingMyName.map(
      (queryKey) => queryClient.getQueryState(queryKey)?.isInvalidated,
    );
    expect(invalidatedStates).toEqual([true, true, true, true, true, true, true, true]);
  });

  it('저장한 뒤 내 정보를 다시 읽지 못해도, 저장된 이름과 소개가 프로필과 다시 연 창에 보인다', async () => {
    saveMe.mockResolvedValue(createResponse(200, { ...me, name: '로키', bio: null }));
    readMe.mockResolvedValue(createResponse(500));
    const { user, queryClient, nameInput, bioInput, saveButton } = await openEditor();
    queryClient.setQueryData(getUserProfileQueryKey(me.id), {
      data: createUserProfile({ id: me.id, name: me.name, bio: me.bio, followerCount: 3 }),
    });
    await replaceText(user, nameInput, '로키');
    await user.clear(bioInput);

    await user.click(saveButton);
    await waitForEditorToClose();
    await user.click(screen.getByRole('button', { name: '프로필 편집' }));

    expect(await findNameInput()).toHaveValue('로키');
    expect(screen.getByRole('textbox', { name: '소개' })).toHaveValue('');
    expect(queryClient.getQueryData(getUserProfileQueryKey(me.id))).toEqual({
      data: createUserProfile({ id: me.id, name: '로키', bio: null, followerCount: 3 }),
    });
  });

  it('저장하기 전에 시작한 조회가 늦게 도착해도 옛 이름으로 되돌아가지 않는다', async () => {
    const { promise: lateMeResponse, resolve: respondWithOldMe } = Promise.withResolvers<Response>();
    const { promise: lateProfile, resolve: respondWithOldProfile } = Promise.withResolvers<unknown>();
    const oldProfile = { data: createUserProfile({ id: me.id, name: me.name }) };
    saveMe.mockResolvedValue(createResponse(200, { ...me, name: '로키' }));
    readMe.mockResolvedValue(createResponse(500)).mockReturnValueOnce(lateMeResponse);
    const { user, queryClient, nameInput, saveButton } = await openEditor();
    queryClient.setQueryData(getUserProfileQueryKey(me.id), oldProfile);
    void queryClient.refetchQueries({ queryKey: getMeQueryKey() });
    void queryClient.prefetchQuery({
      queryKey: getUserProfileQueryKey(me.id),
      queryFn: () => lateProfile,
      staleTime: 0,
    });
    await replaceText(user, nameInput, '로키');

    await user.click(saveButton);
    await waitForEditorToClose();
    await act(async () => {
      respondWithOldMe(createResponse(200, me));
      respondWithOldProfile(oldProfile);
      await new Promise<void>((resolve) => setTimeout(resolve));
    });
    await user.click(screen.getByRole('button', { name: '프로필 편집' }));

    expect(await findNameInput()).toHaveValue('로키');
    expect(queryClient.getQueryData(getUserProfileQueryKey(me.id))).toHaveProperty('data.name', '로키');
  });

  it('화면 폭이 바뀌어 창과 시트가 바뀌어도 쓰던 값이 남고, 닫았다 다시 열면 저장된 값에서 시작한다', async () => {
    const { resizeTo } = stubResizableViewport(1440);
    const { user, nameInput, bioInput } = await openEditor();
    await replaceText(user, nameInput, '로키');
    await replaceText(user, bioInput, '새 소개');
    await selectPhoto(user, PNG);

    resizeTo(390);

    await waitFor(() => expect(nameInput).not.toBeInTheDocument());
    expect(await findNameInput()).toHaveValue('로키');
    expect(screen.getByRole('textbox', { name: '소개' })).toHaveValue('새 소개');
    expect(getShownPhotoUrl()).toBe(PREVIEW_URL);

    await user.click(screen.getByRole('button', { name: '취소' }));
    await waitForEditorToClose();
    await user.click(screen.getByRole('button', { name: '프로필 편집' }));

    expect(await findNameInput()).toHaveValue(me.name);
    expect(screen.getByRole('textbox', { name: '소개' })).toHaveValue(me.bio);
    expect(getShownPhotoUrl()).toBeNull();
  });

  it('오프라인에서 저장하면 바로 실패를 알리고 쓴 값을 남기며, 연결이 돌아와도 저절로 보내지 않는다', async () => {
    saveMe.mockRejectedValue(new TypeError('Failed to fetch'));
    const { user, nameInput, saveButton } = await openEditor();
    await replaceText(user, nameInput, '로키');
    onlineManager.setOnline(false);

    await user.click(saveButton);

    expect(await screen.findByText(SAVE_FAILED_MESSAGE)).toBeInTheDocument();
    expect(nameInput).toHaveValue('로키');
    expect(saveButton).toBeEnabled();
    const attemptCount = saveMe.mock.calls.length;

    await act(async () => {
      onlineManager.setOnline(true);
      await new Promise<void>((resolve) => setTimeout(resolve));
    });

    expect(saveMe).toHaveBeenCalledTimes(attemptCount);
    expect(screen.getByRole('dialog', { name: '프로필 편집' })).toBeInTheDocument();
  });

  it('사진을 고르면 미리 보이고, 저장하면 한 번 올린 뒤 사진의 id만 보내며, 바뀐 사진이 프로필에 보인다', async () => {
    const savedPhotoUrl = 'https://storage.test/saved';
    saveMe.mockResolvedValue(createResponse(200, { ...me, profileImageUrl: savedPhotoUrl }));
    const { user, queryClient, saveButton } = await openEditor();
    queryClient.setQueryData(getUserProfileQueryKey(me.id), { data: createUserProfile({ id: me.id }) });
    expect(getShownPhotoUrl()).toBeNull();

    await selectPhoto(user, PNG);

    expect(getShownPhotoUrl()).toBe(PREVIEW_URL);
    expect(uploadPhoto).not.toHaveBeenCalled();

    await user.click(saveButton);

    expect(await screen.findByText('프로필을 저장했어요')).toBeInTheDocument();
    await waitForEditorToClose();
    expect(issueUploadUrl.mock.calls).toEqual([
      [{ fileName: 'me.png', contentType: 'image/png', fileSize: PNG.size, referenceType: 'USER' }],
    ]);
    expect(uploadPhoto.mock.calls).toEqual([[PNG]]);
    expect(saveMe.mock.calls).toEqual([[{ serviceProfileImageAttachmentId: 'photo-id' }]]);
    expect(queryClient.getQueryData(getUserProfileQueryKey(me.id))).toHaveProperty(
      'data.profileImageUrl',
      savedPhotoUrl,
    );
  });

  it.each([
    { label: '31MB인 PNG', file: createLargePng(), reason: '이미지는 30MB까지 올릴 수 있어요.' },
    {
      label: 'SVG',
      file: new File(['<svg/>'], 'me.svg', { type: 'image/svg+xml' }),
      reason: 'JPG, PNG, GIF, WebP, AVIF 형식만 올릴 수 있어요.',
    },
  ])(
    '$label를 고르면 이유를 보이고 미리 보기를 바꾸지 않으며, 저장해도 올리지 않고, 다시 열면 이유가 없다',
    async ({ file, reason }) => {
      const { user, saveButton } = await openEditor();

      await selectPhoto(user, file);

      expect(screen.getByRole('button', { name: '사진 바꾸기' })).toHaveAccessibleDescription(reason);
      expect(getShownPhotoUrl()).toBeNull();

      await user.click(saveButton);

      await waitForEditorToClose();
      expect(issueUploadUrl).not.toHaveBeenCalled();
      expect(saveMe).not.toHaveBeenCalled();

      await user.click(screen.getByRole('button', { name: '프로필 편집' }));

      await findNameInput();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    },
  );

  it('올릴 수 없는 파일을 고른 뒤 올릴 수 있는 사진을 고르면 이유가 사라진다', async () => {
    const { user } = await openEditor();
    await selectPhoto(user, createLargePng());
    expect(screen.getByRole('alert')).toBeInTheDocument();

    await selectPhoto(user, PNG);

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(getShownPhotoUrl()).toBe(PREVIEW_URL);
  });

  it('사진을 올리지 못하면 토스트로 알리고, 이름과 소개도 보내지 않으며, 창과 고른 사진을 남긴다', async () => {
    uploadPhoto.mockResolvedValue(createResponse(500));
    const { user, nameInput, saveButton } = await openEditor();
    await selectPhoto(user, PNG);
    await replaceText(user, nameInput, '로키');

    await user.click(saveButton);

    expect(await screen.findByText(SAVE_FAILED_MESSAGE)).toBeInTheDocument();
    // 알림이 보인 뒤에 창이 닫히는 구현도 잡도록, 남은 처리가 끝날 때까지 기다린다.
    await act(async () => new Promise<void>((resolve) => setTimeout(resolve)));
    expect(saveMe).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: '프로필 편집' })).toBeInTheDocument();
    expect(nameInput).toHaveValue('로키');
    expect(getShownPhotoUrl()).toBe(PREVIEW_URL);
  });

  it('서버가 사진을 거절하면 서버의 문구를 토스트로 보이고, 고른 사진과 쓴 이름이 남아 다시 저장하면 사진도 다시 올린다', async () => {
    saveMe.mockResolvedValue(createResponse(403, null, 3005, '이 사진은 쓸 수 없습니다'));
    const { user, nameInput, saveButton } = await openEditor();
    await selectPhoto(user, PNG);
    await replaceText(user, nameInput, '로키');

    await user.click(saveButton);

    expect(await screen.findByText('이 사진은 쓸 수 없습니다')).toBeInTheDocument();
    expect(screen.queryByText(SAVE_FAILED_MESSAGE)).not.toBeInTheDocument();
    expect(nameInput).toHaveValue('로키');
    expect(getShownPhotoUrl()).toBe(PREVIEW_URL);

    await user.click(saveButton);

    await waitFor(() => expect(saveMe).toHaveBeenCalledTimes(2));
    expect(uploadPhoto).toHaveBeenCalledTimes(2);
    expect(saveMe).toHaveBeenLastCalledWith({ name: '로키', serviceProfileImageAttachmentId: 'photo-id' });
  });

  it('사진이 없는 사람이 이름만 바꾸면, 저장 응답에 기본 그림의 주소가 와도 프로필은 사진이 없는 그대로다', async () => {
    const defaultPhotoUrl = 'https://api.test/static/images/user-thumbnail.png';
    saveMe.mockResolvedValue(createResponse(200, { ...me, name: '로키', profileImageUrl: defaultPhotoUrl }));
    const { user, queryClient, nameInput, saveButton } = await openEditor({ ...me, profileImageUrl: defaultPhotoUrl });
    queryClient.setQueryData(getUserProfileQueryKey(me.id), {
      data: createUserProfile({ id: me.id, name: me.name, profileImageUrl: null }),
    });
    await replaceText(user, nameInput, '로키');

    await user.click(saveButton);

    await waitForEditorToClose();
    expect(queryClient.getQueryData(getUserProfileQueryKey(me.id))).toHaveProperty('data.name', '로키');
    expect(queryClient.getQueryData(getUserProfileQueryKey(me.id))).toHaveProperty('data.profileImageUrl', null);
  });

  it('아이디에 대문자를 치면 소문자로 바뀌고, 저장하면 아이디만 보낸다', async () => {
    const { user, saveButton } = await openEditor();
    expect(getHandleInput()).toHaveValue(me.handle);

    await replaceText(user, getHandleInput(), 'Hana_Kim');

    expect(getHandleInput()).toHaveValue('hana_kim');
    expect(getHandleInput()).toHaveAccessibleDescription('영문 소문자, 숫자, 점, 밑줄, 붙임표로 3~30자');

    await user.click(saveButton);

    await waitForEditorToClose();
    expect(saveMe.mock.calls).toEqual([[{ handle: 'hana_kim' }]]);
  });

  it('붙여 넣은 아이디에서 앞의 골뱅이표와 앞뒤 공백을 빼고 30자까지만 받는다', async () => {
    const { user } = await openEditor();
    await user.clear(getHandleInput());

    await user.paste(` @${'A'.repeat(31)} `);

    expect(getHandleInput()).toHaveValue('a'.repeat(30));
  });

  it('아이디 중간에 대문자를 치면 소문자로 그 자리에 들어가고, 이어 친 글자도 그 뒤에 온다', async () => {
    const { user } = await openEditor({ ...me, handle: 'hana' });
    await placeHandleCursor(user, 2);

    await user.keyboard('Xy');

    expect(getHandleInput()).toHaveValue('haxyna');
  });

  it('30자가 찬 아이디의 중간에 치면 값이 그대로이고, 이어서 지우면 커서가 있던 자리에서 지워진다', async () => {
    const { user } = await openEditor({ ...me, handle: `${'a'.repeat(15)}${'b'.repeat(15)}` });
    await placeHandleCursor(user, 15);

    await user.keyboard('x');

    expect(getHandleInput()).toHaveValue(`${'a'.repeat(15)}${'b'.repeat(15)}`);

    await user.keyboard('{Backspace}');

    expect(getHandleInput()).toHaveValue(`${'a'.repeat(14)}${'b'.repeat(15)}`);
  });

  it('아이디 중간에 남은 자리보다 긴 글을 붙여 넣으면 남은 만큼만 들어가고, 뒤의 글자는 남으며 커서는 넣은 글 뒤에 있다', async () => {
    const { user } = await openEditor({ ...me, handle: `${'a'.repeat(14)}${'b'.repeat(14)}` });
    await placeHandleCursor(user, 14);

    await user.paste('cdefg');

    expect(getHandleInput()).toHaveValue(`${'a'.repeat(14)}cd${'b'.repeat(14)}`);
    expect(getHandleInput()).toHaveProperty('selectionStart', 16);
  });

  it('아이디 맨 앞에서 골뱅이표를 치면 값이 그대로이고, 이어 친 글자는 맨 앞에 들어간다', async () => {
    const { user } = await openEditor({ ...me, handle: 'hana' });
    await placeHandleCursor(user, 0);

    await user.keyboard('@');

    expect(getHandleInput()).toHaveValue('hana');

    await user.keyboard('x');

    expect(getHandleInput()).toHaveValue('xhana');
  });

  it.each([
    { handle: 'ab', reason: '아이디는 3자부터 쓸 수 있어요.' },
    { handle: '하나둘', reason: '영문 소문자, 숫자, 점, 밑줄, 붙임표만 쓸 수 있어요.' },
    { handle: '_hana', reason: '영문이나 숫자로 시작하고, 점으로 끝나지 않아야 해요.' },
    { handle: 'hana.', reason: '영문이나 숫자로 시작하고, 점으로 끝나지 않아야 해요.' },
  ])('아이디가 "$handle"이면 칸 아래에 이유가 보이고 저장할 수 없다', async ({ handle, reason }) => {
    const { user, saveButton } = await openEditor();

    await replaceText(user, getHandleInput(), handle);

    expect(screen.getByRole('alert')).toHaveTextContent(reason);
    expect(getHandleInput()).toHaveAccessibleDescription(expect.stringContaining(reason));
    expect(saveButton).toBeDisabled();
  });

  it.each([
    {
      situation: '다른 사람이 쓰는',
      handle: 'loki',
      response: createResponse(409, null, 1011),
      reason: HANDLE_TAKEN_MESSAGE,
    },
    {
      situation: '서버가 받지 않는',
      handle: 'admin',
      response: createResponse(400),
      reason: HANDLE_NOT_ALLOWED_MESSAGE,
    },
  ])(
    '$situation 아이디면 칸 아래에 알리고 쓴 값을 남기며, 이름이 아니라 아이디를 고쳐야 사라진다',
    async ({ handle, response, reason }) => {
      saveMe.mockResolvedValue(response);
      const { user, nameInput, saveButton } = await openEditor();
      await replaceText(user, getHandleInput(), handle);

      await user.click(saveButton);

      await waitFor(() => expect(getHandleInput()).toHaveAccessibleDescription(expect.stringContaining(reason)));
      expect(getHandleInput()).toHaveValue(handle);
      expect(nameInput).toBeValid();
      expect(screen.queryByText(SAVE_FAILED_MESSAGE)).not.toBeInTheDocument();

      await user.type(nameInput, '2');
      expect(screen.getByText(reason)).toBeInTheDocument();

      await user.type(getHandleInput(), '2');
      expect(screen.queryByText(reason)).not.toBeInTheDocument();
    },
  );

  it('사진 올리기가 400으로 거절되면 아이디 탓으로 보이지 않고 토스트로 알린다', async () => {
    issueUploadUrl.mockResolvedValue(createResponse(400, null, 400, '올릴 수 없는 파일입니다'));
    const { user, saveButton } = await openEditor();
    await selectPhoto(user, PNG);
    await replaceText(user, getHandleInput(), 'loki');

    await user.click(saveButton);

    expect(await screen.findByText('올릴 수 없는 파일입니다')).toBeInTheDocument();
    expect(screen.queryByText(HANDLE_NOT_ALLOWED_MESSAGE)).not.toBeInTheDocument();
    expect(getHandleInput()).toHaveValue('loki');
  });

  it('아이디를 저장하면 내 정보와 프로필의 아이디를 바로 바꾸고, 둘 다 다시 읽게 한다', async () => {
    const { user, queryClient, saveButton } = await openEditor();
    saveMe.mockResolvedValue(createResponse(200, { ...me, handle: 'loki' }));
    readMe.mockResolvedValue(createResponse(500));
    queryClient.setQueryData(getUserProfileQueryKey(me.id), {
      data: createUserProfile({ id: me.id, handle: me.handle }),
    });
    await replaceText(user, getHandleInput(), 'loki');

    await user.click(saveButton);

    await waitForEditorToClose();
    expect(queryClient.getQueryData(getMeQueryKey())).toHaveProperty('data.handle', 'loki');
    expect(queryClient.getQueryData(getUserProfileQueryKey(me.id))).toHaveProperty('data.handle', 'loki');
    expect(readMe).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryState(getUserProfileQueryKey(me.id))?.isInvalidated).toBe(true);
  });

  it('아이디를 저장하면 내 줄이 보일 수 있는 다른 사람의 팔로워와 팔로잉 목록을 다시 읽게 한다', async () => {
    const { user, queryClient, saveButton } = await openEditor();
    const followListQueryKeys = [getUserFollowersQueryKey('other-id'), getUserFollowingsQueryKey('other-id')];
    followListQueryKeys.forEach((queryKey) => queryClient.setQueryData(queryKey, { data: [] }));
    await replaceText(user, getHandleInput(), 'loki');

    await user.click(saveButton);

    await waitForEditorToClose();
    const invalidatedStates = followListQueryKeys.map((queryKey) => queryClient.getQueryState(queryKey)?.isInvalidated);
    expect(invalidatedStates).toEqual([true, true]);
  });
});
