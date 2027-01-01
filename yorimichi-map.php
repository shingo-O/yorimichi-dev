<?php
/**
 * Plugin Name: Yorimichi Map
 * Description: ずとまよ遠征民のための寄り道共有マップ＆遠征記ハブプラグイン
 * Version: 2.0.0
 * Author: O
 * Requires PHP: 8.0
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'YM_VERSION', '2.0.0' );
define( 'YM_PATH', plugin_dir_path( __FILE__ ) );
define( 'YM_URL', plugin_dir_url( __FILE__ ) );

// 必須ファイル
require_once YM_PATH . 'includes/class-db.php';
require_once YM_PATH . 'includes/class-api.php';

// 責務分離モジュール（v2.0.0以降で順次配置・存在時のみ読み込み）
$ym_optional_modules = array(
	'includes/class-config.php',
	'includes/class-security.php',
	'includes/class-snapshot-cache.php',
	'includes/class-places-client.php',
	'includes/class-image-storage.php',
	'includes/class-hof-prep.php',
);
foreach ( $ym_optional_modules as $ym_rel_path ) {
	$ym_full_path = YM_PATH . $ym_rel_path;
	if ( file_exists( $ym_full_path ) ) {
		require_once $ym_full_path;
	}
}
unset( $ym_optional_modules, $ym_rel_path, $ym_full_path );

register_activation_hook( __FILE__, 'ym_plugin_activate' );
register_deactivation_hook( __FILE__, 'ym_plugin_deactivate' );

add_action( 'init', array( 'YM_DB', 'maybe_upgrade' ), 20 );
add_action( 'init', 'ym_register_post_types' );
add_action( 'rest_api_init', array( 'YM_API', 'register_routes' ) );
add_action( 'add_meta_boxes', 'ym_add_meta_boxes' );
add_action( 'save_post', 'ym_handle_save_post_meta' );
add_action( 'admin_menu', 'ym_add_settings_menu' );
add_action( 'admin_init', 'ym_register_settings' );
add_action( 'admin_enqueue_scripts', 'ym_enqueue_admin_assets' );
add_action( 'admin_post_ym_admin_action', 'ym_handle_admin_post_action' );
add_action( 'admin_post_ym_delete_user_action', 'ym_handle_admin_delete_user' );
add_shortcode( 'yorimichi_map', 'ym_render_map_shortcode' );
add_filter( 'template_include', 'ym_override_fullscreen_template', 99 );
add_filter( 'pre_get_document_title', 'ym_filter_fullscreen_document_title', 99 );

if ( class_exists( 'YM_Places_Client' ) && method_exists( 'YM_Places_Client', 'process_pending_spots_cron' ) ) {
	$ym_pending_hook = class_exists( 'YM_DB' ) ? YM_DB::CRON_PENDING : 'ym_process_pending_spots';
	add_action( $ym_pending_hook, array( 'YM_Places_Client', 'process_pending_spots_cron' ) );
	unset( $ym_pending_hook );
}
if ( class_exists( 'YM_DB' ) && method_exists( 'YM_DB', 'run_daily_cleanup' ) ) {
	add_action( YM_DB::CRON_CLEANUP, array( 'YM_DB', 'run_daily_cleanup' ) );
}

/* ==========================================================================
   移行互換ヘルパー（v2.0.0新クラス優先、未配置時は現行v1.2.2クラスへフォールバック）
   ========================================================================== */

function ym_rebuild_snapshot(): void {
	if ( class_exists( 'YM_Snapshot_Cache' ) && method_exists( 'YM_Snapshot_Cache', 'rebuild' ) ) {
		YM_Snapshot_Cache::rebuild();
		return;
	}
	if ( class_exists( 'YM_API' ) && method_exists( 'YM_API', 'rebuild_snapshot_json' ) ) {
		YM_API::rebuild_snapshot_json();
	}
}

function ym_ensure_snapshot(): array {
	if ( class_exists( 'YM_Snapshot_Cache' ) && method_exists( 'YM_Snapshot_Cache', 'ensure_snapshot' ) ) {
		return YM_Snapshot_Cache::ensure_snapshot();
	}
	if ( class_exists( 'YM_API' ) && method_exists( 'YM_API', 'ensure_snapshot_json' ) ) {
		return YM_API::ensure_snapshot_json();
	}
	return array(
		'snapshot_url'  => '',
		'cache_dir_url' => '',
	);
}

function ym_get_admin_per_page(): int {
	if ( class_exists( 'YM_Config' ) && defined( 'YM_Config::ADMIN_LIST_PER_PAGE' ) ) {
		return (int) YM_Config::ADMIN_LIST_PER_PAGE;
	}
	return 50;
}

function ym_get_browser_maps_key(): string {
	$key = trim( (string) get_option( 'ym_google_maps_browser_api_key', '' ) );
	if ( '' === $key ) {
		$key = trim( (string) get_option( 'ym_google_maps_api_key', '' ) );
	}
	return $key;
}

function ym_get_server_maps_key(): string {
	$key = trim( (string) get_option( 'ym_google_maps_server_api_key', '' ) );
	if ( '' === $key ) {
		$key = trim( (string) get_option( 'ym_google_maps_api_key', '' ) );
	}
	return $key;
}

function ym_get_category_options(): array {
	// 既存v1.2.2キーと新設計キーを両方許容し、編集保存時の意図しない上書きを防ぐ
	return array(
		'ramen'       => 'ラーメン・麺類',
		'local_food'  => '名物・ご当地 (local_food)',
		'meibutsu'    => '名物・ご当地 (meibutsu)',
		'cafe'        => 'カフェ・喫茶',
		'food'        => 'ご飯・居酒屋 (food)',
		'dining'      => 'ご飯・居酒屋 (dining)',
		'meal'        => 'ご飯・居酒屋 (meal)',
		'sightseeing' => '観光・暇つぶし (sightseeing)',
		'sight'       => '観光・暇つぶし (sight)',
		'other'       => 'その他',
	);
}

function ym_get_time_slot_options(): array {
	return array(
		'anytime'     => '終日・いつでも',
		'morning'     => '朝',
		'lunch'       => '昼',
		'before_live' => '開演前（昼〜夕方）',
		'just_before' => '開場直前・サクッと',
		'after_live'  => '終演後（夜）',
		'night'       => '夜・宿泊',
	);
}

function ym_get_spot_type_options(): array {
	return array(
		'yorimichi' => '今回の寄り道',
		'past'      => '過去遠征の推し店',
		'local'     => '地元民のおすすめ',
		'answer'    => 'お助け募集への回答',
		'chain'     => '定番チェーン',
	);
}

function ym_build_safe_options_list( array $base, string $current ): array {
	if ( '' !== $current && ! array_key_exists( $current, $base ) ) {
		$base[ $current ] = $current . '（現行値）';
	}
	return $base;
}

function ym_sanitize_url_http( $raw ): string {
	$url = trim( (string) $raw );
	if ( '' === $url ) {
		return '';
	}
	return esc_url_raw( $url, array( 'http', 'https' ) );
}

function ym_sanitize_legal_url( $raw ): string {
	$url = trim( (string) $raw );
	if ( '' === $url ) {
		return '';
	}
	if ( str_starts_with( $url, '/' ) && ! str_starts_with( $url, '//' ) ) {
		return esc_url_raw( $url );
	}
	return esc_url_raw( $url, array( 'http', 'https' ) );
}

function ym_sanitize_daily_api_limit( $raw ): int {
	$val = absint( $raw );
	if ( $val < 50 ) {
		return 300;
	}
	return min( 5000, $val );
}

function ym_sanitize_approval_mode( $raw ): string {
	$mode = sanitize_key( (string) $raw );
	return in_array( $mode, array( 'instant', 'manual' ), true ) ? $mode : 'instant';
}

function ym_validate_event_dates_csv( string $raw ): string {
	$parts = preg_split( '/[\s,、]+/u', trim( $raw ) );
	if ( ! is_array( $parts ) ) {
		return '';
	}
	$valid = array();
	foreach ( $parts as $d ) {
		if ( '' === $d ) {
			continue;
		}
		if ( preg_match( '/^(\d{4})-(\d{2})-(\d{2})$/', $d, $m ) ) {
			if ( checkdate( (int) $m[2], (int) $m[3], (int) $m[1] ) ) {
				$valid[] = $d;
			}
		}
	}
	return implode( ',', array_values( array_unique( $valid ) ) );
}

function ym_validate_time_hhmm( string $raw ): ?string {
	$val = trim( $raw );
	if ( '' === $val ) {
		return '';
	}
	if ( preg_match( '/^(\d{1,2}):(\d{2})$/', $val, $m ) ) {
		$h = (int) $m[1];
		$i = (int) $m[2];
		if ( $h >= 0 && $h <= 23 && $i >= 0 && $i <= 59 ) {
			return sprintf( '%02d:%02d', $h, $i );
		}
	}
	return null;
}

function ym_validate_coord( $raw, float $min, float $max ): ?string {
	$val = trim( (string) $raw );
	if ( '' === $val ) {
		return '';
	}
	if ( ! is_numeric( $val ) ) {
		return null;
	}
	$num = (float) $val;
	if ( $num < $min || $num > $max ) {
		return null;
	}
	return sprintf( '%.7f', $num );
}

function ym_validate_hubs_json( string $raw ): ?string {
	$val = trim( $raw );
	if ( '' === $val ) {
		return '';
	}
	$decoded = json_decode( $val, true );
	if ( ! is_array( $decoded ) ) {
		return null;
	}
	$clean = array();
	foreach ( $decoded as $row ) {
		if ( ! is_array( $row ) ) {
			continue;
		}
		$name = trim( sanitize_text_field( (string) ( $row['name'] ?? '' ) ) );
		$lat  = ym_validate_coord( $row['lat'] ?? '', -90.0, 90.0 );
		$lng  = ym_validate_coord( $row['lng'] ?? '', -180.0, 180.0 );
		if ( '' !== $name && null !== $lat && '' !== $lat && null !== $lng && '' !== $lng ) {
			$clean[] = array(
				'name' => $name,
				'lat'  => (float) $lat,
				'lng'  => (float) $lng,
			);
		}
	}
	$encoded = wp_json_encode( $clean, JSON_UNESCAPED_UNICODE );
	return is_string( $encoded ) ? $encoded : '';
}

function ym_set_admin_notice( string $type, string $message ): void {
	$allowed = in_array( $type, array( 'success', 'error', 'warning', 'info' ), true ) ? $type : 'info';
	set_transient(
		'ym_admin_notice_' . get_current_user_id(),
		array(
			'type'    => $allowed,
			'message' => $message,
		),
		60
	);
}

function ym_pop_admin_notice(): ?array {
	$key    = 'ym_admin_notice_' . get_current_user_id();
	$notice = get_transient( $key );
	if ( is_array( $notice ) && ! empty( $notice['message'] ) ) {
		delete_transient( $key );
		return $notice;
	}
	return null;
}

/* ==========================================================================
   ライフサイクル（有効化・無効化・Cron登録）
   ========================================================================== */

function ym_plugin_activate(): void {
	wp_clear_scheduled_hook( 'ym_process_pending_spots_cron' );
	if ( class_exists( 'YM_DB' ) && method_exists( 'YM_DB', 'activate' ) ) {
		YM_DB::activate();
	}

	ym_rebuild_snapshot();
}

function ym_plugin_deactivate(): void {
	wp_clear_scheduled_hook( 'ym_process_pending_spots_cron' );
	if ( class_exists( 'YM_DB' ) && method_exists( 'YM_DB', 'deactivate' ) ) {
		YM_DB::deactivate();
	}
}

/* ==========================================================================
   カスタム投稿タイプ・メタボックス
   ========================================================================== */

