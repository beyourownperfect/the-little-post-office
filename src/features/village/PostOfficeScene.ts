import Phaser from 'phaser';
import {
  playBellChime,
  playCatChirp,
  playLanternToggle,
  playMailboxOpen,
  playPetalRustle,
  playSignRead,
} from './villageSound';

export interface VillageInputState {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  interactQueued: boolean;
}

export interface VillageCallbacks {
  senderName: string;
  recipientName: string;
  onOpenEnvelope: () => void;
  onToast: (message: string) => void;
  onPromptChange: (label: string | null, isGoal: boolean) => void;
  onDiscoveryChange: (found: number, total: number) => void;
}

interface Interactable {
  id: 'mailbox' | 'cat' | 'bell' | 'sign' | 'lantern_left' | 'lantern_right' | 'flowers';
  x: number;
  y: number;
  radius: number;
  prompt: string;
  isGoal?: boolean;
  action: () => void;
}

const WORLD_W = 384;
const WORLD_H = 216;
const SPEED = 74;

export class PostOfficeScene extends Phaser.Scene {
  private inputState: VillageInputState;
  private callbacks: VillageCallbacks;

  private player!: Phaser.GameObjects.Container;
  private playerX = 68;
  private playerY = 164;
  private walkTimer = 0;

  private cursors?: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd?: {
    W: Phaser.Input.Keyboard.Key;
    A: Phaser.Input.Keyboard.Key;
    S: Phaser.Input.Keyboard.Key;
    D: Phaser.Input.Keyboard.Key;
    SPACE: Phaser.Input.Keyboard.Key;
    ENTER: Phaser.Input.Keyboard.Key;
  };

  private interactables: Interactable[] = [];
  private activeTarget: Interactable | null = null;
  private discovered = new Set<string>();
  private mailboxOpened = false;

  private clouds: Phaser.GameObjects.Rectangle[] = [];
  private mailboxEnvelope!: Phaser.GameObjects.Container;
  private promptPill!: Phaser.GameObjects.Container;
  private promptText!: Phaser.GameObjects.Text;
  private bellSprite!: Phaser.GameObjects.Rectangle;
  private lanternGlowLeft!: Phaser.GameObjects.Arc;
  private lanternGlowRight!: Phaser.GameObjects.Arc;
  private lanternLeftOn = true;
  private lanternRightOn = false;
  private lastFlowerBurstAt = 0;

  constructor(inputState: VillageInputState, callbacks: VillageCallbacks) {
    super('PostOfficeScene');
    this.inputState = inputState;
    this.callbacks = callbacks;
  }

