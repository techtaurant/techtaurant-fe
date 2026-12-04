import { DEFAULT_TOAST_DURATION } from '@/shared/ui/toast/constants/toast-constants';
import type { ToastCreateOptions, ToastVariant } from '@/shared/ui/toast/types/toast-types';
import { toastManager } from '@/shared/ui/toast/utils/toast-manager';

const publishToast = (message: string, variant: ToastVariant, options?: ToastCreateOptions) => {
  const action = options?.action;

  const toastId = toastManager.add({
    title: message,
    timeout: options?.duration ?? DEFAULT_TOAST_DURATION,
    data: { variant },
    actionProps: action && {
      children: action.label,
      onClick: () => {
        toastManager.close(toastId);
        action.onClick();
      },
    },
  });
};

export const toast = {
  success: (message: string, options?: ToastCreateOptions) => {
    publishToast(message, 'success', options);
  },
  error: (message: string, options?: ToastCreateOptions) => {
    publishToast(message, 'error', options);
  },
  blocked: (message: string, options?: ToastCreateOptions) => {
    publishToast(message, 'blocked', options);
  },
};