function ym_register_post_types(): void {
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

function ym_add_meta_boxes(): void {
	add_meta_box( 'ym_venue_meta', '会場詳細データ（地図・デフォルト表示・距離判定用）', 'ym_render_venue_meta_box', 'ym_venue', 'normal', 'high' );
	add_meta_box( 'ym_blog_meta', '遠征記リンク詳細（XのDM申請登録）', 'ym_render_blog_meta_box', 'ym_blog', 'normal', 'high' );
}

function ym_render_venue_meta_box( WP_Post $post ): void {
	wp_nonce_field( 'ym_save_meta', 'ym_meta_nonce' );

	$tour        = get_post_meta( $post->ID, '_ym_tour', true ) ?: 'アピクラ電機 2027';
	$prefecture  = (string) get_post_meta( $post->ID, '_ym_prefecture', true );
	$dates       = (string) get_post_meta( $post->ID, '_ym_dates', true );
	$event_dates = (string) get_post_meta( $post->ID, '_ym_event_dates', true );
	$lat         = (string) get_post_meta( $post->ID, '_ym_lat', true );
	$lng         = (string) get_post_meta( $post->ID, '_ym_lng', true );
	$open_time   = get_post_meta( $post->ID, '_ym_open_time', true ) ?: '17:00';
	$start_time  = get_post_meta( $post->ID, '_ym_start_time', true ) ?: '18:00';
	$hubs_json   = (string) get_post_meta( $post->ID, '_ym_hubs_json', true );
	?>
	<table class="form-table">
		<tr><th>ツアー名</th><td><input type="text" name="ym_tour" value="<?php echo esc_attr( $tour ); ?>" class="regular-text"></td></tr>
		<tr><th>都道府県</th><td><input type="text" name="ym_prefecture" value="<?php echo esc_attr( $prefecture ); ?>" placeholder="例：広島県"></td></tr>
		<tr><th>表示用日程</th><td><input type="text" name="ym_dates" value="<?php echo esc_attr( $dates ); ?>" class="regular-text" placeholder="例：2027/01/26-27, 03/04-05"></td></tr>
		<tr>
			<th>判定用開催日（YYYY-MM-DD）</th>
			<td>
				<input type="text" name="ym_event_dates" value="<?php echo esc_attr( $event_dates ); ?>" class="large-text" placeholder="例：2027-01-26,2027-01-27">
				<p class="description">カンマ区切りで実在する日付（YYYY-MM-DD）のみ保存されます。</p>
			</td>
		</tr>
		<tr><th>開場時間</th><td><input type="text" name="ym_open_time" value="<?php echo esc_attr( $open_time ); ?>" placeholder="例：17:00"></td></tr>
		<tr><th>開演時間</th><td><input type="text" name="ym_start_time" value="<?php echo esc_attr( $start_time ); ?>" placeholder="例：18:00"></td></tr>
		<tr><th>緯度 (lat)</th><td><input type="text" name="ym_lat" value="<?php echo esc_attr( $lat ); ?>" placeholder="例：34.3892200"> <span class="description">（-90〜90）</span></td></tr>
		<tr><th>経度 (lng)</th><td><input type="text" name="ym_lng" value="<?php echo esc_attr( $lng ); ?>" placeholder="例：132.4534500"> <span class="description">（-180〜180）</span></td></tr>
		<tr>
			<th>主要駅・空港ハブ（JSON）</th>
			<td>
				<textarea name="ym_hubs_json" rows="3" class="large-text code" placeholder='[{"name":"広島駅","lat":34.3976,"lng":132.4754}]'><?php echo esc_textarea( $hubs_json ); ?></textarea>
				<p class="description">任意。設定すると距離判定エリアに主要駅・空港周辺が自動追加されます（不正JSON時は既存値を保持）。</p>
			</td>
		</tr>
	</table>
	<?php
}

function ym_render_blog_meta_box( WP_Post $post ): void {
	wp_nonce_field( 'ym_save_meta', 'ym_meta_nonce' );

	$selected_venue_id = (int) get_post_meta( $post->ID, '_ym_venue_id', true );
	$blog_url          = (string) get_post_meta( $post->ID, '_ym_blog_url', true );
	$author            = (string) get_post_meta( $post->ID, '_ym_author', true );
	$is_admin          = (string) get_post_meta( $post->ID, '_ym_is_admin', true );
	$venues            = get_posts(
		array(
			'post_type'   => 'ym_venue',
			'numberposts' => -1,
			'orderby'     => 'menu_order ID',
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
					<?php foreach ( $venues as $venue ) : ?>
						<option value="<?php echo esc_attr( (string) $venue->ID ); ?>" <?php selected( $selected_venue_id, (int) $venue->ID ); ?>>
							<?php echo esc_html( $venue->post_title ); ?>
						</option>
					<?php endforeach; ?>
				</select>
			</td>
		</tr>
		<tr><th>記事URL</th><td><input type="url" name="ym_blog_url" value="<?php echo esc_url( $blog_url ); ?>" class="large-text" placeholder="https://..."></td></tr>
		<tr><th>著者名 / XのID</th><td><input type="text" name="ym_author" value="<?php echo esc_attr( $author ); ?>" class="regular-text" placeholder="例：@xxxx / 寄り道遠征隊"></td></tr>
		<tr><th>管理人記事バッジ</th><td><label><input type="checkbox" name="ym_is_admin" value="1" <?php checked( $is_admin, '1' ); ?>> 「管理人の遠征記」バッジを付ける</label></td></tr>
	</table>
	<?php
}

function ym_handle_save_post_meta( int $post_id ): void {
	if ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) {
		return;
	}
	if ( wp_is_post_revision( $post_id ) || wp_is_post_autosave( $post_id ) ) {
		return;
	}
	if ( ! isset( $_POST['ym_meta_nonce'] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['ym_meta_nonce'] ) ), 'ym_save_meta' ) ) {
		return;
	}
	if ( ! current_user_can( 'edit_post', $post_id ) ) {
		return;
	}

	$post_type = get_post_type( $post_id );
	if ( 'ym_venue' === $post_type ) {
		foreach ( array( '_ym_tour' => 'ym_tour', '_ym_prefecture' => 'ym_prefecture', '_ym_dates' => 'ym_dates' ) as $meta_key => $post_key ) {
			if ( isset( $_POST[ $post_key ] ) ) {
				update_post_meta( $post_id, $meta_key, sanitize_text_field( wp_unslash( $_POST[ $post_key ] ) ) );
			}
		}

		if ( isset( $_POST['ym_event_dates'] ) ) {
			$dates_clean = ym_validate_event_dates_csv( sanitize_text_field( wp_unslash( $_POST['ym_event_dates'] ) ) );
			update_post_meta( $post_id, '_ym_event_dates', $dates_clean );
		}

		if ( isset( $_POST['ym_open_time'] ) ) {
			$open = ym_validate_time_hhmm( sanitize_text_field( wp_unslash( $_POST['ym_open_time'] ) ) );
			if ( null !== $open ) {
				update_post_meta( $post_id, '_ym_open_time', $open );
			}
		}

		if ( isset( $_POST['ym_start_time'] ) ) {
			$start = ym_validate_time_hhmm( sanitize_text_field( wp_unslash( $_POST['ym_start_time'] ) ) );
			if ( null !== $start ) {
				update_post_meta( $post_id, '_ym_start_time', $start );
			}
		}

		if ( isset( $_POST['ym_lat'] ) ) {
			$lat = ym_validate_coord( wp_unslash( $_POST['ym_lat'] ), -90.0, 90.0 );
			if ( null !== $lat ) {
				update_post_meta( $post_id, '_ym_lat', $lat );
			}
		}

		if ( isset( $_POST['ym_lng'] ) ) {
			$lng = ym_validate_coord( wp_unslash( $_POST['ym_lng'] ), -180.0, 180.0 );
			if ( null !== $lng ) {
				update_post_meta( $post_id, '_ym_lng', $lng );
			}
		}

		if ( isset( $_POST['ym_hubs_json'] ) ) {
			$hubs = ym_validate_hubs_json( (string) wp_unslash( $_POST['ym_hubs_json'] ) );
			if ( null !== $hubs ) {
				update_post_meta( $post_id, '_ym_hubs_json', $hubs );
			}
		}

		ym_rebuild_snapshot();
	} elseif ( 'ym_blog' === $post_type ) {
		if ( isset( $_POST['ym_venue_id'] ) ) {
			$vid = absint( $_POST['ym_venue_id'] );
			if ( 0 === $vid || 'ym_venue' === get_post_type( $vid ) ) {
				update_post_meta( $post_id, '_ym_venue_id', $vid );
			}
		}
		if ( isset( $_POST['ym_blog_url'] ) ) {
			update_post_meta( $post_id, '_ym_blog_url', ym_sanitize_url_http( wp_unslash( $_POST['ym_blog_url'] ) ) );
		}
		if ( isset( $_POST['ym_author'] ) ) {
			update_post_meta( $post_id, '_ym_author', sanitize_text_field( wp_unslash( $_POST['ym_author'] ) ) );
		}
		update_post_meta( $post_id, '_ym_is_admin', isset( $_POST['ym_is_admin'] ) ? '1' : '0' );
		ym_rebuild_snapshot();
	}
}

/* ==========================================================================
   管理画面メニュー・設定登録・アセット読込
   ========================================================================== */

function ym_add_settings_menu(): void {
	add_options_page( '寄り道マップ設定', '寄り道マップ設定', 'manage_options', 'ym-settings', 'ym_render_settings_page' );
}

function ym_register_settings(): void {
	register_setting( 'ym_settings_group', 'ym_site_title', 'sanitize_text_field' );
	register_setting( 'ym_settings_group', 'ym_google_maps_browser_api_key', 'sanitize_text_field' );
	register_setting( 'ym_settings_group', 'ym_google_maps_server_api_key', 'sanitize_text_field' );
	register_setting( 'ym_settings_group', 'ym_google_maps_map_id', 'sanitize_text_field' );
	register_setting( 'ym_settings_group', 'ym_daily_api_limit', 'ym_sanitize_daily_api_limit' );
	register_setting( 'ym_settings_group', 'ym_image_approval_mode', 'ym_sanitize_approval_mode' );
	register_setting( 'ym_settings_group', 'ym_admin_x_id', 'sanitize_text_field' );
	register_setting( 'ym_settings_group', 'ym_main_blog_url', 'ym_sanitize_url_http' );
	register_setting( 'ym_settings_group', 'ym_terms_url', 'ym_sanitize_legal_url' );
	register_setting( 'ym_settings_group', 'ym_privacy_url', 'ym_sanitize_legal_url' );
	register_setting( 'ym_settings_group', 'ym_hashtag', 'sanitize_text_field' );
	register_setting( 'ym_settings_group', 'ym_abuse_notify_email', 'sanitize_email' );
	register_setting(
		'ym_settings_group',
		'ym_report_notify_enabled',
		static fn( $val ) => ! empty( $val ) ? '1' : '0'
	);
	register_setting(
		'ym_settings_group',
		'ym_ng_words',
		static fn( $val ) => class_exists( 'YM_API' ) && method_exists( 'YM_API', 'sanitize_ng_words_option' )
			? YM_API::sanitize_ng_words_option( (string) $val )
			: sanitize_textarea_field( (string) $val )
	);
	register_setting( 'ym_settings_group', 'ym_turnstile_site_key', 'sanitize_text_field' );
	register_setting( 'ym_settings_group', 'ym_turnstile_secret_key', 'sanitize_text_field' );
}

/**
 * テスト用種まきデータ投入・削除の許可環境判定（本番環境では常に false）
 */
function ym_is_test_seeding_allowed(): bool {
	if ( defined( 'YM_ALLOW_TEST_SEED' ) && true === YM_ALLOW_TEST_SEED ) {
		return true;
	}
	if ( function_exists( 'wp_get_environment_type' ) && in_array( wp_get_environment_type(), array( 'local', 'development', 'staging' ), true ) ) {
		return true;
	}
	$host = strtolower( (string) wp_parse_url( home_url( '/' ), PHP_URL_HOST ) );
	if ( '' === $host ) {
		return false;
	}
	if ( in_array( $host, array( 'localhost', '127.0.0.1' ), true ) ) {
		return true;
	}
	return str_ends_with( $host, '.dev' ) || str_starts_with( $host, 'dev.' ) || str_contains( $host, '.dev.' );
}

function ym_enqueue_admin_assets( string $hook_suffix ): void {
	if ( 'settings_page_ym-settings' !== $hook_suffix ) {
		return;
	}
	wp_enqueue_style( 'ym-admin-css', YM_URL . 'assets/admin.css', array(), YM_VERSION );
	wp_enqueue_script( 'ym-admin-js', YM_URL . 'assets/admin.js', array(), YM_VERSION, true );
}

/* ==========================================================================
   管理画面POST処理（admin-post.php / PRGパターン）
   ========================================================================== */

function ym_table_has_column( string $table, string $column ): bool {
	global $wpdb;
	$cols = $wpdb->get_col( $wpdb->prepare( "SHOW COLUMNS FROM `{$table}` LIKE %s", $column ) );
	return ! empty( $cols );
}

function ym_delete_spot_image_if_any( int $spot_id ): void {
	global $wpdb;
	$table = $wpdb->prefix . 'ym_spots';
	if ( ! ym_table_has_column( $table, 'image_url' ) ) {
		return;
	}
	$image_url = (string) $wpdb->get_var( $wpdb->prepare( "SELECT image_url FROM {$table} WHERE id = %d", $spot_id ) );
	if ( '' !== $image_url && class_exists( 'YM_Image_Storage' ) && method_exists( 'YM_Image_Storage', 'delete_by_url' ) ) {
		YM_Image_Storage::delete_by_url( $image_url );
	}
}

function ym_handle_admin_delete_user(): void {
	if ( ! current_user_can( 'manage_options' ) ) {
		wp_die( '権限がありません。', 403 );
	}
	check_admin_referer( 'ym_delete_user_action' );

	$user_id    = absint( $_POST['ym_delete_user_id'] ?? 0 );
	$user_q     = sanitize_text_field( (string) ( $_POST['ym_user_q'] ?? '' ) );
	$user_paged = max( 1, absint( $_POST['ym_user_paged'] ?? 1 ) );
	$tab        = sanitize_key( (string) ( $_POST['ym_tab'] ?? 'spots' ) );

	if ( $user_id <= 0 ) {
		ym_set_admin_notice( 'error', '削除対象のユーザーIDが不正です。' );
	} elseif ( class_exists( 'YM_API' ) && method_exists( 'YM_API', 'delete_user_account_by_id' ) ) {
		$res = YM_API::delete_user_account_by_id( $user_id );
		if ( is_wp_error( $res ) ) {
			ym_set_admin_notice( 'error', 'アカウント削除に失敗しました: ' . $res->get_error_message() );
		} else {
			$uname = (string) ( $res['username'] ?? (string) $user_id );
			ym_set_admin_notice( 'success', 'アカウント（ID: ' . $uname . '）を削除し、公開データを更新しました。' );
		}
	} else {
		ym_set_admin_notice( 'error', '削除処理クラス（YM_API）が読み込まれていません。' );
	}

	$redirect_args = array(
		'page'          => 'ym-settings',
		'ym_tab'        => $tab,
		'ym_user_paged' => $user_paged,
	);
	if ( '' !== $user_q ) {
		$redirect_args['ym_user_q'] = $user_q;
	}
	wp_safe_redirect( add_query_arg( $redirect_args, admin_url( 'options-general.php' ) ) . '#ym-admin-users-section' );
	exit;
}

