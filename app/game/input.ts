import { deadzone } from './rules'
export interface Controls { x: number; z: number; lookX: number; lookY: number; fire: boolean; missile: boolean; boost: boolean; jump: boolean; lock: boolean; pause: boolean; confirm: boolean }
export const emptyControls = (): Controls => ({ x: 0, z: 0, lookX: 0, lookY: 0, fire: false, missile: false, boost: false, jump: false, lock: false, pause: false, confirm: false })
export type PadProfile = 'auto' | 'standard' | 'ds4'
export function mapGamepad(pad: Pick<Gamepad, 'axes' | 'buttons' | 'mapping' | 'id'>, profile: PadProfile = 'auto'): Controls {
  const raw = profile === 'ds4' || (profile === 'auto' && pad.mapping !== 'standard' && /054c|sony|dualshock|wireless controller/i.test(pad.id))
  const down = (i: number) => (pad.buttons[i]?.value ?? 0) > .25 || !!pad.buttons[i]?.pressed
  return { x: deadzone(pad.axes[0] ?? 0), z: -deadzone(pad.axes[1] ?? 0), lookX: deadzone(pad.axes[2] ?? 0), lookY: deadzone(pad.axes[raw ? 5 : 3] ?? 0), fire: down(7), missile: down(5), boost: down(raw ? 2 : 1) || down(4), jump: down(raw ? 1 : 0), lock: down(11), pause: down(9), confirm: down(raw ? 1 : 0) }
}
export class GameInput {
  keys = new Set<string>()
  mouse = new Set<number>()
  dx = 0; dy = 0
  gamepadName = ''; mapping = ''; activePad: Gamepad | null = null
  profile: PadProfile = 'auto'
  private last = emptyControls()
  constructor(private canvas: HTMLCanvasElement, private onLost: () => void) {
    window.addEventListener('keydown', this.keyDown); window.addEventListener('keyup', this.keyUp)
    window.addEventListener('mouseup', this.mouseUp); window.addEventListener('mousemove', this.mouseMove)
    window.addEventListener('blur', this.blur); window.addEventListener('gamepaddisconnected', this.disconnect)
    document.addEventListener('visibilitychange', this.visibility)
    canvas.addEventListener('mousedown', this.mouseDown); canvas.addEventListener('contextmenu', this.context)
  }
  private keyDown = (e: KeyboardEvent) => { if (/INPUT|SELECT|TEXTAREA|BUTTON/.test((e.target as HTMLElement)?.tagName) && document.pointerLockElement !== this.canvas) return; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); this.keys.add(e.code) }
  private keyUp = (e: KeyboardEvent) => { this.keys.delete(e.code) }
  private mouseDown = (e: MouseEvent) => { this.mouse.add(e.button) }
  private mouseUp = (e: MouseEvent) => { this.mouse.delete(e.button) }
  private mouseMove = (e: MouseEvent) => { if (document.pointerLockElement === this.canvas || this.mouse.has(2)) { this.dx += e.movementX; this.dy += e.movementY } }
  private context = (e: Event) => e.preventDefault()
  private blur = () => { this.clear(); this.onLost() }
  private visibility = () => { if (document.hidden) this.blur() }
  private disconnect = (e: GamepadEvent) => { if (e.gamepad.index === this.activePad?.index) { this.clear(); this.onLost() } }
  clear() { this.keys.clear(); this.mouse.clear(); this.dx = this.dy = 0; this.last = emptyControls() }
  read(): Controls {
    let pads: (Gamepad | null)[] = []
    try { pads = navigator.getGamepads ? Array.from(navigator.getGamepads()) : [] } catch { /* Browser may deny Gamepad access in an embedded frame. */ }
    this.activePad = pads.find(p => p?.connected && p.index === this.activePad?.index) ?? pads.find(p => p?.connected) ?? null
    this.gamepadName = this.activePad?.id ?? ''; this.mapping = this.activePad?.mapping ?? ''
    const pad = this.activePad ? mapGamepad(this.activePad, this.profile) : emptyControls()
    const key = (...codes: string[]) => codes.some(c => this.keys.has(c))
    const c: Controls = { x: Math.max(-1, Math.min(1, pad.x + Number(key('KeyD')) - Number(key('KeyA')))), z: Math.max(-1, Math.min(1, pad.z + Number(key('KeyW')) - Number(key('KeyS')))), lookX: pad.lookX + Number(key('ArrowRight')) - Number(key('ArrowLeft')), lookY: pad.lookY + Number(key('ArrowDown')) - Number(key('ArrowUp')), fire: pad.fire || this.mouse.has(0) || key('KeyJ'), missile: pad.missile || key('KeyQ', 'KeyK'), boost: pad.boost || key('ShiftLeft', 'ShiftRight'), jump: pad.jump || key('Space'), lock: pad.lock || key('Tab', 'KeyE'), pause: pad.pause || key('Escape', 'KeyP'), confirm: pad.confirm || key('Enter') }
    const edge = { ...c, lock: c.lock && !this.last.lock, pause: c.pause && !this.last.pause, confirm: c.confirm && !this.last.confirm }
    this.last = c
    return edge
  }
  consumeMouse() { const result = { x: this.dx, y: this.dy }; this.dx = this.dy = 0; return result }
  vibrate() {
    const actuator = this.activePad?.vibrationActuator
    if (actuator && typeof actuator.playEffect === 'function') void actuator.playEffect('dual-rumble', { duration: 110, strongMagnitude: .4, weakMagnitude: .6 }).catch(() => {})
  }
  dispose() {
    window.removeEventListener('keydown', this.keyDown); window.removeEventListener('keyup', this.keyUp)
    window.removeEventListener('mouseup', this.mouseUp); window.removeEventListener('mousemove', this.mouseMove)
    window.removeEventListener('blur', this.blur); window.removeEventListener('gamepaddisconnected', this.disconnect)
    document.removeEventListener('visibilitychange', this.visibility)
    this.canvas.removeEventListener('mousedown', this.mouseDown); this.canvas.removeEventListener('contextmenu', this.context)
  }
}
