# アピクラ 寄り道お助け隊 (`yorimichi-map`) 開発ルール・プロジェクト前提

このファイルは Antigravity がこのワークスペースで作業する際に自動で読み込むプロジェクトガイドラインです。詳細な機能要件・引き継ぎ仕様は [docs/spec.md](docs/spec.md) を参照してください。

## 1. プロダクト方針
- **名称:** アピクラ 寄り道お助け隊（管理画面でサイト名・ハッシュタグ変更可能）
- **性質:** 『ずっと真夜中でいいのに。』ファンによる非公式・個人運営のライブ遠征共有ツール（タイトル直下とフッターに非公式表記を明記）。
- **対象ツアー:** ZUTOMAYO Hall Tour 2027「アピクラ電機」LÚ.NIM.LÀL 全23会場・36公演（リリース目標: 2027-01-15 初日公演まで）。
- **UX方針:**
  - 心理的ハードルを極限まで下げる。本館ブログの内輪感や独自マスコット（`ym_mascot_image_url` 等）は持ち込まない。
  - 「旅のしおり」「余韻記録」「地元勢のおせっかい」をモード分割せず1本のシンプルなUIとコピーで表現する。

## 2. 技術構成とモジュール責務
- **実行環境:** WordPress プラグイン（PHP 8.x / Vanilla JS / CSS3）。`template_include` によるフルスクリーン表示（[templates/map-page.php](templates/map-page.php)）。
- **メインファイル:** [yorimichi-map.php](yorimichi-map.php)
- **現行モジュール（`includes/`）:**
  - `class-config.php`: 定数・許可リスト・フロントエンド設定（PHP/JSの単一ソース）
  - `class-db.php`: カスタムテーブル定義・マイグレーション・`data/tour-2027-venues.json` からの非破壊シード・Cron定義
  - `class-security.php`: IP取得・レート制限・セッション認証・エリア距離判定（`VENUE_RADIUS_KM` / `HUB_RADIUS_KM` / `HOTEL_RADIUS_KM`）
  - `class-snapshot-cache.php`: `snapshot.json` の排他ロック＋アトミック書き出し・N+1解消バッチハイドレーション
  - `class-places-client.php`: Places API (New) クライアント・日次クォータ管理・保留キュー処理
  - `class-image-storage.php`: `wp_get_image_editor()` + `maybe_exif_rotate()` による縮小・JPEG再保存（GPS EXIF除去）
  - `class-api.php`: REST API コントローラ（`yorimichi/v1`）。新モジュールへの委譲と責務分割を進める対象。

## 3. UI・デザイン規約
- **配色（Cocoon モノクロ準拠）:** `#000000` / `#ffffff` の強いコントラストを避ける。
  - 文字・主要色: `#333333` / ベース背景: `#f7f7f7` / カード・フォーム: `#fafafa` / サブ背景・ホバー: `#e9e9e9` / 通常ボタン: `#f0f0f0` / 補助グレー: `#979f9a`, `#666666` / ボーダー: `#dddddd`, `#cccccc`
- **ボタン:** 主要ボタン（`#333333` 背景 × `#f7f7f7` 文字）と通常ボタン（`#f0f0f0` 背景 × `#333333` 文字 × `#cccccc` 枠線）の2パターンのみ。
- **絵文字（Emoji）:** システム側の自動絵文字は原則禁止。シンプルなテキストと単色アイコンで構成する。
- **上部固定ドック:** JS によるスクロール連動リサイズを使わず、CSS `position: sticky` のみで固定する。
- **Google Maps / Places API:**
  - `gestureHandling: 'greedy'`（1本指操作）。
  - ピン色: 会場 `#5CC8B2`、登録済みスポット `#dc2626`、未登録POI仮ピン `#2563eb`。
  - レガシーAPI（Places API Legacy / `google.maps.Marker` / `PlacesService`）を増やさず、`Places API (New)` と `AdvancedMarkerElement` を使う。
  - ブラウザ用キーとサーバー用キー（IP制限）を分離し、日次上限ロック・キャッシュで課金ゼロを保証する。

## 4. WordPress・セキュリティ実装ルール
- `YM_DB::maybe_upgrade` は `plugins_loaded` ではなく `init`（優先度 `20`）で実行する（`$wp_rewrite` 未初期化対策）。
- 非推奨の `get_page_by_title()` は使用せず `WP_Query` を使う。
- 認証トークンは HTTP ヘッダー（`Authorization` / `X-YM-Auth-Token`）のみで受け取り、URLクエリパラメータには載せない。
- 匿名投稿（`post_anonymous`）時は公開 JSON に `user_id` や名寄せにつながる情報を絶対に含めない。
- 遠方ホテル等のプライベート位置情報は生座標を公開せず、周辺ハブ（駅・コンビニ等）へのぼかしルールに従う。
- `wp_schedule_event()` は `register_activation_hook` / `register_deactivation_hook` で管理し、フック名の整合性を保つ。
- データベーススキーマ変更時は既存データを壊さない非破壊マイグレーションを行う。
