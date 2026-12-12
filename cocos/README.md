# Cocos Creator 接入说明

本目录是给 Cocos Creator 3.8 的接入工程素材：房间背景、合并后的角色 GLB、以及动作控制器脚本。
网页版（仓库根目录 `index.html`）已经用同一套参数验证过构图与动作，
按下面的步骤即可在 Creator 里得到一致的效果。

## 1. 环境

- Cocos Creator **3.8.x**（3.8.0 及以上均可）
- 新建项目：**空项目 / 2D 项目** 都可以，设计分辨率设为 **1960 × 840**（Fit Height / Fit Width 均可）

## 2. 导入素材

1. 把 `assets/room/room.jpg`、`assets/character/character.glb`、`assets/scripts/*.ts` 拖进 Creator 的 **资源管理器**。
2. 等 Creator 处理完 `character.glb`（约 20 MB，首次导入需要几十秒）。导入后会得到：
   - `character.prefab`（模型根节点）
   - `character.mesh` / `character.skeleton`
   - **4 个 AnimationClip：`walk` / `wave` / `punch` / `crawl`**
   （这是已经合并好的 GLB，动作名就是网页里用的名字，不需要再改）

> Cocos Creator 3.x 原生支持 glTF / glb 导入：glTF 场景 → Prefab，Animation → AnimationClip。
> 它不支持运行时直接加载 .glb，所以必须先在编辑器里导入。

## 3. 搭场景

```
Scene
├── Canvas (设计分辨率 1960×840)
│   ├── Camera (UI 相机)
│   ├── Room            ← Sprite，SpriteFrame = room.jpg，铺满画布
│   └── CharacterRoot   ← 空节点，用来放角色
└── Main Light          ← DirectionalLight（暖色，从右上方打）
```

- `Room` 的 Sprite 设为 `SIMPLE`，Content Size 设成画布大小（或用 Widget 撑满）。
- 场景里的 UI 相机需要改成 **正交投影（ORTHO）**，`orthoHeight = 420`。
  脚本在 `onLoad` 里也会自动改，但手动设置更直观。
- 角色是 3D 模型，脚本会自动把它所有子节点的 **Layer 改成 UI_2D**，让它被 UI 正交相机渲染，
  这样角色和背景图就在同一套屏幕坐标系里。

## 4. 挂控制器

把 `RoomFusionController.ts` 拖到 Canvas 节点上，然后按下表填写：

| 属性 | 值 | 说明 |
| --- | --- | --- |
| roomSprite | Room 节点上的 Sprite | 背景图 |
| characterPrefab | character.prefab | 角色 |
| characterRoot | CharacterRoot | 角色父节点 |
| characterHeightRatio | 0.645 | 角色高度占画面比例 |
| feetX / feetY | 0.5275 / 0.8545 | 脚底在画面中的位置 |
| modelHeight | 1.859 | 模型实际高度（米） |
| defaultClip | walk | 默认动作 |
| clipNames | walk, wave, punch, crawl | 与 GLB 里的 Clip 名一致 |

运行后：

- 自动实例化角色、缩放到脚底站在阳光区域、淡入
- `1–5` 键切换动作（走 / 挥 / 拳 / 爬 / T 型）
- `playClip('wave')` 可以在按钮事件里直接调用

## 5. 灯光与材质

- 加一盏 `DirectionalLight`：颜色偏暖 `#FFD3A0`，强度 2–3，朝向从右上方（模拟窗户光）。
- 再加一盏冷色补光 `#9DB8D8`，强度 0.4 左右，从左侧。
- 材质：GLB 自带贴图，导入后把 `roughness` 调到 0.6 以上、`metallic` 设为 0；
  如果环境光太亮，把 `Scene → Ambient` 调暗一点，避免角色发白。

## 6. 动作贴地

网页版对每个动作做了垂直偏移（`clipMinY` + `clipGroundFix`），
Cocos 里最简单的方式是给 `CharacterRoot` 加一个 1 像素级的位置微调：

- walk / wave / punch：`y = 0`
- crawl：`y = -0.06`（按实际效果微调）

如果希望逐帧贴地，可以监听 `Animation.EventType.LAST_FRAME` 或用 `SkeletalAnimation` 的骨骼
世界坐标做动态修正（参考网页版 `src/main.js` 中 `clipMinY` 的测量逻辑）。

## 7. 注意事项

- `character.glb` 是 495,301 个三角面、345,659 个顶点、53 根骨骼，桌面端没问题，
  手机端建议在 Creator 里再压一次（网格压缩 / 贴图 1024）。
- 网页版把 8192px 的贴图降到了 2048px，Git 里的 GLB 已经是优化后的版本。
- Creator 首次打开这个 GLB 会生成 `.meta`，不要把它和网页版的 `character.glb` 混用同一个文件夹。
- 本机没有安装 Cocos Creator，因此这份接入代码**没有在编辑器里实际跑过**；
  逻辑与网页版一致，参数一一对应，按上述步骤可直接复现。若 API 有版本差异，以 Creator 3.8 的提示为准。