function ym_handle_admin_post_action(): void {
	if ( ! current_user_can( 'manage_options' ) ) {
		wp_die( '権限がありません。', 403 );
	}
	check_admin_referer( 'ym_admin_action_nonce' );

	global $wpdb;
	$p      = $wpdb->prefix;
	$action = sanitize_key( (string) ( $_POST['ym_action'] ?? '' ) );
	$tab    = sanitize_key( (string) ( $_POST['ym_tab'] ?? 'spots' ) );
	$filter = sanitize_key( (string) ( $_POST['ym_filter'] ?? 'all' ) );
	$paged  = max( 1, absint( $_POST['paged'] ?? 1 ) );

	$valid_tabs = array( 'spots', 'questions', 'reports', 'plans', 'abuse', 'images' );
	if ( ! in_array( $tab, $valid_tabs, true ) ) {
		$tab = 'spots';
	}

	switch ( $action ) {
		case 'restore_ng_preset':
			if ( class_exists( 'YM_API' ) && method_exists( 'YM_API', 'get_default_ng_words_preset' ) ) {
				$preset = implode( "\n", YM_API::get_default_ng_words_preset() );
				update_option( 'ym_ng_words', $preset );
				ym_set_admin_notice( 'success', 'NGワードの初期プリセット（' . count( YM_API::get_default_ng_words_preset() ) . '語）を復元しました。' );
			}
			break;

		case 'test_ng_words':
			$sample = sanitize_textarea_field( (string) ( $_POST['ym_ng_test_text'] ?? '' ) );
			if ( '' === trim( $sample ) ) {
				ym_set_admin_notice( 'error', 'テストする文章を入力してください。' );
			} elseif ( class_exists( 'YM_API' ) && method_exists( 'YM_API', 'test_ng_words_text' ) ) {
				$res = YM_API::test_ng_words_text( $sample );
				if ( ! empty( $res['blocked'] ) ) {
					ym_set_admin_notice( 'error', 'NGワード判定テスト結果: 【ブロック対象】一致ワード: ' . implode( ' / ', (array) $res['matched'] ) );
				} else {
					ym_set_admin_notice( 'success', 'NGワード判定テスト結果: 【通過OK】一致するNGワードはありませんでした。' );
				}
			}
			break;

		case 'delete_image_only':
			$img_type = sanitize_key( (string) ( $_POST['target_type'] ?? '' ) );
			$img_id   = absint( $_POST['target_id'] ?? 0 );
			if ( in_array( $img_type, array( 'spot', 'report' ), true ) && $img_id > 0 ) {
				$tbl     = 'spot' === $img_type ? "{$p}ym_spots" : "{$p}ym_spot_reports";
				$img_url = (string) $wpdb->get_var( $wpdb->prepare( "SELECT image_url FROM {$tbl} WHERE id = %d", $img_id ) );
				if ( '' !== $img_url ) {
					ym_delete_image_file_if_present( $img_url );
				}
				$wpdb->update( $tbl, array( 'image_url' => '' ), array( 'id' => $img_id ), array( '%s' ), array( '%d' ) );
				ym_rebuild_snapshot();
				ym_set_admin_notice( 'success', "画像（{$img_type} #{$img_id}）を削除し、キャッシュを再生成しました。" );
			}
			break;

		case 'hide_image_post':
			$img_type = sanitize_key( (string) ( $_POST['target_type'] ?? '' ) );
			$img_id   = absint( $_POST['target_id'] ?? 0 );
			if ( in_array( $img_type, array( 'spot', 'report' ), true ) && $img_id > 0 ) {
				$tbl = 'spot' === $img_type ? "{$p}ym_spots" : "{$p}ym_spot_reports";
				$wpdb->update( $tbl, array( 'is_hidden' => 1 ), array( 'id' => $img_id ), array( '%d' ), array( '%d' ) );
				ym_rebuild_snapshot();
				ym_set_admin_notice( 'success', "投稿（{$img_type} #{$img_id}）を非表示確定し、キャッシュを再生成しました。" );
			}
			break;

		case 'clear_legacy_api_key':
			delete_option( 'ym_google_maps_api_key' );
			ym_set_admin_notice( 'success', '旧共用キー（ym_google_maps_api_key）を削除しました。以降はブラウザ用・サーバー用の2キーで運用されます。' );
			break;

		case 'seed_tour_venues':
			$db_ver = defined( 'YM_DB::DB_VERSION' ) ? YM_DB::DB_VERSION : '0';
			if ( version_compare( $db_ver, '2.0.0', '<' ) ) {
				ym_set_admin_notice( 'error', '現在の class-db.php は v2.0.0 未満のため、手動会場の強制削除を防ぐために実行を中止しました。先に v2.0.0 の class-db.php と data/tour-2027-venues.json を配置してください。' );
			} elseif ( method_exists( 'YM_DB', 'seed_venues_from_json' ) ) {
				$res = YM_DB::seed_venues_from_json();
				ym_rebuild_snapshot();
				if ( ! empty( $res['error'] ) ) {
					ym_set_admin_notice( 'error', $res['error'] );
				} else {
					ym_set_admin_notice( 'success', '2027ツアー会場マスターを非破壊で同期しました（新規: ' . (int) ( $res['inserted'] ?? 0 ) . '件 / 更新: ' . (int) ( $res['updated'] ?? 0 ) . '件）。' );
				}
			} else {
				ym_set_admin_notice( 'error', 'YM_DB::seed_venues_from_json() が見つかりません。' );
			}
			break;

		case 'refresh_venue_coords':
			$lock_key = 'ym_venue_coords_sync_lock';
			if ( get_transient( $lock_key ) ) {
				ym_set_admin_notice( 'error', '会場座標の再取得を実行中です。多重送信防止のため少し待ってから再度お試しください。' );
				break;
			}
			if ( ! class_exists( 'YM_Places_Client' ) || ! method_exists( 'YM_Places_Client', 'refresh_tour_venue_coordinates' ) ) {
				ym_set_admin_notice( 'error', 'YM_Places_Client::refresh_tour_venue_coordinates() が見つかりません。' );
				break;
			}
			set_transient( $lock_key, '1', 30 );
			$mode    = sanitize_key( wp_unslash( $_POST['ym_venue_coords_mode'] ?? 'dry_run' ) );
			$dry_run = ( 'apply' !== $mode );
			$report  = YM_Places_Client::refresh_tour_venue_coordinates( $dry_run );
			delete_transient( $lock_key );

			if ( ! empty( $report['error'] ) ) {
				ym_set_admin_notice( 'error', (string) $report['error'] );
				break;
			}
			set_transient( 'ym_venue_coords_report_' . get_current_user_id(), $report, 30 * MINUTE_IN_SECONDS );
			$sum = $report['summary'] ?? array();
			if ( $dry_run ) {
				ym_set_admin_notice(
					'success',
					sprintf(
						'全%d会場の座標ドライランを完了しました（更新候補: %d件 / 変化なし: %d件 / 要確認スキップ: %d件 / 失敗: %d件）。DBは未更新です。',
						(int) ( $sum['total'] ?? 0 ),
						(int) ( $sum['updated'] ?? 0 ),
						(int) ( $sum['unchanged'] ?? 0 ),
						(int) ( $sum['review_skip'] ?? 0 ),
						(int) ( $sum['failed'] ?? 0 )
					)
				);
			} else {
				ym_set_admin_notice(
					'success',
					sprintf(
						'全%d会場の座標を再取得しDB・キャッシュを更新しました（更新済: %d件 / 変化なし: %d件 / 要確認スキップ: %d件 / 失敗: %d件）。',
						(int) ( $sum['total'] ?? 0 ),
						(int) ( $sum['updated'] ?? 0 ),
						(int) ( $sum['unchanged'] ?? 0 ),
						(int) ( $sum['review_skip'] ?? 0 ),
						(int) ( $sum['failed'] ?? 0 )
					)
				);
			}
			break;

		case 'send_test_abuse_email':
			$to = sanitize_email( (string) get_option( 'ym_abuse_notify_email', '' ) );
			if ( '' === $to || ! is_email( $to ) ) {
				ym_set_admin_notice( 'error', '通報通知先メールアドレスが未設定または不正です。先に設定を保存してください。' );
				break;
			}
			$site_title = trim( (string) get_option( 'ym_site_title', 'アピクラ 寄り道お助けマップ' ) );
			$subject    = sprintf( '[%s] 通報通知メール テスト送信', $site_title );
			$body       = implode(
				"\n",
				array(
					'これは通報自動一時非表示通知の疎通確認テストメールです。',
					'送信日時: ' . wp_date( 'Y-m-d H:i:s T' ),
					'管理画面: ' . admin_url( 'options-general.php?page=ym-settings&ym_tab=abuse#ym-all-posts' ),
				)
			);
			$sent = wp_mail( $to, $subject, $body );
			if ( $sent ) {
				ym_set_admin_notice( 'success', 'テストメールを送信しました（宛先: ' . $to . '）。' );
			} else {
				error_log( '[yorimichi-map] Failed to send test abuse notification email.' );
				ym_set_admin_notice( 'error', 'テストメールの送信に失敗しました。サーバーのメール送信設定をご確認ください。' );
			}
			break;

		case 'seed_test_chains':
			if ( ! ym_is_test_seeding_allowed() ) {
				wp_die( '本番環境のためテスト用データ機能は無効化されています。', 403 );
			}
			if ( method_exists( 'YM_DB', 'seed_test_chain_spots' ) ) {
				$count = (int) YM_DB::seed_test_chain_spots();
				ym_rebuild_snapshot();
				ym_set_admin_notice( 'success', 'テスト用チェーン店を ' . $count . ' 件登録しました（登録済み店舗はスキップ）。' );
			} else {
				ym_set_admin_notice( 'warning', 'YM_DB::seed_test_chain_spots() は現在の class-db.php に定義されていません。' );
			}
			break;

		case 'delete_test_chains':
			if ( ! ym_is_test_seeding_allowed() ) {
				wp_die( '本番環境のためテスト用データ機能は無効化されています。', 403 );
			}
			if ( method_exists( 'YM_DB', 'delete_test_chain_spots' ) ) {
				$deleted = (int) YM_DB::delete_test_chain_spots();
				ym_rebuild_snapshot();
				ym_set_admin_notice( 'success', 'テスト用チェーン店データを ' . $deleted . ' 件削除しました。' );
			} else {
				ym_set_admin_notice( 'warning', 'YM_DB::delete_test_chain_spots() は現在の class-db.php に定義されていません。' );
			}
			break;

		case 'seed_chain_spots':
			$seed_venue_id = absint( $_POST['seed_venue_id'] ?? 0 );
			if ( $seed_venue_id <= 0 ) {
				ym_set_admin_notice( 'error', '種まき対象の会場を選択してください。' );
				break;
			}
			if ( '' === ym_get_server_maps_key() ) {
				ym_set_admin_notice( 'error', 'サーバー用 Google Maps API キーが未設定です。' );
				break;
			}
			$res = YM_API::seed_chain_spots_for_venue( $seed_venue_id );
			if ( is_wp_error( $res ) ) {
				ym_set_admin_notice( 'error', $res->get_error_message() );
			} else {
				ym_set_admin_notice( 'success', '選択会場の周辺から ' . (int) $res . ' 件の定番店舗を登録しました。' );
			}
			break;

		case 'edit_spot':
			$id     = absint( $_POST['item_id'] ?? 0 );
			$subact = sanitize_key( (string) ( $_POST['sub_action'] ?? 'save' ) );
			if ( $id <= 0 ) {
				ym_set_admin_notice( 'error', '対象IDが不正です。' );
				break;
			}
			if ( 'delete' === $subact ) {
				ym_delete_spot_image_if_any( $id );
				if ( method_exists( 'YM_API', 'delete_spot_completely' ) && YM_API::delete_spot_completely( $id ) ) {
					ym_set_admin_notice( 'success', '寄り道スポット（ID:' . $id . '）を削除しました。' );
				} else {
					$wpdb->delete( "{$p}ym_spots", array( 'id' => $id ), array( '%d' ) );
					$wpdb->delete( "{$p}ym_spot_reports", array( 'spot_id' => $id ), array( '%d' ) );
					$wpdb->delete( "{$p}ym_plan_items", array( 'spot_id' => $id ), array( '%d' ) );
					ym_rebuild_snapshot();
					ym_set_admin_notice( 'success', '寄り道スポット（ID:' . $id . '）を削除しました。' );
				}
			} else {
				$lat = ym_validate_coord( wp_unslash( $_POST['lat'] ?? '0' ), -90.0, 90.0 );
				$lng = ym_validate_coord( wp_unslash( $_POST['lng'] ?? '0' ), -180.0, 180.0 );
				if ( null === $lat || null === $lng ) {
					ym_set_admin_notice( 'error', '緯度（-90〜90）または経度（-180〜180）の値が不正です。' );
					break;
				}
				$wpdb->update(
					"{$p}ym_spots",
					array(
						'venue_id'       => absint( $_POST['venue_id'] ?? 0 ),
						'spot_type'      => sanitize_key( (string) ( $_POST['spot_type'] ?? 'yorimichi' ) ),
						'category'       => sanitize_key( (string) ( $_POST['category'] ?? 'other' ) ),
						'time_slot'      => sanitize_key( (string) ( $_POST['time_slot'] ?? 'anytime' ) ),
						'place_name'     => mb_substr( sanitize_text_field( (string) wp_unslash( $_POST['place_name'] ?? '' ) ), 0, 150 ),
						'address'        => mb_substr( sanitize_text_field( (string) wp_unslash( $_POST['address'] ?? '' ) ), 0, 255 ),
						'business_hours' => mb_substr( sanitize_text_field( (string) wp_unslash( $_POST['business_hours'] ?? '' ) ), 0, 255 ),
						'lat'            => ( '' === $lat ) ? 0.0 : (float) $lat,
						'lng'            => ( '' === $lng ) ? 0.0 : (float) $lng,
						'comment'        => sanitize_textarea_field( (string) wp_unslash( $_POST['comment'] ?? '' ) ),
						'nickname'       => mb_substr( sanitize_text_field( (string) wp_unslash( $_POST['nickname'] ?? '名無しの遠征民' ) ), 0, 60 ),
						'is_hidden'      => isset( $_POST['is_hidden'] ) ? 1 : 0,
					),
					array( 'id' => $id ),
					array( '%d', '%s', '%s', '%s', '%s', '%s', '%s', '%f', '%f', '%s', '%s', '%d' ),
					array( '%d' )
				);
				ym_rebuild_snapshot();
				ym_set_admin_notice( 'success', '寄り道スポット（ID:' . $id . '）を更新しました。' );
			}
			break;

		case 'edit_question':
			$id     = absint( $_POST['item_id'] ?? 0 );
			$subact = sanitize_key( (string) ( $_POST['sub_action'] ?? 'save' ) );
			if ( $id <= 0 ) {
				ym_set_admin_notice( 'error', '対象IDが不正です。' );
				break;
			}
			if ( 'delete' === $subact ) {
				$wpdb->delete( "{$p}ym_questions", array( 'id' => $id ), array( '%d' ) );
				$wpdb->delete( "{$p}ym_spot_reports", array( 'question_id' => $id ), array( '%d' ) );
				ym_rebuild_snapshot();
				ym_set_admin_notice( 'success', 'お助け募集（ID:' . $id . '）を削除しました。' );
			} else {
				$wpdb->update(
					"{$p}ym_questions",
					array(
						'venue_id'  => absint( $_POST['venue_id'] ?? 0 ),
						'category'  => sanitize_key( (string) ( $_POST['category'] ?? 'other' ) ),
						'time_slot' => sanitize_key( (string) ( $_POST['time_slot'] ?? 'before_live' ) ),
						'title'     => mb_substr( sanitize_text_field( (string) wp_unslash( $_POST['title'] ?? '' ) ), 0, 120 ),
						'body'      => sanitize_textarea_field( (string) wp_unslash( $_POST['body'] ?? '' ) ),
						'nickname'  => mb_substr( sanitize_text_field( (string) wp_unslash( $_POST['nickname'] ?? '名無しの遠征民' ) ), 0, 60 ),
						'is_closed' => isset( $_POST['is_closed'] ) ? 1 : 0,
						'is_hidden' => isset( $_POST['is_hidden'] ) ? 1 : 0,
					),
					array( 'id' => $id ),
					array( '%d', '%s', '%s', '%s', '%s', '%s', '%d', '%d' ),
					array( '%d' )
				);
				ym_rebuild_snapshot();
				ym_set_admin_notice( 'success', 'お助け募集（ID:' . $id . '）を更新しました。' );
			}
			break;

		case 'edit_report':
			$id     = absint( $_POST['item_id'] ?? 0 );
			$subact = sanitize_key( (string) ( $_POST['sub_action'] ?? 'save' ) );
			if ( $id <= 0 ) {
				ym_set_admin_notice( 'error', '対象IDが不正です。' );
				break;
			}
			if ( 'delete' === $subact ) {
				$wpdb->delete( "{$p}ym_spot_reports", array( 'id' => $id ), array( '%d' ) );
				ym_rebuild_snapshot();
				ym_set_admin_notice( 'success', 'コメント・回答（ID:' . $id . '）を削除しました。' );
			} else {
				$wpdb->update(
					"{$p}ym_spot_reports",
					array(
						'comment'   => sanitize_textarea_field( (string) wp_unslash( $_POST['comment'] ?? '' ) ),
						'nickname'  => mb_substr( sanitize_text_field( (string) wp_unslash( $_POST['nickname'] ?? '名無しの遠征民' ) ), 0, 60 ),
						'is_hidden' => isset( $_POST['is_hidden'] ) ? 1 : 0,
					),
					array( 'id' => $id ),
					array( '%s', '%s', '%d' ),
					array( '%d' )
				);
				ym_rebuild_snapshot();
				ym_set_admin_notice( 'success', 'コメント・回答（ID:' . $id . '）を更新しました。' );
			}
			break;

		case 'edit_plan':
			$id     = absint( $_POST['item_id'] ?? 0 );
			$subact = sanitize_key( (string) ( $_POST['sub_action'] ?? 'save' ) );
			if ( $id <= 0 ) {
				ym_set_admin_notice( 'error', '対象IDが不正です。' );
				break;
			}
			$plan_share_code = (string) $wpdb->get_var( $wpdb->prepare( "SELECT share_code FROM {$p}ym_plans WHERE id = %d", $id ) );
			if ( 'delete' === $subact ) {
				$wpdb->delete( "{$p}ym_plans", array( 'id' => $id ), array( '%d' ) );
				$wpdb->delete( "{$p}ym_plan_items", array( 'plan_id' => $id ), array( '%d' ) );
				$wpdb->delete( "{$p}ym_likes", array( 'target_type' => 'plan', 'target_id' => $id ), array( '%s', '%d' ) );
				$wpdb->delete( "{$p}ym_abuse_reports", array( 'target_type' => 'plan', 'target_id' => $id ), array( '%s', '%d' ) );
				if ( '' !== $plan_share_code && class_exists( 'YM_Snapshot_Cache' ) ) {
					YM_Snapshot_Cache::delete_shiori_json( $plan_share_code );
				}
				ym_rebuild_snapshot();
				ym_set_admin_notice( 'success', '旅のしおり（ID:' . $id . '）を削除しました。' );
			} else {
				$start_date = ym_validate_event_dates_csv( sanitize_text_field( (string) wp_unslash( $_POST['start_date'] ?? '' ) ) );
				$start_one  = '' !== $start_date ? explode( ',', $start_date )[0] : '';
				$max_days   = class_exists( 'YM_Config' ) ? YM_Config::SHIORI_MAX_DAYS : 7;
				$is_public  = isset( $_POST['is_public'] ) ? 1 : 0;
				$is_hidden  = isset( $_POST['is_hidden'] ) ? 1 : 0;
				$wpdb->update(
					"{$p}ym_plans",
					array(
						'venue_id'       => absint( $_POST['venue_id'] ?? 0 ),
						'title'          => mb_substr( sanitize_text_field( (string) wp_unslash( $_POST['title'] ?? '' ) ), 0, 120 ),
						'start_date'     => $start_one,
						'days_count'     => max( 1, min( $max_days, absint( $_POST['days_count'] ?? 1 ) ) ),
						'owner_username' => mb_substr( sanitize_text_field( (string) wp_unslash( $_POST['owner_username'] ?? 'ゲスト遠征民' ) ), 0, 60 ),
						'note'           => sanitize_textarea_field( (string) wp_unslash( $_POST['note'] ?? '' ) ),
						'is_public'      => $is_public,
						'is_hidden'      => $is_hidden,
						'updated_at'     => current_time( 'mysql' ),
					),
					array( 'id' => $id ),
					array( '%d', '%s', '%s', '%d', '%s', '%s', '%d', '%d', '%s' ),
					array( '%d' )
				);
				if ( '' !== $plan_share_code && class_exists( 'YM_Snapshot_Cache' ) && ( ! $is_public || $is_hidden ) ) {
					YM_Snapshot_Cache::delete_shiori_json( $plan_share_code );
				}
				ym_rebuild_snapshot();
				ym_set_admin_notice( 'success', '旅のしおり（ID:' . $id . '）を更新しました。' );
			}
			break;

		case 'moderate':
			$m_type   = sanitize_key( (string) ( $_POST['target_type'] ?? '' ) );
			$m_id     = absint( $_POST['target_id'] ?? 0 );
			$m_action = sanitize_key( (string) ( $_POST['moderate_action'] ?? '' ) );
			if ( method_exists( 'YM_API', 'moderate_content' ) && YM_API::moderate_content( $m_type, $m_id, $m_action ) ) {
				$msg = ( 'hide' === $m_action ) ? '対象コンテンツを非表示に確定しました。' : '通報を解除し、対象コンテンツを復元しました。';
				ym_set_admin_notice( 'success', $msg );
			} else {
				ym_set_admin_notice( 'error', 'モデレーション操作に失敗しました。' );
			}
			break;

		case 'rebuild_cache':
			ym_rebuild_snapshot();
			ym_set_admin_notice( 'success', '高速JSONキャッシュを再生成しました。' );
			break;

		case 'clear_place_cache':
			if ( method_exists( 'YM_API', 'clear_all_place_detail_transients' ) ) {
				YM_API::clear_all_place_detail_transients();
				ym_set_admin_notice( 'success', '地図アイコン詳細キャッシュをすべて削除しました。' );
			}
			break;

		case 'repair_hours':
			if ( method_exists( 'YM_API', 'repair_incomplete_spot_hours' ) ) {
				$repaired = (int) YM_API::repair_incomplete_spot_hours();
				ym_set_admin_notice( 'success', $repaired . '件のスポットの営業時間を修復しました。' );
			}
			break;

		default:
			ym_set_admin_notice( 'error', '未対応の操作です。' );
			break;
	}

	$redirect_url = add_query_arg(
		array(
			'page'      => 'ym-settings',
			'ym_tab'    => $tab,
			'ym_filter' => $filter,
			'paged'     => $paged,
		),
		admin_url( 'options-general.php' )
	) . '#ym-all-posts';

	wp_safe_redirect( $redirect_url );
	exit;
}

