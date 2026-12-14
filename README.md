# IronWarrior

Nuxt 4.5.2 + Three.js製の1対1ロボットバトルゲーム。プレイヤー対敵AIのオフライン対戦です。機体はBlenderで制作したオリジナルの細身二脚モデルをGLBとして読み込み、工業都市はThree.jsで構築しています。プレイ時にBlenderは不要です。

## 起動

Node.js 22.22.0以上の22系（`.nvmrc`付属）を使用してください。

```sh
nvm use
npm install
npm run dev
```

表示されたlocalhostのURLをPCブラウザーで開いて「出撃する」を押します。WebGL 2とハードウェアアクセラレーションが必要です。音は出撃後に有効になり、右上で切り替えできます。

```sh
npm test          # 勝敗・衝突・AI・コントローラー割り当ての検証
npm run typecheck
npm run build     # Nodeサーバー版
npm run generate  # 静的配信版 .output/public
```

## ステージ

出撃前の「ステージ」で切り替えられます。初期選択は都市中心区画です。

- **都市中心区画 / METROPOLITAN CORE**：300×300mの市街地。高さ20〜72mの36棟のビル、中央大通り、格子状の道路、横断歩道、窓明かりと外周のスカイラインを配置。ビルは機体・弾・カメラの遮蔽物となり、敵AIは道路側へ迂回します。
- **廃棄工業区画 / INDUSTRIAL WASTELAND**：既存の134×134mの工業ステージ。

再出撃では選択中のステージを維持します。別のステージを選ぶ場合はハンガーへ戻ってください。

## 操作

| アクション | キーボード / マウス | PS4 / 標準ゲームパッド |
|---|---|---|
| 移動 | WASD | 左スティック |
| 視点 | マウス / 矢印キー | 右スティック |
| ライフル | 左クリック / J | R2 |
| 誘導ミサイル | Q / K | R1 |
| ブースト | Shift | ○ / L1 |
| ジャンプ・上昇 | Space長押し | ×長押し |
| ロックオン切替 | Tab / E | R3 |
| 一時停止 | Esc / P | OPTIONS |
| 出撃・再戦・再開 | Enter | × |

戦闘画面をクリックするとマウス視点操作を固定します。固定が利用できない環境では右ドラッグまたは矢印キーでも操作できます。ロックオン中は敵機を中心に移動し、照準を自動追従します。手動照準では画面中央へ射撃します。上昇ボタンを離すと重力で降下します。

## PS4コントローラー

DUALSHOCK 4をUSBまたはOSのBluetooth設定で接続し、ゲーム画面を開いた状態でボタンを押します。認識すると下部にGAMEPAD CONNECTEDと表示されます。標準Gamepad APIマッピングを利用し、非標準Sony機器向け配置も実装しています。配置が合わない場合は操作ガイドの「ボタン配置」で標準またはDualShock 4を選択してください。右スティックにデッドゾーンを適用し、対応する機器では被弾時に振動します。

Gamepad APIはlocalhostまたはHTTPSで使用してください。HTTPのLANアドレスやGamepad権限を許可しない埋め込み画面では動作しない場合があります。実機DS4のUSB/Bluetooth・OS/ブラウザー組み合わせは別途確認が必要です。参考：[MDN Gamepad API](https://developer.mozilla.org/en-US/docs/Web/API/Gamepad_API/Using_the_Gamepad_API)。

## ルール・機能

- 双方の初期耐久力は10,000。どちらかが0になると即座に戦闘を停止。相討ち判定も実装。
- 通常弾230ダメージ、ミサイル850ダメージ・4.5秒再装填。ライフルは弾数無制限。
- ブースト・上昇はエネルギーを消費し、使わなければ回復。
- 機体・弾丸・カメラと遮蔽物の衝突、障害物上への着地、フィールド境界。
- 敵AIは距離調整、横移動、ブースト回避、障害物回避と上昇、射線確認を行う。標準/高難度の選択。
- 別ウィンドウへの移動・タブ非表示・コントローラー切断で戦闘を一時停止。
- キーボードとコントローラーのみで出撃・戦闘・再戦が可能。
- ミサイル警報、耐久力/エネルギーHUD、レーダー、ロックマーカー、効果音、爆発、勝敗統計。

オンライン対戦とタッチ操作は実装していません。表示は狭い画面にも対応していますが、プレイにはキーボード/マウスまたはゲームパッドを使用してください。

## 構成

- `app/app.vue`：出撃・HUD・勝敗画面
- `app/game/simulation.ts`：固定60Hzの戦闘シミュレーション
- `app/game/rules.ts`：勝敗・移動・線分衝突
- `app/game/engine.ts`：描画・カメラ・演出・ライフサイクル
- `app/game/input.ts`：キーボード・マウス・ゲームパッド
- `app/game/mech.ts`：GLB読み込み・関節・スラスターの接続
- `app/game/arena.ts`：工業ステージのプロシージャルモデル
- `app/game/stages.ts` / `city.ts`：ステージ定義・都市ステージの描画
- `app/game/navigation.ts`：ビルを迂回する敵AIの経路探索
- `public/models/strider.glb` / `revenant.glb`：自機・敵機の実行用モデル
- `assets/mechs/ironwarrior-mechs.blend`：部品を個別編集できるBlender原本・撮影用スタジオ
- `scripts/build-mechs.py`：機体生成・軽量化・GLB出力スクリプト
- `app/game/audio.ts`：Web Audio効果音
- `tests/combat.test.ts`：ブラウザーに依存しない戦闘/入力テスト

フォントはGoogle Fontsから読み込み、オフラインではシステムフォントへフォールバックします。ゲーム本体・モデルは外部サービスに依存しません。

## 機体モデルの編集・再生成

自機STRIDERは青灰色装甲とシアンのセンサー、敵機REVENANTは赤褐色装甲と赤いセンサー、幅広の肩と追加の背面マストを持ちます。細い腹部、長い脚、露出したアクチュエーター、斜面装甲、ガウスライフルと6連装ミサイルを共通の設計言語としています。

Blender 5.1で `assets/mechs/ironwarrior-mechs.blend` を開くと、左右に並んだ機体とスタジオを編集できます。生成スクリプトから再生成する場合：

```sh
blender --background --python scripts/build-mechs.py -- --render-preview
```

このコマンドは原本・GLB・比較画像 `assets/mechs/mech-lineup.png` を再生成します。手動編集した原本は先に別名保存してください。GLBはゲーム座標（Y上・+Z前・地面原点）、高さ約5.3で出力し、Torso / LegR / LegL / ArmR / ArmL / JetR / JetLの `rigRole` を保持します。実行用では同一関節・材質のメッシュを統合し、原本ではパーツ分割を維持します。両機の読み込み完了後に出撃が有効になります。

## Sites配信

`npm run build:sites` でCloudflare Workers向けにビルドし、`dist/`へ配置します。通常のローカル開発・Nodeサーバー版・静的版も引き続き利用できます。共有用の `public/og.png` はコンセプトアートであり、プレイ画面のスクリーンショットではありません。
