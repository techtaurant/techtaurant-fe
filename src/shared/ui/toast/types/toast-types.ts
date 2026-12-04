export type ToastVariant = 'success' | 'error' | 'blocked';

type ToastAction = {
  label: string;
  onClick: () => void;
};

export type ToastCreateOptions = {
  duration?: number;
  action?: ToastAction;
};

export type ToastData = {
  variant: ToastVariant;
};
