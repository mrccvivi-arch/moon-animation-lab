# 月 · 3D 角色动画实验室

陪伴模式预览。此前四个上线版本保存在 Git 标签 `phase-1-stable` 至 `phase-4-stable`。独立的 Three.js 静态实验页，使用上传 GLB 的原始网格、贴图、骨骼和蒙皮权重。项目目录为 `moon-animation-lab/`。

## 本地运行与部署

使用 Node.js 20.19+ 或 22.12+。

```sh
cd moon-animation-lab
npm ci
npm run dev
```

在运行命令的电脑打开 `http://localhost:3000/`。执行 `npm run build` 生成 `dist/`，可用 `npm run preview` 验证构建。

### GitHub Pages

1. 在 [moon-animation-lab 的 Settings → Pages](https://github.com/mrccvivi-arch/moon-animation-lab/settings/pages) 的 **Build and deployment → Source** 中选择 **GitHub Actions**。
2. 将含有 `.github/workflows/pages.yml` 的改动合入 `main`。每次推送到 `main` 都会构建并部署。若提交早于 Pages 设置，可在 [Actions → Deploy GitHub Pages](https://github.com/mrccvivi-arch/moon-animation-lab/actions/workflows/pages.yml) 选择 **Run workflow → main → Run workflow**。
3. 等待 `deploy` 作业成功后，从该作业的部署链接打开页面。默认项目地址是 `https://mrccvivi-arch.github.io/moon-animation-lab/`。

工作流使用 Node.js 22、`npm ci` 和 `npm run build`，上传 `dist/` 作为 Pages 构建产物。Vite 使用相对路径，页面、打包后的 Three.js 和 GLB 会在同一项目子路径下加载。三张贴图内嵌于 GLB。

## 自由探索

通过实验室右上角的「自由探索」进入，也可直接打开部署后的 [探索页](https://mrccvivi-arch.github.io/moon-animation-lab/explore/)。本地开发地址为 `http://localhost:3000/explore/`。

- 在触屏上轻推摇杆行走，推远奔跑，松开减速。可点击右下角跳跃。键盘支持 WASD、方向键和空格。
- 移动方向以镜头为参照。拖动画面转动相机，双指或滚轮缩放。点击「重置镜头」回到跟随视角。
- 停止或慢走时点击头、耳朵或身体，分别触发好奇、单耳颤动或开心。摇杆、拖动与双指操作不会触发角色互动。
- 「微风」控制草、花及角色受风的幅度。脚步、转向、减速和起落也会驱动耳朵。草地活动区半径约 12 个模型单位，边缘让角色沿草地轮廓转向。
- 探索页仍使用原始蒙皮。脚步以程序化节奏匹配速度，急转或低帧率下可能有滑步。右侧脸缘和右后髋的原有交叉权重在歪头、急转、快跑或落地时仍可能拉动局部网格。

回到已上线的第二阶段可执行 `git switch --detach phase-2-stable` 在本地查看。若需让线上 Pages 回退，可在当前 `main` 上 revert 第三阶段提交并推送，现有工作流会重新部署。

## 陪伴模式预览

从实验室右上角进入 [陪伴模式预览](https://mrccvivi-arch.github.io/moon-animation-lab/style/)，本地路径为 `/style/`。默认以约 36° 斜前方近景显示原始五官、无月牙、无樱花与白天光照。支持正面、自由旋转、缩放和镜头重置。

- **微动作**：安静发呆仅轻微呼吸及偶发单耳尖轻颤。好奇与开心是短动作，随后回到发呆。享受微风持续生效，切回发呆后风势和耳摆会逐渐减弱。自动微动作可选。
- **互动**：轻触头或耳朵，射线命中蒙皮曲面后触发轻倾或单耳轻颤。交互冷却约 2.5 秒。拖动、双指和暂停期间不触发。
- **造型**：额头月牙和耳根樱花沿蒙皮三角面定位，可独立关闭和微调。夜间微光只作用在月牙。白天、夜晚、微风及外围飘落花瓣可独立组合。
- **面部限制**：原模型没有独立眼、嘴或眼睑网格，也没有 Morph Targets。本页用骨骼微动作表达情绪，五官始终保持原样。

上一稳定版可在本地用 `git switch --detach phase-4-stable` 查看。线上回退可在独立仓库的 `main` 撤销陪伴模式提交后推送，现有 Pages 工作流会重新部署。

## 春深处

从实验室顶部进入 [春深处](https://mrccvivi-arch.github.io/moon-animation-lab/spring-depths/)。本地路径为 `/spring-depths/`。拖动或滑动可小幅转动视角，滚轮或双指可缩放。测试面板提供视角重置、微风、花瓣、金色微粒和月的微动作开关。关闭微动作会停在当前姿势。

樱花树的分枝、观景石几何和瀑布水帘取自 Cloudhaven 春日场景的实现思路及局部代码。水池、地形和花雨范围按本观景镜头重设，并沿用实验室的月模型和陪伴微动作。手机竖屏为容纳两侧景物会扩大视场。iPad Safari 真机上的帧率和双指手势仍待确认。

回看开发前的稳定版本可执行 `git switch --detach pre-spring-depths-stable`。线上回退可在实验仓库的 `main` 撤销加入春深处的提交并推送，由现有 GitHub Pages 工作流重新部署。

## 文件结构

```text
moon-animation-lab/
├── .github/workflows/pages.yml    自动构建并部署 GitHub Pages
├── index.html                    动画实验室与中文控件
├── explore/index.html            自由探索
├── style/index.html              表情与造型
├── spring-depths/index.html      春深处独立测试入口
├── vite.config.js                四个静态入口
├── package.json / package-lock.json
├── public/assets/moon_smart_rig.glb  上传模型的逐字节副本
├── src/
│   ├── main.js                   加载、灯光、相机、控件和渲染循环
│   ├── rig.js                    共享骨骼动画和脚底位置检查
│   ├── explore.js / explore.css  探索场景交互和布局
│   ├── meadow.js                 草地、花、云和接地阴影
│   └── style.css                 自适应布局与视觉样式
└── dist/                        npm run build 的输出
```

## 骨骼检查

`SmartRigArmature` 含一个 `Mesh_0` SkinnedMesh、23 根骨骼、8,271 个顶点。GLB 内有底色、法线、金属度／粗糙度三张贴图，无内置动画片段。权重和的最大误差约为 2.4 × 10⁻⁷。模型朝向为 +Z，+Y 朝上，以下左右均以角色自身为准。

| 部位 | 实际骨骼链，父节点到子节点 |
| --- | --- |
| 根、躯干、头 | Bone_000 → Bone_001 → Bone_010 |
| 左耳，上翘 | Bone_019 → Bone_018 → Bone_017 |
| 右耳，下垂 | Bone_022 → Bone_021 → Bone_020 |
| 左臂 | Bone_016 → Bone_015 → Bone_014 |
| 右臂 | Bone_013 → Bone_012 → Bone_011 |
| 左腿及脚掌 | Bone_007 → Bone_006 → Bone_005 |
| 右腿及脚掌 | Bone_004 → Bone_003 → Bone_002 |
| 尾巴 | Bone_009 → Bone_008 |

双耳接在头骨上，双臂接在躯干上，双腿与尾巴接在根骨上。页面的骨骼面板会列出各关节的父节点、初始 position／quaternion／scale，以及局部轴在模型坐标中的方向。

## 动画与操作

- **自然待机**：从初始姿态过渡到微垂双臂，加入轻微呼吸、转头、异步耳摆和偶发尾摆。
- **耳朵测试**：选左耳、右耳或双耳，耳根、耳中和耳尖逐节使用不同的相位和阻尼。点击「停止测试」让耳朵平滑回到待机摆幅。
- **微风**：进入动作时吹起一阵渐入渐出的风，两耳与尾巴有不同相位和回弹。可点击「再吹一阵风」重播。
- **轻快奔跑**：原地交替小步、抬脚和轻微弹动，配合手臂和尾巴摆动。通过蒙皮后的足底顶点估算地面修正。
- **好奇**：轻微前倾和歪头，上翘耳先动、垂耳跟随，停留片刻后自动回到待机。
- **开心**：连续两次低幅小跳，起跳前下沉，空中收脚，落地缓冲并带动耳尾回弹，随后自动回到待机。
- **放松**：持续状态，小手下垂，呼吸放缓，耳朵逐渐舒展，偶尔轻颤耳尖。
- 七种动作可随时重新选择，单次动作再次点击会重播。
- 动画参数实时更新，支持暂停及重置参数。可拖动角色、滚轮或双指缩放，或用方向键旋转已聚焦的画布。顶部开关可叠加骨骼。

## 已知蒙皮限制

- 右侧脸缘的部分顶点混合了头部 Bone_010、垂耳的 Bone_021／Bone_022 和右臂 Bone_013 的权重。例如顶点 4499 的 Bone_021 权重约为 42%。耳根幅度因此受到限制。极端参数下脸缘仍有局部牵动。
- 右侧后腰靠近髋部的部分顶点混合了右腿 Bone_004、右臂 Bone_013／Bone_012 和尾根 Bone_009。例如顶点 367 的右臂合计权重约为 53%。奔跑采用短步幅，极端动作下该区域仍有局部伸缩。尾巴可独立旋转，也会轻微牵动相邻毛面。
- 保留原始绑定和蒙皮数据。Chromium 的视口测试覆盖桌面、iPad 横竖尺寸与手机尺寸。iPad Safari 真机上的 WebGL 表现、双指手势和帧率仍待确认。
