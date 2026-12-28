import { ApiError } from '@/shared/api/api-error';
import { API_BASE_URL, IS_SERVER } from '@/shared/config';
import { DEFAULT_LOCALE, isValidLocale, LOCALE_COOKIE_KEY } from '@/shared/config/locale';
import { getCookie } from '@/shared/lib/cookie';

export type CustomFetchInit = RequestInit & {
  cookieHeader?: string;
};

type ApiErrorBody = { status?: number; message?: string };

let isRefreshing: Promise<boolean> | null = null;

const getSelectedLocale = () => {
  const localeCookieValue = getCookie(LOCALE_COOKIE_KEY);
  return isValidLocale(localeCookieValue) ? localeCookieValue : DEFAULT_LOCALE;
};

const createHeaders = (headers?: HeadersInit, cookieHeader?: string) => {
  const requestHeaders = new Headers(headers);

  if (!IS_SERVER) {
    requestHeaders.set('Accept-Language', getSelectedLocale());
  } else if (cookieHeader) {
    requestHeaders.set('Cookie', cookieHeader);
  }

  return requestHeaders;
};

const parseBody = async (response: Response): Promise<unknown> => {
  if (response.status === 204) {
    return undefined;
  }

  if (response.headers.get('content-type')?.includes('application/json')) {
    return response.json();
  }

  return response.text();
};

const createApiError = async (response: Response) => {
  // 게이트웨이의 HTML이나 빈 본문처럼 JSON이 아니면 HTTP 상태만 전한다.
  const errorBody: ApiErrorBody | undefined = await response.json().catch(() => undefined);

  return new ApiError({
    httpStatus: response.status,
    customStatusCode: errorBody?.status,
    message: errorBody?.message,
  });
};

export const customFetch = async <T>(url: string, init: CustomFetchInit = {}): Promise<T> => {
  const { cookieHeader, ...fetchInit } = init;
  const requestInit: RequestInit = {
    ...fetchInit,
    credentials: IS_SERVER ? 'omit' : (fetchInit.credentials ?? 'include'),
    headers: createHeaders(fetchInit.headers, cookieHeader),
  };

  let response = await fetch(url, requestInit);

  if (!IS_SERVER && response.status === 401) {
    const bodyStatusCode = await response
      .clone()
      .json()
      .then((body) => body?.status)
      .catch(() => undefined);

    if ([3003, 3008].includes(bodyStatusCode)) {
      if (!isRefreshing) {
        isRefreshing = fetch(`${API_BASE_URL}/open-api/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: createHeaders(),
        })
          .then((refreshResponse) => refreshResponse.ok)
          .finally(() => {
            isRefreshing = null;
          });
      }

      if (await isRefreshing) {
        response = await fetch(url, requestInit);
      }
    }
  }

  if (!response.ok) {
    throw await createApiError(response);
  }

  return parseBody(response) as Promise<T>;
};
