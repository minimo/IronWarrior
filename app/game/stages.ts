import { ARENA_LIMIT, OBSTACLES, type Obstacle } from './arena'
export type StageId = 'industrial' | 'city'
export interface Stage { id: StageId; title: string; caption: string; sector: string; description: string; limit: number; spawn: number; obstacles: Obstacle[] }
// Six blocks per axis. The 16 m streets connect to a 28 m central boulevard.
const cityBuildings: Obstacle[] = []
for (const x of [-120, -76, -32, 32, 76, 120]) {
  for (const z of [-120, -76, -32, 32, 76, 120]) {
    const i = cityBuildings.length
    const w = 23 + i % 3 * 2, d = 24 + i % 2 * 4
    cityBuildings.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, height: 20 + (i * 17 % 53) })
  }
}
export const STAGES: Record<StageId, Stage> = {
  industrial: { id: 'industrial', title: '廃棄工業区画', caption: 'ARENA 01 / INDUSTRIAL WASTELAND', sector: 'SECTOR 09', description: '荒廃した工業地帯で繰り広げる、1対1の機甲戦。', limit: ARENA_LIMIT, spawn: 39, obstacles: OBSTACLES },
  city: { id: 'city', title: '都市中心区画', caption: 'ARENA 02 / METROPOLITAN CORE', sector: 'SECTOR 12', description: '300m四方の市街地。36棟のビルと大通りを駆ける都市戦。', limit: 150, spawn: 65, obstacles: cityBuildings },
}
