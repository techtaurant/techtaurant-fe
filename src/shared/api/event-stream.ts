import { API_BASE_URL } from '@/shared/config';

const SILENCE_TIME_LIMIT = 60 * 1000;

type EventStreamOptions = {
  connectionId: string;
  eventNames: readonly string[];
  onEvent: (eventName: string, data: unknown) => void;
  onReject: () => void;
  onSilence: () => void;
};

export const openEventStream = ({ connectionId, eventNames, onEvent, onReject, onSilence }: EventStreamOptions) => {
  const searchParams = new URLSearchParams({ connectionId });
  const eventSource = new EventSource(`${API_BASE_URL}/api/events/stream?${searchParams}`, { withCredentials: true });
  let silenceTimer: ReturnType<typeof setTimeout>;

  const close = () => {
    clearTimeout(silenceTimer);
    eventNames.forEach((eventName) => eventSource.removeEventListener(eventName, handleEvent));
    eventSource.removeEventListener('error', handleError);
    eventSource.close();
  };

  const restartSilenceTimer = () => {
    clearTimeout(silenceTimer);
    silenceTimer = setTimeout(() => {
      close();
      onSilence();
    }, SILENCE_TIME_LIMIT);
  };

  const handleEvent = (event: MessageEvent<string>) => {
    restartSilenceTimer();
    onEvent(event.type, JSON.parse(event.data));
  };

  const handleError = () => {
    // CONNECTING이면 브라우저가 스스로 다시 연결하는 중이다.
    if (eventSource.readyState !== EventSource.CLOSED) return;

    close();
    onReject();
  };

  eventNames.forEach((eventName) => eventSource.addEventListener(eventName, handleEvent));
  eventSource.addEventListener('error', handleError);
  restartSilenceTimer();

  return close;
};
