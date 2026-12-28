import { type LucideIcon, Monitor, Moon, Sun } from 'lucide-react';

type ThemeMode = 'light' | 'dark' | 'system';

export const THEME_OPTIONS = [
  { value: 'light', label: '라이트', icon: Sun },
  { value: 'dark', label: '다크', icon: Moon },
  { value: 'system', label: '시스템 설정 따르기', icon: Monitor },
] satisfies { value: ThemeMode; label: string; icon: LucideIcon }[];
