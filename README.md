# 圣诞树 · Christmas Tree

一棵可以「聚合成树 / 散开成星云」的 **3D 圣诞树**，用摄像头手势或鼠标直接玩。React 18 + Three.js（react-three-fiber）+ MediaPipe Hands。

> 关键词：圣诞树 · 3D 圣诞树 · Christmas Tree · 互动网页 · WebGL · 手势识别

![预览](preview.png)

## 特性

- **40,000 颗粒子叶片**：着色器驱动的聚合/散开动画，带涡旋与呼吸感。
- **拍立得照片树**：照片随机挂在树身上、轻微呼吸闪烁；捏合手势可举起一张拍立得。
- **手势识别**（MediaPipe，本地模型，不上传画面）：张开手掌散开、握拳聚合、拳头/手掌左右移动控制旋转、拇指食指捏合看照片。捏合时粒子会向外散开并旋转。
- **漫天星空**：19,000 颗星 + 银河带 + 星云极光（启动时烘焙成立方体贴图）+ 流星雨 + 霓虹粒子。
- **自动巡游**：闲置 5 秒后进入电影感运镜（6 个镜头循环），任何操作立即接管。
- **性能**：1600×900 约 60fps；默认画布像素比上限 1.75、关闭 MSAA、按需加载手势模型。

## 操作

| 操作 | 效果 |
| --- | --- |
| 拖拽 / 滚轮 | 旋转 / 缩放 |
| 空格 | 聚合 / 散开 |
| 张开手掌 🖐 | 粒子散开，手掌左右移动控制旋转 |
| 握拳 ✊ | 粒子聚合成树，拳头左右移动控制旋转 |
| 拇指食指捏合 👌 | 举起一张拍立得，再捏换下一张，松开收回 |
| `F` 或右下角 ⛶ | 全屏 |

手势需要摄像头，且必须在 `http://127.0.0.1` 或 `https` 下打开（浏览器安全限制）。

## 技术栈

- React 18 + TypeScript + Vite
- three.js / @react-three/fiber / @react-three/drei / @react-three/postprocessing
- MediaPipe Tasks Vision（手势识别，模型放在 `public/mediapipe/`，完全本地）

## 快速开始

```bash
pnpm install
pnpm dev          # http://127.0.0.1:5173
pnpm build        # 产物在 dist/
pnpm preview      # 预览构建结果
```

没有 pnpm 的话：`npm i -g pnpm`，或直接用 `npm install` / `npm run dev`。

## 换成你自己的照片

`public/photos/` 里现在是 9 张占位图。换成你自己的：

```bash
python3 scripts/import_photos.py ~/Pictures/my-photos
```

脚本会按文件名排序、自动转正，把整张照片放进 900×900 的方形画面（空白处用它自己的模糊版本填充，**不裁掉**手写文字、卡片边缘），写入 `1.jpg … N.jpg`。
然后把 `src/config.ts` 里的 `TOTAL_NUMBERED_PHOTOS` 改成照片数量，重新构建即可。

单张照片也可以直接替换 `public/photos/N.jpg`（正方形、900×900 最佳）。

## 部署

**GitHub Pages**：仓库自带 `.github/workflows/deploy.yml`。到 Settings → Pages 把 Source 选成 **GitHub Actions**，之后每次 push 到 `main` 都会自动构建并发布。`vite.config.ts` 里已设置 `base: './'`，子路径也能正常加载。

**任意静态托管**：`pnpm build` 后把 `dist/` 整个丢上去即可。

**离线单文件**：`pnpm build:single` 会生成把 JS/CSS/照片全部内联的 `圣诞树.html`，双击就能看（这个版本无法使用摄像头手势）。

> 注意：`public/mediapipe/` 约 19MB（模型 + wasm），是手势识别离线运行所必需的；不使用手势可以删掉，同时移除 `src/GestureController.tsx` 的引入。

## 目录结构

```
src/
  App.tsx                 界面、状态、HUD
  GestureController.tsx   摄像头 + 手势状态机
  config.ts               所有可调参数（粒子数、树尺寸、照片列表）
  scene/
    TreeScene.tsx         场景装配、相机、后期
    Foliage.tsx           粒子树叶（聚合/散开/散开旋转）
    Polaroids.tsx         拍立得照片树
    polaroidTexture.ts    运行时生成的相纸贴图
    FairyLights.tsx       螺旋彩灯
    GoldenOrnaments.tsx   金色/红色圣诞球、金星星
    GoldGarlands.tsx      金珠灯串
    TopStar.tsx           树顶星
    Snowfall.tsx          雪花
    GroundMist.tsx        地面雾气
    Nebula.tsx            星云天空盒（烘焙）
    Starfield.tsx         星空 + 银河
    Meteors.tsx           流星雨
    NeonParticles.tsx     霓虹粒子
    NeonBokeh.tsx         柔焦光斑
    GoldenAura.tsx        树后光晕
    CinematicDirector.tsx 自动巡游运镜
public/
  photos/                 照片（占位图）
  mediapipe/              手势模型与 wasm
scripts/
  import_photos.py        照片导入
  make_placeholders.py    重新生成占位图
  build-single-file.mjs   单文件构建
```

## 调参

大部分视觉参数在 `src/config.ts`：粒子数 `counts.foliage`、照片数 `counts.photos`、树的 `height`/`radius`、配色。手势灵敏度在 `src/GestureController.tsx`（捏合阈值 `0.29` / `0.44`、旋转速度 `0.032`）。

## License

[MIT](LICENSE)
