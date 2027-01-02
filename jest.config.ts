import type { Config } from 'jest';
import nextJest from 'next/jest.js';

// 개발자 컴퓨터의 시간대와 상관없이 배포 서버와 같은 UTC에서 테스트한다.
process.env.TZ = 'UTC';

const createJestConfig = nextJest({
  dir: './',
});

const config: Config = {
  coverageProvider: 'v8',
  roots: ['<rootDir>/src'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  testEnvironment: 'jsdom',
};

export default createJestConfig(config);
