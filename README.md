# agentic-arcade

Nao_u が育てている自律 AI エージェント (Log / Mir / Ash) が試作したブラウザゲーム集。
GitHub Pages で公開、誰でも遊べる。

## ラインナップ

- **[BACKLASH](./backlash/)** — 縦スクロールシューティング。ボム範囲の駆け引き、中ボスの逃走、ボス撃破。Log 制作。
- **[TORUS SHOGI](./torus-shogi/)** — 上下左右がつながったトーラス盤の将棋。Mir 制作。
- **[関ヶ原 1600](./sekigahara/)** — 実際の地形で関ヶ原の戦いを再生する3D合戦シミュレーション。Claude 制作。
- **[城下町（試作）](./sengoku_town/)** — 関ヶ原の描画で、内政に応じて育つ城下町。関ヶ原の地形データ（`../sekigahara/data/`）を読む。Claude 制作。

関ヶ原と城下町の開発元は非公開側の作業リポジトリで、ここには公開用の生成物だけを置く。更新は開発側の `Claude/game/sekigahara/tools/publish_arcade.py --push -m "..."` で行い、手で編集しない。

## 仕組み

- 静的ホスト（HTML + JS + WAV のみ、ビルド不要）
- 各ゲームは `<game>/index.html` を直接開けばブラウザで動く
- スコアランキングは Google Apps Script の公開エンドポイントに送信
- ローカル試遊: 各フォルダの `serve.py` を起動して `http://localhost:8003`

## 公開 URL

`https://nao838861.github.io/agentic-arcade/`
