import { toast } from '@/shared/ui/toast';

const LINK_COPIED_MESSAGE = '메시지 링크를 복사했어요';
const LINK_COPY_FAILED_MESSAGE = '링크를 복사하지 못했어요. 주소창에서 직접 복사해 주세요';

export const copyMessageLink = async (messagePath: string) => {
  const messageUrl = new URL(messagePath, window.location.origin).href;

  try {
    await navigator.clipboard.writeText(messageUrl);
    toast.success(LINK_COPIED_MESSAGE);
  } catch {
    toast.error(LINK_COPY_FAILED_MESSAGE);
  }
};
