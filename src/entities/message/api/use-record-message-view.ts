import { useRecordMessageViewApi } from '@/shared/api/generated';

export const useRecordMessageView = () => {
  return useRecordMessageViewApi({ mutation: { networkMode: 'always' } });
};
