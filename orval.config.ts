import { loadEnvConfig } from '@next/env';
import { defineConfig } from 'orval';

loadEnvConfig(process.cwd());

if (!process.env.ORVAL_OPENAPI_URL) {
  throw new Error('ORVAL_OPENAPI_URL 환경 변수를 확인해주세요.');
}

if (!process.env.NEXT_PUBLIC_API_BASE_URL) {
  throw new Error('NEXT_PUBLIC_API_BASE_URL 환경 변수를 확인해주세요.');
}

export default defineConfig({
  techtaurant: {
    input: {
      target: process.env.ORVAL_OPENAPI_URL,
    },
    output: {
      mode: 'single',
      target: './src/shared/api/generated/index.ts',
      httpClient: 'fetch',
      client: 'react-query',
      clean: true,
      baseUrl: {
        runtime: 'process.env.NEXT_PUBLIC_API_BASE_URL',
      },
      override: {
        useTypeOverInterfaces: true,
        operationName: (operation) => `${operation.operationId}Api`,
        fetch: {
          includeHttpResponseReturnType: false,
        },
        mutator: {
          path: './src/shared/api/custom-fetch.ts',
          name: 'customFetch',
        },
        query: {
          useQuery: true,
          usePrefetch: true,
        },
        operations: {
          // POST지만 서버 상태를 바꾸지 않는 조회성 API라 멱등함. 폴링(refetchInterval)으로 재요청해야 해서 useQuery로 override.
          issueTmpPreviewUrls: {
            query: {
              useQuery: true,
            },
          },
          // infiniteQuery가 필요한 API에 한해서 추가
          getPosts: {
            query: {
              useInfinite: true,
              useInfiniteQueryParam: 'cursor',
            },
          },
          getRoomMessages: { query: { useInfinite: true, useInfiniteQueryParam: 'cursor' } },
          getRooms: {
            query: {
              useInfinite: true,
              useInfiniteQueryParam: 'cursor',
            },
          },
          getSearchPosts: {
            query: {
              useInfinite: true,
              useInfiniteQueryParam: 'cursor',
            },
          },
          getSearchLinks: {
            query: {
              useInfinite: true,
              useInfiniteQueryParam: 'cursor',
            },
          },
          getSearchRooms: { query: { useInfinite: true, useInfiniteQueryParam: 'cursor' } },
          getSearchOrganizations: {
            query: {
              useInfinite: true,
              useInfiniteQueryParam: 'cursor',
            },
          },
          getSearchUsers: {
            query: {
              useInfinite: true,
              useInfiniteQueryParam: 'cursor',
            },
          },
          getPostsByUserId: {
            query: {
              useInfinite: true,
              useInfiniteQueryParam: 'cursor',
            },
          },
          getOrganizationPosts: {
            query: {
              useInfinite: true,
              useInfiniteQueryParam: 'cursor',
            },
          },
          getTags: {
            query: {
              useInfinite: true,
              useInfiniteQueryParam: 'cursor',
            },
          },
          getParentComments: {
            query: {
              useInfinite: true,
              useInfiniteQueryParam: 'cursor',
            },
          },
          getReplies: {
            query: {
              useInfinite: true,
              useInfiniteQueryParam: 'cursor',
            },
          },
          getMessageReplies: {
            query: {
              useInfinite: true,
              useInfiniteQueryParam: 'cursor',
            },
          },
          getMyNotifications: { query: { useInfinite: true, useInfiniteQueryParam: 'cursor' } },
          getMyDrafts: {
            query: {
              useInfinite: true,
              useInfiniteQueryParam: 'cursor',
            },
          },
        },
      },
    },
    hooks: {
      afterAllFilesWrite: ['eslint --fix --no-warn-ignored', 'prettier --write --ignore-path .prettierignore'],
    },
  },
});
