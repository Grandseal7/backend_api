// vitest.config.js
import { defineConfig } from 'vitest/config';
import dotenv from 'dotenv';

// Читаем .env.test и ПЕРЕКРЫВАЕМ им то, что могло быть загружено раньше.
// В CI файла нет — там переменные задаёт сам workflow.
const { parsed } = dotenv.config({ path: '.env.test', override: true, quiet: true });

export default defineConfig({
  test: {
    globals: true,                          // describe/test/expect без импорта (как в ЛР13)
    env: { NODE_ENV: 'test', ...parsed },   // переменные для файлов с тестами
    globalSetup: './tests/globalSetup.js',  // один раз перед всеми тестами
    setupFiles: ['./tests/setup.js'],       // перед каждым файлом тестов
    fileParallelism: false,                 // файлы по очереди: база одна на всех
    testTimeout: 20_000,
    hookTimeout: 30_000,
    coverage: {
      include: ['app.js', 'routes/**', 'middleware/**', 'validation/**'],
    },
  },
});
