'use client';

import { Check } from 'lucide-react';

import { LOCALE_OPTIONS } from '@/features/setting/config/locale-options';
import { useLocalePreference } from '@/features/setting/model/use-locale-preference';
import { DEFAULT_LOCALE } from '@/shared/config/locale';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function LanguageDialog({ open, onOpenChange }: Props) {
  const { locale, setLocale } = useLocalePreference();
  const selectedLocale = locale ?? DEFAULT_LOCALE;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>언어</DialogTitle>
          <DialogDescription>알림 문구에 쓸 언어예요. 화면의 글자는 한국어로 보여요.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1">
          {LOCALE_OPTIONS.map((option) => {
            const isSelected = option.value === selectedLocale;

            return (
              <Button
                key={option.value}
                variant={isSelected ? 'outline' : 'ghost'}
                className="min-h-11 justify-between"
                aria-pressed={isSelected}
                onClick={() => setLocale(option.value)}
              >
                {option.label}
                {isSelected && <Check aria-hidden />}
              </Button>
            );
          })}
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" className="min-h-11" />}>닫기</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
