import { useSearchParams } from 'next/navigation';
import { type RefObject, useEffect, useRef } from 'react';

import type { PostLineResponse } from '@/shared/api/generated';

const LINE_SEARCH_PARAM = 'line';
const READER_MOVE_EVENTS = ['wheel', 'touchmove', 'pointerdown', 'keydown'];

type Params = {
  bodyRef: RefObject<HTMLElement | null>;
  content: string;
  lines: PostLineResponse[] | undefined;
};

/** 주소의 `?line=`이 가리키는 줄을 고른 것으로 표시하고, 처음 한 번만 화면 가운데로 옮깁니다. */
export const usePostLineSelection = ({ bodyRef, content, lines }: Params) => {
  const lineId = useSearchParams().get(LINE_SEARCH_PARAM);
  const shouldMoveToLineRef = useRef(false);

  // 줄 목록이 늦거나 글이 옛것이면 줄이 나중에 나타난다. 그 전에 독자가 움직였으면 읽던 자리를 지킨다.
  useEffect(() => {
    shouldMoveToLineRef.current = true;
    return listenToReaderMove(() => {
      shouldMoveToLineRef.current = false;
    });
  }, [lineId]);

  useEffect(() => {
    const body = bodyRef.current;
    if (!body || !lines) return;

    // 주소의 값은 믿을 수 없으므로 선택자에 넣지 않고 견준다.
    const postLines = Array.from(body.querySelectorAll<HTMLElement>('[data-line]'));
    const selectedLine = postLines.find((line) => line.dataset.line === lineId);
    if (!selectedLine) return;

    selectedLine.dataset.selected = '';
    if (shouldMoveToLineRef.current) openFoldsAround(selectedLine);
    const stopCentering = shouldMoveToLineRef.current ? centerUntilReaderMoves(selectedLine, body) : undefined;
    shouldMoveToLineRef.current = false;

    return () => {
      delete selectedLine.dataset.selected;
      stopCentering?.();
    };
  }, [bodyRef, content, lineId, lines]);
};

const listenToReaderMove = (onReaderMove: () => void) => {
  READER_MOVE_EVENTS.forEach((event) => window.addEventListener(event, onReaderMove, { passive: true }));

  return () => READER_MOVE_EVENTS.forEach((event) => window.removeEventListener(event, onReaderMove));
};

// 닫힌 접기 안의 줄은 자리가 없어 옮길 수 없으므로, 겹친 접기까지 펼친다.
const openFoldsAround = (line: HTMLElement) => {
  let fold = line.closest('details');

  while (fold) {
    fold.open = true;
    fold = fold.parentElement?.closest('details') ?? null;
  }
};

// 줄 위의 이미지나 다이어그램이 늦게 그려지면 줄이 밀려나므로 본문의 높이가 바뀔 때 다시 맞춘다.
// 스크롤 위치가 달라졌다면 독자가 움직였거나 브라우저가 이미 맞춘 것이라 그만둔다.
const centerUntilReaderMoves = (line: HTMLElement, body: HTMLElement) => {
  const center = () => {
    line.scrollIntoView({ block: 'center' });
    return window.scrollY;
  };
  let centeredScrollY = center();

  const observer = new ResizeObserver(() => {
    // Firefox는 옮긴 직후에 알려 준 위치를 곧 1px까지 다듬는다.
    const hasMoved = Math.abs(window.scrollY - centeredScrollY) > 1;
    if (hasMoved) stop();
    else centeredScrollY = center();
  });
  const stopListening = listenToReaderMove(() => stop());
  const stop = () => {
    observer.disconnect();
    stopListening();
  };

  observer.observe(body);

  return stop;
};
