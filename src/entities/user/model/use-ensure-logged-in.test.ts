import { renderHook } from '@testing-library/react';

import { startGoogleLogin, useEnsureLoggedIn, useGetMe } from '@/entities/user';

jest.mock('@/entities/user/api/use-get-me', () => ({ useGetMe: jest.fn() }));
jest.mock('@/entities/user/lib/start-google-login', () => ({ startGoogleLogin: jest.fn() }));

const setMe = (me: { data?: { id: string }; isPending: boolean }) => {
  jest.mocked(useGetMe).mockReturnValue(me as ReturnType<typeof useGetMe>);
};

describe('쓰기 행동 전의 로그인 확인', () => {
  it('확인 중에는 로그인으로 보내지 않고 행동만 막고, 로그인한 것이 확인되면 행동하게 한다', () => {
    setMe({ data: undefined, isPending: true });
    const { result, rerender } = renderHook(() => useEnsureLoggedIn());

    expect(result.current()).toBe(false);
    expect(startGoogleLogin).not.toHaveBeenCalled();

    setMe({ data: { id: 'my-id' }, isPending: false });
    rerender();

    expect(result.current()).toBe(true);
    expect(startGoogleLogin).not.toHaveBeenCalled();
  });
});
