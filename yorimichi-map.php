<?php
/**
 * Plugin Name: アピクラ 寄り道お助け隊
 * Description: ずとまよ遠征民のお助け募集掲示板・寄り道マップ・旅のしおり共有ツール（非公式ファンサイト用）
 * Version: 2.1.0
 * Author: 寄り道遠征隊
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'YM_VERSION', '2.1.0' );
define( 'YM_PLUGIN_DIR', plugin_dir_path( __FILE__ ) );
define( 'YM_PLUGIN_URL', plugin_dir_url( __FILE__ ) );

require_once YM_PLUGIN_DIR . 'includes/class-db.php';
require_once YM_PLUGIN_DIR . 'includes/class-api.php';

register_activation_hook( __FILE__, array( 'YM_DB', 'activate' ) );

add_action( 'init', array( 'YM_DB', 'maybe_upgrade' ), 20 );
add_action( 'init', 'ym_register_blog_post_type' );
add_action( 'rest_api_init', array( 'YM_API', 'register_routes' ) );
add_action( 'admin_menu', 'ym_register_admin_menus' );
add_action( 'admin_init', 'ym_register_settings' );
add_action( 'wp_enqueue_scripts', 'ym_enqueue_assets' );
add_filter( 'template_include', 'ym_override_page_template', 99 );
add_shortcode( 'yorimichi_map', 'ym_render_map_shortcode' );

function ym_render_map_shortcode() {
	return '<div id="ym-app" class="ym-container"><div style="padding:40px; text-align:center; color:#64748b;">読み込み中...</div></div>';
}

/**
 * 遠征記リンク集用カスタム投稿タイプ
 */
function ym_register_blog_post_type() {
	register_post_type(
		'ym_blog',
		array(
			'labels'       => array(
				'name'          => '遠征記リンク集',
				'singular_name' => '遠征記リンク',
				'add_new_item'  => '新しい遠征記リンクを追加',
			),
			'public'       => false,
			'show_ui'      => true,
			'menu_icon'    => 'dashicons-location-alt',
			'supports'     => array( 'title' ),
			'show_in_rest' => false,
		)
	);
}

add_action( 'add_meta_boxes', function () {
	add_meta_box( 'ym_blog_meta', '遠征記リンク詳細', 'ym_render_blog_meta_box', 'ym_blog', 'normal', 'high' );
} );

function ym_render_blog_meta_box( $post ) {
	wp_nonce_field( 'ym_save_blog_meta', 'ym_blog_meta_nonce' );
	$url      = get_post_meta( $post->ID, '_ym_blog_url', true );
	$author   = get_post_meta( $post->ID, '_ym_blog_author', true );
	$venue_id = (int) get_post_meta( $post->ID, '_ym_blog_venue_id', true );
	$is_admin = (int) get_post_meta( $post->ID, '_ym_blog_is_admin', true );
	$venues   = YM_DB::get_venues();
	?>
	<table class="form-table">
		<tr>
			<th><label for="ym_blog_url">記事URL（必須）</label></th>
			<td><input type="url" id="ym_blog_url" name="ym_blog_url" value="<?php echo esc_attr( $url ); ?>" class="regular-text" required></td>
		</tr>
		<tr>
			<th><label for="ym_blog_author">著者名・Xアカウント</label></th>
			<td><input type="text" id="ym_blog_author" name="ym_blog_author" value="<?php echo esc_attr( $author ); ?>" class="regular-text"></td>
		</tr>
		<tr>
			<th><label for="ym_blog_venue_id">対象会場</label></th>
			<td>
				<select id="ym_blog_venue_id" name="ym_blog_venue_id">
					<option value="0">全会場共通・ツアー全体</option>
					<?php foreach ( $venues as $v ) : ?>
						<option value="<?php echo esc_attr( $v['id'] ); ?>" <?php selected( $venue_id, (int) $v['id'] ); ?>>
							<?php echo esc_html( $v['name'] ); ?>
						</option>
					<?php endforeach; ?>
				</select>
			</td>
		</tr>
		<tr>
			<th>管理人記事バッジ</th>
			<td><label><input type="checkbox" name="ym_blog_is_admin" value="1" <?php checked( $is_admin, 1 ); ?>> 「管理人の遠征記」バッジを表示する</label></td>
		</tr>
	</table>
	<?php
}

