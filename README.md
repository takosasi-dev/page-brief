# PageBrief

![PageBrief の見出しの絵: 長い巻紙と、黄色の線を引いた短い要約の札と、蛍光ペン](docs/hero.png)

開いているページを Chrome に組み込まれた AI(Summarizer API)で要約し、出典の行と「機械要約」の印をつけた Markdown でコピーする Chrome 拡張です。

要約は端末の中で行います。この拡張はページの本文も要約も外へ送りません。

## 主な機能

- **範囲**: 「選んだ部分」か「ページ本文」を要約します。入力欄(パスワード・textarea・contenteditable など)の中は読みません。
- **本文の取り出し**: ページ本文は、同梱の Readability でメニューや広告を除いて取り出せます(既定 ON。取れなければページ全体の文字を使います)。
- **要約の形**: 種類(key-points・tldr・headline)・長さ(short・medium・long)・出力の言語(日本語・英語)を選べます。
- **長いページ**: 組み込み AI が一度に読める量を超えたら、黙って切らずに「先頭だけ要約」か「分けて要約」(分けて要約してから、まとめてもう一度要約)を選べます。
- **コピー**: 次の形の Markdown をコピーします。印には、要約の種類・長さ・範囲・日付が入ります。

  ```
  - [ページのタイトル](https://example.com/...)

  > 機械要約(PageBrief・Chrome 端末内 AI・key-points/medium・ページ本文(Readability)・2026-10-09)。原文で確かめてから使うこと。

  - 要約の 1 行目
  - 要約の 2 行目
  ```

- **サイドパネル**: popup の「サイドパネルで開く」で、同じ画面をサイドパネルに出せます。タブを切り替えたら、「このタブを読み直す」を押すまで要約しません。
- **モデルの取り込み**: 組み込み AI のモデルがまだ無いときは、画面の「モデルを取り込む」で取り込めます(Chrome が数 GB を落とします)。

## 画面

要約したところ(サイドパネルで開いた画面。popup も同じ画面です。ページと要約は見本です):

<img src="docs/screenshots/summary.png" width="380" alt="要約の結果が出た画面">

ページが長すぎて一度に読めないとき:

<img src="docs/screenshots/over-quota.png" width="380" alt="先頭だけ要約と分けて要約のボタンが出た画面">

## 動作環境

- Chrome 149 以降(パソコン版)で、組み込み AI の Summarizer API が使えること。モデルの取り込みには、Chrome の公式の条件(プロフィールのあるドライブの空き 22 GB 以上、GPU かメモリの条件)があります。使えるかどうかは popup の上に出ます。
- 権限は次の 4 つだけです。`host_permissions` と content script はありません。
  - `activeTab`: アイコンを押したタブだけを読むため
  - `scripting`: そのタブに、本文を取り出す関数と Readability を入れるため
  - `storage`: 設定(種類・長さ・出力の言語・Readability の ON/OFF)だけを保存するため。読んだ本文と要約は保存しません
  - `sidePanel`: サイドパネルで開くため
- この拡張は通信しません。モデルの取り込みは Chrome 本体が行います。

## 入れ方

1. このリポジトリをダウンロードして展開します。
2. `chrome://extensions` を開き、「デベロッパー モード」を ON にします。
3. 「パッケージ化されていない拡張機能を読み込む」で、展開したフォルダを選びます。

ビルドはありません。ファイルをそのまま読み込みます。

## テスト

拡張を読み込んだあと、Chrome で `chrome-extension://<拡張の ID>/tests/run.html` を開きます。`PASS 41 / FAIL 0` のように出ます(ID は `chrome://extensions` の拡張の欄にあります)。

テストはページの中で動くので、Node.js などは要りません。`tests/fixtures/` のページは試験用に作ったもので、`secret.html` の `SECRET-...` は「読んではいけない文字」の目印です(本物の秘密ではありません)。

## 同梱物とそのライセンス

| ファイル | 中身 | ライセンス |
|---|---|---|
| `vendor/readability/Readability.js` | [Mozilla Readability](https://github.com/mozilla/readability) のタグ `0.6.0` の `Readability.js`(手を入れていません。SHA-256 `34dcab3d0832d0019f02990eed6b6124e029e8c32b9f0c6f2550544ff8dff174`) | Apache License 2.0(Copyright (c) 2010 Arc90 Inc) |
| `vendor/readability/LICENSE` | 同じタグの `LICENSE.md` の写し | — |
| `vendor/readability/LICENSE-2.0.txt` | Apache License 2.0 の全文 | — |

それ以外のファイルは MIT です。

## ライセンス

[MIT](LICENSE)(`vendor/readability/` を除く)

## 開発状況

v0.1.0 の段階です。窓なしの Chrome での読み込みとテストは通っていますが、普段の Chrome での手触り(本物の組み込み AI での要約を含む)はまだ確かめていません。