  create(): void {
    // 1. Vivid Cobalt / Cerulean Sky
    const sky = this.add.graphics();
    sky.fillStyle(0x287ed6, 1);
    sky.fillRect(0, 0, WORLD_W, 38);
    sky.fillStyle(0x46a2ed, 1);
    sky.fillRect(0, 38, WORLD_W, 24);
    sky.fillStyle(0x74c6fa, 1);
    sky.fillRect(0, 62, WORLD_W, 14);

    // Warm sunlit golden sun in top-right sky
    this.add.circle(336, 30, 18, 0xffe066, 0.25);
    this.add.circle(336, 30, 11, 0xffd147, 1);
    this.add.circle(334, 28, 7, 0xfff3a3, 1);

    // Fluffy pixel clouds
    this.clouds = [
      this.makeCloud(60, 22, 34),
      this.makeCloud(190, 16, 42),
      this.makeCloud(290, 36, 28),
    ];

    // 2. Rolling Saturated Emerald & Lime Hills
    const land = this.add.graphics();
    land.fillStyle(0x1f964e, 1);
    land.fillRect(0, 68, WORLD_W, 24);
    land.fillStyle(0x28b25c, 1);
    land.fillRect(0, 82, WORLD_W, WORLD_H - 82);
    // Sunlit grass patches
    land.fillStyle(0x44cc68, 1);
    land.fillRect(14, 108, 74, 28);
    land.fillRect(284, 118, 86, 42);
    land.fillRect(120, 178, 128, 28);
    // Deeper meadow accents
    land.fillStyle(0x1b8a49, 1);
    land.fillRect(0, 198, WORLD_W, 18);

    // 3. Winding Warm Golden Cobblestone Lane
    const path = this.add.graphics();
    path.fillStyle(0xd99b52, 1);
    path.fillRect(36, 152, 134, 24);
    path.fillRect(146, 126, 42, 48);
    path.fillRect(170, 126, 112, 24);
    path.fillStyle(0xf0c178, 1);
    // Cobblestone highlights
    const stones = [
      [48, 156, 14, 6], [70, 164, 16, 6], [96, 156, 14, 6], [122, 162, 16, 6],
      [152, 146, 16, 7], [160, 132, 14, 6], [188, 130, 16, 6], [216, 136, 14, 6],
      [244, 130, 18, 6],
    ];
    for (const [sx, sy, sw, sh] of stones) {
      path.fillRect(sx!, sy!, sw!, sh!);
    }

    // 4. Chestnut Wooden Picket Fence along back meadow
    const fence = this.add.graphics();
    fence.fillStyle(0x6e3f24, 1);
    fence.fillRect(12, 92, 122, 4);
    fence.fillRect(298, 92, 74, 4);
    for (let x = 16; x < 134; x += 14) {
      fence.fillRect(x, 86, 4, 16);
    }
    for (let x = 302; x < 372; x += 14) {
      fence.fillRect(x, 86, 4, 16);
    }

    // 5. Lush Pixel Trees framing the village
    this.drawTree(34, 82, 0x166b38, 0x26a652, 0x56d970);
    this.drawTree(88, 72, 0x145e32, 0x22994c, 0x4cd168);
    this.drawTree(352, 86, 0x166b38, 0x26a652, 0x56d970);
    this.drawTree(320, 74, 0x145e32, 0x22994c, 0x4cd168);

    // 6. Heritage Terracotta-Roofed Post Office Cottage
    this.drawPostOfficeCottage();

    // 7. Saturated Flower Beds (Marigold, Poppy, Lavender)
    this.drawFlowerBed(30, 128, 76, 18);
    this.drawFlowerBed(286, 162, 78, 22);
    this.drawFlowerBed(106, 186, 56, 16);

    // 8. Village Lanterns (toggleable warm amber glow)
    this.lanternGlowLeft = this.add.circle(136, 126, 28, 0xffd147, 0.32);
    this.drawLanternPost(136, 146);
    this.lanternGlowRight = this.add.circle(280, 120, 28, 0xffd147, 0);
    this.drawLanternPost(280, 140);

    // 9. Wooden Welcome Signpost
    this.drawSignpost(108, 142);

    // 10. Sleepy Orange Tabby Cat curled near the cottage porch
    this.drawSleepyCat(200, 122);

    // 11. Brass Post-Office Bell by the doorway
    const bellMount = this.add.rectangle(238, 96, 8, 2, 0x6e3f24);
    bellMount.setDepth(4);
    this.bellSprite = this.add.rectangle(238, 100, 6, 6, 0xffc83d);
    this.bellSprite.setStrokeStyle(1, 0x8a5b10);
    this.bellSprite.setDepth(5);

    // 12. Vivid Crimson & Royal-Blue Post Office Mailbox + Bobbing Golden Envelope
    this.drawMailbox(268, 114);

    // 13. Animated Pixel Traveler
    this.player = this.buildPlayerSprite();
    this.player.setPosition(this.playerX, this.playerY);
    this.player.setDepth(10);

    // 14. In-world tiny prompt indicator
    this.promptText = this.add.text(0, 0, '[Space] Open', {
      fontFamily: '"Courier Prime", monospace',
      fontSize: '8px',
      color: '#fff8ea',
      align: 'center',
    }).setOrigin(0.5);
    const pillBg = this.add.rectangle(0, 0, 72, 13, 0x0c251d, 0.92).setStrokeStyle(1, 0xc49a48);
    this.promptPill = this.add.container(0, 0, [pillBg, this.promptText]);
    this.promptPill.setDepth(30).setVisible(false);

    // 15. Subtle bobbing envelope icon above mailbox
    this.tweens.add({
      targets: this.mailboxEnvelope,
      y: this.mailboxEnvelope.y - 5,
      duration: 680,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Keyboard inputs
    if (this.input.keyboard) {
      this.cursors = this.input.keyboard.createCursorKeys();
      this.wasd = {
        W: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
        A: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
        S: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
        D: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D),
        SPACE: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
        ENTER: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER),
      };
    }

    // Register interactive spots
    this.interactables = [
      {
        id: 'mailbox',
        x: 268,
        y: 120,
        radius: 28,
        prompt: 'Open letter',
        isGoal: true,
        action: () => this.openMailbox(),
      },
      {
        id: 'cat',
        x: 200,
        y: 124,
        radius: 22,
        prompt: 'Pet cat',
        action: () => {
          this.markDiscovered('cat');
          playCatChirp();
          this.spawnHearts(200, 114);
          this.callbacks.onToast('Purr… the sleepy tabby stretches in the sun.');
        },
      },
      {
        id: 'bell',
        x: 238,
        y: 112,
        radius: 22,
        prompt: 'Ring bell',
        action: () => {
          this.markDiscovered('bell');
          playBellChime();
          this.tweens.add({
            targets: this.bellSprite,
            angle: { from: -24, to: 24 },
            duration: 90,
            yoyo: true,
            repeat: 2,
            onComplete: () => this.bellSprite.setAngle(0),
          });
          this.spawnNotes(238, 92);
          this.callbacks.onToast('Ding-ding! The post office bell echoes down the lane.');
        },
      },
      {
        id: 'sign',
        x: 108,
        y: 146,
        radius: 24,
        prompt: 'Read sign',
        action: () => {
          this.markDiscovered('sign');
          playSignRead();
          const from = this.callbacks.senderName.trim();
          this.callbacks.onToast(
            from
              ? `“Welcome! A letter from ${from} awaits in the crimson mailbox.”`
              : '“Welcome to Little Post Office — a letter awaits in the crimson mailbox.”',
          );
        },
      },
      {
        id: 'lantern_left',
        x: 136,
        y: 148,
        radius: 22,
        prompt: 'Lantern',
        action: () => {
          this.markDiscovered('lantern_left');
          this.lanternLeftOn = !this.lanternLeftOn;
          this.lanternGlowLeft.setAlpha(this.lanternLeftOn ? 0.34 : 0);
          playLanternToggle(this.lanternLeftOn);
          this.callbacks.onToast(
            this.lanternLeftOn ? 'The golden lantern glows warmly.' : 'Lantern dimmed.',
          );
        },
      },
      {
        id: 'lantern_right',
        x: 280,
        y: 142,
        radius: 22,
        prompt: 'Lantern',
        action: () => {
          this.markDiscovered('lantern_right');
          this.lanternRightOn = !this.lanternRightOn;
          this.lanternGlowRight.setAlpha(this.lanternRightOn ? 0.34 : 0);
          playLanternToggle(this.lanternRightOn);
          this.callbacks.onToast(
            this.lanternRightOn ? 'Lantern lit by the mailbox!' : 'Lantern dimmed.',
          );
        },
      },
      {
        id: 'flowers',
        x: 68,
        y: 138,
        radius: 26,
        prompt: 'Rustle flowers',
        action: () => {
          this.markDiscovered('flowers');
          playPetalRustle();
          this.spawnPetals(68, 132);
          this.callbacks.onToast('Bright marigold & poppy petals flutter in the breeze!');
        },
      },
    ];

    this.callbacks.onDiscoveryChange(0, 6);
  }

