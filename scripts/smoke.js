// scripts/smoke.js — запускается после деплоя против живого сервера (ЛР9)
const base = (process.env.PROD_API_URL || '').replace(/\/+$/, '').replace(/\/api$/, '');
if (!base) {
  console.error('Не задан PROD_API_URL');
  process.exit(1);
}

const expectedVersion = (process.env.EXPECTED_VERSION || '').slice(0, 7);

// На бесплатном Render сервер может просыпаться до ~60 с — ждём до 120 с
async function waitUntilHealthy(timeoutMs = 120_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${base}/api/health`);
      if (res.ok) {
        const body = await res.json();
        // Ждём, пока выкатится именно проверенный коммит, а не отвечает старая версия
        if (!expectedVersion || body.version === expectedVersion) {
          return body;
        }
      }
    } catch {
      // сервер ещё перезапускается — подождём
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error(`Сервер не ответил за ${timeoutMs / 1000} с`);
}

const health = await waitUntilHealthy();
console.log('1/2 health:', health);

const productsRes = await fetch(`${base}/api/products`);
if (!productsRes.ok) {
  throw new Error(`/api/products ответил ${productsRes.status}`);
}
const products = await productsRes.json();
if (!Array.isArray(products) || products.length === 0) {
  throw new Error('Каталог пуст');
}
console.log(`2/2 products: ${products.length} шт.`);
console.log('Smoke-тест пройден');
