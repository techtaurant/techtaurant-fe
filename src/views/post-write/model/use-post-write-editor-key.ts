'use client';

import { useCallback, useState } from 'react';

type OwnAddressChange = { nextPostId?: string };

// 주소의 글이 바뀌면 key를 바꿔 편집기를 새로 연다. 편집기가 스스로 주소를 바꿀 때는 같은 글을 이어 쓰는 것이므로 그대로 둔다.
export const usePostWriteEditorKey = (postId?: string) => {
  const [editorKey, setEditorKey] = useState(0);
  const [openedPostId, setOpenedPostId] = useState(postId);
  const [ownAddressChange, setOwnAddressChange] = useState<OwnAddressChange | null>(null);

  if (openedPostId !== postId) {
    const isSamePost = !!ownAddressChange && ownAddressChange.nextPostId === postId;

    setOpenedPostId(postId);
    // 계속 기억하면 뒤로 가기로 그 글에 돌아왔을 때 새로 쓰던 내용이 그 글에 저장된다.
    setOwnAddressChange(null);
    if (!isSamePost) setEditorKey(editorKey + 1);
  }

  const keepEditorOnAddressChange = useCallback((nextPostId?: string) => setOwnAddressChange({ nextPostId }), []);

  return { editorKey, keepEditorOnAddressChange };
};
