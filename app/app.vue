<script setup lang="ts">
import type { GameEngine, HudState } from './game/engine'
import { STAGES, type StageId } from './game/stages'
import type { PadProfile } from './game/input'
const stageId = ref<StageId>('city')
const stage = computed(() => STAGES[stageId.value])
const viewport = ref<HTMLElement>()
let engine: GameEngine | undefined
let unmounted = false
const config = useRuntimeConfig()
const ready = ref(false), error = ref(''), showControls = ref(false), muted = ref(false)
const difficulty = ref<'normal' | 'hard'>('normal'), profile = ref<PadProfile>('auto')
const hud = reactive<HudState>({ phase: 'hangar', playerHp: 10000, enemyHp: 10000, energy: 100, missile: 0, elapsed: 0, countdown: 3, locked: true, visibleTarget: false, targetX: 50, targetY: 50, distance: 78, speed: 0, altitude: 0, pad: '', mapping: '', fps: 60, damage: 0, accuracy: 0, radarX: 0, radarY: 0, hit: 0, incoming: false })
const inHangar = computed(() => hud.phase === 'hangar')
const ended = computed(() => ['victory', 'defeat', 'draw'].includes(hud.phase))
const time = computed(() => `${Math.floor(hud.elapsed / 60).toString().padStart(2, '0')}:${Math.floor(hud.elapsed % 60).toString().padStart(2, '0')}`)
const number = (n: number) => Math.ceil(n).toLocaleString('en-US')
onMounted(async () => {
  try {
    const [{ GameEngine }, { loadMechs, disposeMech }] = await Promise.all([import('./game/engine'), import('./game/mech')])
    let mechs
    try { mechs = await loadMechs(config.app.baseURL) }
    catch (e) { error.value = (e as Error).message; return }
    if (unmounted) { mechs.forEach(mech => disposeMech(mech.root)); return }
    try { engine = new GameEngine(viewport.value!, state => Object.assign(hud, state), message => error.value = message, mechs) }
    catch (e) { mechs.forEach(mech => disposeMech(mech.root)); throw e }
    engine.selectStage(stageId.value)
    ready.value = true
  } catch (e) { console.error(e); error.value = '3D描画を開始できませんでした。WebGL 2対応ブラウザーで、ハードウェアアクセラレーションを有効にして再読み込みしてください。' }
})
onBeforeUnmount(() => { unmounted = true; engine?.dispose() })
watch(stageId, id => engine?.selectStage(id))
watch(difficulty, value => { if (engine) engine.sim.difficulty = value })
watch(showControls, visible => { if (engine) engine.uiBlocked = visible })
function start() { showControls.value = false; if (engine) { engine.sim.difficulty = difficulty.value; engine.start() } }
function toggleSound() { muted.value = !muted.value; if (engine) { engine.audio.enabled = !muted.value; engine.audio.unlock() } }
function controls() { if (hud.phase === 'battle') engine?.pause(); showControls.value = !showControls.value }
function setProfile() { if (engine) engine.input.profile = profile.value }
function reloadPage() { window.location.reload() }
function fullscreen() { if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); else void document.documentElement.requestFullscreen?.().catch(() => {}) }
const bindings = [ ['移動', 'W A S D', '左スティック'], ['視点操作', 'マウス / 矢印キー', '右スティック'], ['ライフル', '左クリック / J', 'R2'], ['誘導ミサイル', 'Q / K', 'R1'], ['ブースト', 'Shift', '○ / L1'], ['ジャンプ・上昇', 'Space（長押し）', '×（長押し）'], ['ロック切替', 'Tab / E', 'R3'], ['一時停止', 'Esc / P', 'OPTIONS'], ['出撃・再戦・再開', 'Enter', '×'] ]
</script>