  private markDiscovered(id: string): void {
    if (id === 'mailbox') return;
    if (!this.discovered.has(id)) {
      this.discovered.add(id);
      this.callbacks.onDiscoveryChange(this.discovered.size, 6);
    }
  }

  private openMailbox(): void {
    if (this.mailboxOpened) return;
    this.mailboxOpened = true;
    playMailboxOpen();
    this.spawnPetals(268, 100);
    this.spawnHearts(268, 96);
    this.callbacks.onToast('You found your letter!');
    this.time.delayedCall(620, () => {
      this.callbacks.onOpenEnvelope();
    });
  }

  private makeCloud(x: number, y: number, w: number): Phaser.GameObjects.Rectangle {
    const cloud = this.add.rectangle(x, y, w, 10, 0xfffdf5, 0.92);
    this.add.rectangle(x - 4, y - 4, w * 0.6, 8, 0xfffdf5, 0.95);
    cloud.setDepth(1);
    return cloud;
  }

  private drawTree(x: number, y: number, dark: number, mid: number, light: number): void {
    const g = this.add.graphics();
    g.fillStyle(0x6e3f24, 1);
    g.fillRect(x - 4, y + 6, 8, 20);
    g.fillStyle(dark, 1);
    g.fillCircle(x, y, 18);
    g.fillStyle(mid, 1);
    g.fillCircle(x - 3, y - 3, 14);
    g.fillStyle(light, 1);
    g.fillCircle(x - 5, y - 7, 7);
    g.setDepth(2);
  }