add_action( 'save_post_ym_blog', function ( $post_id ) {
	if ( ! isset( $_POST['ym_blog_meta_nonce'] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['ym_blog_meta_nonce'] ) ), 'ym_save_blog_meta' ) ) {
		return;
	}
	if ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) {
		return;
	}
	if ( isset( $_POST['ym_blog_url'] ) ) {
		update_post_meta( $post_id, '_ym_blog_url', esc_url_raw( wp_unslash( $_POST['ym_blog_url'] ) ) );
	}
	if ( isset( $_POST['ym_blog_author'] ) ) {
		update_post_meta( $post_id, '_ym_blog_author', sanitize_text_field( wp_unslash( $_POST['ym_blog_author'] ) ) );
	}
	if ( isset( $_POST['ym_blog_venue_id'] ) ) {
		update_post_meta( $post_id, '_ym_blog_venue_id', absint( $_POST['ym_blog_venue_id'] ) );
	}
	update_post_meta( $post_id, '_ym_blog_is_admin', isset( $_POST['ym_blog_is_admin'] ) ? 1 : 0 );
	YM_DB::clear_cache();
} );

/**
 * 管理画面メニュー（基本設定 ＋ 運営管理・通報確認・合言葉リセット）
 */
function ym_register_admin_menus() {
	add_options_page(
		'寄り道お助け隊設定',
		'寄り道お助け隊設定',
		'manage_options',
		'ym-settings',
		'ym_render_settings_page'
	);

	add_submenu_page(
		'edit.php?post_type=ym_blog',
		'運営管理（通報・合言葉・公式枠）',
		'運営管理・通報確認',
		'manage_options',
		'ym-moderation',
		'ym_render_moderation_page'
	);
}

function ym_register_settings() {
	register_setting( 'ym_settings_group', 'ym_site_title', array( 'sanitize_callback' => 'sanitize_text_field' ) );
	register_setting( 'ym_settings_group', 'ym_hashtag', array( 'sanitize_callback' => 'sanitize_text_field' ) );
	register_setting( 'ym_settings_group', 'ym_google_maps_api_key', array( 'sanitize_callback' => 'sanitize_text_field' ) );
	register_setting( 'ym_settings_group', 'ym_admin_x_id', array( 'sanitize_callback' => 'sanitize_text_field' ) );
	register_setting( 'ym_settings_group', 'ym_main_blog_url', array( 'sanitize_callback' => 'esc_url_raw' ) );
	register_setting( 'ym_settings_group', 'ym_target_page_slug', array( 'sanitize_callback' => 'sanitize_title' ) );
	register_setting( 'ym_settings_group', 'ym_ng_words', array( 'sanitize_callback' => 'sanitize_textarea_field' ) );
	register_setting( 'ym_settings_group', 'ym_report_hide_threshold', array( 'sanitize_callback' => 'absint' ) );
}

