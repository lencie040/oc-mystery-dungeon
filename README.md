# オリキャラ不思議のダンジョン

ブラウザで遊べるターン制ローグライク。GitHub Pages でそのまま動きます（ビルド不要）。

- キャラデータ・独自技・タイプ相性はスプレッドシートから `tools/build_data.py` で `js/data.js` に変換
- イラストは [oc_zukan/illust](https://github.com/lencie040/oc_zukan/tree/main/illust) から読み込み、無いキャラは漢字1文字で表示
- three.js による3D表示(キャラは2Dイラストを板として表示)。設定で2D表示・低画質にも切替可
- 効果音とBGMはWebAudioでその場で合成(音声ファイルなし)
- 特性: シートの説明文を `js/abilities.js` で解析してダンジョン用効果に変換(対戦専用のものは置換)
- ボス戦: 最上階(10F以上は中間階にも中ボス)。ボスの指定は `js/boss.js` の `BOSS_OVERRIDE` で変更可能
- 難易度 Lv1（初心者向け）〜 Lv6（ガチでやばい）
- セーブはブラウザ内（localStorage）。セーブコードで別端末に引き継ぎ可能

## データ更新
```
python3 tools/build_data.py
```

## ファイル構成
- `js/moves.js` 技データ（ポケダン技 + シート技の自動解析、習得表生成）
- `js/rules.js` 難易度・ダンジョン・道具・ワナ・タイプ相性
- `js/engine.js` マップ生成・戦闘・AI・ターン進行
- `js/itemart.js` 道具アイコン(Canvasで描画。未識別は名前の色の「？」付き)
- `js/render3d.js` 3D描画・エフェクト・タイトル背景
- `js/audio.js` 効果音・BGM合成
- `js/boss.js` ボス戦(アリーナ生成・予告攻撃・フェーズ)
- `js/ui.js` 画面・2D描画・入力
- `js/save.js` セーブ・セーブコード
