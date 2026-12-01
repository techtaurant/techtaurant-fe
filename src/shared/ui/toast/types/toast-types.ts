export type ToastVariant = 'success' | 'error' | 'blocked';

type ToastAction = {
  label: string;
  onClick: () => void;
};

export type ToastCreateOptions = {
  duration?: number;
  action?: ToastAction;
};

export type Toast = {
  message: string;
  options: {
    duration: number;
    variant: ToastVariant;
    action?: ToastAction;
  };
};

export type ToastObserver = (toast: Toast) => void;