/* ==========================================================================
   管理画面描画ヘルパー＆本体
   ========================================================================== */

function ym_render_admin_pagination( int $total, int $per_page, int $paged, string $tab, string $filter ): void {
	$total_pages = (int) ceil( $total / max( 1, $per_page ) );
	if ( $total_pages <= 1 ) {
		return;
	}
	$base = add_query_arg(
		array(
			'page'      => 'ym-settings',
			'ym_tab'    => $tab,
			'ym_filter' => $filter,
			'paged'     => '%#%',
		),
		admin_url( 'options-general.php' )
	) . '#ym-all-posts';

	echo '<div class="tablenav"><div class="tablenav-pages">';
	echo wp_kses_post(
		(string) paginate_links(
			array(
				'base'      => $base,
				'format'    => '',
				'current'   => $paged,
				'total'     => $total_pages,
				'prev_text' => '&laquo;',
				'next_text' => '&raquo;',
			)
		)
	);
	echo '</div></div>';
}

function ym_render_hidden_action_fields( string $action, string $tab, string $filter, int $paged ): void {
	wp_nonce_field( 'ym_admin_action_nonce' );
	?>
	<input type="hidden" name="action" value="ym_admin_action">
	<input type="hidden" name="ym_action" value="<?php echo esc_attr( $action ); ?>">
	<input type="hidden" name="ym_tab" value="<?php echo esc_attr( $tab ); ?>">
	<input type="hidden" name="ym_filter" value="<?php echo esc_attr( $filter ); ?>">
	<input type="hidden" name="paged" value="<?php echo esc_attr( (string) $paged ); ?>">
	<?php
}