<template>
  <main class="game-shell" :class="{ 'is-battle': !inHangar }">
    <div ref="viewport" class="viewport" @click="engine?.capture()" />
    <div class="vignette" />
    <div class="hangar-shade" v-if="inHangar" />
    <div class="damage-flash" :style="{ opacity: hud.hit * .7 }" />
    <header class="topbar">
      <a class="brand" href="#" @click.prevent="hud.phase === 'battle' ? engine?.pause() : undefined" aria-label="IronWarrior"><span class="brand-mark">W</span><span>IRON<span class="brand-light">WARRIOR</span><small>TACTICAL MECH COMBAT</small></span></a>
      <div class="top-center"><span class="status-dot" />{{ inHangar ? 'SYSTEM ONLINE' : hud.phase === 'paused' ? 'SYSTEM PAUSED' : 'COMBAT LINK ACTIVE' }}</div>
      <div class="top-actions"><button @click="toggleSound" :aria-label="muted ? 'サウンドを有効にする' : 'サウンドを無効にする'" :aria-pressed="!muted">{{ muted ? 'SOUND OFF' : 'SOUND ON' }}</button><button @click="controls" :aria-expanded="showControls">操作ガイド <span>?</span></button><button class="fullscreen" @click="fullscreen" aria-label="全画面切替">⛶</button></div>
    </header>

    <section v-if="inHangar" class="hangar-content">
      <div class="eyebrow"><span class="line" /> {{ stage.caption }}</div>
      <h1>STEEL.<br>FIRE.<br><span>SURVIVE.</span></h1>
      <p class="intro">鋼鉄の意志で、最後の一機へ。</p>
      <p class="intro-sub">{{ stage.description }}<br>推進器を点火し、敵機を撃破せよ。</p>
      <div class="mission-info"><div><small>MODE</small><strong>1 vs 1 <span>DUEL</span></strong></div><div><small>WIN CONDITION</small><strong>敵機の耐久力 <span>0</span></strong></div></div>
      <label class="difficulty stage-select">ステージ <select v-model="stageId"><option value="city">都市中心区画 / 300 × 300 m</option><option value="industrial">廃棄工業区画 / 134 × 134 m</option></select></label>
      <label class="difficulty">敵AI <select v-model="difficulty"><option value="normal">STANDARD / 標準</option><option value="hard">VETERAN / 高難度</option></select></label>
      <button class="deploy-button" :disabled="!ready || !!error" @click="start"><span>{{ !ready ? 'INITIALIZING' : '出撃する' }}<small>{{ !ready ? '3Dシステムを準備中' : 'INITIATE SORTIE' }}</small></span><b>↗</b></button>
      <div class="start-hint">{{ hud.pad ? '× ボタンでも出撃できます' : 'ENTER TO DEPLOY · KEYBOARD / GAMEPAD' }}</div>
    </section>

    <aside v-if="inHangar" class="mech-label"><span class="eyebrow">YOUR UNIT / 01</span><h2>IW–07 <span>STRIDER</span></h2><p>中量二脚型戦術機</p><div class="mech-spec"><span>ARMOR POINTS</span><b>10,000</b></div><div class="mech-spec"><span>PRIMARY</span><b>GAUSS RIFLE</b></div><div class="mech-spec"><span>SHOULDER</span><b>TRACKING MISSILE</b></div><div class="mech-spec"><span>BOOST SPEED</span><b>112 <small>KM/H</small></b></div></aside>
    <div v-if="inHangar" class="stage-label"><span class="status-dot" /> {{ stage.sector }} <span>{{ stage.title }}</span><small>35°41′ N / 139°41′ E — SIMULATION</small></div>

    <template v-if="!inHangar">
      <section class="combat-top">
        <div class="hp-panel player-panel"><div class="panel-caption"><span>01 / STRIDER</span><b>PLAYER</b></div><div class="hp-number">{{ number(hud.playerHp) }}<small>/ 10,000 AP</small></div><div class="meter"><i :style="{ width: hud.playerHp / 100 + '%' }" /></div></div>
        <div class="match-clock"><small>ELIMINATION</small><b>{{ time }}</b><span>01 <i>VS</i> 01</span></div>
        <div class="hp-panel enemy-panel"><div class="panel-caption"><span>02 / REVENANT</span><b>HOSTILE</b></div><div class="hp-number">{{ number(hud.enemyHp) }}<small>/ 10,000 AP</small></div><div class="meter"><i :style="{ width: hud.enemyHp / 100 + '%' }" /></div></div>
      </section>
      <div v-if="hud.phase === 'battle' && hud.visibleTarget" class="target" :class="{ locked: hud.locked }" :style="{ left: hud.targetX + '%', top: hud.targetY + '%' }"><span>{{ hud.locked ? 'LOCKED' : 'HOSTILE' }}</span><i /><small>{{ hud.distance }} M</small></div>
      <div v-if="hud.phase === 'battle' && !hud.locked" class="crosshair">+</div>
      <div v-if="hud.phase === 'battle'" class="combat-notice"><span v-if="hud.incoming" class="warning">⚠ MISSILE APPROACHING</span><span v-else-if="hud.energy < 15" class="warning">LOW BOOST ENERGY</span><span v-else>{{ hud.locked ? 'FCS · TARGET LOCK ACTIVE' : 'FCS · MANUAL AIM' }}</span></div>
      <section class="combat-bottom">
        <div class="energy-panel"><div class="panel-caption"><span>BOOST ENERGY</span><b>{{ Math.round(hud.energy) }}%</b></div><div class="meter energy" :class="{ low: hud.energy < 15 }"><i :style="{ width: hud.energy + '%' }" /></div><div class="telemetry"><span>{{ hud.speed }} <small>KM/H</small></span><span>{{ hud.altitude }} <small>ALT M</small></span></div></div>
        <div class="weapon-panel"><div><span class="keycap">{{ hud.pad ? 'R2' : 'J / LMB' }}</span><span><small>RIGHT ARM</small><b>GAUSS RIFLE</b></span><em>∞</em></div><div><span class="keycap">{{ hud.pad ? 'R1' : 'Q' }}</span><span><small>SHOULDER</small><b>TRACKING MISSILE</b></span><em :class="{ reloading: hud.missile > 0 }">{{ hud.missile > 0 ? hud.missile.toFixed(1) + 's' : 'READY' }}</em></div></div>
        <div class="radar" aria-label="敵機の相対位置"><div class="radar-ring"/><div class="radar-cross"/><span class="radar-self">▲</span><span class="radar-enemy" :style="{ transform: `translate(${hud.radarX}px, ${hud.radarY}px)` }"/><small>RADAR / 80M</small></div>
      </section>
      <button v-if="hud.phase === 'battle'" class="pause-button" @click="engine?.pause()">Ⅱ <span>PAUSE</span></button>
    </template>

    <div v-if="hud.phase === 'countdown'" class="countdown" role="status"><span>COMBAT SYSTEM READY</span><strong>{{ Math.max(1, hud.countdown) }}</strong><p>敵機の耐久力を0にせよ</p></div>
    <div v-if="hud.phase === 'paused' && !showControls" class="modal-backdrop"><section class="modal pause-modal"><span class="eyebrow">SYSTEM STANDBY</span><h2>一時停止</h2><p>準備ができたら、戦場へ。</p><button class="deploy-button" @click="engine?.pause()"><span>戦闘を再開<small>RESUME COMBAT / ×</small></span><b>→</b></button><button class="secondary-button" @click="controls">操作ガイド</button><button class="text-button" @click="engine?.hangar()">ハンガーに戻る</button></section></div>
    <div v-if="ended" class="modal-backdrop"><section class="modal result-modal" aria-live="polite"><span class="eyebrow">MISSION {{ hud.phase === 'victory' ? 'COMPLETE' : 'TERMINATED' }}</span><h2 :class="{ defeat: hud.phase === 'defeat' }">{{ hud.phase === 'victory' ? 'VICTORY' : hud.phase === 'draw' ? 'DRAW' : 'DEFEAT' }}</h2><p>{{ hud.phase === 'victory' ? '敵機の沈黙を確認。作戦完了。' : hud.phase === 'draw' ? '両機の大破を確認。相討ち。' : '自機の大破を確認。作戦を終了。' }}</p><div class="results"><div><small>COMBAT TIME</small><strong>{{ time }}</strong></div><div><small>DAMAGE DEALT</small><strong>{{ number(hud.damage) }}</strong></div><div><small>HIT RATE</small><strong>{{ hud.accuracy }}%</strong></div></div><button class="deploy-button" @click="start"><span>再出撃<small>RETRY SORTIE / ×</small></span><b>↗</b></button><button class="text-button" @click="engine?.hangar()">ハンガーに戻る</button></section></div>

    <div v-if="showControls" class="modal-backdrop" @click.self="showControls = false"><section class="modal controls-modal" role="dialog" aria-modal="true" aria-labelledby="controls-title"><button class="close-button" @click="showControls = false" aria-label="操作ガイドを閉じる">×</button><span class="eyebrow">PILOT MANUAL</span><h2 id="controls-title">操作ガイド</h2><p>ロックオン中は敵機を中心に移動・照準します。</p><table><thead><tr><th>アクション</th><th>キーボード / マウス</th><th>PS4 / DualShock 4</th></tr></thead><tbody><tr v-for="row in bindings" :key="row[0]"><td v-for="cell in row" :key="cell">{{ cell }}</td></tr></tbody></table><div class="controller-note"><b>DUALSHOCK 4 接続</b><p>USBまたはBluetoothでPCに接続し、ボタンを押すと認識されます。×で出撃し、OPTIONSで一時停止できます。</p><label>ボタン配置<select v-model="profile" @change="setProfile"><option value="auto">自動判定（推奨）</option><option value="standard">標準ゲームパッド</option><option value="ds4">DualShock 4 / 非標準配置</option></select></label><small>{{ hud.pad || '未接続 — コントローラーのボタンを押してください' }}</small></div><p class="manual-note">マウス操作：戦闘画面をクリックして視点を固定。固定できない場合は右ドラッグまたは矢印キーを使用。Escで固定解除。上昇を離すと降下します。対応環境：PC・WebGL 2・localhostまたはHTTPS。</p><button class="secondary-button" @click="showControls = false">閉じる</button></section></div>
    <div v-if="error" class="modal-backdrop"><section class="modal" role="alert"><span class="eyebrow">SYSTEM ERROR</span><h2>描画を開始できません</h2><p>{{ error }}</p><button class="secondary-button" @click="reloadPage()">再読み込み</button></section></div>
    <footer class="bottom-bar"><span class="connection" :class="{ connected: hud.pad }"><i />{{ hud.pad ? 'GAMEPAD CONNECTED' : 'KEYBOARD + MOUSE' }}</span><span>{{ inHangar ? 'DUALSHOCK 4 COMPATIBLE' : 'SHIFT / ○ BOOST　·　SPACE / × ASCEND　·　TAB / R3 LOCK' }}</span><span>IW SYSTEM v1.0 <i>/</i> {{ hud.fps }} FPS</span></footer>
  </main>
</template>
