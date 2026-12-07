// tests/globalSetup.js — один раз перед всеми тестами
import { execSync } from 'node:child_process';

export default function setup() {
  // Защита от катастрофы: db:init удаляет все таблицы!
  // Работаем, только если в строке подключения есть слово test
  const target = process.env.DATABASE_URL || '';
  if (!target.includes('test')) {
    throw new Error('Тесты должны работать с тестовой базой! Проверьте .env.test (DATABASE_URL с "test")');
  }
  // Пересоздаём таблицы и заполняем тестовую базу, затем проверяем, что миграция повторяема
  execSync('npm run db:init', { stdio: 'inherit', env: process.env });
  execSync('npm run db:migrate', { stdio: 'inherit', env: process.env });
}
