# 杭州东站 · 四个年代

[在线游览](https://ttttstc.github.io/platform2226/) · [素材许可](CREDITS.md) · [原作说明](UPSTREAM.md)

基于 norio 的 [Tokyo Platform](https://github.com/norio/tokyo-platform)（MIT），使用 Three.js、WebGPU 和 Blender 5.2。2006 按杭州旧站和同期普铁资料推演，2026 参考杭州东 12、13 站台。2126 和 2226 为原创未来场景。车厢尺寸和时刻按游览适配。

点击后用 WASD 行走，鼠标环顾，Shift 快走，Esc 退出指针锁定。1、2、3、4 对应 2026、2126、2226、2006。T 轮换年代，R 重播。

年代有两种切换方式，在开始面板（Esc 或 H 打开）点选，或按 G 切换，选择会记住：

- 自动：在站台走满 150 步、且在当前年代停留超过 75 秒后，前往下一年代，右下角显示进度。车厢内不计步，也不切换。
- 手动：一直停在当前年代，只有按 T、数字键或点按钮才切换。

车内停留时列车等候，双层列车靠远窗的楼梯可上下通行。

使用支持 WebGPU 的桌面 Chrome 或 Edge，开启硬件加速。本地使用 Node.js 24，依次运行 `npm ci`、`npm run dev`。构建用 `npm run build`。GitHub Pages 由 main 的工作流部署。仓库附可编辑构件库和 GLB，静态总装不随 Git 上传。

模型入口为 scripts/hangzhou.py，包含 scripts/legacy.py（2006 客车与站台陈设）和 scripts/orbital.py（2126 座椅、舱内与检修臂）。Hangzhou.blend 是脚本的输出，改模型请改脚本；只改 TypeScript 时不需要 Blender。旧化材质在 src/weathering.ts，2006 站台在 src/platform2006.ts。运行 Blender 后台脚本可重建四套 GLB。烘焙需本机 Chrome 和 WebGPU。测试入口见 scripts/check-doors.mjs、scripts/check-look.mjs、scripts/check-loading.mjs、scripts/check-ride.py。

旧站参考 [老东站送别](https://apiv4.cst123.cn/cst/news/shareDetail?id=285398477515522048)、[2007 站台改建记录](https://news.sohu.com/20070413/n249399618.shtml)，照片可见红褐柱裙、竖牌和罩灯。摊车、垃圾桶及机车编组为推定。未来基地参考 [舱内设计](https://www.gcores.com/articles/161729)、[机器人](https://www.gcores.com/articles/161992)和[垂直运输](https://www.gcores.com/articles/161691)的功能组织。