import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ProfileEditModal } from '@/features/setting/ui/profile-edit-modal';
import { ModalProvider } from '@/shared/ui/modal';

const PHOTO_REQUESTS = ['POST /api/attachments/presigned-url', 'PUT /photo', 'PATCH /api/users/me'];

const createResponse = (httpStatus: number, data: unknown, message = '') =>
  ({
    ok: httpStatus < 400,
    status: httpStatus,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ status: httpStatus, data, message }),
  }) as unknown as Response;

describe('프로필 변경 창의 사진', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    Object.assign(URL, { createObjectURL: () => 'blob:preview', revokeObjectURL: () => {} });
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('서버가 사진을 거절하면 서버가 준 문구를 보이고, 고른 사진과 쓴 이름을 남긴다', async () => {
    const requests: string[] = [];
    global.fetch = async (input, init) => {
      const { pathname } = new URL(String(input));
      requests.push(`${init?.method} ${pathname}`);

      if (init?.method === 'PATCH') return createResponse(403, null, '이 사진은 쓸 수 없습니다');
      if (init?.method === 'PUT') return createResponse(200, null);
      return createResponse(200, { attachmentId: 'photo-id', presignedUrl: 'http://storage.test/photo' });
    };
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ModalProvider>
          <ProfileEditModal overlayId="profile-edit" isOpen name="김하나" profileImageUrl="" onClose={() => {}} />
        </ModalProvider>
      </QueryClientProvider>,
    );
    const photo = new File(['사진'], 'me.png', { type: 'image/png' });
    await user.upload(document.querySelector<HTMLInputElement>('input[type=file]')!, photo);
    await user.type(screen.getByRole('textbox', { name: '닉네임' }), '2');

    await user.click(screen.getByRole('button', { name: '저장' }));

    expect(await screen.findByText('이 사진은 쓸 수 없습니다')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: '닉네임' })).toHaveValue('김하나2');
    expect(requests).toEqual(PHOTO_REQUESTS);

    // 고른 사진이 남아 있으면 다시 저장할 때도 사진을 올린다.
    await user.click(screen.getByRole('button', { name: '저장' }));

    await waitFor(() => expect(requests).toEqual([...PHOTO_REQUESTS, ...PHOTO_REQUESTS]));
  });
});
