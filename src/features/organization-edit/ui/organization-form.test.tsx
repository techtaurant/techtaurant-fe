import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';

import { OrganizationForm } from '@/features/organization-edit/ui/organization-form';
import { ApiError } from '@/shared/api/api-error';
import { customFetch } from '@/shared/api/custom-fetch';

jest.mock('@/shared/api/custom-fetch', () => ({ customFetch: jest.fn() }));

const request = jest.mocked(customFetch);
const taken = '이미 사용 중인 이름이에요';
const lengthError = '이름은 2~30자로 써 주세요';

const openForm = () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <OrganizationForm title="조직 만들기" cancelHref="/" isSaving={false} isNameTaken={false} onSubmit={jest.fn()} />
    </QueryClientProvider>,
  );
  const input = screen.getByRole('textbox', { name: '이름' });
  const change = (value: string) => fireEvent.change(input, { target: { value } });
  return { input, change, save: screen.getByRole('button', { name: '저장' }) };
};

const advance = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

describe('조직 입력 폼', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    request.mockReset();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('처음에는 안내가 없고 한 글자는 즉시 저장을 막고 300ms 뒤 이름 칸에서 이유를 읽는다', async () => {
    const { input, change, save } = openForm();
    expect(input).not.toHaveAttribute('maxlength');
    expect(screen.queryByText(lengthError)).toBeNull();
    change('가');
    expect(save).toBeDisabled();
    await advance(299);
    expect(screen.queryByText(lengthError)).toBeNull();
    await advance(1);
    expect(input).toHaveAccessibleDescription(lengthError);
    expect(input).toBeInvalid();
    expect(request).not.toHaveBeenCalled();
  });

  it('이미 쓰는 이름은 저장할 수 없고 고치면 안내가 즉시 사라진다', async () => {
    request.mockResolvedValue({ data: { isAvailable: false } });
    const { input, change, save } = openForm();
    change(' DB ');
    await advance(299);
    expect(request).not.toHaveBeenCalled();
    await advance(1);
    expect(request.mock.calls[0][0]).toMatch(/\/api\/organizations\/name-availability\?name=DB$/);
    await advance(10);
    expect(input).toHaveAccessibleDescription(taken);
    expect(save).toBeDisabled();
    change(' DB 길');
    expect(screen.queryByText(taken)).toBeNull();
    expect(save).toBeEnabled();
  });

  it('전에 쓴 이름의 중복 응답이 늦게 와도 새 이름을 저장할 수 있다', async () => {
    const first = Promise.withResolvers<unknown>();
    request.mockReturnValueOnce(first.promise).mockResolvedValue({ data: { isAvailable: true } });
    const { change, save } = openForm();
    change('이전');
    await advance(300);
    expect(save).toBeEnabled();
    change('현재');
    await advance(300);
    expect(request).toHaveBeenCalledTimes(2);
    first.resolve({ data: { isAvailable: false } });
    await advance(10);
    expect(screen.queryByText(taken)).toBeNull();
    expect(save).toBeEnabled();
  });

  it('같은 이름을 다시 확인하다 500으로 실패하면 예전 중복 안내 없이 저장할 수 있다', async () => {
    request
      .mockResolvedValueOnce({ data: { isAvailable: false } })
      .mockRejectedValue(new ApiError({ httpStatus: 500 }));
    const { change, save } = openForm();
    change('길드');
    await advance(300);
    await advance(10);
    expect(save).toBeDisabled();
    change('길드원');
    change('길드');
    expect(save).toBeEnabled();
    await advance(300);
    await advance(10);
    expect(request).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(save).toBeEnabled();
  });
});
