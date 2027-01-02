import { createLinkDetail } from '@/entities/link/testing/create-link-detail';

it('대화 수를 지정하지 않은 링크의 대화 수는 0이다', () => {
  expect(createLinkDetail()).toHaveProperty('conversationCount', 0);
});

it('대화 수를 3으로 지정하면 링크에 그대로 반영된다', () => {
  expect(createLinkDetail({ conversationCount: 3 })).toHaveProperty('conversationCount', 3);
});
