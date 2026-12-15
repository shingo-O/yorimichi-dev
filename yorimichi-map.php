<?php
/**
 * Plugin Name: Yorimichi Map
 * Description: ずとまよ遠征民のための寄り道共有マップ＆遠征記ハブプラグイン
 * Version: 1.2.0
 * Author: O
 * Requires PHP: 8.0
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'YM_VERSION', '1.2.0' );
define( 'YM_PATH', plugin_dir_path( __FILE__ ) );
define( 'YM_URL', plugin_dir_url( __FILE__ ) );

require_once YM_PATH . 'includes/class-db.php';
require_once YM_PATH . 'includes/class-api.php';

register_activation_hook( __FILE__, array( 'YM_DB', 'activate' ) );
add_action( 'init', array( 'YM_DB', 'maybe_upgrade' ), 20 );
add_action( 'rest_api_init', array( 'YM_API', 'register_routes' ) );
add_action( 'init', 'ym_register_post_types' );
add_action( 'add_meta_boxes', 'ym_add_meta_boxes' );
add_action( 'save_post', 'ym_handle_save_post_meta' );
add_action( 'admin_menu', 'ym_add_settings_menu' );
add_action( 'admin_init', 'ym_register_settings' );
add_shortcode( 'yorimichi_map', 'ym_render_map_shortcode' );
add_filter( 'template_include', 'ym_override_fullscreen_template', 99 );

function ym_register_post_types() {
	register_post_type(
		'ym_venue',
		array(
			'labels'    => array(
				'name'          => '寄り道マップ：会場',
				'singular_name' => '会場',
				'add_new_item'  => '新規会場を追加',
				'edit_item'     => '会場情報を編集',
			),
			'public'    => false,
			'show_ui'   => true,
			'menu_icon' => 'dashicons-location-alt',
			'supports'  => array( 'title' ),
		)
	);

	register_post_type(
		'ym_blog',
		array(
			'labels'    => array(
				'name'          => '寄り道マップ：遠征記',
				'singular_name' => '遠征記リンク',
				'add_new_item'  => '新規遠征記リンクを追加',
				'edit_item'     => '遠征記リンクを編集',
			),
			'public'    => false,
			'show_ui'   => true,
			'menu_icon' => 'dashicons-book-alt',
			'supports'  => array( 'title' ),
		)
	);
}

function ym_add_meta_boxes() {
	add_meta_box( 'ym_venue_meta', '会場詳細データ（地図・デフォルト表示判定用）', 'ym_render_venue_meta_box', 'ym_venue', 'normal', 'high' );
	add_meta_box( 'ym_blog_meta', '遠征記リンク詳細（XのDM申請登録）', 'ym_render_blog_meta_box', 'ym_blog', 'normal', 'high' );
}

function ym_render_venue_meta_box( WP_Post \$post ) {
	wp_nonce_field( 'ym_save_meta', 'ym_meta_nonce' );

	$tour        = get_post_meta($post->ID, '_ym_tour', true ) ?: 'アピクラ電機 2027';
	$prefecture  = get_post_meta($post->ID, '_ym_prefecture', true );
	$dates       = get_post_meta($post->ID, '_ym_dates', true );
	$event_dates = get_post_meta($post->ID, '_ym_event_dates', true );
	$lat         = get_post_meta($post->ID, '_ym_lat', true );
	$lng         = get_post_meta($post->ID, '_ym_lng', true );
	?>
	<table class="form-table">
		<tr><th>ツアー名</th><td><input type="text" name="ym_tour" value="<?php echo esc_attr( \$tour ); ?>" class="regular-text"></td></tr>
		<tr><th>都道府県</th><td><input type="text" name="ym_prefecture" value="<?php echo esc_attr( \$prefecture ); ?>" placeholder="例：広島県"></td></tr>
		<tr><th>表示用日程</th><td><input type="text" name="ym_dates" value="<?php echo esc_attr( \$dates ); ?>" class="regular-text" placeholder="例：2027/01/26-27, 03/04-05"></td></tr>
		<tr>
			<th>判定用開催日（YYYY-MM-DD）</th>
			<td>
				<input type="text" name="ym_event_dates" value="<?php echo esc_attr( \$event_dates ); ?>" class="large-text" placeholder="例：2027-01-26,2027-01-27">
				<p class="description">カンマ区切りで全開催日を入力すると、当日・前日の自動表示判定に使われます。</p>
			</td>
		</tr>
		<tr><th>緯度 (lat)</th><td><input type="text" name="ym_lat" value="<?php echo esc_attr( \$lat ); ?>" placeholder="例：34.3892200"></td></tr>
		<tr><th>経度 (lng)</th><td><input type="text" name="ym_lng" value="<?php echo esc_attr( \$lng ); ?>" placeholder="例：132.4534500"></td></tr>
	</table>
	<?php
}

function ym_render_blog_meta_box( WP_Post \$post ) {
	wp_nonce_field( 'ym_save_meta', 'ym_meta_nonce' );

	\$selected_venue_id = (int) get_post_meta( $post->ID, '_ym_venue_id', true );$blog_url          = get_post_meta( $post->ID, '_ym_blog_url', true );$author            = get_post_meta( $post->ID, '_ym_author', true );$is_admin          = get_post_meta( $post->ID, '_ym_is_admin', true );$venues            = get_posts(
		array(
			'post_type'   => 'ym_venue',
			'numberposts' => -1,
			'orderby'     => 'ID',
			'order'       => 'ASC',
		)
	);
	?>
	<table class="form-table">
		<tr>
			<th>対象会場</th>
			<td>
				<select name="ym_venue_id">
					<option value="0">-- 全会場共通 / 未指定 --</option>
					<?php foreach ( $venues as$venue ) : ?>
						<option value="<?php echo esc_attr( \$venue->ID ); ?>" <?php selected( $selected_venue_id,$venue->ID ); ?>>
							<?php echo esc_html( \$venue->post_title ); ?>
						</option>
					<?php endforeach; ?>
				</select>
			</td>
		</tr>
		<tr><th>記事URL</th><td><input type="url" name="ym_blog_url" value="<?php echo esc_url( \$blog_url ); ?>" class="large-text" placeholder="https://..."></td></tr>
		<tr><th>著者名 / XのID</th><td><input type="text" name="ym_author" value="<?php echo esc_attr( \$author ); ?>" class="regular-text" placeholder="例：@xxxx / 寄り道遠征隊"></td></tr>
		<tr><th>管理人記事バッジ</th><td><label><input type="checkbox" name="ym_is_admin" value="1" <?php checked( \$is_admin, '1' ); ?>> 「👑 管理人の遠征記」バッジを付ける</label></td></tr>
	</table>
	<?php
}

function ym_handle_save_post_meta( int \$post_id ) {
	if ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) {
		return;
	}
	if ( ! isset( $_POST['ym_meta_nonce'] ) \vert{}\vert{} ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['ym_meta_nonce'] ) ), 'ym_save_meta' ) ) {
		return;
	}
	if ( ! current_user_can( 'edit_post', \$post_id ) ) {
		return;
	}

	$post_type = get_post_type($post_id );
	if ( 'ym_venue' === $post_type ) {$fields = array(
			'_ym_tour'        => 'ym_tour',
			'_ym_prefecture'  => 'ym_prefecture',
			'_ym_dates'       => 'ym_dates',
			'_ym_event_dates' => 'ym_event_dates',
			'_ym_lat'         => 'ym_lat',
			'_ym_lng'         => 'ym_lng',
		);
		foreach ( \$fields as $meta_key =>$post_key ) {
			if ( isset( $_POST[$post_key ] ) ) {
				update_post_meta( $post_id,$meta_key, sanitize_text_field( wp_unslash( $_POST[$post_key ] ) ) );
			}
		}
		YM_API::rebuild_snapshot_json();
	} elseif ( 'ym_blog' === \$post_type ) {
		if ( isset( \$_POST['ym_venue_id'] ) ) {
			update_post_meta( $post_id, '_ym_venue_id', absint($_POST['ym_venue_id'] ) );
		}
		if ( isset( \$_POST['ym_blog_url'] ) ) {
			update_post_meta( $post_id, '_ym_blog_url', esc_url_raw( wp_unslash($_POST['ym_blog_url'] ) ) );
		}
		if ( isset( \$_POST['ym_author'] ) ) {
			update_post_meta( $post_id, '_ym_author', sanitize_text_field( wp_unslash($_POST['ym_author'] ) ) );
		}
		update_post_meta( $post_id, '_ym_is_admin', isset($_POST['ym_is_admin'] ) ? '1' : '0' );
		YM_API::rebuild_snapshot_json();
	}
}

function ym_add_settings_menu() {
	add_options_page( '寄り道マップ設定', '寄り道マップ設定', 'manage_options', 'ym-settings', 'ym_render_settings_page' );
}

function ym_register_settings() {
	register_setting( 'ym_settings_group', 'ym_site_title', 'sanitize_text_field' );
	register_setting( 'ym_settings_group', 'ym_google_maps_api_key', 'sanitize_text_field' );
	register_setting( 'ym_settings_group', 'ym_admin_x_id', 'sanitize_text_field' );
	register_setting( 'ym_settings_group', 'ym_main_blog_url', 'esc_url_raw' );
	register_setting( 'ym_settings_group', 'ym_hashtag', 'sanitize_text_field' );
}

function ym_render_settings_page() {
	if ( isset( \$_POST['ym_rebuild_cache'] ) && check_admin_referer( 'ym_rebuild_cache_action' ) ) {
		YM_API::rebuild_snapshot_json();
		echo '<div class="notice notice-success"><p>JSONキャッシュを再生成しました。</p></div>';
	}
	?>
	<div class="wrap">
		<h1>アピクラ 寄り道お助け隊 設定</h1>
		<p>固定ページにショートコード <code>[yorimichi_map]</code> を貼り付けるとマップが表示されます。</p>
		<form method="post" action="options.php">
			<?php settings_fields( 'ym_settings_group' ); ?>
			<table class="form-table">
				<tr>
					<th>サイトタイトル</th>
					<td><input type="text" name="ym_site_title" value="<?php echo esc_attr( get_option( 'ym_site_title', 'アピクラ 寄り道お助け隊' ) ); ?>" class="regular-text"></td>
				</tr>
				<tr>
					<th>Google Maps API キー</th>
					<td><input type="text" name="ym_google_maps_api_key" value="<?php echo esc_attr( get_option( 'ym_google_maps_api_key' ) ); ?>" class="regular-text"></td>
				</tr>
				<tr>
					<th>管理人 X (Twitter) ID</th>
					<td><input type="text" name="ym_admin_x_id" value="<?php echo esc_attr( get_option( 'ym_admin_x_id' ) ); ?>" placeholder="@なしで入力"></td>
				</tr>
				<tr>
					<th>本館ブログ導線URL</th>
					<td><input type="url" name="ym_main_blog_url" value="<?php echo esc_url( get_option( 'ym_main_blog_url', home_url( '/' ) ) ); ?>" class="regular-text"></td>
				</tr>
				<tr>
					<th>Xシェア用ハッシュタグ</th>
					<td><input type="text" name="ym_hashtag" value="<?php echo esc_attr( get_option( 'ym_hashtag', '#ずとまよ #寄り道お助け隊' ) ); ?>" class="regular-text"></td>
				</tr>
			</table>
			<?php submit_button(); ?>
		</form>
		<hr>
		<form method="post">
			<?php wp_nonce_field( 'ym_rebuild_cache_action' ); ?>
			<input type="hidden" name="ym_rebuild_cache" value="1">
			<?php submit_button( '高速JSONキャッシュを手動再生成する', 'secondary' ); ?>
		</form>
	</div>
	<?php
}

function ym_render_map_shortcode() {
	\$api_key = get_option( 'ym_google_maps_api_key', '' );

	wp_enqueue_style( 'ym-map-css', YM_URL . 'assets/map.css', array(), YM_VERSION );

	if ( ! empty( \$api_key ) ) {
		wp_enqueue_script(
			'google-maps-api',
			'https://maps.googleapis.com/maps/api/js?key=' . rawurlencode( \$api_key ) . '&libraries=places,marker&language=ja&region=JP&loading=async',
			array(),
			null,
			array(
				'in_footer' => true,
				'strategy'  => 'async',
			)
		);
	}

	wp_enqueue_script( 'ym-map-js', YM_URL . 'assets/map.js', array(), YM_VERSION, true );

	\$cache_info = YM_API::ensure_snapshot_json();

	wp_localize_script(
		'ym-map-js',
		'ymConfig',
		array(
			'siteTitle'   => get_option( 'ym_site_title', 'アピクラ 寄り道お助け隊' ),
			'restUrl'     => esc_url_raw( rest_url( 'yorimichi/v1/' ) ),
			'snapshotUrl' => \$cache_info['snapshot_url'],
			'cacheDirUrl' => \$cache_info['cache_dir_url'],
			'nonce'       => wp_create_nonce( 'wp_rest' ),
			'hasApiKey'   => ! empty( \$api_key ),
			'isAdmin'     => current_user_can( 'manage_options' ),
			'adminXId'    => get_option( 'ym_admin_x_id', '' ),
			'mainBlogUrl' => get_option( 'ym_main_blog_url', home_url( '/' ) ),
			'hashtag'     => get_option( 'ym_hashtag', '#ずとまよ #寄り道お助け隊' ),
			'pageUrl'     => get_permalink(),
			'serverToday' => wp_date( 'Y-m-d' ),
		)
	);

	return '<div id="ym-app" class="ym-container">読み込み中...</div>';
}

function ym_override_fullscreen_template( string \$template ): string {
	if ( ! is_page() ) {
		return \$template;
	}

	global \$post;
	if ( ! $post \vert{}\vert{} ! has_shortcode( $post->post_content, 'yorimichi_map' ) ) {
		return \$template;
	}

	\$custom_template = YM_PATH . 'templates/map-page.php';
	return file_exists( \$custom_template ) ? $custom_template :$template;
}