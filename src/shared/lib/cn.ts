import { createCn } from 'cn/config';

// 토큰 이름을 알려 주지 않으면 text-meta 같은 글자 크기를 글자색으로 보고 지운다.
export const cn = createCn({
  extend: {
    theme: {
      text: [
        'control-sm',
        'tab-label',
        'message',
        'meta',
        'feed-post-title',
        'write-title',
        'post-title',
        'post-title-mobile',
      ],
      radius: ['card', 'dialog', 'composer', 'input-addon-key', 'input-addon-button'],
      spacing: [
        'page-gutter',
        'page-top',
        'page-aside',
        'tab-bar',
        'paragraph',
        'app-header',
        'below-app-header',
        'input-addon-key-offset',
        'input-addon-button-offset',
      ],
      container: ['page-column', 'post-toc-minimap', 'category-rail'],
      breakpoint: ['conversation-panel'],
      leading: ['reading'],
      shadow: ['sidebar-outline', 'sidebar-outline-hover', 'floating-sm', 'floating-lg', 'floating-top'],
      ease: ['message-scroll-enter', 'message-scroll-exit', 'sidebar'],
      animate: ['action-pop'],
    },
  },
});