  private drawPostOfficeCottage(): void {
    const g = this.add.graphics();
    // Cream stucco cottage walls
    g.fillStyle(0xfbf0d9, 1);
    g.fillRect(160, 72, 96, 48);
    // Timber base & beams
    g.fillStyle(0x8c5330, 1);
    g.fillRect(158, 114, 100, 6);
    g.fillRect(160, 72, 4, 46);
    g.fillRect(252, 72, 4, 46);

    // Saturated Terracotta shingle roof
    g.fillStyle(0xb52b20, 1);
    g.fillTriangle(148, 76, 208, 40, 268, 76);
    g.fillStyle(0xd94330, 1);
    g.fillTriangle(156, 74, 208, 44, 260, 74);
    // Roof stripe highlight
    g.fillStyle(0xe8614a, 1);
    g.fillRect(174, 62, 68, 3);
    // Chimney
    g.fillStyle(0x7d362d, 1);
    g.fillRect(236, 46, 10, 16);

    // Arched Wooden Post Office Door
    g.fillStyle(0x5c331c, 1);
    g.fillRect(212, 86, 20, 32);
    g.fillStyle(0x8a4d2c, 1);
    g.fillRect(214, 88, 16, 28);
    // Brass doorknob
    g.fillStyle(0xffcf54, 1);
    g.fillRect(226, 102, 2, 2);

    // Glowing Warm Golden Windows
    g.fillStyle(0x1b4b84, 1); // vibrant cobalt window shutters
    g.fillRect(168, 86, 30, 18);
    g.fillStyle(0xffd65c, 1);
    g.fillRect(172, 88, 22, 14);
    g.fillStyle(0xfff5ba, 1);
    g.fillRect(174, 90, 8, 5);
    g.fillStyle(0x6e3f24, 1);
    g.fillRect(182, 88, 2, 14);
    g.fillRect(172, 94, 22, 2);

    // Fluttering colorful postal bunting across awning
    const buntingColors = [0xd63638, 0xffd147, 0x1b5eb8, 0xfbf0d9];
    for (let i = 0; i < 12; i++) {
      const bx = 160 + i * 8;
      g.fillStyle(buntingColors[i % buntingColors.length]!, 1);
      g.fillTriangle(bx, 76, bx + 7, 76, bx + 3.5, 82);
    }

    // Little "POST" signboard
    g.fillStyle(0x0c251d, 1);
    g.fillRect(190, 62, 36, 10);
    g.lineStyle(1, 0xc49a48, 1);
    g.strokeRect(190, 62, 36, 10);
    g.setDepth(3);

    this.add.text(208, 67, 'POST', {
      fontFamily: '"Courier Prime", monospace',
      fontSize: '7px',
      color: '#ffd65c',
    }).setOrigin(0.5).setDepth(4);
  }

  private drawFlowerBed(x: number, y: number, w: number, h: number): void {
    const g = this.add.graphics();
    g.fillStyle(0x1b7a42, 1);
    g.fillRoundedRect(x, y, w, h, 4);
    const colors = [0xffb703, 0xf23041, 0xa86eff, 0xff6b9d, 0xffe066];
    for (let fx = x + 6; fx < x + w - 6; fx += 9) {
      for (let fy = y + 5; fy < y + h - 4; fy += 8) {
        const c = colors[(fx + fy) % colors.length]!;
        g.fillStyle(c, 1);
        g.fillRect(fx, fy, 4, 4);
        g.fillStyle(0xfff5c0, 1);
        g.fillRect(fx + 1, fy + 1, 2, 2);
      }
    }
    g.setDepth(2);
  }

  private drawLanternPost(x: number, y: number): void {
    const g = this.add.graphics();
    g.fillStyle(0x5c331c, 1);
    g.fillRect(x - 2, y - 22, 4, 24);
    g.fillRect(x - 4, y - 24, 8, 3);
    g.fillStyle(0xffdf6b, 1);
    g.fillRect(x - 3, y - 21, 6, 5);
    g.setDepth(4);
  }