function ym_render_settings_page() {
	?>
	<div class="wrap">
		<h1>アピクラ 寄り道お助け隊 設定</h1>
		<form method="post" action="options.php">
			<?php settings_fields( 'ym_settings_group' ); ?>
			<table class="form-table">
				<tr>
					<th>サイトタイトル</th>
					<td><input type="text" name="ym_site_title" value="<?php echo esc_attr( get_option( 'ym_site_title', 'アピクラ 寄り道お助け隊' ) ); ?>" class="regular-text"></td>
				</tr>
				<tr>
					<th>Xシェア用ハッシュタグ</th>
					<td><input type="text" name="ym_hashtag" value="<?php echo esc_attr( get_option( 'ym_hashtag', '#アピクラ寄り道お助け隊' ) ); ?>" class="regular-text"></td>
				</tr>
				<tr>
					<th>表示する固定ページのスラッグ（任意）</th>
					<td>
						<input type="text" name="ym_target_page_slug" value="<?php echo esc_attr( get_option( 'ym_target_page_slug', 'zutomayo-map' ) ); ?>" class="regular-text">
						<p class="description">固定ページ本文に <code>[yorimichi_map]</code> が貼られていれば、スラッグに関係なく自動で専用画面になります。</p>
					</td>
				</tr>
				<tr>
					<th>管理人のX（旧Twitter）ID</th>
					<td>
						@<input type="text" name="ym_admin_x_id" value="<?php echo esc_attr( ltrim( get_option( 'ym_admin_x_id', '' ), '@' ) ); ?>" class="regular-text">
					</td>
				</tr>
				<tr>
					<th>本館ブログ（遠征記）URL</th>
					<td><input type="url" name="ym_main_blog_url" value="<?php echo esc_attr( get_option( 'ym_main_blog_url', '' ) ); ?>" class="regular-text"></td>
				</tr>
				<tr>
					<th>NGワード設定（1行に1単語）</th>
					<td>
						<textarea name="ym_ng_words" rows="5" class="large-text"><?php echo esc_textarea( get_option( 'ym_ng_words', '' ) ); ?></textarea>
						<p class="description">ここで設定した単語を含む投稿・コメントは自動ブロックされます（※公式メンバー名の予約語はシステム側で自動保護されています）。</p>
					</td>
				</tr>
				<tr>
					<th>通報による自動一時非表示のしきい値</th>
					<td>
						<input type="number" name="ym_report_hide_threshold" min="1" max="20" value="<?php echo esc_attr( get_option( 'ym_report_hide_threshold', 3 ) ); ?>" class="small-text"> 件以上の通報で一時非表示
					</td>
				</tr>
				<tr>
					<th>Google Maps API キー（最後に設定）</th>
					<td>
						<input type="text" name="ym_google_maps_api_key" value="<?php echo esc_attr( get_option( 'ym_google_maps_api_key', '' ) ); ?>" class="regular-text">
					</td>
				</tr>
			</table>
			<?php submit_button(); ?>
		</form>
	</div>
	<?php
}

/**
 * 運営管理ページ（通報確認・復元・削除・合言葉リセット・公式認証マーク管理）
 */
