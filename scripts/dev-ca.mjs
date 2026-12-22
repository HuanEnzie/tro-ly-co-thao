// chạy vite dev bằng node --use-system-ca (máy có phần mềm chặn HTTPS cần chứng chỉ hệ thống). Chỉ dùng khi thử trên máy.
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const { createServer } = await import('vite');
const s = await createServer({ root, server: { port: +(process.argv[2] ?? 3011), strictPort: true } });
await s.listen();
s.printUrls();