  private drawSignpost(x: number, y: number): void {
    const g = this.add.graphics();
    g.fillStyle(0x6e3f24, 1);
    g.fillRect(x - 2, y - 12, 4, 16);
    g.fillStyle(0x9e6237, 1);
    g.fillRect(x - 10, y - 16, 20, 8);
    g.fillStyle(0xf5e9d0, 1);
    g.fillRect(x - 7, y - 13, 14, 2);
    g.setDepth(4);
  }

  private drawSleepyCat(x: number, y: number): void {
    const g = this.add.graphics();
    // Cozy crimson mat
    g.fillStyle(0x9e222b, 1);
    g.fillRoundedRect(x - 9, y - 3, 18, 9, 3);
    // Orange tabby curled body
    g.fillStyle(0xf08c2e, 1);
    g.fillCircle(x - 1, y, 5);
    g.fillCircle(x + 4, y - 1, 3.5);
    // Ears
    g.fillTriangle(x + 2, y - 4, x + 3, y - 7, x + 5, y - 4);
    g.fillTriangle(x + 5, y - 4, x + 6, y - 7, x + 8, y - 4);
    // Dark stripes
    g.fillStyle(0x9e4b14, 1);
    g.fillRect(x - 3, y - 2, 2, 3);
    g.setDepth(5);
  }

  private drawMailbox(x: number, y: number): void {
    const g = this.add.graphics();
    // Post
    g.fillStyle(0x5c331c, 1);
    g.fillRect(x - 2, y + 6, 4, 14);
    // Vivid crimson British/India Post pillar-box style mailbox
    g.fillStyle(0xc21e28, 1);
    g.fillRoundedRect(x - 7, y - 8, 14, 16, 3);
    g.fillStyle(0xe83b46, 1);
    g.fillRect(x - 5, y - 6, 4, 12);
    // Mail slot + brass plaque
    g.fillStyle(0x1c1b18, 1);
    g.fillRect(x - 4, y - 2, 8, 2);
    g.fillStyle(0xffcf54, 1);
    g.fillRect(x - 3, y + 2, 6, 3);
    g.setDepth(6);

    // Floating golden sealed envelope beacon
    const envRect = this.add.rectangle(0, 0, 12, 8, 0xfbf4e4).setStrokeStyle(1, 0xc49a48);
    const waxDot = this.add.circle(0, 0, 2, 0xc21e28);
    this.mailboxEnvelope = this.add.container(x, y - 18, [envRect, waxDot]).setDepth(15);
  }

  private buildPlayerSprite(): Phaser.GameObjects.Container {
    const shadow = this.add.ellipse(0, 6, 12, 5, 0x0c251d, 0.35);
    const boots = this.add.rectangle(0, 4, 8, 3, 0x3b2416);
    const tunic = this.add.rectangle(0, -1, 10, 9, 0xfbf4e4).setStrokeStyle(1, 0x6e3f24);
    const satchel = this.add.rectangle(4, 0, 4, 5, 0xa8642c);
    const scarf = this.add.rectangle(0, -5, 11, 3, 0x1b5eb8); // bright cobalt scarf
    const head = this.add.circle(0, -10, 5, 0xf2c79d).setStrokeStyle(1, 0x6e3f24);
    const hat = this.add.rectangle(0, -14, 11, 4, 0xb52b20); // cheerful red beret/cap
    return this.add.container(0, 0, [shadow, boots, tunic, satchel, scarf, head, hat]);
  }

  private spawnHearts(x: number, y: number): void {
    for (let i = 0; i < 4; i++) {
      const h = this.add.text(x + (i - 1.5) * 6, y, '♥', {
        fontSize: '9px',
        color: i % 2 === 0 ? '#ff4d6d' : '#ffd147',
      }).setDepth(35);
      this.tweens.add({
        targets: h,
        y: y - 22 - i * 3,
        alpha: 0,
        duration: 850,
        delay: i * 90,
        onComplete: () => h.destroy(),
      });
    }
  }

