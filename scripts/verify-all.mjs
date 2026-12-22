// chạy mọi scripts/verify-*.ts song song (4 bộ một lúc), in gọn; bộ nào hỏng thì in đủ
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
const list = readdirSync('scripts').filter(f => /^verify-.*\.ts$/.test(f));
let bad = 0;
const run = f => new Promise(ok => {
  const t = Date.now(); let out = '';
  const p = spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', `scripts/${f}`]);
  p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
  p.on('close', c => { if (c) { bad++; console.log(out); } console.log(`${c ? '✘ HỎNG' : '✔'} ${f} ${((Date.now() - t) / 1000).toFixed(1)}s`); ok(); });
});
const q = [...list];
await Promise.all(Array.from({ length: 4 }, async () => { while (q.length) await run(q.shift()); }));
console.log(bad ? `${bad} bộ kiểm hỏng` : 'Tất cả bộ kiểm đều đạt');
process.exit(bad ? 1 : 0);