function ym_render_settings_page(): void {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}

	global $wpdb;
	$p          = $wpdb->prefix;
	$per_page   = ym_get_admin_per_page();
	$active_tab = sanitize_key( (string) ( $_GET['ym_tab'] ?? 'spots' ) );
	$filter     = sanitize_key( (string) ( $_GET['ym_filter'] ?? 'all' ) );
	$paged      = max( 1, absint( $_GET['paged'] ?? 1 ) );
	$offset     = ( $paged - 1 ) * $per_page;

	if ( ! in_array( $active_tab, array( 'spots', 'questions', 'reports', 'plans', 'abuse', 'images' ), true ) ) {
		$active_tab = 'spots';
	}

	$notice = ym_pop_admin_notice();

	$venues = get_posts(
		array(
			'post_type'   => 'ym_venue',
			'numberposts' => -1,
			'orderby'     => 'menu_order ID',
			'order'       => 'ASC',
		)
	);

	$legacy_key  = trim( (string) get_option( 'ym_google_maps_api_key', '' ) );
	$browser_key = trim( (string) get_option( 'ym_google_maps_browser_api_key', '' ) );
	$server_key  = trim( (string) get_option( 'ym_google_maps_server_api_key', '' ) );
	$map_id      = trim( (string) get_option( 'ym_google_maps_map_id', '' ) );

	$cat_options       = ym_get_category_options();
	$slot_options      = ym_get_time_slot_options();
	$spot_type_options = ym_get_spot_type_options();

	$count_spots     = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$p}ym_spots" );
	$count_questions = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$p}ym_questions" );
	$count_reports   = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$p}ym_spot_reports" );
	$count_plans     = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$p}ym_plans" );

	$abuse_all    = method_exists( 'YM_API', 'get_abuse_reports_summary' ) ? (array) YM_API::get_abuse_reports_summary() : array();
	$count_abuse  = count( $abuse_all );
	$count_images = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$p}ym_spots WHERE image_url <> ''" )
		+ (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$p}ym_spot_reports WHERE image_url <> ''" );

	$type_labels = array(
		'question'   => 'お助け募集',
		'spot'       => 'スポット情報',
		'spot_image' => '投稿画像',
		'report'     => 'コメント・回答',
		'plan'       => '公開しおり',
	);

	$admin_post_url = admin_url( 'admin-post.php' );
	?>
	<div class="wrap ym-admin-wrap">
		<h1>寄り道お助けマップ 設定・データ管理</h1>
		<p>固定ページにショートコード <code>[yorimichi_map]</code> を貼り付けるとマップが表示されます。</p>

		<?php if ( $notice ) : ?>
			<div class="notice notice-<?php echo esc_attr( $notice['type'] ); ?> is-dismissible">
				<p><?php echo esc_html( $notice['message'] ); ?></p>
			</div>
		<?php endif; ?>

		<?php if ( '' !== $legacy_key ) : ?>
			<div class="notice notice-warning">
				<p>
					<strong>重要（APIキー分離の移行案内）：</strong>
					旧共用キー（<code>ym_google_maps_api_key</code>）が残っています。Google Cloud側で「ブラウザ用（HTTPリファラー制限）」と「サーバー用（IP制限）」の2キーを作成して下の欄へ保存したあと、旧キーを削除してください。
				</p>
				<?php if ( '' !== $browser_key && '' !== $server_key ) : ?>
					<form method="post" action="<?php echo esc_url( $admin_post_url ); ?>" class="ym-admin-inline-form">
						<?php ym_render_hidden_action_fields( 'clear_legacy_api_key', $active_tab, $filter, $paged ); ?>
						<button type="submit" class="button" data-ym-confirm="新2キーへの移行を確認しましたか？旧共用キーをDBから削除します。">旧共用キーを削除する</button>
					</form>
				<?php endif; ?>
			</div>
		<?php endif; ?>

		<?php
		$today_date     = wp_date( 'Y-m-d' );
		$daily_limit    = max( 1, (int) get_option( 'ym_daily_api_limit', 300 ) );
		$usage_rows     = (array) $wpdb->get_results(
			$wpdb->prepare( "SELECT bucket, used_count FROM {$p}ym_api_usage WHERE usage_date = %s ORDER BY bucket ASC", $today_date ),
			ARRAY_A
		);
		$usage_by_bucket = array();
		foreach ( $usage_rows as $ur ) {
			$usage_by_bucket[ (string) $ur['bucket'] ] = (int) $ur['used_count'];
		}
		if ( empty( $usage_by_bucket ) ) {
			$usage_by_bucket['places_total'] = 0;
		}
		$pending_spots = (array) $wpdb->get_results(
			"SELECT id, venue_id, category, place_name, status, created_at
			 FROM {$p}ym_spots
			 WHERE status = 'pending' AND is_hidden = 0
			 ORDER BY id DESC
			 LIMIT 100",
			ARRAY_A
		);
		$cat_colors = array(
			'ramen'       => '#d97706',
			'cafe'        => '#7c3aed',
			'dining'      => '#dc2626',
			'local_food'  => '#ea580c',
			'sightseeing' => '#059669',
			'other'       => '#64748b',
		);
		$venue_title_map = array();
		foreach ( $venues as $v_obj ) {
			$venue_title_map[ (int) $v_obj->ID ] = (string) $v_obj->post_title;
		}
		$next_cron_ts = wp_next_scheduled( 'ym_process_pending_spots' );
		?>

		<h2>API 利用状況・補完待ち仮登録スポット</h2>
		<div class="ym-admin-card" style="margin-bottom:16px;">
			<h3 style="margin-top:0;">本日の API 日次消費状況（<?php echo esc_html( $today_date ); ?>）</h3>
			<?php foreach ( $usage_by_bucket as $bucket_name => $used_cnt ) :
				$pct        = min( 100, (int) round( ( $used_cnt / $daily_limit ) * 100 ) );
				$bar_color  = $pct >= 100 ? '#b91c1c' : ( $pct >= 80 ? '#92400e' : '#333333' );
				$status_txt = $pct >= 100 ? '（上限到達）' : ( $pct >= 80 ? '（注意：80%以上）' : '' );
			?>
				<div style="margin-bottom:10px;">
					<div style="display:flex; justify-content:space-between; font-size:12.5px; margin-bottom:4px;">
						<strong><?php echo esc_html( $bucket_name ); ?></strong>
						<span><?php echo esc_html( $used_cnt . ' / ' . $daily_limit . ' 回（' . $pct . '%）' . $status_txt ); ?></span>
					</div>
					<div style="height:10px; background:#e9e9e9; border-radius:999px; overflow:hidden;">
						<div style="height:100%; width:<?php echo esc_attr( (string) $pct ); ?>%; background:<?php echo esc_attr( $bar_color ); ?>;"></div>
					</div>
				</div>
			<?php endforeach; ?>

			<hr class="ym-admin-sep">

			<h3>API 上限時の仮登録（pending）スポット一覧（<?php echo esc_html( (string) count( $pending_spots ) ); ?>件）</h3>
			<p class="description">
				補完 Cron（<code>ym_process_pending_spots</code>）次回実行予定：
				<strong><?php echo $next_cron_ts ? esc_html( wp_date( 'Y-m-d H:i:s T', (int) $next_cron_ts ) ) : '未スケジュール'; ?></strong>
			</p>
			<?php if ( empty( $pending_spots ) ) : ?>
				<p style="color:#666666;">現在、補完待ちの仮登録スポットはありません。</p>
			<?php else : ?>
				<table class="widefat striped" style="margin-top:8px;">
					<thead>
						<tr>
							<th>ID</th>
							<th>店名・スポット名</th>
							<th>会場名</th>
							<th>ステータス</th>
							<th>登録日時</th>
						</tr>
					</thead>
					<tbody>
						<?php foreach ( $pending_spots as $ps ) :
							$ps_color = $cat_colors[ (string) ( $ps['category'] ?? 'other' ) ] ?? '#64748b';
						?>
							<tr>
								<td>#<?php echo esc_html( (string) $ps['id'] ); ?></td>
								<td><span style="display:inline-block;width:3px;height:12px;vertical-align:middle;margin-right:6px;border-radius:2px;background:<?php echo esc_attr( $ps_color ); ?>;"></span><?php echo esc_html( (string) $ps['place_name'] ); ?></td>
								<td><?php echo esc_html( $venue_title_map[ (int) $ps['venue_id'] ] ?? '不明' ); ?></td>
								<td><code><?php echo esc_html( (string) $ps['status'] ); ?></code></td>
								<td><?php echo esc_html( (string) $ps['created_at'] ); ?></td>
							</tr>
						<?php endforeach; ?>
					</tbody>
				</table>
			<?php endif; ?>
		</div>

		<form method="post" action="options.php">
			<?php settings_fields( 'ym_settings_group' ); ?>
			<h2>基本設定・APIキー分離・NGワード設定</h2>
			<table class="form-table">
				<tr>
					<th>サイトタイトル</th>
					<td><input type="text" name="ym_site_title" value="<?php echo esc_attr( (string) get_option( 'ym_site_title', '寄り道お助けマップ' ) ); ?>" class="regular-text"></td>
				</tr>
				<tr>
					<th>Google Maps APIキー（ブラウザ用）</th>
					<td>
						<input type="text" name="ym_google_maps_browser_api_key" value="<?php echo esc_attr( $browser_key ); ?>" class="regular-text" autocomplete="off">
						<p class="description">公開HTMLへ出力されます。必ず Google Cloud で <strong>HTTPリファラー制限</strong> をかけてください。</p>
					</td>
				</tr>
				<tr>
					<th>Google Maps APIキー（サーバー用）</th>
					<td>
						<input type="password" name="ym_google_maps_server_api_key" value="<?php echo esc_attr( $server_key ); ?>" class="regular-text" autocomplete="new-password">
						<p class="description">Places API（REST）/ Cron / 種まきツール専用。ブラウザには一切出力されません。必ず <strong>サーバーIP制限</strong> をかけてください。</p>
					</td>
				</tr>
				<tr>
					<th>Google Maps Map ID（ベクター推奨）</th>
					<td>
						<input type="text" name="ym_google_maps_map_id" value="<?php echo esc_attr( $map_id ); ?>" class="regular-text" autocomplete="off" placeholder="例：a1b2c3d4e5f6g7h8">
						<p class="description">Google Cloud Console（マップの管理）で作成した「JavaScript（ベクター）」のマップIDを入力すると、ピンと重なるGoogle標準アイコンが自動で非表示になります。未入力時は DEMO_MAP_ID を使用します。</p>
					</td>
				</tr>
				<tr>
					<th>1日API利用上限ロック</th>
					<td>
						<input type="number" name="ym_daily_api_limit" value="<?php echo esc_attr( (string) get_option( 'ym_daily_api_limit', 300 ) ); ?>" min="50" max="5000" step="10" class="small-text"> 回 / 日
					</td>
				</tr>
				<tr>
					<th>ユーザー投稿画像の公開方式</th>
					<td>
						<?php $approval_mode = (string) get_option( 'ym_image_approval_mode', 'instant' ); ?>
						<select name="ym_image_approval_mode">
							<option value="instant" <?php selected( $approval_mode, 'instant' ); ?>>通常時：即時反映（通報基準達成で自動非表示）</option>
							<option value="manual" <?php selected( $approval_mode, 'manual' ); ?>>警戒時：事前承認制（管理人の承認後に表示）</option>
						</select>
					</td>
				</tr>
				<tr>
					<th>管理人 X (Twitter) ID</th>
					<td><input type="text" name="ym_admin_x_id" value="<?php echo esc_attr( (string) get_option( 'ym_admin_x_id', '' ) ); ?>" placeholder="@なしで入力"></td>
				</tr>
				<tr>
					<th>本館ブログ導線URL</th>
					<td><input type="url" name="ym_main_blog_url" value="<?php echo esc_url( (string) get_option( 'ym_main_blog_url', home_url( '/' ) ) ); ?>" class="regular-text"></td>
				</tr>
				<tr>
					<th>利用規約・免責事項 固定ページURL</th>
					<td>
						<input type="text" name="ym_terms_url" value="<?php echo esc_attr( (string) get_option( 'ym_terms_url', '' ) ); ?>" class="regular-text" placeholder="例：https://example.com/terms/ または /terms/">
						<p class="description">空欄時はプラグイン内蔵の簡易モーダルが表示されます。</p>
					</td>
				</tr>
				<tr>
					<th>プライバシーポリシー 固定ページURL</th>
					<td>
						<input type="text" name="ym_privacy_url" value="<?php echo esc_attr( (string) get_option( 'ym_privacy_url', '' ) ); ?>" class="regular-text" placeholder="例：https://example.com/privacy/ または /privacy/">
						<p class="description">空欄時はプラグイン内蔵の簡易モーダルが表示されます。</p>
					</td>
				</tr>
				<tr>
					<th>Xシェア用ハッシュタグ</th>
					<td><input type="text" name="ym_hashtag" value="<?php echo esc_attr( (string) get_option( 'ym_hashtag', '#ずとまよ #寄り道お助けマップ' ) ); ?>" class="regular-text"></td>
				</tr>
				<tr>
					<th>通報通知先メールアドレス</th>
					<td>
						<input type="email" name="ym_abuse_notify_email" value="<?php echo esc_attr( (string) get_option( 'ym_abuse_notify_email', '' ) ); ?>" class="regular-text" placeholder="例：admin@example.com" autocomplete="email">
						<div style="margin-top:6px;">
							<label><input type="checkbox" name="ym_report_notify_enabled" value="1" <?php checked( '1', (string) get_option( 'ym_report_notify_enabled', '0' ) ); ?>> 新規通報を受け付けたら即座にメール通知する（アドレス未入力時はWordPress管理者メールへ送信）</label>
						</div>
					</td>
				</tr>
				<tr>
					<th>NGワード設定</th>
					<td>
						<?php
						$ng_raw   = (string) get_option( 'ym_ng_words', '' );
						$ng_lines = array_values( array_filter( array_map( 'trim', preg_split( '/\r\n|\r|\n/u', $ng_raw ) ?: array() ) ) );
						?>
						<div style="margin-bottom:4px; font-size:12px;">現在登録中: <strong><?php echo esc_html( (string) count( $ng_lines ) ); ?> 語</strong>（全角/半角・カタカナ/ひらがな・記号を正規化して照合します）</div>
						<textarea name="ym_ng_words" rows="5" class="large-text" placeholder="1行に1ワードを入力してください"><?php echo esc_textarea( $ng_raw ); ?></textarea>
						<p class="description">空行・前後空白・重複は保存時に自動整理されます。誤爆防止のため、飲食・遠征の一般語は入れないことを推奨します。</p>
					</td>
				</tr>
				<tr>
					<th>Cloudflare Turnstile サイトキー</th>
					<td>
						<input type="text" name="ym_turnstile_site_key" value="<?php echo esc_attr( trim( (string) get_option( 'ym_turnstile_site_key', '' ) ) ); ?>" class="regular-text" autocomplete="off" placeholder="例：0x4AAAAAAA...">
					</td>
				</tr>
				<tr>
					<th>Cloudflare Turnstile シークレットキー</th>
					<td>
						<input type="password" name="ym_turnstile_secret_key" value="<?php echo esc_attr( trim( (string) get_option( 'ym_turnstile_secret_key', '' ) ) ); ?>" class="regular-text" autocomplete="new-password">
						<p class="description">両方入力すると新規作成・ログイン画面で Turnstile が有効になります。空欄のままだと自前ガードのみで動作します。</p>
					</td>
				</tr>
			</table>
			<?php submit_button( '設定を保存する' ); ?>
		</form>

		<div class="ym-admin-action-row" style="margin:8px 0 16px; display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
			<form method="post" action="<?php echo esc_url( $admin_post_url ); ?>">
				<?php ym_render_hidden_action_fields( 'send_test_abuse_email', $active_tab, $filter, $paged ); ?>
				<button type="submit" class="button button-secondary">保存済みの通報通知先へテストメールを送信</button>
			</form>
			<form method="post" action="<?php echo esc_url( $admin_post_url ); ?>" onsubmit="return confirm('NGワードを厳選初期プリセット（35語）で上書き復元しますか？');">
				<?php ym_render_hidden_action_fields( 'restore_ng_preset', $active_tab, $filter, $paged ); ?>
				<button type="submit" class="button button-secondary">NGワード初期プリセットを復元</button>
			</form>
			<form method="post" action="<?php echo esc_url( $admin_post_url ); ?>" style="display:flex; gap:6px; align-items:center;">
				<?php ym_render_hidden_action_fields( 'test_ng_words', $active_tab, $filter, $paged ); ?>
				<input type="text" name="ym_ng_test_text" class="regular-text" placeholder="NGワード判定テスト用の文章を入力">
				<button type="submit" class="button">NGワードをテスト</button>
			</form>
		</div>

		<hr>

		<h2>初期データ種まき・会場マスター同期ツール</h2>
		<div class="ym-admin-card">
			<h3>A. 2027ツアー会場マスターの非破壊同期（Upsertのみ）</h3>
			<p class="description"><code>data/tour-2027-venues.json</code> の会場を同期します（手動追加した別ツアー会場は削除しません。<code>YM_DB</code> v2.0.0以降で有効）。</p>
			<form method="post" action="<?php echo esc_url( $admin_post_url ); ?>" class="ym-admin-action-row">
				<?php ym_render_hidden_action_fields( 'seed_tour_venues', $active_tab, $filter, $paged ); ?>
				<button type="submit" class="button button-secondary">会場マスターを同期する</button>
			</form>

			<hr class="ym-admin-sep">

			<h3>A-2. 全23会場の座標を Google Places API で再取得（手動実行のみ）</h3>
			<p class="description"><code>data/tour-2027-venues.json</code> の全23会場について、サーバー用APIキーで最新座標（<code>lat</code> / <code>lng</code>）を取得します（1回の実行で23リクエスト・自動定期実行なし）。旧座標から 500m を超えるズレがある会場は誤ヒット防止のため自動上書きをスキップします。</p>
			<form method="post" action="<?php echo esc_url( $admin_post_url ); ?>" class="ym-admin-action-row">
				<?php ym_render_hidden_action_fields( 'refresh_venue_coords', $active_tab, $filter, $paged ); ?>
				<button type="submit" name="ym_venue_coords_mode" value="dry_run" class="button button-secondary">ドライラン（差分確認のみ・DB未更新）</button>
				<button type="submit" name="ym_venue_coords_mode" value="apply" class="button button-primary">座標を取得してDB・キャッシュを更新</button>
			</form>
			<?php
			$venue_coords_report = get_transient( 'ym_venue_coords_report_' . get_current_user_id() );
			if ( is_array( $venue_coords_report ) && ! empty( $venue_coords_report['rows'] ) ) :
				$vc_summary = $venue_coords_report['summary'] ?? array();
				$vc_dry     = ! empty( $venue_coords_report['dry_run'] );
				?>
				<div style="margin-top:12px;">
					<p class="description">
						<strong>実行結果（<?php echo esc_html( (string) ( $venue_coords_report['executed_at'] ?? '' ) ); ?> / <?php echo $vc_dry ? 'ドライラン' : 'DB更新済'; ?>）:</strong>
						全<?php echo esc_html( (string) ( $vc_summary['total'] ?? 0 ) ); ?>件（<?php echo $vc_dry ? '更新候補' : '更新済'; ?>: <?php echo esc_html( (string) ( $vc_summary['updated'] ?? 0 ) ); ?> / 変化なし: <?php echo esc_html( (string) ( $vc_summary['unchanged'] ?? 0 ) ); ?> / 要確認スキップ: <?php echo esc_html( (string) ( $vc_summary['review_skip'] ?? 0 ) ); ?> / 失敗: <?php echo esc_html( (string) ( $vc_summary['failed'] ?? 0 ) ); ?>）
					</p>
					<table class="widefat striped" style="margin-top:8px;">
						<thead>
							<tr>
								<th>会場名</th>
								<th>ヒットしたGoogle施設名</th>
								<th>旧座標（lat, lng）</th>
								<th>新座標（lat, lng）</th>
								<th>移動距離（m）</th>
								<th>ステータス</th>
							</tr>
						</thead>
						<tbody>
							<?php foreach ( $venue_coords_report['rows'] as $row ) : ?>
								<tr>
									<td><?php echo esc_html( (string) ( $row['title'] ?? '' ) ); ?></td>
									<td>
										<?php echo esc_html( (string) ( $row['google_name'] ?? '-' ) ); ?>
										<?php if ( ! empty( $row['google_address'] ) ) : ?>
											<br><small style="color:#666666;"><?php echo esc_html( (string) $row['google_address'] ); ?></small>
										<?php endif; ?>
									</td>
									<td><code><?php echo esc_html( sprintf( '%.7f, %.7f', (float) ( $row['old_lat'] ?? 0 ), (float) ( $row['old_lng'] ?? 0 ) ) ); ?></code></td>
									<td>
										<?php if ( null !== ( $row['new_lat'] ?? null ) && null !== ( $row['new_lng'] ?? null ) ) : ?>
											<code><?php echo esc_html( sprintf( '%.7f, %.7f', (float) $row['new_lat'], (float) $row['new_lng'] ) ); ?></code>
										<?php else : ?>
											-
										<?php endif; ?>
									</td>
									<td>
										<?php echo null !== ( $row['distance_m'] ?? null ) ? esc_html( number_format( (float) $row['distance_m'], 1 ) . ' m' ) : '-'; ?>
									</td>
									<td><strong><?php echo esc_html( (string) ( $row['status_label'] ?? '' ) ); ?></strong></td>
								</tr>
							<?php endforeach; ?>
						</tbody>
					</table>

					<?php if ( ! empty( $venue_coords_report['export_json'] ) ) : ?>
						<div style="margin-top:12px;">
							<label for="ym-venue-coords-export-json"><strong><code>data/tour-2027-venues.json</code> 書き戻し用JSON（読み取り専用・コピーしてローカルへ反映）</strong></label>
							<textarea id="ym-venue-coords-export-json" readonly rows="12" class="large-text code" style="margin-top:4px;"><?php echo esc_textarea( (string) $venue_coords_report['export_json'] ); ?></textarea>
						</div>
					<?php endif; ?>
				</div>
			<?php endif; ?>

			<hr class="ym-admin-sep">

			<h3>B. テスト用チェーン店・ファストフード一括投入 / 削除</h3>
			<?php if ( ym_is_test_seeding_allowed() ) : ?>
				<p class="description">APIキー不要でテスト用チェーン店を一括登録・削除します（開発環境のみ表示）。</p>
				<div class="ym-admin-action-row">
					<form method="post" action="<?php echo esc_url( $admin_post_url ); ?>">
						<?php ym_render_hidden_action_fields( 'seed_test_chains', $active_tab, $filter, $paged ); ?>
						<button type="submit" class="button button-primary">テスト用チェーン店を一括登録する</button>
					</form>
					<form method="post" action="<?php echo esc_url( $admin_post_url ); ?>">
						<?php ym_render_hidden_action_fields( 'delete_test_chains', $active_tab, $filter, $paged ); ?>
						<button type="submit" class="button ym-admin-btn-danger" data-ym-confirm="投稿者が「テスト遠征民」のスポットを一括削除しますか？">テスト用チェーン店を一括削除する</button>
					</form>
				</div>
			<?php else : ?>
				<p class="description">本番環境のためテスト用データ機能は無効化されています。</p>
			<?php endif; ?>

			<hr class="ym-admin-sep">

			<h3>C. Google Places API を使った会場別自動種まき</h3>
			<p class="description">サーバー用APIキーを使って、選択した会場周辺の定番カフェ・ファミレス・コンビニを一括登録します。</p>
			<form method="post" action="<?php echo esc_url( $admin_post_url ); ?>" class="ym-admin-action-row">
				<?php ym_render_hidden_action_fields( 'seed_chain_spots', $active_tab, $filter, $paged ); ?>
				<select name="seed_venue_id" required>
					<option value="">-- 種まき対象の会場を選択してください --</option>
					<?php foreach ( $venues as $v ) : ?>
						<option value="<?php echo esc_attr( (string) $v->ID ); ?>">
							<?php echo esc_html( $v->post_title . '（' . (string) get_post_meta( $v->ID, '_ym_dates', true ) . '）' ); ?>
						</option>
					<?php endforeach; ?>
				</select>
				<button type="submit" class="button button-secondary">周辺チェーン店・コンビニを一括種まきする</button>
			</form>
		</div>

		<hr>

		<h2 id="ym-all-posts">全投稿データの編集・公開管理・通報管理</h2>
		<p class="description">1ページあたり <?php echo esc_html( (string) $per_page ); ?> 件表示されます。</p>

		<nav class="nav-tab-wrapper ym-admin-tabs">
			<?php
			$tab_defs = array(
				'spots'     => "寄り道スポット（{$count_spots}）",
				'questions' => "お助け募集（{$count_questions}）",
				'reports'   => "コメント・回答（{$count_reports}）",
				'plans'     => "旅のしおり（{$count_plans}）",
				'abuse'     => "通報管理（{$count_abuse}）",
				'images'    => "投稿画像監視（{$count_images}）",
			);
			foreach ( $tab_defs as $t_key => $t_label ) :
				$t_url = add_query_arg(
					array(
						'page'      => 'ym-settings',
						'ym_tab'    => $t_key,
						'ym_filter' => 'all',
						'paged'     => 1,
					),
					admin_url( 'options-general.php' )
				) . '#ym-all-posts';
				?>
				<a href="<?php echo esc_url( $t_url ); ?>" class="nav-tab <?php echo $t_key === $active_tab ? 'nav-tab-active' : ''; ?>"><?php echo esc_html( $t_label ); ?></a>
			<?php endforeach; ?>
		</nav>

		<?php if ( 'spots' === $active_tab ) : ?>
			<div class="ym-admin-subfilter">
				<?php
				foreach ( array( 'all' => 'すべて', 'hidden' => '非表示中のみ' ) as $fk => $fl ) :
					$f_url = add_query_arg(
						array(
							'page'      => 'ym-settings',
							'ym_tab'    => 'spots',
							'ym_filter' => $fk,
							'paged'     => 1,
						),
						admin_url( 'options-general.php' )
					) . '#ym-all-posts';
					?>
					<a href="<?php echo esc_url( $f_url ); ?>" class="button <?php echo $fk === $filter ? 'button-primary' : 'button-secondary'; ?>"><?php echo esc_html( $fl ); ?></a>
				<?php endforeach; ?>
			</div>
			<?php
			$where = ( 'hidden' === $filter ) ? 'WHERE is_hidden = 1' : '';
			$total = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$p}ym_spots {$where}" );
			$rows  = (array) $wpdb->get_results(
				$wpdb->prepare(
					"SELECT * FROM {$p}ym_spots {$where} ORDER BY id DESC LIMIT %d OFFSET %d",
					$per_page,
					$offset
				),
				ARRAY_A
			);
			foreach ( $rows as $s ) :
				?>
				<form id="ym-form-spot-<?php echo esc_attr( (string) $s['id'] ); ?>" method="post" action="<?php echo esc_url( $admin_post_url ); ?>">
					<?php ym_render_hidden_action_fields( 'edit_spot', 'spots', $filter, $paged ); ?>
					<input type="hidden" name="item_id" value="<?php echo esc_attr( (string) $s['id'] ); ?>">
				</form>
			<?php endforeach; ?>
			<table class="widefat striped ym-admin-table">
				<thead>
					<tr>
						<th class="ym-col-id">ID</th>
						<th class="ym-col-meta">会場 / 種別 / カテゴリ / 時間</th>
						<th class="ym-col-place">店名 / 住所 / 営業時間 / 座標</th>
						<th>メモ / 投稿者 / 状態 / 曜日データ</th>
						<th class="ym-col-actions">操作</th>
					</tr>
				</thead>
				<tbody>
					<?php if ( empty( $rows ) ) : ?>
						<tr><td colspan="5">該当するスポットはありません。</td></tr>
					<?php else : ?>
						<?php foreach ( $rows as $s ) : ?>
							<?php
							$fid   = 'ym-form-spot-' . (int) $s['id'];
							$extra = ! empty( $s['extra_json'] ) ? json_decode( (string) $s['extra_json'], true ) : array();
							$wcnt  = ( is_array( $extra ) && ! empty( $extra['weekday_descriptions'] ) && is_array( $extra['weekday_descriptions'] ) ) ? count( $extra['weekday_descriptions'] ) : 0;
							?>
							<tr>
								<td><strong><?php echo esc_html( (string) $s['id'] ); ?></strong></td>
								<td>
									<select form="<?php echo esc_attr( $fid ); ?>" name="venue_id" class="ym-full">
										<?php foreach ( $venues as $v ) : ?>
											<option value="<?php echo esc_attr( (string) $v->ID ); ?>" <?php selected( (int) $s['venue_id'], (int) $v->ID ); ?>><?php echo esc_html( $v->post_title ); ?></option>
										<?php endforeach; ?>
									</select>
									<select form="<?php echo esc_attr( $fid ); ?>" name="spot_type" class="ym-full">
										<?php foreach ( ym_build_safe_options_list( $spot_type_options, (string) $s['spot_type'] ) as $k => $label ) : ?>
											<option value="<?php echo esc_attr( $k ); ?>" <?php selected( $s['spot_type'], $k ); ?>><?php echo esc_html( $label ); ?></option>
										<?php endforeach; ?>
									</select>
									<div class="ym-flex-row">
										<select form="<?php echo esc_attr( $fid ); ?>" name="category" class="ym-half">
											<?php foreach ( ym_build_safe_options_list( $cat_options, (string) $s['category'] ) as $k => $label ) : ?>
												<option value="<?php echo esc_attr( $k ); ?>" <?php selected( $s['category'], $k ); ?>><?php echo esc_html( $label ); ?></option>
											<?php endforeach; ?>
										</select>
										<select form="<?php echo esc_attr( $fid ); ?>" name="time_slot" class="ym-half">
											<?php foreach ( ym_build_safe_options_list( $slot_options, (string) $s['time_slot'] ) as $k => $label ) : ?>
												<option value="<?php echo esc_attr( $k ); ?>" <?php selected( $s['time_slot'], $k ); ?>><?php echo esc_html( $label ); ?></option>
											<?php endforeach; ?>
										</select>
									</div>
								</td>
								<td>
									<input form="<?php echo esc_attr( $fid ); ?>" type="text" name="place_name" value="<?php echo esc_attr( (string) $s['place_name'] ); ?>" class="ym-full ym-bold" placeholder="店名">
									<input form="<?php echo esc_attr( $fid ); ?>" type="text" name="address" value="<?php echo esc_attr( (string) $s['address'] ); ?>" class="ym-full" placeholder="住所">
									<input form="<?php echo esc_attr( $fid ); ?>" type="text" name="business_hours" value="<?php echo esc_attr( (string) $s['business_hours'] ); ?>" class="ym-full" placeholder="営業時間">
									<div class="ym-flex-row">
										<input form="<?php echo esc_attr( $fid ); ?>" type="text" name="lat" value="<?php echo esc_attr( (string) $s['lat'] ); ?>" class="ym-half" placeholder="緯度">
										<input form="<?php echo esc_attr( $fid ); ?>" type="text" name="lng" value="<?php echo esc_attr( (string) $s['lng'] ); ?>" class="ym-half" placeholder="経度">
									</div>
								</td>
								<td>
									<textarea form="<?php echo esc_attr( $fid ); ?>" name="comment" rows="3" class="ym-full"><?php echo esc_textarea( (string) $s['comment'] ); ?></textarea>
									<div class="ym-flex-wrap">
										<label>投稿者: <input form="<?php echo esc_attr( $fid ); ?>" type="text" name="nickname" value="<?php echo esc_attr( (string) $s['nickname'] ); ?>" class="ym-w-140"></label>
										<label><input form="<?php echo esc_attr( $fid ); ?>" type="checkbox" name="is_hidden" value="1" <?php checked( (int) $s['is_hidden'], 1 ); ?>> 非表示</label>
										<span class="ym-muted">いいね: <?php echo esc_html( (string) $s['likes_count'] ); ?></span>
										<?php if ( $wcnt >= 7 ) : ?>
											<span class="ym-pill ym-pill-ok">全7曜日</span>
										<?php elseif ( $wcnt > 0 ) : ?>
											<span class="ym-pill ym-pill-err"><?php echo esc_html( (string) $wcnt ); ?>曜日のみ</span>
										<?php else : ?>
											<span class="ym-pill ym-pill-warn">配列なし</span>
										<?php endif; ?>
									</div>
								</td>
								<td>
									<button form="<?php echo esc_attr( $fid ); ?>" type="submit" name="sub_action" value="save" class="button button-primary ym-full ym-mb-6">更新保存</button>
									<button form="<?php echo esc_attr( $fid ); ?>" type="submit" name="sub_action" value="delete" class="button ym-full ym-admin-btn-danger" data-ym-confirm="ID: <?php echo esc_attr( (string) $s['id'] ); ?> のスポットを完全に削除しますか？">削除</button>
								</td>
							</tr>
						<?php endforeach; ?>
					<?php endif; ?>
				</tbody>
			</table>
			<?php ym_render_admin_pagination( $total, $per_page, $paged, 'spots', $filter ); ?>

		<?php elseif ( 'questions' === $active_tab ) : ?>
			<div class="ym-admin-subfilter">
				<?php
				foreach ( array( 'all' => 'すべて', 'hidden' => '非表示中のみ' ) as $fk => $fl ) :
					$f_url = add_query_arg( array( 'page' => 'ym-settings', 'ym_tab' => 'questions', 'ym_filter' => $fk, 'paged' => 1 ), admin_url( 'options-general.php' ) ) . '#ym-all-posts';
					?>
					<a href="<?php echo esc_url( $f_url ); ?>" class="button <?php echo $fk === $filter ? 'button-primary' : 'button-secondary'; ?>"><?php echo esc_html( $fl ); ?></a>
				<?php endforeach; ?>
			</div>
			<?php
			$where = ( 'hidden' === $filter ) ? 'WHERE is_hidden = 1' : '';
			$total = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$p}ym_questions {$where}" );
			$rows  = (array) $wpdb->get_results(
				$wpdb->prepare( "SELECT * FROM {$p}ym_questions {$where} ORDER BY is_closed ASC, id DESC LIMIT %d OFFSET %d", $per_page, $offset ),
				ARRAY_A
			);
			foreach ( $rows as $q ) :
				?>
				<form id="ym-form-q-<?php echo esc_attr( (string) $q['id'] ); ?>" method="post" action="<?php echo esc_url( $admin_post_url ); ?>">
					<?php ym_render_hidden_action_fields( 'edit_question', 'questions', $filter, $paged ); ?>
					<input type="hidden" name="item_id" value="<?php echo esc_attr( (string) $q['id'] ); ?>">
				</form>
			<?php endforeach; ?>
			<table class="widefat striped ym-admin-table">
				<thead>
					<tr>
						<th class="ym-col-id">ID</th>
						<th class="ym-col-meta">会場 / カテゴリ / 時間</th>
						<th>タイトル・本文・投稿者・状態</th>
						<th class="ym-col-actions">操作</th>
					</tr>
				</thead>
				<tbody>
					<?php if ( empty( $rows ) ) : ?>
						<tr><td colspan="4">該当するお助け募集はありません。</td></tr>
					<?php else : ?>
						<?php foreach ( $rows as $q ) : ?>
							<?php $fid = 'ym-form-q-' . (int) $q['id']; ?>
							<tr>
								<td><strong><?php echo esc_html( (string) $q['id'] ); ?></strong></td>
								<td>
									<select form="<?php echo esc_attr( $fid ); ?>" name="venue_id" class="ym-full">
										<?php foreach ( $venues as $v ) : ?>
											<option value="<?php echo esc_attr( (string) $v->ID ); ?>" <?php selected( (int) $q['venue_id'], (int) $v->ID ); ?>><?php echo esc_html( $v->post_title ); ?></option>
										<?php endforeach; ?>
									</select>
									<select form="<?php echo esc_attr( $fid ); ?>" name="category" class="ym-full">
										<?php foreach ( ym_build_safe_options_list( $cat_options, (string) $q['category'] ) as $k => $label ) : ?>
											<option value="<?php echo esc_attr( $k ); ?>" <?php selected( $q['category'], $k ); ?>><?php echo esc_html( $label ); ?></option>
										<?php endforeach; ?>
									</select>
									<select form="<?php echo esc_attr( $fid ); ?>" name="time_slot" class="ym-full">
										<?php foreach ( ym_build_safe_options_list( $slot_options, (string) $q['time_slot'] ) as $k => $label ) : ?>
											<option value="<?php echo esc_attr( $k ); ?>" <?php selected( $q['time_slot'], $k ); ?>><?php echo esc_html( $label ); ?></option>
										<?php endforeach; ?>
									</select>
								</td>
								<td>
									<input form="<?php echo esc_attr( $fid ); ?>" type="text" name="title" value="<?php echo esc_attr( (string) $q['title'] ); ?>" class="ym-full ym-bold" placeholder="募集タイトル">
									<textarea form="<?php echo esc_attr( $fid ); ?>" name="body" rows="2" class="ym-full"><?php echo esc_textarea( (string) $q['body'] ); ?></textarea>
									<div class="ym-flex-wrap">
										<label>投稿者: <input form="<?php echo esc_attr( $fid ); ?>" type="text" name="nickname" value="<?php echo esc_attr( (string) $q['nickname'] ); ?>" class="ym-w-140"></label>
										<label><input form="<?php echo esc_attr( $fid ); ?>" type="checkbox" name="is_closed" value="1" <?php checked( (int) $q['is_closed'], 1 ); ?>> 解決済み</label>
										<label><input form="<?php echo esc_attr( $fid ); ?>" type="checkbox" name="is_hidden" value="1" <?php checked( (int) $q['is_hidden'], 1 ); ?>> 非表示</label>
									</div>
								</td>
								<td>
									<button form="<?php echo esc_attr( $fid ); ?>" type="submit" name="sub_action" value="save" class="button button-primary ym-full ym-mb-6">更新保存</button>
									<button form="<?php echo esc_attr( $fid ); ?>" type="submit" name="sub_action" value="delete" class="button ym-full ym-admin-btn-danger" data-ym-confirm="このお助け募集を削除しますか？">削除</button>
								</td>
							</tr>
						<?php endforeach; ?>
					<?php endif; ?>
				</tbody>
			</table>
			<?php ym_render_admin_pagination( $total, $per_page, $paged, 'questions', $filter ); ?>

		<?php elseif ( 'reports' === $active_tab ) : ?>
			<?php
			$total = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$p}ym_spot_reports" );
			$rows  = (array) $wpdb->get_results(
				$wpdb->prepare( "SELECT * FROM {$p}ym_spot_reports ORDER BY id DESC LIMIT %d OFFSET %d", $per_page, $offset ),
				ARRAY_A
			);
			foreach ( $rows as $r ) :
				?>
				<form id="ym-form-r-<?php echo esc_attr( (string) $r['id'] ); ?>" method="post" action="<?php echo esc_url( $admin_post_url ); ?>">
					<?php ym_render_hidden_action_fields( 'edit_report', 'reports', $filter, $paged ); ?>
					<input type="hidden" name="item_id" value="<?php echo esc_attr( (string) $r['id'] ); ?>">
				</form>
			<?php endforeach; ?>
			<table class="widefat striped ym-admin-table">
				<thead>
					<tr>
						<th class="ym-col-id">ID</th>
						<th class="ym-col-link">紐づき先</th>
						<th>コメント・回答内容 / 投稿者 / 状態</th>
						<th class="ym-col-actions">操作</th>
					</tr>
				</thead>
				<tbody>
					<?php if ( empty( $rows ) ) : ?>
						<tr><td colspan="4">登録されているコメント・回答はありません。</td></tr>
					<?php else : ?>
						<?php foreach ( $rows as $r ) : ?>
							<?php $fid = 'ym-form-r-' . (int) $r['id']; ?>
							<tr>
								<td><strong><?php echo esc_html( (string) $r['id'] ); ?></strong></td>
								<td>
									Spot ID: <?php echo esc_html( (string) $r['spot_id'] ); ?>
									<?php if ( (int) $r['question_id'] > 0 ) : ?>
										<br>Question ID: <?php echo esc_html( (string) $r['question_id'] ); ?>
									<?php endif; ?>
								</td>
								<td>
									<textarea form="<?php echo esc_attr( $fid ); ?>" name="comment" rows="2" class="ym-full"><?php echo esc_textarea( (string) $r['comment'] ); ?></textarea>
									<div class="ym-flex-wrap">
										<label>投稿者: <input form="<?php echo esc_attr( $fid ); ?>" type="text" name="nickname" value="<?php echo esc_attr( (string) $r['nickname'] ); ?>" class="ym-w-140"></label>
										<label><input form="<?php echo esc_attr( $fid ); ?>" type="checkbox" name="is_hidden" value="1" <?php checked( (int) $r['is_hidden'], 1 ); ?>> 非表示</label>
									</div>
								</td>
								<td>
									<button form="<?php echo esc_attr( $fid ); ?>" type="submit" name="sub_action" value="save" class="button button-primary ym-full ym-mb-6">更新保存</button>
									<button form="<?php echo esc_attr( $fid ); ?>" type="submit" name="sub_action" value="delete" class="button ym-full ym-admin-btn-danger" data-ym-confirm="このコメントを削除しますか？">削除</button>
								</td>
							</tr>
						<?php endforeach; ?>
					<?php endif; ?>
				</tbody>
			</table>
			<?php ym_render_admin_pagination( $total, $per_page, $paged, 'reports', $filter ); ?>

		<?php elseif ( 'plans' === $active_tab ) : ?>
			<?php
			$total = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$p}ym_plans" );
			$rows  = (array) $wpdb->get_results(
				$wpdb->prepare( "SELECT * FROM {$p}ym_plans ORDER BY id DESC LIMIT %d OFFSET %d", $per_page, $offset ),
				ARRAY_A
			);
			foreach ( $rows as $pl ) :
				?>
				<form id="ym-form-p-<?php echo esc_attr( (string) $pl['id'] ); ?>" method="post" action="<?php echo esc_url( $admin_post_url ); ?>">
					<?php ym_render_hidden_action_fields( 'edit_plan', 'plans', $filter, $paged ); ?>
					<input type="hidden" name="item_id" value="<?php echo esc_attr( (string) $pl['id'] ); ?>">
				</form>
			<?php endforeach; ?>
			<table class="widefat striped ym-admin-table">
				<thead>
					<tr>
						<th class="ym-col-id">ID</th>
						<th class="ym-col-meta">会場 / コード / 日程</th>
						<th>しおりタイトル・メモ・作成者・公開状態</th>
						<th class="ym-col-actions">操作</th>
					</tr>
				</thead>
				<tbody>
					<?php if ( empty( $rows ) ) : ?>
						<tr><td colspan="4">登録されている旅のしおりはありません。</td></tr>
					<?php else : ?>
						<?php foreach ( $rows as $pl ) : ?>
							<?php $fid = 'ym-form-p-' . (int) $pl['id']; ?>
							<tr>
								<td><strong><?php echo esc_html( (string) $pl['id'] ); ?></strong></td>
								<td>
									<select form="<?php echo esc_attr( $fid ); ?>" name="venue_id" class="ym-full">
										<option value="0">-- 未指定 --</option>
										<?php foreach ( $venues as $v ) : ?>
											<option value="<?php echo esc_attr( (string) $v->ID ); ?>" <?php selected( (int) $pl['venue_id'], (int) $v->ID ); ?>><?php echo esc_html( $v->post_title ); ?></option>
										<?php endforeach; ?>
									</select>
									<div class="ym-mb-4">コード: <code><?php echo esc_html( (string) $pl['share_code'] ); ?></code></div>
									<div class="ym-flex-row">
										<input form="<?php echo esc_attr( $fid ); ?>" type="text" name="start_date" value="<?php echo esc_attr( (string) $pl['start_date'] ); ?>" class="ym-w-65" placeholder="YYYY-MM-DD">
										<input form="<?php echo esc_attr( $fid ); ?>" type="number" name="days_count" value="<?php echo esc_attr( (string) $pl['days_count'] ); ?>" min="1" max="7" class="ym-w-35">
									</div>
								</td>
								<td>
									<input form="<?php echo esc_attr( $fid ); ?>" type="text" name="title" value="<?php echo esc_attr( (string) $pl['title'] ); ?>" class="ym-full ym-bold" placeholder="しおりタイトル">
									<textarea form="<?php echo esc_attr( $fid ); ?>" name="note" rows="2" class="ym-full" placeholder="メモ・概要"><?php echo esc_textarea( (string) ( $pl['note'] ?? '' ) ); ?></textarea>
									<div class="ym-flex-wrap">
										<label>作成者: <input form="<?php echo esc_attr( $fid ); ?>" type="text" name="owner_username" value="<?php echo esc_attr( (string) $pl['owner_username'] ); ?>" class="ym-w-140"></label>
										<label><input form="<?php echo esc_attr( $fid ); ?>" type="checkbox" name="is_public" value="1" <?php checked( (int) $pl['is_public'], 1 ); ?>> みんなに公開</label>
										<label><input form="<?php echo esc_attr( $fid ); ?>" type="checkbox" name="is_hidden" value="1" <?php checked( (int) $pl['is_hidden'], 1 ); ?>> 非表示</label>
									</div>
								</td>
								<td>
									<button form="<?php echo esc_attr( $fid ); ?>" type="submit" name="sub_action" value="save" class="button button-primary ym-full ym-mb-6">更新保存</button>
									<button form="<?php echo esc_attr( $fid ); ?>" type="submit" name="sub_action" value="delete" class="button ym-full ym-admin-btn-danger" data-ym-confirm="このしおりを削除しますか？">削除</button>
								</td>
							</tr>
						<?php endforeach; ?>
					<?php endif; ?>
				</tbody>
			</table>
			<?php ym_render_admin_pagination( $total, $per_page, $paged, 'plans', $filter ); ?>

		<?php elseif ( 'abuse' === $active_tab ) : ?>
			<?php $abuse_page = array_slice( $abuse_all, $offset, $per_page ); ?>
			<table class="widefat striped ym-admin-table">
				<thead>
					<tr>
						<th class="ym-col-meta">種別</th>
						<th>対象内容</th>
						<th class="ym-col-author">投稿者</th>
						<th class="ym-col-id">通報数</th>
						<th class="ym-col-meta">通報理由</th>
						<th class="ym-col-date">最終通報日時</th>
						<th class="ym-col-status">状態</th>
						<th class="ym-col-mod">操作</th>
					</tr>
				</thead>
				<tbody>
					<?php if ( empty( $abuse_page ) ) : ?>
						<tr><td colspan="8">現在、通報されている投稿はありません。</td></tr>
					<?php else : ?>
						<?php foreach ( $abuse_page as $row ) : ?>
							<tr>
								<td><?php echo esc_html( $type_labels[ $row['target_type'] ] ?? $row['target_type'] ); ?> (ID:<?php echo esc_html( (string) $row['target_id'] ); ?>)</td>
								<td><?php echo esc_html( (string) $row['summary_text'] ); ?></td>
								<td><?php echo esc_html( (string) $row['author'] ); ?></td>
								<td><strong><?php echo esc_html( (string) $row['report_count'] ); ?> 件</strong></td>
								<td><?php echo esc_html( '' !== (string) $row['reasons'] ? (string) $row['reasons'] : '（理由未入力）' ); ?></td>
								<td><?php echo esc_html( (string) $row['last_reported_at'] ); ?></td>
								<td>
									<?php if ( ! empty( $row['is_hidden'] ) ) : ?>
										<span class="ym-pill ym-pill-err">非表示中</span>
									<?php else : ?>
										<span class="ym-pill ym-pill-ok">公開中</span>
									<?php endif; ?>
								</td>
								<td>
									<form method="post" action="<?php echo esc_url( $admin_post_url ); ?>" class="ym-admin-inline-form">
										<?php ym_render_hidden_action_fields( 'moderate', 'abuse', $filter, $paged ); ?>
										<input type="hidden" name="target_type" value="<?php echo esc_attr( (string) $row['target_type'] ); ?>">
										<input type="hidden" name="target_id" value="<?php echo esc_attr( (string) $row['target_id'] ); ?>">
										<input type="hidden" name="moderate_action" value="hide">
										<button type="submit" class="button button-small" <?php disabled( ! empty( $row['is_hidden'] ) ); ?>>非表示確定</button>
									</form>
									<form method="post" action="<?php echo esc_url( $admin_post_url ); ?>" class="ym-admin-inline-form">
										<?php ym_render_hidden_action_fields( 'moderate', 'abuse', $filter, $paged ); ?>
										<input type="hidden" name="target_type" value="<?php echo esc_attr( (string) $row['target_type'] ); ?>">
										<input type="hidden" name="target_id" value="<?php echo esc_attr( (string) $row['target_id'] ); ?>">
										<input type="hidden" name="moderate_action" value="restore">
										<button type="submit" class="button button-small">通報解除・復元</button>
									</form>
								</td>
							</tr>
						<?php endforeach; ?>
					<?php endif; ?>
				</tbody>
			</table>
			<?php ym_render_admin_pagination( $count_abuse, $per_page, $paged, 'abuse', $filter ); ?>

		<?php elseif ( 'images' === $active_tab ) : ?>
			<?php
			$img_per_page = 24;
			$img_offset   = ( $paged - 1 ) * $img_per_page;
			$where_img    = '';
			if ( 'visible' === $filter ) {
				$where_img = ' AND is_hidden = 0';
			} elseif ( 'hidden' === $filter ) {
				$where_img = ' AND is_hidden = 1';
			}
			$img_total = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$p}ym_spots WHERE image_url <> ''{$where_img}" )
				+ (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$p}ym_spot_reports WHERE image_url <> ''{$where_img}" );
			$img_rows  = (array) $wpdb->get_results(
				$wpdb->prepare(
					"(SELECT 'spot' AS target_type, id, place_name AS label, image_url, is_hidden, created_at FROM {$p}ym_spots WHERE image_url <> ''{$where_img})
					 UNION ALL
					 (SELECT 'report' AS target_type, id, comment AS label, image_url, is_hidden, created_at FROM {$p}ym_spot_reports WHERE image_url <> ''{$where_img})
					 ORDER BY created_at DESC
					 LIMIT %d OFFSET %d",
					$img_per_page,
					$img_offset
				),
				ARRAY_A
			);
			?>
			<div style="margin:8px 0 12px; display:flex; gap:6px; align-items:center;">
				<a href="<?php echo esc_url( add_query_arg( array( 'page' => 'ym-settings', 'ym_tab' => 'images', 'ym_filter' => 'all' ), admin_url( 'options-general.php' ) ) . '#ym-all-posts' ); ?>" class="button <?php echo 'all' === $filter ? 'button-primary' : ''; ?>">すべて</a>
				<a href="<?php echo esc_url( add_query_arg( array( 'page' => 'ym-settings', 'ym_tab' => 'images', 'ym_filter' => 'visible' ), admin_url( 'options-general.php' ) ) . '#ym-all-posts' ); ?>" class="button <?php echo 'visible' === $filter ? 'button-primary' : ''; ?>">公開中のみ</a>
				<a href="<?php echo esc_url( add_query_arg( array( 'page' => 'ym-settings', 'ym_tab' => 'images', 'ym_filter' => 'hidden' ), admin_url( 'options-general.php' ) ) . '#ym-all-posts' ); ?>" class="button <?php echo 'hidden' === $filter ? 'button-primary' : ''; ?>">非表示のみ</a>
			</div>
			<?php if ( empty( $img_rows ) ) : ?>
				<p>該当する投稿画像はありません。</p>
			<?php else : ?>
				<div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(220px, 1fr)); gap:12px;">
					<?php foreach ( $img_rows as $ir ) : ?>
						<?php
						$t_label = 'spot' === $ir['target_type'] ? 'スポット' : '追記レポ';
						$excerpt = mb_substr( trim( (string) ( $ir['label'] ?? '' ) ), 0, 40 );
						?>
						<div style="border:1px solid #cccccc; border-radius:6px; background:#fafafa; padding:10px; display:flex; flex-direction:column; gap:6px;">
							<a href="<?php echo esc_url( (string) $ir['image_url'] ); ?>" target="_blank" rel="noopener noreferrer" style="display:block;">
								<img src="<?php echo esc_url( (string) $ir['image_url'] ); ?>" alt="" style="width:100%; height:140px; object-fit:cover; border-radius:4px; display:block;" loading="lazy">
							</a>
							<div style="font-size:11.5px; color:#666666;">
								<strong><?php echo esc_html( $t_label ); ?> #<?php echo esc_html( (string) $ir['id'] ); ?></strong>
								<?php if ( ! empty( $ir['is_hidden'] ) ) : ?>
									<span class="ym-pill ym-pill-err">非表示中</span>
								<?php else : ?>
									<span class="ym-pill ym-pill-ok">公開中</span>
								<?php endif; ?>
							</div>
							<div style="font-size:12px; color:#333333; word-break:break-word;"><?php echo esc_html( $excerpt ); ?></div>
							<div style="font-size:11px; color:#666666;"><?php echo esc_html( (string) $ir['created_at'] ); ?></div>
							<div style="display:flex; gap:6px; margin-top:auto;">
								<form method="post" action="<?php echo esc_url( $admin_post_url ); ?>" onsubmit="return confirm('この画像ファイルと参照を削除しますか？');" style="flex:1;">
									<?php ym_render_hidden_action_fields( 'delete_image_only', 'images', $filter, $paged ); ?>
									<input type="hidden" name="target_type" value="<?php echo esc_attr( (string) $ir['target_type'] ); ?>">
									<input type="hidden" name="target_id" value="<?php echo esc_attr( (string) $ir['id'] ); ?>">
									<button type="submit" class="button button-small ym-full ym-admin-btn-danger">画像のみ削除</button>
								</form>
								<form method="post" action="<?php echo esc_url( $admin_post_url ); ?>" onsubmit="return confirm('この投稿ごと非表示にしますか？');" style="flex:1;">
									<?php ym_render_hidden_action_fields( 'hide_image_post', 'images', $filter, $paged ); ?>
									<input type="hidden" name="target_type" value="<?php echo esc_attr( (string) $ir['target_type'] ); ?>">
									<input type="hidden" name="target_id" value="<?php echo esc_attr( (string) $ir['id'] ); ?>">
									<button type="submit" class="button button-small ym-full" <?php disabled( ! empty( $ir['is_hidden'] ) ); ?>>投稿ごと非表示</button>
								</form>
							</div>
						</div>
					<?php endforeach; ?>
				</div>
				<?php ym_render_admin_pagination( $img_total, $img_per_page, $paged, 'images', $filter ); ?>
			<?php endif; ?>
		<?php endif; ?>

		<hr class="ym-admin-sep">

		<?php
		$user_q        = sanitize_text_field( (string) ( $_GET['ym_user_q'] ?? '' ) );
		$user_paged    = max( 1, absint( $_GET['ym_user_paged'] ?? 1 ) );
		$user_per_page = 50;
		$user_offset   = ( $user_paged - 1 ) * $user_per_page;
		$t_users       = $p . 'ym_users';
		$t_plans       = $p . 'ym_plans';
		$t_spots       = $p . 'ym_spots';
		$t_questions   = $p . 'ym_questions';

		if ( '' !== $user_q ) {
			$like_q     = '%' . $wpdb->esc_like( $user_q ) . '%';
			$user_total = (int) $wpdb->get_var(
				$wpdb->prepare(
					"SELECT COUNT(*) FROM {$t_users} WHERE username LIKE %s OR display_name LIKE %s",
					$like_q,
					$like_q
				)
			);
			$user_rows = $wpdb->get_results(
				$wpdb->prepare(
					"SELECT u.id, u.username, u.display_name, u.created_at,
						(SELECT COUNT(*) FROM {$t_plans} pl WHERE pl.user_id = u.id OR pl.owner_user_id = u.id) AS plans_count,
						(SELECT COUNT(*) FROM {$t_spots} sp WHERE sp.user_id = u.id) AS spots_count,
						(SELECT COUNT(*) FROM {$t_questions} qs WHERE qs.user_id = u.id) AS questions_count
					 FROM {$t_users} u
					 WHERE u.username LIKE %s OR u.display_name LIKE %s
					 ORDER BY u.id DESC
					 LIMIT %d OFFSET %d",
					$like_q,
					$like_q,
					$user_per_page,
					$user_offset
				),
				ARRAY_A
			) ?: array();
		} else {
			$user_total = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$t_users}" );
			$user_rows  = $wpdb->get_results(
				$wpdb->prepare(
					"SELECT u.id, u.username, u.display_name, u.created_at,
						(SELECT COUNT(*) FROM {$t_plans} pl WHERE pl.user_id = u.id OR pl.owner_user_id = u.id) AS plans_count,
						(SELECT COUNT(*) FROM {$t_spots} sp WHERE sp.user_id = u.id) AS spots_count,
						(SELECT COUNT(*) FROM {$t_questions} qs WHERE qs.user_id = u.id) AS questions_count
					 FROM {$t_users} u
					 ORDER BY u.id DESC
					 LIMIT %d OFFSET %d",
					$user_per_page,
					$user_offset
				),
				ARRAY_A
			) ?: array();
		}
		$user_total_pages = max( 1, (int) ceil( $user_total / $user_per_page ) );
		?>
		<h2 id="ym-admin-users-section">登録アカウント一覧・管理（全 <?php echo esc_html( (string) $user_total ); ?> 件）</h2>
		<form method="get" action="<?php echo esc_url( admin_url( 'options-general.php' ) ); ?>" class="ym-admin-action-row" style="margin-bottom:10px;">
			<input type="hidden" name="page" value="ym-settings">
			<input type="hidden" name="ym_tab" value="<?php echo esc_attr( $active_tab ); ?>">
			<input type="search" name="ym_user_q" value="<?php echo esc_attr( $user_q ); ?>" placeholder="ログインID または ニックネームで検索" class="regular-text">
			<button type="submit" class="button">検索</button>
			<?php if ( '' !== $user_q ) : ?>
				<a href="<?php echo esc_url( add_query_arg( array( 'page' => 'ym-settings', 'ym_tab' => $active_tab ), admin_url( 'options-general.php' ) ) . '#ym-admin-users-section' ); ?>" class="button">検索クリア</a>
			<?php endif; ?>
		</form>
		<table class="widefat striped ym-admin-table">
			<thead>
				<tr>
					<th class="ym-col-id">ユーザーID</th>
					<th>ログインID</th>
					<th>ニックネーム</th>
					<th class="ym-col-date">登録日時</th>
					<th>所有データ件数</th>
					<th class="ym-col-actions">操作</th>
				</tr>
			</thead>
			<tbody>
				<?php if ( empty( $user_rows ) ) : ?>
					<tr><td colspan="6">該当する登録アカウントはありません。</td></tr>
				<?php else : ?>
					<?php foreach ( $user_rows as $ur ) : ?>
						<tr>
							<td><strong><?php echo esc_html( (string) $ur['id'] ); ?></strong></td>
							<td><code><?php echo esc_html( (string) $ur['username'] ); ?></code></td>
							<td><?php echo esc_html( (string) $ur['display_name'] ); ?></td>
							<td><?php echo esc_html( (string) $ur['created_at'] ); ?></td>
							<td>
								しおり <?php echo esc_html( (string) $ur['plans_count'] ); ?>件 /
								スポット <?php echo esc_html( (string) $ur['spots_count'] ); ?>件 /
								募集 <?php echo esc_html( (string) $ur['questions_count'] ); ?>件
							</td>
							<td>
								<form method="post" action="<?php echo esc_url( $admin_post_url ); ?>" class="ym-admin-inline-form" onsubmit="return confirm('アカウント（ID: <?php echo esc_js( (string) $ur['username'] ); ?>）を削除しますか？\nしおり・いいねは削除され、公開スポット・募集・コメントは匿名化されます。');">
									<?php wp_nonce_field( 'ym_delete_user_action' ); ?>
									<input type="hidden" name="action" value="ym_delete_user_action">
									<input type="hidden" name="ym_delete_user_id" value="<?php echo esc_attr( (string) $ur['id'] ); ?>">
									<input type="hidden" name="ym_tab" value="<?php echo esc_attr( $active_tab ); ?>">
									<input type="hidden" name="ym_user_q" value="<?php echo esc_attr( $user_q ); ?>">
									<input type="hidden" name="ym_user_paged" value="<?php echo esc_attr( (string) $user_paged ); ?>">
									<button type="submit" class="button button-small ym-admin-btn-danger">削除</button>
								</form>
							</td>
						</tr>
					<?php endforeach; ?>
				<?php endif; ?>
			</tbody>
		</table>
		<?php if ( $user_total_pages > 1 ) : ?>
			<div class="tablenav bottom">
				<div class="tablenav-pages">
					<?php
					echo wp_kses_post(
						paginate_links(
							array(
								'base'      => add_query_arg(
									array(
										'page'          => 'ym-settings',
										'ym_tab'        => $active_tab,
										'ym_user_q'     => $user_q,
										'ym_user_paged' => '%#%',
									),
									admin_url( 'options-general.php' )
								) . '#ym-admin-users-section',
								'format'    => '',
								'current'   => $user_paged,
								'total'     => $user_total_pages,
								'prev_text' => '&laquo; 前へ',
								'next_text' => '次へ &raquo;',
							)
						)
					);
					?>
				</div>
			</div>
		<?php endif; ?>

		<hr class="ym-admin-sep">

		<h2>キャッシュ・保守ツール</h2>
		<div class="ym-admin-action-row">
			<form method="post" action="<?php echo esc_url( $admin_post_url ); ?>">
				<?php ym_render_hidden_action_fields( 'rebuild_cache', $active_tab, $filter, $paged ); ?>
				<button type="submit" class="button button-secondary">高速JSONキャッシュを手動再生成する</button>
			</form>
			<form method="post" action="<?php echo esc_url( $admin_post_url ); ?>">
				<?php ym_render_hidden_action_fields( 'clear_place_cache', $active_tab, $filter, $paged ); ?>
				<button type="submit" class="button button-secondary">地図アイコン詳細キャッシュを全消去する</button>
			</form>
			<form method="post" action="<?php echo esc_url( $admin_post_url ); ?>">
				<?php ym_render_hidden_action_fields( 'repair_hours', $active_tab, $filter, $paged ); ?>
				<button type="submit" class="button button-secondary">月・火のみの古い営業時間を一括修復する</button>
			</form>
		</div>
	</div>
	<?php
}