  private spawnNotes(x: number, y: number): void {
    for (let i = 0; i < 3; i++) {
      const n = this.add.text(x + (i - 1) * 7, y, '♪', {
        fontSize: '9px',
        color: '#ffe066',
      }).setDepth(35);
      this.tweens.add({
        targets: n,
        y: y - 20 - i * 4,
        x: x + (i - 1) * 14,
        alpha: 0,
        duration: 820,
        delay: i * 100,
        onComplete: () => n.destroy(),
      });
    }
  }

  private spawnPetals(x: number, y: number): void {
    const colors = [0xffb703, 0xf23041, 0xc77dff, 0xffe066];
    for (let i = 0; i < 10; i++) {
      const p = this.add.rectangle(x, y, 3, 3, colors[i % colors.length]!).setDepth(34);
      const angle = (Math.PI * 2 * i) / 10;
      this.tweens.add({
        targets: p,
        x: x + Math.cos(angle) * (16 + Math.random() * 14),
        y: y + Math.sin(angle) * (10 + Math.random() * 10) - 8,
        alpha: 0,
        duration: 700,
        onComplete: () => p.destroy(),
      });
    }
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta / 1000, 0.05);

    // Gentle drifting clouds
    for (const c of this.clouds) {
      c.x += 4 * dt;
      if (c.x > WORLD_W + 30) c.x = -30;
    }

    if (this.mailboxOpened) return;

    let dx = 0;
    let dy = 0;
    if (this.inputState.left || this.cursors?.left.isDown || this.wasd?.A.isDown) dx -= 1;
    if (this.inputState.right || this.cursors?.right.isDown || this.wasd?.D.isDown) dx += 1;
    if (this.inputState.up || this.cursors?.up.isDown || this.wasd?.W.isDown) dy -= 1;
    if (this.inputState.down || this.cursors?.down.isDown || this.wasd?.S.isDown) dy += 1;

    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      this.playerX += (dx / len) * SPEED * dt;
      this.playerY += (dy / len) * SPEED * dt;
      // Keep traveler inside the sunny meadow lane & clear of cottage roof
      this.playerX = Phaser.Math.Clamp(this.playerX, 20, WORLD_W - 20);
      this.playerY = Phaser.Math.Clamp(this.playerY, 118, WORLD_H - 14);
      this.walkTimer += dt * 12;
      const bob = Math.sin(this.walkTimer) * 1.6;
      this.player.setPosition(this.playerX, this.playerY + bob);
      this.player.setScale(dx < 0 ? -1 : 1, 1);

      // Gentle petal rustle when walking right over the flower bed
      if (
        this.playerX >= 32 &&
        this.playerX <= 104 &&
        this.playerY >= 122 &&
        this.playerY <= 146 &&
        this.time.now - this.lastFlowerBurstAt > 1200
      ) {
        this.lastFlowerBurstAt = this.time.now;
        this.spawnPetals(this.playerX, this.playerY);
      }
    } else {
      this.player.setPosition(this.playerX, this.playerY);
    }

    // Find nearest interactive object
    let nearest: Interactable | null = null;
    let bestDist = Infinity;
    for (const item of this.interactables) {
      const dist = Math.hypot(this.playerX - item.x, this.playerY - item.y);
      if (dist <= item.radius && dist < bestDist) {
        bestDist = dist;
        nearest = item;
      }
    }

    if (nearest !== this.activeTarget) {
      this.activeTarget = nearest;
      this.callbacks.onPromptChange(nearest ? nearest.prompt : null, Boolean(nearest?.isGoal));
    }

    if (nearest) {
      this.promptText.setText(nearest.prompt);
      this.promptPill.setPosition(
        Phaser.Math.Clamp(nearest.x, 42, WORLD_W - 42),
        Math.max(18, nearest.y - 28),
      );
      this.promptPill.setVisible(true);
    } else {
      this.promptPill.setVisible(false);
    }

    const keyboardInteract =
      (this.wasd?.SPACE && Phaser.Input.Keyboard.JustDown(this.wasd.SPACE)) ||
      (this.wasd?.ENTER && Phaser.Input.Keyboard.JustDown(this.wasd.ENTER));

    if ((keyboardInteract || this.inputState.interactQueued) && nearest) {
      this.inputState.interactQueued = false;
      nearest.action();
    } else if (this.inputState.interactQueued) {
      this.inputState.interactQueued = false;
    }
  }
}
