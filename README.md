# 月 · 3D 角色动画实验室

第二阶段。第一阶段上线版本保存在 Git 标签 `phase-1-stable`。独立的 Three.js 静态实验页，使用上传 GLB 的原始网格、贴图、骨骼和蒙皮权重。项目目录为 `moon-animation-lab/`。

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

## 文件结构

```text
moon-animation-lab/
├── .github/workflows/pages.yml    自动构建并部署 GitHub Pages
├── index.html                    页面与中文控件
├── package.json / package-lock.json
├── public/assets/moon_smart_rig.glb  上传模型的逐字节副本
├── src/
│   ├── main.js                   加载、灯光、相机、控件和渲染循环
│   ├── rig.js                    骨骼检查、程序化动作和脚底位置检查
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
