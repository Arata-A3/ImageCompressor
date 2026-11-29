# ImageCompressor

ブラウザで動く画像サイズ圧縮ツール。画像を選ぶと、形式や大きさを調整してファイルサイズを小さくし、保存できる。GitHub Pages で公開する。

開く: https://arata-a3.github.io/ImageCompressor/ （画面の下に今の版を出している。押すと変更の記録）

## できること

- 画像を何枚でも選んで、同じ設定でまとめて小さくする。選ぶボタンのほか、ドロップ・貼り付け（Ctrl+V）でも入れられる。
- 保存する形式: 「元のまま」「JPEG」「WebP」「PNG」。
  - 「元のまま」で GIF・BMP・AVIF などを入れたときは WebP で保存する（WebP で保存できないブラウザでは PNG）。
  - JPEG にすると、透明な所は白になる。
  - WebP で保存できないブラウザ（古い Safari）では、WebP を選んでも JPEG で保存する。
- 長い辺の上限（px）: これより大きい画像だけ、縦横の比を変えずに縮める。
- 目標のファイルサイズ（KB / MB 以下）: 収まる一番高い画質（0.95〜0.3）を探し、0.3 でも大きいときは画像を縮める。PNG は画質を変えられないので縮めて合わせる。
- 目標を決めていないときの JPEG / WebP の画質は 0.85。
- 形式も大きさも変わらず、元のファイルのほうが小さい（または目標以下）ときは、元のファイルをそのまま使う（一覧に「元のまま」と出る）。
- 保存: 1 枚ずつ、または ZIP でまとめて。ZIP の中で名前が重なったら「name (2).jpg」のように番号を付ける。
- 設定はこの端末に覚えておく（`localStorage` の `imagecompressor-settings`）。設定を変えると、一覧の画像を全部やり直す。
- 画像はすべて端末の中（canvas）で処理し、どこにも送らない。
- 一度開けばオフラインでも使える（サービスワーカー。保存の名前は `imagecompressor-` で始まる）。

## ファイル

| ファイル | 内容 |
|---|---|
| `index.html`・`css/style.css`・`js/app.js` | 画面と圧縮の処理 |
| `js/zip.js` | ZIP を作る（圧縮なしの格納だけ。ファイル名は UTF-8） |
| `js/version-history.js` | 版を押したときに変更の記録を開く部品 |
| `version.json` | 版と変更の記録（`js/app.js` の `APP_VERSION`、`index.html` の `?v=` とそろえる） |
| `sw.js`・`manifest.webmanifest` | オフライン用とホーム画面に追加用。版を上げたら `sw.js` の `CACHE` の番号も上げる |
| `icon.svg`・`icon-192.png`・`icon-512.png`・`apple-touch-icon.png` | アイコン（PNG は `icon.svg` から書き出し。apple-touch-icon は角丸なし） |
