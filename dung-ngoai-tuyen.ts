/**
 * Hai plugin chỉ phục vụ tốc độ và chạy khi mất mạng (dùng trong vite.config.ts).
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

/** gói trang tuần cần ngay sau khi app chạy (lịch năm học) */
const CAN_NGAY = /^(soan-chu-de|khgd-nam)$/;
const doc = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

/**
 * Khi build: viết sw.js từ src/sw.js với danh sách file của bản này; chèn src/khoi-dong.js vào hai trang;
 * báo trước cho trình duyệt các gói cần ngay để khỏi tải nối tiếp.
 */
export function ngoaiTuyen(): Plugin {
  let base = '/';
  return {
    name: 'ngoai-tuyen',
    apply: 'build',
    configResolved(c) { base = c.base; },
    transformIndexHtml: {
      order: 'post',
      handler: (_html, ctx) => {
        const can = ctx.path.startsWith('/app/') ? Object.values(ctx.bundle ?? {}).filter(c => c.type === 'chunk' && CAN_NGAY.test(c.name)) : [];
        return [
          { tag: 'script', injectTo: 'head-prepend', children: doc('src/khoi-dong.js').replace(/^\/\/.*\n/gm, '').replace('__SW__', JSON.stringify(`${base}sw.js`)) },
          ...can.map(c => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, fetchpriority: 'low', href: base + c.fileName }, injectTo: 'head' as const })),
        ];
      },
    },
    generateBundle: {
      order: 'post',
      handler(_o, bundle) {
        const assets = Object.keys(bundle).filter(f => f.startsWith('assets/'));
        const nen = new Set<string>(), vao: Record<string, string> = {};
        const gom = (f: string) => {
          const c = bundle[f];
          if (c?.type !== 'chunk' || nen.has(f)) return;
          nen.add(f);
          c.viteMetadata?.importedCss.forEach(x => nen.add(x));
          c.imports.forEach(gom);
        };
        for (const c of Object.values(bundle)) {
          if (c.type !== 'chunk') continue;
          if (c.isEntry && c.facadeModuleId?.endsWith('.html')) { gom(c.fileName); vao[c.name === 'app' ? 'app/' : ''] = c.fileName; }
          else if (CAN_NGAY.test(c.name)) gom(c.fileName);
        }
        assets.filter(f => /(andika|be-vietnam).*-(400|600|700)-.*\.woff2$/.test(f)).forEach(f => nen.add(f));
        const them = assets.filter(f => /\.(js|css|woff2)$/.test(f) && !nen.has(f));
        const rieng = assets.filter(f => !nen.has(f) && !them.includes(f));
        const cong = readdirSync('public', { recursive: true, withFileTypes: true }).filter(d => d.isFile())
          .map(d => `${d.parentPath}/${d.name}`.replace(/\\/g, '/').replace(/^public\//, '')).sort();
        const ds = { vao, trang: ['', 'app/', ...cong.filter(f => !/icon-/.test(f))], nen: [...nen], them, rieng };
        const ma = doc('src/sw.js');
        const h = createHash('sha256').update(JSON.stringify(ds)).update(ma);
        for (const f of cong) h.update(readFileSync(`public/${f}`));
        for (const a of Object.values(bundle)) if (a.type === 'asset' && a.fileName.endsWith('.html')) h.update(a.source);
        this.emitFile({
          type: 'asset', fileName: 'sw.js',
          source: ma.replace("'__BAN__'", `'${h.digest('hex').slice(0, 10)}'`).replace('__DS__;', () => `${JSON.stringify(ds)};`),
        });
      },
    },
  };
}

/** trang Slide chỉ dùng hình đã vẽ: bỏ lời tả hình (prompt) và hình chưa vẽ khỏi gói gửi cho trình duyệt */
export function gonManifest(): Plugin {
  return {
    name: 'gon-manifest',
    enforce: 'pre',
    transform(code, id) {
      if (!/assets-slide[\\/]manifest\.json$/.test(id)) return;
      const m = JSON.parse(code) as { chuDe: unknown; mucs: Record<string, unknown>[] };
      return JSON.stringify({ chuDe: m.chuDe, mucs: m.mucs.filter(x => x.tep).map(({ id, chuDe, tenVi, trangThai, tep }) => ({ id, chuDe, tenVi, trangThai, tep })) });
    },
  };
}