function ym_render_moderation_page() {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}

	$notice = '';
	if ( isset( $_POST['ym_mod_action'], $_POST['_wpnonce'] ) && wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['_wpnonce'] ) ), 'ym_mod_nonce' ) ) {
		$action = sanitize_text_field( wp_unslash( $_POST['ym_mod_action'] ) );

		if ( 'reset_password' === $action && isset( $_POST['owner_id'], $_POST['new_password'] ) ) {
			$owner_id = absint( $_POST['owner_id'] );
			$new_pass = trim( sanitize_text_field( wp_unslash( $_POST['new_password'] ) ) );
			if ( mb_strlen( $new_pass ) >= 4 && mb_strlen( $new_pass ) <= 16 ) {
				YM_DB::reset_owner_password( $owner_id, $new_pass );
				$notice = '合言葉を再設定しました。';
			} else {
				$notice = 'エラー：合言葉は4〜16文字で指定してください。';
			}
		} elseif ( 'toggle_official' === $action && isset( $_POST['owner_id'] ) ) {
			YM_DB::toggle_owner_official( absint( $_POST['owner_id'] ) );
			$notice = '公式認証ステータスを切り替えました。';
		} elseif ( 'create_official_owner' === $action && isset( $_POST['official_username'], $_POST['official_password'] ) ) {
			$u = trim( sanitize_text_field( wp_unslash( $_POST['official_username'] ) ) );
			$p = trim( sanitize_text_field( wp_unslash( $_POST['official_password'] ) ) );
			if ( '' !== $u && mb_strlen( $p ) >= 4 ) {
				YM_DB::create_official_owner( $u, $p );
				$notice = '公式認証アカウントを作成しました。';
			}
		} elseif ( 'restore_item' === $action && isset( $_POST['target_type'], $_POST['target_id'] ) ) {
			YM_DB::restore_reported_item( sanitize_key( $_POST['target_type'] ), absint( $_POST['target_id'] ) );
			$notice = '通報カウントをリセットして再表示しました。';
		} elseif ( 'delete_spot' === $action && isset( $_POST['spot_id'] ) ) {
			YM_DB::delete_spot( absint( $_POST['spot_id'] ) );
			$notice = 'スポットを削除しました。';
		} elseif ( 'delete_question' === $action && isset( $_POST['question_id'] ) ) {
			YM_DB::delete_question( absint( $_POST['question_id'] ) );
			$notice = 'お助け募集を削除しました。';
		} elseif ( 'delete_plan' === $action && isset( $_POST['plan_id'] ) ) {
			YM_DB::delete_plan( absint( $_POST['plan_id'] ) );
			$notice = 'しおりプランを削除しました。';
		}
	}

	$owners    = YM_DB::get_all_owners();
	$spots     = YM_DB::get_spots_raw( 50 );
	$questions = YM_DB::get_questions_raw( 50 );
	$plans     = YM_DB::get_plans_raw( 50 );
	?>
	<div class="wrap">
		<h1>アピクラ 寄り道お助け隊 運営管理</h1>
		<?php if ( $notice ) : ?>
			<div class="notice notice-success is-dismissible"><p><?php echo esc_html( $notice ); ?></p></div>
		<?php endif; ?>

		<h2>1. 公式認証アカウントの手動発行（予約語枠）</h2>
		<form method="post" style="display:flex; gap:8px; margin-bottom:20px;">
			<?php wp_nonce_field( 'ym_mod_nonce' ); ?>
			<input type="hidden" name="ym_mod_action" value="create_official_owner">
			<input type="text" name="official_username" placeholder="公式ユーザー名（例：ACAね）" required>
			<input type="text" name="official_password" minlength="4" maxlength="16" placeholder="合言葉（4〜16文字）" required>
			<button type="submit" class="button button-primary">公式認証付きで作成</button>
		</form>

		<h2>2. 登録ユーザー管理（合言葉リセット・公式バッジ切替）</h2>
		<table class="widefat striped" style="max-width:900px; margin-bottom:24px;">
			<thead>
				<tr>
					<th>ID</th>
					<th>ユーザー名</th>
					<th>認証</th>
					<th>作成日時</th>
					<th>操作</th>
				</tr>
			</thead>
			<tbody>
				<?php if ( empty( $owners ) ) : ?>
					<tr><td colspan="5">まだ登録ユーザーはいません。</td></tr>
				<?php else : ?>
					<?php foreach ( $owners as $owner ) : ?>
						<tr>
							<td><?php echo esc_html( $owner['id'] ); ?></td>
							<td><strong><?php echo esc_html( $owner['username'] ); ?></strong></td>
							<td><?php echo (int) $owner['is_official'] ? '<span style="color:#0284c7;font-weight:bold;">公式認証済</span>' : '一般'; ?></td>
							<td><?php echo esc_html( $owner['created_at'] ); ?></td>
							<td style="display:flex; gap:8px; align-items:center;">
								<form method="post" style="display:flex; gap:4px;">
									<?php wp_nonce_field( 'ym_mod_nonce' ); ?>
									<input type="hidden" name="ym_mod_action" value="reset_password">
									<input type="hidden" name="owner_id" value="<?php echo esc_attr( $owner['id'] ); ?>">
									<input type="text" name="new_password" minlength="4" maxlength="16" placeholder="新合言葉" required style="width:120px;">
									<button type="submit" class="button">再設定</button>
								</form>
								<form method="post">
									<?php wp_nonce_field( 'ym_mod_nonce' ); ?>
									<input type="hidden" name="ym_mod_action" value="toggle_official">
									<input type="hidden" name="owner_id" value="<?php echo esc_attr( $owner['id'] ); ?>">
									<button type="submit" class="button">公式バッジ切替</button>
								</form>
							</td>
						</tr>
					<?php endforeach; ?>
				<?php endif; ?>
			</tbody>
		</table>

		<h2>3. お助け募集（直近50件・通報確認）</h2>
		<table class="widefat striped" style="margin-bottom:24px;">
			<thead><tr><th>ID</th><th>状態</th><th>内容</th><th>通報数</th><th>操作</th></tr></thead>
			<tbody>
				<?php foreach ( $questions as $q ) : ?>
					<tr style="<?php echo (int) $q['is_hidden'] ? 'background:#fef2f2;' : ''; ?>">
						<td><?php echo esc_html( $q['id'] ); ?></td>
						<td><?php echo (int) $q['is_hidden'] ? '非表示中' : ( (int) $q['is_closed'] ? '解決済' : '募集中' ); ?></td>
						<td><strong><?php echo esc_html( $q['title'] ); ?></strong><br><small><?php echo esc_html( $q['body'] ); ?></small></td>
						<td><?php echo esc_html( $q['report_count'] ); ?>件</td>
						<td style="display:flex; gap:6px;">
							<?php if ( (int) $q['report_count'] > 0 || (int) $q['is_hidden'] ) : ?>
								<form method="post">
									<?php wp_nonce_field( 'ym_mod_nonce' ); ?>
									<input type="hidden" name="ym_mod_action" value="restore_item">
									<input type="hidden" name="target_type" value="question">
									<input type="hidden" name="target_id" value="<?php echo esc_attr( $q['id'] ); ?>">
									<button type="submit" class="button">通報解除・復元</button>
								</form>
							<?php endif; ?>
							<form method="post" onsubmit="return confirm('削除しますか？');">
								<?php wp_nonce_field( 'ym_mod_nonce' ); ?>
								<input type="hidden" name="ym_mod_action" value="delete_question">
								<input type="hidden" name="question_id" value="<?php echo esc_attr( $q['id'] ); ?>">
								<button type="submit" class="button">削除</button>
							</form>
						</td>
					</tr>
				<?php endforeach; ?>
			</tbody>
		</table>

		<h2>4. 寄り道スポット（直近50件・通報確認）</h2>
		<table class="widefat striped" style="margin-bottom:24px;">
			<thead><tr><th>ID</th><th>状態</th><th>店名・メモ</th><th>通報数</th><th>操作</th></tr></thead>
			<tbody>
				<?php foreach ( $spots as $s ) : ?>
					<tr style="<?php echo (int) $s['is_hidden'] ? 'background:#fef2f2;' : ''; ?>">
						<td><?php echo esc_html( $s['id'] ); ?></td>
						<td><?php echo (int) $s['is_hidden'] ? '非表示中' : '公開中'; ?></td>
						<td><strong><?php echo esc_html( $s['place_name'] ); ?></strong><br><small><?php echo esc_html( $s['comment'] ); ?></small></td>
						<td><?php echo esc_html( $s['report_count'] ); ?>件</td>
						<td style="display:flex; gap:6px;">
							<?php if ( (int) $s['report_count'] > 0 || (int) $s['is_hidden'] ) : ?>
								<form method="post">
									<?php wp_nonce_field( 'ym_mod_nonce' ); ?>
									<input type="hidden" name="ym_mod_action" value="restore_item">
									<input type="hidden" name="target_type" value="spot">
									<input type="hidden" name="target_id" value="<?php echo esc_attr( $s['id'] ); ?>">
									<button type="submit" class="button">通報解除・復元</button>
								</form>
							<?php endif; ?>
							<form method="post" onsubmit="return confirm('削除しますか？');">
								<?php wp_nonce_field( 'ym_mod_nonce' ); ?>
								<input type="hidden" name="ym_mod_action" value="delete_spot">
								<input type="hidden" name="spot_id" value="<?php echo esc_attr( $s['id'] ); ?>">
								<button type="submit" class="button">削除</button>
							</form>
						</td>
					</tr>
				<?php endforeach; ?>
			</tbody>
		</table>

		<h2>5. 旅のしおり（直近50件・通報確認）</h2>
		<table class="widefat striped">
			<thead><tr><th>ID</th><th>コード</th><th>しおりタイトル</th><th>作成者</th><th>通報数</th><th>操作</th></tr></thead>
			<tbody>
				<?php foreach ( $plans as $p ) : ?>
					<tr style="<?php echo (int) $p['is_hidden'] ? 'background:#fef2f2;' : ''; ?>">
						<td><?php echo esc_html( $p['id'] ); ?></td>
						<td><code><?php echo esc_html( $p['share_code'] ); ?></code></td>
						<td><strong><?php echo esc_html( $p['title'] ); ?></strong></td>
						<td><?php echo esc_html( $p['owner_username'] ); ?></td>
						<td><?php echo esc_html( $p['report_count'] ); ?>件</td>
						<td style="display:flex; gap:6px;">
							<?php if ( (int) $p['report_count'] > 0 || (int) $p['is_hidden'] ) : ?>
								<form method="post">
									<?php wp_nonce_field( 'ym_mod_nonce' ); ?>
									<input type="hidden" name="ym_mod_action" value="restore_item">
									<input type="hidden" name="target_type" value="plan">
									<input type="hidden" name="target_id" value="<?php echo esc_attr( $p['id'] ); ?>">
									<button type="submit" class="button">通報解除・復元</button>
								</form>
							<?php endif; ?>
							<form method="post" onsubmit="return confirm('削除しますか？');">
								<?php wp_nonce_field( 'ym_mod_nonce' ); ?>
								<input type="hidden" name="ym_mod_action" value="delete_plan">
								<input type="hidden" name="plan_id" value="<?php echo esc_attr( $p['id'] ); ?>">
								<button type="submit" class="button">削除</button>
							</form>
						</td>
					</tr>
				<?php endforeach; ?>
			</tbody>
		</table>
	</div>
	<?php
}

