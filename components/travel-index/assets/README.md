# 首页山水背景

方案 A 于 2026-10-28 使用内置 imagegen 制作。素材是浙江山水城市意象，不代表任何单个景区的实拍照片，也不参与指数计算。网页光流由 `../hero.js` 的 Canvas 动画绘制；背景未包含数据标签或数字。

部署素材：

- `hero-lake-desktop-820fa4a0107b.webp`：2048×731，235,814 字节。
- `hero-lake-mobile-6fa08c3a9f24.webp`：1000×357，83,198 字节。

生成的原始 PNG 保存在项目分析目录 `travel_index/analysis/2026-10-28/homepage-a/hero-source.png`。WebP 仅进行了尺寸及编码优化。

生成提示词：

```
Use case: precise-object-edit / background extraction for website implementation.
Input image role: selected homepage visual reference, not a finished UI to retain.
Create ONLY the panoramic scenic background artwork of this selected design, rebuilt as a continuous full-bleed cinematic landscape. Remove EVERY interface element: white header, logo, all typography, giant title, subtitle, search bar, buttons, rankings, tables, all numbers and labels. Expand the underlying mountain/lake view to cover the entire frame. No text or branding anywhere.

Keep the selected reference's visual identity: beautiful expansive Zhejiang-inspired lake at blue hour, layered forested hills under deep teal dusk, shoreline gardens and island trees, elegant traditional Chinese pavilions, a warmly lit golden pagoda on the right, distant city lights on the far right, serene reflections on the lake. Large horizontal panorama, 2.8:1 composition suitable for an immersive homepage hero. Strong photographic realism, rich emerald foliage, deep turquoise water, teal mountains and a subtle warm gold architectural glow. Similar bird's-eye camera, no foreground people. Center and upper middle mostly open lake and misty distant hills for readable HTML heading and search; interesting illuminated shores in lower and outer edges. Exquisite premium editorial travel imagery.
IMPORTANT: Remove the reference's luminous data lines, floating dots, all vertical data pins and numerical annotations too: those will be animated by actual code, not burned into this background. Deliver a CLEAN SCENIC BACKGROUND ONLY, absolutely no UI, no tables, no letters, no watermarks, no floating numbers. Preserve scenic depth and rich atmosphere, not flat illustration.
```
