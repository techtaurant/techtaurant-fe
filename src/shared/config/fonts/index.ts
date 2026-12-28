import { JetBrains_Mono, Montserrat, Noto_Serif_KR } from 'next/font/google';

export const montserrat = Montserrat({
  subsets: ['latin'],
  display: 'swap',
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-montserrat',
});

export const jetBrainsMono = JetBrains_Mono({
  variable: '--font-jetbrains-mono',
  subsets: ['latin'],
});

// 한글은 글자 묶음마다 파일이 나뉘어 화면에 쓰일 때만 내려받는다. 미리 받을 묶음이 없어 preload를 끈다.
export const notoSerifKr = Noto_Serif_KR({
  variable: '--font-noto-serif-kr',
  subsets: ['latin'],
  preload: false,
});