function ym_is_map_page() {
	global $post;
	if ( is_singular() && $post instanceof WP_Post && has_shortcode( $post->post_content, 'yorimichi_map' ) ) {
		return true;
	}
	$slug = get_option( 'ym_target_page_slug', 'zutomayo-map' );
	return ! empty( $slug ) && is_page( $slug );
}

function ym_enqueue_assets() {
	if ( ! ym_is_map_page() ) {
		return;
	}

	wp_enqueue_style( 'ym-map-style', YM_PLUGIN_URL . 'assets/map.css', array(), YM_VERSION );

	$api_key     = trim( get_option( 'ym_google_maps_api_key', '' ) );
	$has_api_key = ! empty( $api_key );
	$deps        = array();

	if ( $has_api_key ) {
		$gmaps_url = 'https://maps.googleapis.com/maps/api/js?key=' . rawurlencode( $api_key ) . '&libraries=places&language=ja&region=JP';
		wp_enqueue_script( 'ym-google-maps', $gmaps_url, array(), null, true );
		$deps[] = 'ym-google-maps';
	}

	wp_enqueue_script( 'ym-map-script', YM_PLUGIN_URL . 'assets/map.js', $deps, YM_VERSION, true );

	$slug     = get_option( 'ym_target_page_slug', 'zutomayo-map' );
	$page_url = is_singular() ? get_permalink() : home_url( '/' . trim( $slug, '/' ) . '/' );

	wp_localize_script(
		'ym-map-script',
		'ymConfig',
		array(
			'restUrl'     => esc_url_raw( rest_url( 'yorimichi/v1/' ) ),
			'nonce'       => wp_create_nonce( 'wp_rest' ),
			'siteTitle'   => get_option( 'ym_site_title', 'アピクラ 寄り道お助け隊' ),
			'hashtag'     => get_option( 'ym_hashtag', '#アピクラ寄り道お助け隊' ),
			'adminXId'    => ltrim( get_option( 'ym_admin_x_id', '' ), '@' ),
			'mainBlogUrl' => get_option( 'ym_main_blog_url', '' ),
			'pageUrl'     => $page_url,
			'hasApiKey'   => $has_api_key,
			'serverToday' => current_time( 'Y-m-d' ),
		)
	);
}

function ym_override_page_template( $template ) {
	if ( ym_is_map_page() ) {
		$custom = YM_PLUGIN_DIR . 'templates/map-page.php';
		if ( file_exists( $custom ) ) {
			return $custom;
		}
	}
	return $template;
}