import {
  _decorator,
  Component,
  Node,
  Prefab,
  Sprite,
  Animation,
  AnimationClip,
  Camera,
  Canvas,
  Layers,
  UITransform,
  Vec3,
  input,
  Input,
  EventKeyboard,
  KeyCode,
  tween,
  UIOpacity,
  instantiate,
} from 'cc';

const { ccclass, property, requireComponent, disallowMultiple } = _decorator;

/**
 * 房间异想 · 角色动作融合控制器（Cocos Creator 3.8）
 *
 * 使用方式（推荐）
 * 1. 把 GLB 拖进 assets，Creator 会自动生成 prefab / animation / skeleton。
 * 2. 场景里放一个 Canvas（设计分辨率 1960 × 840），Canvas 下放一个全屏 Sprite 作为房间背景。
 * 3. Canvas 下新建空节点 CharacterRoot，把 GLB 的 prefab 拖到本组件的 characterPrefab 上，
 *    并把 CharacterRoot 拖到 characterRoot 上。
 * 4. 把本组件挂到 Canvas 或任意常驻节点，填好 roomSprite / characterRoot / 动作名。
 * 5. 运行后可用 1–5 或数字键盘切换动作，T 型会停在绑定姿势。
 *
 * 说明：角色需要被 UI 相机渲染。本组件会自动把角色节点的 layer 设为 UI_2D，
 * 并把 Canvas 相机改为正交投影，保证角色与背景图片处在同一套平面坐标系里。
 */
@ccclass('RoomFusionController')
@disallowMultiple
export class RoomFusionController extends Component {
  @property({ type: Sprite, tooltip: '房间背景 Sprite（全屏铺满）' })
  roomSprite: Sprite | null = null;

  @property({ type: Prefab, tooltip: 'GLB 导入后生成的 Prefab' })
  characterPrefab: Prefab | null = null;

  @property({ type: Node, tooltip: '放置角色实例的父节点（Canvas 下）' })
  characterRoot: Node | null = null;

  @property({ tooltip: '角色高度占画面高度的比例（与网页版一致：0.645）' })
  characterHeightRatio = 0.645;

  @property({ tooltip: '脚底水平位置（0–1，相对画面）' })
  feetX = 0.5275;

  @property({ tooltip: '脚底垂直位置（0–1，相对画面）' })
  feetY = 0.8545;

  @property({ tooltip: '角色模型自身高度（米），用于换算缩放' })
  modelHeight = 1.859;

  @property({ tooltip: '默认动作名' })
  defaultClip = 'walk';

  @property({ tooltip: '动作名列表（需要与 GLB 里的 AnimationClip 名称一致）', visible: true })
  clipNames: string[] = ['walk', 'wave', 'punch', 'crawl'];

  @property({ tooltip: '进入时淡入时长（秒）' })
  fadeIn = 1.1;

  private _anim: Animation | null = null;
  private _char: Node | null = null;
  private _opacity: UIOpacity | null = null;
  private _current = '';
  private _canvasSize = { width: 1960, height: 840 };

  onLoad() {
    const canvas = this.node.scene.getComponentInChildren(Canvas);
    if (canvas) {
      const tf = canvas.node.getComponent(UITransform);
      if (tf) this._canvasSize = { width: tf.width, height: tf.height };
      const cam = canvas.node.getComponentInChildren(Camera);
      if (cam) {
        cam.projection = Camera.ProjectionType.ORTHO;
        cam.orthoHeight = this._canvasSize.height * 0.5;
      }
    }
    this._prepareCharacter();
    this._layout();
    input.on(Input.EventType.KEY_DOWN, this._onKey, this);
  }

  onDestroy() {
    input.off(Input.EventType.KEY_DOWN, this._onKey, this);
  }

  private _prepareCharacter() {
    if (!this.characterPrefab || !this.characterRoot) {
      console.warn('[RoomFusion] 请在属性面板指定 characterPrefab 与 characterRoot');
      return;
    }
    if (this.characterRoot.children.length > 0) {
      // 场景里已经摆好角色，直接复用
      this._char = this.characterRoot.children[0];
    } else {
      this._char = instantiate(this.characterPrefab);
      this.characterRoot.addChild(this._char);
    }
    this._char.walk((n) => { n.layer = Layers.Enum.UI_2D; });

    this._anim = this._char.getComponentInChildren(Animation);
    if (!this._anim) {
      console.warn('[RoomFusion] 角色 Prefab 上没有找到 Animation 组件');
      return;
    }
    this._anim.playOnLoad = false;

    this._opacity = this._char.getComponent(UIOpacity) || this._char.addComponent(UIOpacity);
    this._opacity.opacity = 0;
    tween(this._opacity).to(this.fadeIn, { opacity: 255 }).start();

    this.playClip(this.defaultClip);
  }

  /** 按比例把角色缩放到「脚底踩在画面指定位置」 */
  private _layout() {
    if (!this._char) return;
    const { width, height } = this._canvasSize;
    const targetHeight = height * this.characterHeightRatio;
    const scale = targetHeight / Math.max(0.01, this.modelHeight);

    this._char.setScale(new Vec3(scale, scale, scale));
    this._char.setPosition(new Vec3(
      (this.feetX - 0.5) * width,
      (0.5 - this.feetY) * height,
      0,
    ));

    if (this.roomSprite) {
      const tf = this.roomSprite.node.getComponent(UITransform);
      if (tf) tf.setContentSize(width, height);
    }
  }

  /** 播放指定动作，带 0.36s 交叉淡化 */
  playClip(name: string, fade = 0.36) {
    if (!this._anim) return;
    const clips = this._anim.clips;
    if (!clips || clips.length === 0) return;

    if (name === 'tpose' || name === 'T型') {
      this._anim.stop();
      this._current = 'tpose';
      return;
    }

    const clip = this._findClip(name);
    if (!clip) {
      console.warn(`[RoomFusion] 找不到动作：${name}，可用动作：${clips.map((c) => c.name).join(', ')}`);
      return;
    }
    this._anim.crossFade(clip.name, fade);
    this._current = clip.name;
  }

  playByIndex(index: number) {
    if (index < 0 || index >= this.clipNames.length) return;
    this.playClip(this.clipNames[index]);
  }

  get currentClip() {
    return this._current;
  }

  private _findClip(name: string): AnimationClip | null {
    if (!this._anim) return null;
    const clips = this._anim.clips || [];
    const key = name.toLowerCase();
    return (
      clips.find((c) => c.name === name) ||
      clips.find((c) => c.name.toLowerCase() === key) ||
      clips.find((c) => c.name.toLowerCase().includes(key)) ||
      null
    );
  }

  private _onKey(e: EventKeyboard) {
    const map: Partial<Record<KeyCode, number>> = {
      [KeyCode.DIGIT_1]: 0,
      [KeyCode.DIGIT_2]: 1,
      [KeyCode.DIGIT_3]: 2,
      [KeyCode.DIGIT_4]: 3,
      [KeyCode.DIGIT_5]: 4,
    };
    const idx = map[e.keyCode];
    if (idx !== undefined) this.playByIndex(idx);
  }
}