/* ==========================================================================
   フロントエンド ショートコード＆フルスクリーンテンプレート
   ========================================================================== */

function ym_render_map_shortcode(): string {
	$browser_key = ym_get_browser_maps_key();

	$map_css_ver           = file_exists( YM_PATH . 'assets/map.css' ) ? (string) filemtime( YM_PATH . 'assets/map.css' ) : YM_VERSION;
	$map_export_js_ver     = file_exists( YM_PATH . 'assets/map-export.js' ) ? (string) filemtime( YM_PATH . 'assets/map-export.js' ) : YM_VERSION;
	$map_welcome_legal_ver = file_exists( YM_PATH . 'assets/map-welcome-legal.js' ) ? (string) filemtime( YM_PATH . 'assets/map-welcome-legal.js' ) : YM_VERSION;
	$map_pins_js_ver       = file_exists( YM_PATH . 'assets/map-pins.js' ) ? (string) filemtime( YM_PATH . 'assets/map-pins.js' ) : YM_VERSION;
	$map_mypage_js_ver     = file_exists( YM_PATH . 'assets/map-mypage.js' ) ? (string) filemtime( YM_PATH . 'assets/map-mypage.js' ) : YM_VERSION;
	$map_shiori_js_ver     = file_exists( YM_PATH . 'assets/map-shiori.js' ) ? (string) filemtime( YM_PATH . 'assets/map-shiori.js' ) : YM_VERSION;
	$map_js_ver            = file_exists( YM_PATH . 'assets/map.js' ) ? (string) filemtime( YM_PATH . 'assets/map.js' ) : YM_VERSION;

	wp_enqueue_style( 'ym-map-css', YM_URL . 'assets/map.css', array(), $map_css_ver );
	wp_enqueue_script( 'ym-map-export', YM_URL . 'assets/map-export.js', array(), $map_export_js_ver, true );
	wp_enqueue_script( 'ym-map-welcome-legal', YM_URL . 'assets/map-welcome-legal.js', array(), $map_welcome_legal_ver, true );
	wp_enqueue_script( 'ym-map-pins', YM_URL . 'assets/map-pins.js', array(), $map_pins_js_ver, true );
	wp_enqueue_script( 'ym-map-mypage', YM_URL . 'assets/map-mypage.js', array(), $map_mypage_js_ver, true );
	wp_enqueue_script( 'ym-map-shiori', YM_URL . 'assets/map-shiori.js', array(), $map_shiori_js_ver, true );
	// Google Maps JavaScript API は map.js 側で地図表示・操作時に Lazy Load する
	wp_enqueue_script( 'ym-map-js', YM_URL . 'assets/map.js', array( 'ym-map-export', 'ym-map-welcome-legal', 'ym-map-pins', 'ym-map-mypage', 'ym-map-shiori' ), $map_js_ver, true );

	$cache_info = ym_ensure_snapshot();

	if ( class_exists( 'YM_Config' ) && method_exists( 'YM_Config', 'to_frontend_config' ) ) {
		$config = YM_Config::to_frontend_config( $cache_info );
		// サーバー用キー・シークレットキーを万一にもフロントへ渡さない保険
		unset( $config['serverApiKey'], $config['turnstileSecretKey'] );
		$config['nonce'] = wp_create_nonce( 'wp_rest' );
	} else {
		$turnstile_site_key = ( class_exists( 'YM_Security' ) && method_exists( 'YM_Security', 'is_turnstile_enabled' ) && YM_Security::is_turnstile_enabled() )
			? trim( (string) get_option( 'ym_turnstile_site_key', '' ) )
			: '';
		$config = array(
			'siteTitle'        => (string) get_option( 'ym_site_title', '寄り道お助けマップ' ),
			'restUrl'          => esc_url_raw( rest_url( 'yorimichi/v1/' ) ),
			'snapshotUrl'      => $cache_info['snapshot_url'] ?? '',
			'cacheDirUrl'      => $cache_info['cache_dir_url'] ?? '',
			'nonce'            => wp_create_nonce( 'wp_rest' ),
			'hasApiKey'        => '' !== $browser_key,
			'mapId'            => trim( (string) get_option( 'ym_google_maps_map_id', '' ) ),
			'turnstileSiteKey' => $turnstile_site_key,
			'isAdmin'          => current_user_can( 'manage_options' ),
			'isDebug'          => ( defined( 'WP_DEBUG' ) && WP_DEBUG ),
			'adminXId'         => (string) get_option( 'ym_admin_x_id', '' ),
			'mainBlogUrl'      => (string) get_option( 'ym_main_blog_url', home_url( '/' ) ),
			'termsUrl'         => (string) get_option( 'ym_terms_url', '' ),
			'privacyUrl'       => (string) get_option( 'ym_privacy_url', '' ),
			'hashtag'          => (string) get_option( 'ym_hashtag', '#ずとまよ #寄り道お助けマップ' ),
			'pageUrl'          => (string) get_permalink(),
			'serverToday'      => wp_date( 'Y-m-d' ),
		);
	}

	wp_localize_script( 'ym-map-js', 'ymConfig', $config );

	return '<div id="ym-app" class="ym-container">読み込み中...</div>';
}

function ym_get_fullscreen_document_title(): string {
	$title = trim( (string) get_option( 'ym_site_title', '寄り道お助けマップ' ) );
	if ( '' === $title ) {
		$title = '寄り道お助けマップ';
	}
	$has_tour = function_exists( 'mb_strpos' )
		? ( false !== mb_strpos( $title, 'アピクラ電機' ) )
		: ( false !== strpos( $title, 'アピクラ電機' ) );
	if ( ! $has_tour ) {
		$title .= '｜ずとまよ「アピクラ電機」非公式';
	}
	return $title;
}

function ym_filter_fullscreen_document_title( string $title ): string {
	if ( ! is_page() ) {
		return $title;
	}
	global $post;
	if ( ! $post || ! has_shortcode( $post->post_content, 'yorimichi_map' ) ) {
		return $title;
	}
	return ym_get_fullscreen_document_title();
}

function ym_override_fullscreen_template( string $template ): string {
	if ( ! is_page() ) {
		return $template;
	}

	global $post;
	if ( ! $post || ! has_shortcode( $post->post_content, 'yorimichi_map' ) ) {
		return $template;
	}

	$custom_template = YM_PATH . 'templates/map-page.php';
	return file_exists( $custom_template ) ? $custom_template : $template;
}