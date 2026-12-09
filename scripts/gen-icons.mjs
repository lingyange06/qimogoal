// 把 public/favicon.svg 导出成 PWA 需要的 192 / 512 图标。
// 构建时自动跑（package.json 的 prebuild），不用把 PNG 二进制提交进仓库。
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(dir, '..', 'public', 'favicon.svg');
for (const size of [192, 512]) {
  await sharp(src, { density: 576 })
    .resize(size, size)
    .png()
    .toFile(path.join(dir, '..', 'public', `icon-${size}.png`));
  console.log(`icon-${size}.png done`);
}
