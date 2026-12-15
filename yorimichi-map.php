<?php
/**
 * Plugin Name: Yorimichi Map
 * Description: ずとまよ遠征民のための寄り道共有マップ＆遠征記ハブプラグイン
 * Version: 1.2.2
 * Author: O
 * Requires PHP: 8.0
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'YM_VERSION', '1.2.2' );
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

function ym_render_venue_meta_box( WP_Post $post ) {
	wp_nonce_field( 'ym_save_meta', 'ym_meta_nonce' );

	$tour        = get_post_meta( $post->ID, '_ym_tour', true ) ?: 'アピクラ電機 2027';
	$prefecture  = get_post_meta( $post->ID, '_ym_prefecture', true );
	$dates       = get_post_meta( $post->ID, '_ym_dates', true );
	$event_dates = get_post_meta( $post->ID, '_ym_event_dates', true );
	$lat         = get_post_meta( $post->ID, '_ym_lat', true );
	$lng         = get_post_meta( $post->ID, '_ym_lng', true );
	$open_time   = get_post_meta( $post->ID, '_ym_open_time', true ) ?: '17:00';
	$start_time  = get_post_meta( $post->ID, '_ym_start_time', true ) ?: '18:00';
	?>
	<table class="form-table">
		<tr><th>ツアー名</th><td><input type="text" name="ym_tour" value="<?php echo esc_attr( $tour ); ?>" class="regular-text"></td></tr>
		<tr><th>都道府県</th><td><input type="text" name="ym_prefecture" value="<?php echo esc_attr( $prefecture ); ?>" placeholder="例：広島県"></td></tr>
		<tr><th>表示用日程</th><td><input type="text" name="ym_dates" value="<?php echo esc_attr( $dates ); ?>" class="regular-text" placeholder="例：2027/01/26-27, 03/04-05"></td></tr>
		<tr>
			<th>判定用開催日（YYYY-MM-DD）</th>
			<td>
				<input type="text" name="ym_event_dates" value="<?php echo esc_attr( $event_dates ); ?>" class="large-text" placeholder="例：2027-01-26,2027-01-27">
				<p class="description">カンマ区切りで全開催日を入力すると、当日・前日の自動表示判定に使われます。</p>
			</td>
		</tr>
		<tr><th>開場時間</th><td><input type="text" name="ym_open_time" value="<?php echo esc_attr( $open_time ); ?>" placeholder="例：17:00"></td></tr>
		<tr><th>開演時間</th><td><input type="text" name="ym_start_time" value="<?php echo esc_attr( $start_time ); ?>" placeholder="例：18:00"></td></tr>
		<tr><th>緯度 (lat)</th><td><input type="text" name="ym_lat" value="<?php echo esc_attr( $lat ); ?>" placeholder="例：34.3892200"></td></tr>
		<tr><th>経度 (lng)</th><td><input type="text" name="ym_lng" value="<?php echo esc_attr( $lng ); ?>" placeholder="例：132.4534500"></td></tr>
	</table>
	<?php
}

function ym_render_blog_meta_box( WP_Post $post ) {
	wp_nonce_field( 'ym_save_meta', 'ym_meta_nonce' );

	$selected_venue_id = (int) get_post_meta( $post->ID, '_ym_venue_id', true );
	$blog_url          = get_post_meta( $post->ID, '_ym_blog_url', true );
	$author            = get_post_meta( $post->ID, '_ym_author', true );
	$is_admin          = get_post_meta( $post->ID, '_ym_is_admin', true );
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
						<option value="<?php echo esc_attr( $venue->ID ); ?>" <?php selected( $selected_venue_id, $venue->ID ); ?>>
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

function ym_handle_save_post_meta( int $post_id ) {
	if ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) {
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
		$fields = array(
			'_ym_tour'        => 'ym_tour',
			'_ym_prefecture'  => 'ym_prefecture',
			'_ym_dates'       => 'ym_dates',
			'_ym_event_dates' => 'ym_event_dates',
			'_ym_open_time'   => 'ym_open_time',
			'_ym_start_time'  => 'ym_start_time',
			'_ym_lat'         => 'ym_lat',
			'_ym_lng'         => 'ym_lng',
		);
		foreach ( $fields as $meta_key => $post_key ) {
			if ( isset( $_POST[ $post_key ] ) ) {
				update_post_meta( $post_id, $meta_key, sanitize_text_field( wp_unslash( $_POST[ $post_key ] ) ) );
			}
		}
		YM_API::rebuild_snapshot_json();
	} elseif ( 'ym_blog' === $post_type ) {
		if ( isset( $_POST['ym_venue_id'] ) ) {
			update_post_meta( $post_id, '_ym_venue_id', absint( $_POST['ym_venue_id'] ) );
		}
		if ( isset( $_POST['ym_blog_url'] ) ) {
			update_post_meta( $post_id, '_ym_blog_url', esc_url_raw( wp_unslash( $_POST['ym_blog_url'] ) ) );
		}
		if ( isset( $_POST['ym_author'] ) ) {
			update_post_meta( $post_id, '_ym_author', sanitize_text_field( wp_unslash( $_POST['ym_author'] ) ) );
		}
		update_post_meta( $post_id, '_ym_is_admin', isset( $_POST['ym_is_admin'] ) ? '1' : '0' );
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
	register_setting( 'ym_settings_group', 'ym_ng_words', 'sanitize_textarea_field' );
}

/**
 * 管理画面用：投稿データの編集・削除処理
 */
function ym_handle_admin_content_post() {
	global $wpdb;

	// 1. テスト用チェーン店一括投入（5会場・14件）
	if ( isset( $_POST['ym_seed_test_chains'] ) && check_admin_referer( 'ym_seed_test_chains_nonce' ) ) {
		$count = YM_DB::seed_test_chain_spots();
		YM_API::rebuild_snapshot_json();
		echo '<div class="notice notice-success"><p>テスト用チェーン店・ファストフードを ' . esc_html( (string) $count ) . ' 件一括登録しました（すでに登録済みの店舗はスキップ）。</p></div>';
	}

	// 2. テスト用チェーン店一括削除
	if ( isset( $_POST['ym_delete_test_chains'] ) && check_admin_referer( 'ym_delete_test_chains_nonce' ) ) {
		$deleted = YM_DB::delete_test_chain_spots();
		YM_API::rebuild_snapshot_json();
		echo '<div class="notice notice-success"><p>テスト用チェーン店データ ' . esc_html( (string) $deleted ) . ' 件を一括削除しました。</p></div>';
	}

	// 3. お助け募集の編集・削除
	if ( isset( $_POST['ym_admin_edit_question'] ) && check_admin_referer( 'ym_admin_content_nonce' ) ) {
		$id     = absint( $_POST['item_id'] ?? 0 );
		$subact = sanitize_key( $_POST['sub_action'] ?? 'save' );
		$table  = $wpdb->prefix . 'ym_questions';
		if ( $id > 0 ) {
			if ( 'delete' === $subact ) {
				$wpdb->delete( $table, array( 'id' => $id ), array( '%d' ) );
				$wpdb->delete( $wpdb->prefix . 'ym_spot_reports', array( 'question_id' => $id ), array( '%d' ) );
				echo '<div class="notice notice-success"><p>お助け募集（ID:' . esc_html( (string) $id ) . '）を削除しました。</p></div>';
			} else {
				$wpdb->update(
					$table,
					array(
						'venue_id'  => absint( $_POST['venue_id'] ?? 0 ),
						'category'  => sanitize_key( $_POST['category'] ?? 'food' ),
						'time_slot' => sanitize_key( $_POST['time_slot'] ?? 'before_live' ),
						'title'     => sanitize_text_field( wp_unslash( $_POST['title'] ?? '' ) ),
						'body'      => sanitize_textarea_field( wp_unslash( $_POST['body'] ?? '' ) ),
						'nickname'  => sanitize_text_field( wp_unslash( $_POST['nickname'] ?? '名無しの遠征民' ) ),
						'is_closed' => isset( $_POST['is_closed'] ) ? 1 : 0,
						'is_hidden' => isset( $_POST['is_hidden'] ) ? 1 : 0,
					),
					array( 'id' => $id ),
					array( '%d', '%s', '%s', '%s', '%s', '%s', '%d', '%d' ),
					array( '%d' )
				);
				echo '<div class="notice notice-success"><p>お助け募集（ID:' . esc_html( (string) $id ) . '）を更新しました。</p></div>';
			}
			YM_API::rebuild_snapshot_json();
		}
	}

	// 4. 寄り道スポットの編集・削除
	if ( isset( $_POST['ym_admin_edit_spot'] ) && check_admin_referer( 'ym_admin_content_nonce' ) ) {
		$id     = absint( $_POST['item_id'] ?? 0 );
		$subact = sanitize_key( $_POST['sub_action'] ?? 'save' );
		$table  = $wpdb->prefix . 'ym_spots';
		if ( $id > 0 ) {
			if ( 'delete' === $subact ) {
				$wpdb->delete( $table, array( 'id' => $id ), array( '%d' ) );
				$wpdb->delete( $wpdb->prefix . 'ym_spot_reports', array( 'spot_id' => $id ), array( '%d' ) );
				echo '<div class="notice notice-success"><p>寄り道スポット（ID:' . esc_html( (string) $id ) . '）を削除しました。</p></div>';
			} else {
				$wpdb->update(
					$table,
					array(
						'venue_id'       => absint( $_POST['venue_id'] ?? 0 ),
						'spot_type'      => sanitize_key( $_POST['spot_type'] ?? 'yorimichi' ),
						'category'       => sanitize_key( $_POST['category'] ?? 'food' ),
						'time_slot'      => sanitize_key( $_POST['time_slot'] ?? 'anytime' ),
						'place_name'     => sanitize_text_field( wp_unslash( $_POST['place_name'] ?? '' ) ),
						'address'        => sanitize_text_field( wp_unslash( $_POST['address'] ?? '' ) ),
						'business_hours' => sanitize_text_field( wp_unslash( $_POST['business_hours'] ?? '' ) ),
						'lat'            => (float) ( $_POST['lat'] ?? 0 ),
						'lng'            => (float) ( $_POST['lng'] ?? 0 ),
						'comment'        => sanitize_textarea_field( wp_unslash( $_POST['comment'] ?? '' ) ),
						'nickname'       => sanitize_text_field( wp_unslash( $_POST['nickname'] ?? '名無しの遠征民' ) ),
						'is_hidden'      => isset( $_POST['is_hidden'] ) ? 1 : 0,
					),
					array( 'id' => $id ),
					array( '%d', '%s', '%s', '%s', '%s', '%s', '%s', '%f', '%f', '%s', '%s', '%d' ),
					array( '%d' )
				);
				echo '<div class="notice notice-success"><p>寄り道スポット（ID:' . esc_html( (string) $id ) . '）を更新しました。</p></div>';
			}
			YM_API::rebuild_snapshot_json();
		}
	}

	// 5. コメント・回答の編集・削除
	if ( isset( $_POST['ym_admin_edit_report'] ) && check_admin_referer( 'ym_admin_content_nonce' ) ) {
		$id     = absint( $_POST['item_id'] ?? 0 );
		$subact = sanitize_key( $_POST['sub_action'] ?? 'save' );
		$table  = $wpdb->prefix . 'ym_spot_reports';
		if ( $id > 0 ) {
			if ( 'delete' === $subact ) {
				$wpdb->delete( $table, array( 'id' => $id ), array( '%d' ) );
				echo '<div class="notice notice-success"><p>コメント・回答（ID:' . esc_html( (string) $id ) . '）を削除しました。</p></div>';
			} else {
				$wpdb->update(
					$table,
					array(
						'comment'   => sanitize_textarea_field( wp_unslash( $_POST['comment'] ?? '' ) ),
						'nickname'  => sanitize_text_field( wp_unslash( $_POST['nickname'] ?? '名無しの遠征民' ) ),
						'is_hidden' => isset( $_POST['is_hidden'] ) ? 1 : 0,
					),
					array( 'id' => $id ),
					array( '%s', '%s', '%d' ),
					array( '%d' )
				);
				echo '<div class="notice notice-success"><p>コメント・回答（ID:' . esc_html( (string) $id ) . '）を更新しました。</p></div>';
			}
			YM_API::rebuild_snapshot_json();
		}
	}

	// 6. 旅のしおりの編集・削除
	if ( isset( $_POST['ym_admin_edit_plan'] ) && check_admin_referer( 'ym_admin_content_nonce' ) ) {
		$id     = absint( $_POST['item_id'] ?? 0 );
		$subact = sanitize_key( $_POST['sub_action'] ?? 'save' );
		$table  = $wpdb->prefix . 'ym_plans';
		if ( $id > 0 ) {
			if ( 'delete' === $subact ) {
				$wpdb->delete( $table, array( 'id' => $id ), array( '%d' ) );
				$wpdb->delete( $wpdb->prefix . 'ym_plan_items', array( 'plan_id' => $id ), array( '%d' ) );
				echo '<div class="notice notice-success"><p>旅のしおり（ID:' . esc_html( (string) $id ) . '）を削除しました。</p></div>';
			} else {
				$wpdb->update(
					$table,
					array(
						'venue_id'       => absint( $_POST['venue_id'] ?? 0 ),
						'title'          => sanitize_text_field( wp_unslash( $_POST['title'] ?? '' ) ),
						'start_date'     => sanitize_text_field( wp_unslash( $_POST['start_date'] ?? '' ) ),
						'days_count'     => max( 1, min( 7, absint( $_POST['days_count'] ?? 1 ) ) ),
						'owner_username' => sanitize_text_field( wp_unslash( $_POST['owner_username'] ?? 'ゲスト遠征民' ) ),
						'note'           => sanitize_textarea_field( wp_unslash( $_POST['note'] ?? '' ) ),
						'is_public'      => isset( $_POST['is_public'] ) ? 1 : 0,
						'is_hidden'      => isset( $_POST['is_hidden'] ) ? 1 : 0,
						'updated_at'     => current_time( 'mysql' ),
					),
					array( 'id' => $id ),
					array( '%d', '%s', '%s', '%d', '%s', '%s', '%d', '%d', '%s' ),
					array( '%d' )
				);
				echo '<div class="notice notice-success"><p>旅のしおり（ID:' . esc_html( (string) $id ) . '）を更新しました。</p></div>';
			}
			YM_API::rebuild_snapshot_json();
		}
	}
}

function ym_render_settings_page() {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}

	global $wpdb;

	// JSONキャッシュ手動再生成
	// 地図アイコン詳細キャッシュ（transient）の全消去
	if ( isset( $_POST['ym_clear_place_cache'] ) && check_admin_referer( 'ym_clear_place_cache_action' ) ) {
		YM_API::clear_all_place_detail_transients();
		echo '<div class="notice notice-success"><p>地図アイコン詳細キャッシュをすべて削除しました。</p></div>';
	}

	// 個別スポットの手動削除
	if ( isset( $_POST['ym_delete_spot_id'] ) && check_admin_referer( 'ym_delete_spot_action' ) ) {
		$del_id = absint( $_POST['ym_delete_spot_id'] );
		if ( YM_API::delete_spot_completely( $del_id ) ) {
			echo '<div class="notice notice-success"><p>スポット（ID: ' . esc_html( (string) $del_id ) . '）を削除し、マップデータを更新しました。</p></div>';
		}
	}
	if ( isset( $_POST['ym_rebuild_cache'] ) && check_admin_referer( 'ym_rebuild_cache_action' ) ) {
		YM_API::rebuild_snapshot_json();
		echo '<div class="notice notice-success"><p>JSONキャッシュを再生成しました。</p></div>';
	}
	if ( isset( $_POST['ym_repair_hours'] ) && check_admin_referer( 'ym_repair_hours_action' ) ) {
		$repaired = YM_API::repair_incomplete_spot_hours();
		echo '<div class="notice notice-success"><p>' . esc_html( $repaired ) . '件のスポットの営業時間を全曜日データに修復しました。</p></div>';
	}

	// 通報管理アクション（非表示確定 / 通報解除・復元）
	if ( isset( $_POST['ym_moderate_action'] ) && check_admin_referer( 'ym_moderate_action_nonce' ) ) {
		$m_type   = sanitize_key( $_POST['target_type'] ?? '' );
		$m_id     = absint( $_POST['target_id'] ?? 0 );
		$m_action = sanitize_key( $_POST['ym_moderate_action'] ?? '' );
		if ( YM_API::moderate_content( $m_type, $m_id, $m_action ) ) {
			$msg = ( 'hide' === $m_action ) ? '対象コンテンツを非表示に確定しました。' : '通報を解除し、対象コンテンツを復元しました。';
			echo '<div class="notice notice-success"><p>' . esc_html( $msg ) . '</p></div>';
		} else {
			echo '<div class="notice notice-error"><p>操作に失敗しました。</p></div>';
		}
	}

	// Google Places API を使った会場別種まき補助ツール
	if ( isset( $_POST['ym_seed_chain_spots'] ) && check_admin_referer( 'ym_seed_chain_nonce' ) ) {
		$seed_venue_id = absint( $_POST['seed_venue_id'] ?? 0 );
		$seed_result   = YM_API::seed_chain_spots_for_venue( $seed_venue_id );
		if ( is_wp_error( $seed_result ) ) {
			echo '<div class="notice notice-error"><p>' . esc_html( $seed_result->get_error_message() ) . '</p></div>';
		} else {
			echo '<div class="notice notice-success"><p>選択した会場の周辺から ' . esc_html( (string) $seed_result ) . ' 件の定番チェーン店・コンビニを初期データとして追加しました。</p></div>';
		}
	}

	// テストデータ一括投入・全投稿編集の処理
	ym_handle_admin_content_post();

	$venues = get_posts(
		array(
			'post_type'   => 'ym_venue',
			'numberposts' => -1,
			'orderby'     => 'menu_order ID',
			'order'       => 'ASC',
		)
	);

	$abuse_list = YM_API::get_abuse_reports_summary();
	$type_labels = array(
		'question' => 'お助け募集',
		'spot'     => 'スポット情報',
		'report'   => 'コメント・回答',
		'plan'     => '公開しおり',
	);

	// 編集用データ取得（各最新100件）
	$all_questions = $wpdb->get_results( "SELECT * FROM {$wpdb->prefix}ym_questions ORDER BY id DESC LIMIT 100", ARRAY_A );
	$all_spots     = $wpdb->get_results( "SELECT * FROM {$wpdb->prefix}ym_spots ORDER BY id DESC LIMIT 100", ARRAY_A );
	$all_reports   = $wpdb->get_results( "SELECT * FROM {$wpdb->prefix}ym_spot_reports ORDER BY id DESC LIMIT 100", ARRAY_A );
	$all_plans     = $wpdb->get_results( "SELECT * FROM {$wpdb->prefix}ym_plans ORDER BY id DESC LIMIT 100", ARRAY_A );

	$cat_options = array(
		'ramen'       => 'ラーメン・麺類',
		'local_food'  => '名物・ご当地',
		'cafe'        => 'カフェ・喫茶',
		'food'        => 'ご飯・ファミレス・居酒屋',
		'sightseeing' => '観光・暇つぶし',
		'other'       => 'その他',
	);
	$slot_options = array(
		'anytime'     => '終日・いつでも',
		'before_live' => '開演前（昼〜夕方）',
		'after_live'  => '終演後（夜）',
	);
	$spot_type_options = array(
		'yorimichi' => '今回の寄り道',
		'past'      => '過去遠征の推し店',
		'local'     => '地元民のおすすめ',
	);

	$active_tab = sanitize_key( $_GET['ym_tab'] ?? 'spots' );
	?>
	<div class="wrap">
		<h1>アピクラ 寄り道お助け隊 設定・データ管理</h1>
		<p>固定ページにショートコード <code>[yorimichi_map]</code> を貼り付けるとマップが表示されます。</p>

		<form method="post" action="options.php">
			<?php settings_fields( 'ym_settings_group' ); ?>
			<h2>基本設定・NGワード設定</h2>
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
				<tr>
					<th>NGワード設定</th>
					<td>
						<textarea name="ym_ng_words" rows="4" class="large-text" placeholder="1行に1ワード、またはカンマ区切りで入力してください"><?php echo esc_textarea( get_option( 'ym_ng_words', '' ) ); ?></textarea>
						<p class="description">ここに登録した単語を含む投稿は送信時に自動ブロックされます（全角・半角・大文字小文字を区別せず判定）。</p>
					</td>
				</tr>
			</table>
			<?php submit_button( '設定を保存する' ); ?>
		</form>

		<hr>

		<h2>初期データ種まき・テストデータ一括投入ツール</h2>
		<div style="background:#fff; border:1px solid #ccd0d4; padding:16px; border-radius:6px; margin-bottom:20px;">
			<h3 style="margin-top:0;">A. テスト用チェーン店・ファストフード一括投入（APIキー不要・5会場14店舗）</h3>
			<p class="description">広島文化学園HBGホール・東京ガーデンシアター・SGCホール有明・なら100年会館・いわきアリオスの5会場周辺に、実在するマクドナルド・ガスト・コメダ・サイゼリヤ・スタバ・ドトール・タリーズ・デニーズ等（14店舗）を一括登録します。</p>
			<div style="display:flex; gap:12px; align-items:center; margin-top:10px; flex-wrap:wrap;">
				<form method="post">
					<?php wp_nonce_field( 'ym_seed_test_chains_nonce' ); ?>
					<input type="hidden" name="ym_seed_test_chains" value="1">
					<?php submit_button( 'テスト用チェーン店（5会場・14店舗）を一括登録する', 'primary', 'submit', false ); ?>
				</form>
				<form method="post" onsubmit="return confirm('投稿者が「テスト遠征民」のスポットを一括削除しますか？');">
					<?php wp_nonce_field( 'ym_delete_test_chains_nonce' ); ?>
					<input type="hidden" name="ym_delete_test_chains" value="1">
					<?php submit_button( 'テスト用チェーン店を一括削除する', 'delete', 'submit', false ); ?>
				</form>
			</div>

			<hr style="margin:16px 0;">

			<h3 style="margin-top:0;">B. Google Places API を使った会場別自動種まき</h3>
			<p class="description">選択した会場の周辺（半径1.2km圏内）から、定番カフェ・ファミレス・コンビニを最大3件ずつ検索し、店舗写真キャッシュ付きで自動登録します。</p>
			<form method="post" style="margin-top: 10px;">
				<?php wp_nonce_field( 'ym_seed_chain_nonce' ); ?>
				<input type="hidden" name="ym_seed_chain_spots" value="1">
				<select name="seed_venue_id" required>
					<option value="">-- 種まき対象の会場を選択してください --</option>
					<?php foreach ( $venues as $v ) : ?>
						<option value="<?php echo esc_attr( (string) $v->ID ); ?>">
							<?php echo esc_html( $v->post_title . '（' . get_post_meta( $v->ID, '_ym_dates', true ) . '）' ); ?>
						</option>
					<?php endforeach; ?>
				</select>
				<?php submit_button( '周辺チェーン店・コンビニを一括種まきする', 'secondary', 'submit', false ); ?>
			</form>
		</div>

		<hr>

		<h2 id="ym-all-posts">全投稿データの編集・公開管理</h2>
		<p class="description">すべての「寄り道スポット」「お助け募集」「コメント・回答」「旅のしおり」の内容編集・表示切替・削除が行えます。</p>

		<nav class="nav-tab-wrapper" style="margin-bottom:16px;">
			<a href="<?php echo esc_url( add_query_arg( 'ym_tab', 'spots' ) . '#ym-all-posts' ); ?>" class="nav-tab <?php echo 'spots' === $active_tab ? 'nav-tab-active' : ''; ?>">
				寄り道スポット（<?php echo count( $all_spots ); ?>）
			</a>
			<a href="<?php echo esc_url( add_query_arg( 'ym_tab', 'questions' ) . '#ym-all-posts' ); ?>" class="nav-tab <?php echo 'questions' === $active_tab ? 'nav-tab-active' : ''; ?>">
				お助け募集（<?php echo count( $all_questions ); ?>）
			</a>
			<a href="<?php echo esc_url( add_query_arg( 'ym_tab', 'reports' ) . '#ym-all-posts' ); ?>" class="nav-tab <?php echo 'reports' === $active_tab ? 'nav-tab-active' : ''; ?>">
				コメント・回答（<?php echo count( $all_reports ); ?>）
			</a>
			<a href="<?php echo esc_url( add_query_arg( 'ym_tab', 'plans' ) . '#ym-all-posts' ); ?>" class="nav-tab <?php echo 'plans' === $active_tab ? 'nav-tab-active' : ''; ?>">
				旅のしおり（<?php echo count( $all_plans ); ?>）
			</a>
		</nav>

		<?php if ( 'spots' === $active_tab ) : ?>
			<table class="widefat striped">
				<thead>
					<tr>
						<th style="width:50px;">ID</th>
						<th style="width:220px;">会場 / 種別 / カテゴリ / 時間</th>
						<th style="width:240px;">店名 / 住所 / 営業時間 / 座標</th>
						<th>メモ / 投稿者 / 状態</th>
						<th style="width:130px;">操作</th>
					</tr>
				</thead>
				<tbody>
					<?php if ( empty( $all_spots ) ) : ?>
						<tr><td colspan="5">登録されているスポットはありません。</td></tr>
					<?php else : ?>
						<?php foreach ( $all_spots as $s ) : ?>
							<tr>
								<form method="post">
									<?php wp_nonce_field( 'ym_admin_content_nonce' ); ?>
									<input type="hidden" name="ym_admin_edit_spot" value="1">
									<input type="hidden" name="item_id" value="<?php echo esc_attr( (string) $s['id'] ); ?>">
									<td><strong><?php echo esc_html( (string) $s['id'] ); ?></strong></td>
									<td>
										<select name="venue_id" style="width:100%; margin-bottom:4px;">
											<?php foreach ( $venues as $v ) : ?>
												<option value="<?php echo esc_attr( (string) $v->ID ); ?>" <?php selected( (int) $s['venue_id'], (int) $v->ID ); ?>>
													<?php echo esc_html( $v->post_title ); ?>
												</option>
											<?php endforeach; ?>
										</select>
										<select name="spot_type" style="width:100%; margin-bottom:4px;">
											<?php foreach ( $spot_type_options as $k => $label ) : ?>
												<option value="<?php echo esc_attr( $k ); ?>" <?php selected( $s['spot_type'], $k ); ?>><?php echo esc_html( $label ); ?></option>
											<?php endforeach; ?>
										</select>
										<select name="category" style="width:49%;">
											<?php foreach ( $cat_options as $k => $label ) : ?>
												<option value="<?php echo esc_attr( $k ); ?>" <?php selected( $s['category'], $k ); ?>><?php echo esc_html( $label ); ?></option>
											<?php endforeach; ?>
										</select>
										<select name="time_slot" style="width:49%;">
											<?php foreach ( $slot_options as $k => $label ) : ?>
												<option value="<?php echo esc_attr( $k ); ?>" <?php selected( $s['time_slot'], $k ); ?>><?php echo esc_html( $label ); ?></option>
											<?php endforeach; ?>
										</select>
									</td>
									<td>
										<input type="text" name="place_name" value="<?php echo esc_attr( $s['place_name'] ); ?>" style="width:100%; font-weight:bold; margin-bottom:4px;" placeholder="店名">
										<input type="text" name="address" value="<?php echo esc_attr( $s['address'] ); ?>" style="width:100%; margin-bottom:4px;" placeholder="住所">
										<input type="text" name="business_hours" value="<?php echo esc_attr( $s['business_hours'] ); ?>" style="width:100%; margin-bottom:4px;" placeholder="営業時間">
										<div style="display:flex; gap:4px;">
											<input type="text" name="lat" value="<?php echo esc_attr( (string) $s['lat'] ); ?>" style="width:50%;" placeholder="緯度">
											<input type="text" name="lng" value="<?php echo esc_attr( (string) $s['lng'] ); ?>" style="width:50%;" placeholder="経度">
										</div>
									</td>
									<td>
										<textarea name="comment" rows="3" style="width:100%; margin-bottom:4px;"><?php echo esc_textarea( $s['comment'] ); ?></textarea>
										<div style="display:flex; gap:12px; align-items:center;">
											<label>投稿者: <input type="text" name="nickname" value="<?php echo esc_attr( $s['nickname'] ); ?>" style="width:140px;"></label>
											<label><input type="checkbox" name="is_hidden" value="1" <?php checked( (int) $s['is_hidden'], 1 ); ?>> 非表示にする</label>
											<span style="color:#666;">👍 <?php echo esc_html( (string) $s['likes_count'] ); ?></span>
										</div>
									</td>
									<td>
										<button type="submit" name="sub_action" value="save" class="button button-primary" style="width:100%; margin-bottom:6px;">更新保存</button>
										<button type="submit" name="sub_action" value="delete" class="button" style="width:100%; color:#b91c1c;" onclick="return confirm('このスポットを完全に削除しますか？');">削除</button>
									</td>
								</form>
							</tr>
						<?php endforeach; ?>
					<?php endif; ?>
				</tbody>
			</table>

		<?php elseif ( 'questions' === $active_tab ) : ?>
			<table class="widefat striped">
				<thead>
					<tr>
						<th style="width:50px;">ID</th>
						<th style="width:210px;">会場 / カテゴリ / 時間</th>
						<th>タイトル・本文・投稿者・状態</th>
						<th style="width:130px;">操作</th>
					</tr>
				</thead>
				<tbody>
					<?php if ( empty( $all_questions ) ) : ?>
						<tr><td colspan="4">登録されているお助け募集はありません。</td></tr>
					<?php else : ?>
						<?php foreach ( $all_questions as $q ) : ?>
							<tr>
								<form method="post">
									<?php wp_nonce_field( 'ym_admin_content_nonce' ); ?>
									<input type="hidden" name="ym_admin_edit_question" value="1">
									<input type="hidden" name="item_id" value="<?php echo esc_attr( (string) $q['id'] ); ?>">
									<td><strong><?php echo esc_html( (string) $q['id'] ); ?></strong></td>
									<td>
										<select name="venue_id" style="width:100%; margin-bottom:4px;">
											<?php foreach ( $venues as $v ) : ?>
												<option value="<?php echo esc_attr( (string) $v->ID ); ?>" <?php selected( (int) $q['venue_id'], (int) $v->ID ); ?>>
													<?php echo esc_html( $v->post_title ); ?>
												</option>
											<?php endforeach; ?>
										</select>
										<select name="category" style="width:100%; margin-bottom:4px;">
											<?php foreach ( $cat_options as $k => $label ) : ?>
												<option value="<?php echo esc_attr( $k ); ?>" <?php selected( $q['category'], $k ); ?>><?php echo esc_html( $label ); ?></option>
											<?php endforeach; ?>
										</select>
										<select name="time_slot" style="width:100%;">
											<?php foreach ( $slot_options as $k => $label ) : ?>
												<option value="<?php echo esc_attr( $k ); ?>" <?php selected( $q['time_slot'], $k ); ?>><?php echo esc_html( $label ); ?></option>
											<?php endforeach; ?>
										</select>
									</td>
									<td>
										<input type="text" name="title" value="<?php echo esc_attr( $q['title'] ); ?>" style="width:100%; font-weight:bold; margin-bottom:4px;" placeholder="募集タイトル">
										<textarea name="body" rows="2" style="width:100%; margin-bottom:4px;"><?php echo esc_textarea( $q['body'] ); ?></textarea>
										<div style="display:flex; gap:14px; align-items:center;">
											<label>投稿者: <input type="text" name="nickname" value="<?php echo esc_attr( $q['nickname'] ); ?>" style="width:140px;"></label>
											<label><input type="checkbox" name="is_closed" value="1" <?php checked( (int) $q['is_closed'], 1 ); ?>> 解決済み</label>
											<label><input type="checkbox" name="is_hidden" value="1" <?php checked( (int) $q['is_hidden'], 1 ); ?>> 非表示にする</label>
										</div>
									</td>
									<td>
										<button type="submit" name="sub_action" value="save" class="button button-primary" style="width:100%; margin-bottom:6px;">更新保存</button>
										<button type="submit" name="sub_action" value="delete" class="button" style="width:100%; color:#b91c1c;" onclick="return confirm('このお助け募集を削除しますか？');">削除</button>
									</td>
								</form>
							</tr>
						<?php endforeach; ?>
					<?php endif; ?>
				</tbody>
			</table>

		<?php elseif ( 'reports' === $active_tab ) : ?>
			<table class="widefat striped">
				<thead>
					<tr>
						<th style="width:50px;">ID</th>
						<th style="width:160px;">紐づき先</th>
						<th>コメント・回答内容 / 投稿者 / 状態</th>
						<th style="width:130px;">操作</th>
					</tr>
				</thead>
				<tbody>
					<?php if ( empty( $all_reports ) ) : ?>
						<tr><td colspan="4">登録されているコメント・回答はありません。</td></tr>
					<?php else : ?>
						<?php foreach ( $all_reports as $r ) : ?>
							<tr>
								<form method="post">
									<?php wp_nonce_field( 'ym_admin_content_nonce' ); ?>
									<input type="hidden" name="ym_admin_edit_report" value="1">
									<input type="hidden" name="item_id" value="<?php echo esc_attr( (string) $r['id'] ); ?>">
									<td><strong><?php echo esc_html( (string) $r['id'] ); ?></strong></td>
									<td>
										Spot ID: <?php echo esc_html( (string) $r['spot_id'] ); ?><br>
										<?php if ( (int) $r['question_id'] > 0 ) : ?>
											Question ID: <?php echo esc_html( (string) $r['question_id'] ); ?>
										<?php endif; ?>
									</td>
									<td>
										<textarea name="comment" rows="2" style="width:100%; margin-bottom:4px;"><?php echo esc_textarea( $r['comment'] ); ?></textarea>
										<div style="display:flex; gap:14px; align-items:center;">
											<label>投稿者: <input type="text" name="nickname" value="<?php echo esc_attr( $r['nickname'] ); ?>" style="width:140px;"></label>
											<label><input type="checkbox" name="is_hidden" value="1" <?php checked( (int) $r['is_hidden'], 1 ); ?>> 非表示にする</label>
										</div>
									</td>
									<td>
										<button type="submit" name="sub_action" value="save" class="button button-primary" style="width:100%; margin-bottom:6px;">更新保存</button>
										<button type="submit" name="sub_action" value="delete" class="button" style="width:100%; color:#b91c1c;" onclick="return confirm('このコメントを削除しますか？');">削除</button>
									</td>
								</form>
							</tr>
						<?php endforeach; ?>
					<?php endif; ?>
				</tbody>
			</table>

		<?php elseif ( 'plans' === $active_tab ) : ?>
			<table class="widefat striped">
				<thead>
					<tr>
						<th style="width:50px;">ID</th>
						<th style="width:210px;">会場 / コード / 日程</th>
						<th>しおりタイトル・メモ・作成者・公開状態</th>
						<th style="width:130px;">操作</th>
					</tr>
				</thead>
				<tbody>
					<?php if ( empty( $all_plans ) ) : ?>
						<tr><td colspan="4">登録されている旅のしおりはありません。</td></tr>
					<?php else : ?>
						<?php foreach ( $all_plans as $p ) : ?>
							<tr>
								<form method="post">
									<?php wp_nonce_field( 'ym_admin_content_nonce' ); ?>
									<input type="hidden" name="ym_admin_edit_plan" value="1">
									<input type="hidden" name="item_id" value="<?php echo esc_attr( (string) $p['id'] ); ?>">
									<td><strong><?php echo esc_html( (string) $p['id'] ); ?></strong></td>
									<td>
										<select name="venue_id" style="width:100%; margin-bottom:4px;">
											<option value="0">-- 未指定 --</option>
											<?php foreach ( $venues as $v ) : ?>
												<option value="<?php echo esc_attr( (string) $v->ID ); ?>" <?php selected( (int) $p['venue_id'], (int) $v->ID ); ?>>
													<?php echo esc_html( $v->post_title ); ?>
												</option>
											<?php endforeach; ?>
										</select>
										<div style="margin-bottom:4px;">コード: <code><?php echo esc_html( $p['share_code'] ); ?></code></div>
										<div style="display:flex; gap:4px;">
											<input type="text" name="start_date" value="<?php echo esc_attr( $p['start_date'] ); ?>" style="width:65%;" placeholder="YYYY-MM-DD">
											<input type="number" name="days_count" value="<?php echo esc_attr( (string) $p['days_count'] ); ?>" min="1" max="7" style="width:35%;">
										</div>
									</td>
									<td>
										<input type="text" name="title" value="<?php echo esc_attr( $p['title'] ); ?>" style="width:100%; font-weight:bold; margin-bottom:4px;" placeholder="しおりタイトル">
										<textarea name="note" rows="2" style="width:100%; margin-bottom:4px;" placeholder="メモ・概要"><?php echo esc_textarea( (string) $p['note'] ); ?></textarea>
										<div style="display:flex; gap:14px; align-items:center;">
											<label>作成者: <input type="text" name="owner_username" value="<?php echo esc_attr( $p['owner_username'] ); ?>" style="width:140px;"></label>
											<label><input type="checkbox" name="is_public" value="1" <?php checked( (int) $p['is_public'], 1 ); ?>> みんなに公開</label>
											<label><input type="checkbox" name="is_hidden" value="1" <?php checked( (int) $p['is_hidden'], 1 ); ?>> 非表示にする</label>
										</div>
									</td>
									<td>
										<button type="submit" name="sub_action" value="save" class="button button-primary" style="width:100%; margin-bottom:6px;">更新保存</button>
										<button type="submit" name="sub_action" value="delete" class="button" style="width:100%; color:#b91c1c;" onclick="return confirm('このしおりを削除しますか？');">削除</button>
									</td>
								</form>
							</tr>
						<?php endforeach; ?>
					<?php endif; ?>
				</tbody>
			</table>
		<?php endif; ?>

		<hr style="margin-top: 24px;">

		<h2>通報管理一覧</h2>
		<p class="description">ユーザーから通報された投稿内容とステータスの一覧です（3件以上の通報で自動一時非表示になります）。ここから「非表示確定」または「通報解除（復元）」が行えます。</p>
		<?php if ( empty( $abuse_list ) ) : ?>
			<p>現在、通報されている投稿はありません。</p>
		<?php else : ?>
			<table class="widefat striped" style="margin-top: 12px;">
				<thead>
					<tr>
						<th style="width: 110px;">種別</th>
						<th>対象内容</th>
						<th style="width: 120px;">投稿者</th>
						<th style="width: 80px;">通報数</th>
						<th style="width: 180px;">通報理由</th>
						<th style="width: 150px;">最終通報日時</th>
						<th style="width: 110px;">状態</th>
						<th style="width: 210px;">操作</th>
					</tr>
				</thead>
				<tbody>
					<?php foreach ( $abuse_list as $row ) : ?>
						<tr>
							<td><?php echo esc_html( $type_labels[ $row['target_type'] ] ?? $row['target_type'] ); ?> (ID:<?php echo esc_html( (string) $row['target_id'] ); ?>)</td>
							<td><?php echo esc_html( $row['summary_text'] ); ?></td>
							<td><?php echo esc_html( $row['author'] ); ?></td>
							<td><strong><?php echo esc_html( (string) $row['report_count'] ); ?> 件</strong></td>
							<td><?php echo esc_html( '' !== $row['reasons'] ? $row['reasons'] : '（理由未入力）' ); ?></td>
							<td><?php echo esc_html( $row['last_reported_at'] ); ?></td>
							<td>
								<?php if ( ! empty( $row['is_hidden'] ) ) : ?>
									<span style="color: #b91c1c; font-weight: bold;">非表示中</span>
								<?php else : ?>
									<span style="color: #15803d; font-weight: bold;">公開中</span>
								<?php endif; ?>
							</td>
							<td>
								<form method="post" style="display: inline-block; margin-right: 4px;">
									<?php wp_nonce_field( 'ym_moderate_action_nonce' ); ?>
									<input type="hidden" name="target_type" value="<?php echo esc_attr( $row['target_type'] ); ?>">
									<input type="hidden" name="target_id" value="<?php echo esc_attr( (string) $row['target_id'] ); ?>">
									<input type="hidden" name="ym_moderate_action" value="hide">
									<button type="submit" class="button button-small" <?php disabled( ! empty( $row['is_hidden'] ) ); ?>>非表示確定</button>
								</form>
								<form method="post" style="display: inline-block;">
									<?php wp_nonce_field( 'ym_moderate_action_nonce' ); ?>
									<input type="hidden" name="target_type" value="<?php echo esc_attr( $row['target_type'] ); ?>">
									<input type="hidden" name="target_id" value="<?php echo esc_attr( (string) $row['target_id'] ); ?>">
									<input type="hidden" name="ym_moderate_action" value="restore">
									<button type="submit" class="button button-small">通報解除・復元</button>
								</form>
							</td>
						</tr>
					<?php endforeach; ?>
				</tbody>
			</table>
		<?php endif; ?>

		<hr style="margin-top: 24px;">

		<h2>キャッシュ管理</h2>
		<form method="post">
			<?php wp_nonce_field( 'ym_rebuild_cache_action' ); ?>
			<input type="hidden" name="ym_rebuild_cache" value="1">
			<?php submit_button( '高速JSONキャッシュを手動再生成する', 'secondary' ); ?>
		</form>
		<form method="post" style="margin-top:8px;">
			<?php wp_nonce_field( 'ym_clear_place_cache_action' ); ?>
			<input type="hidden" name="ym_clear_place_cache" value="1">
			<?php submit_button( '地図アイコン詳細キャッシュを全消去する', 'secondary' ); ?>
		</form>

		<hr style="margin:24px 0;">
		<h2>登録済みスポット一覧（手動確認・削除）</h2>
		<p class="description">営業時間が一部のみになっているデータやテストデータをここで確認して手動で削除できます。削除すると公開マップのJSONも自動更新されます。</p>
		<?php $admin_spots = YM_API::get_admin_spots_list(); ?>
		<p><strong>登録件数：<?php echo esc_html( (string) count( $admin_spots ) ); ?>件</strong></p>

		<?php if ( empty( $admin_spots ) ) : ?>
			<p>現在登録されているスポットはありません。</p>
		<?php else : ?>
			<table class="wp-list-table widefat fixed striped" style="margin-top:10px;">
				<thead>
					<tr>
						<th style="width:55px;">ID</th>
						<th style="width:170px;">会場</th>
						<th style="width:200px;">スポット名・住所</th>
						<th>営業時間（保存データ）</th>
						<th style="width:130px;">曜日データ</th>
						<th style="width:85px;">操作</th>
					</tr>
				</thead>
				<tbody>
					<?php foreach ( $admin_spots as $sp ) : ?>
						<tr>
							<td><?php echo esc_html( (string) $sp['id'] ); ?></td>
							<td><?php echo esc_html( $sp['venue_name'] ); ?></td>
							<td>
								<strong><?php echo esc_html( $sp['place_name'] ); ?></strong>
								<?php if ( '' !== $sp['address'] ) : ?>
									<br><span style="font-size:12px;color:#666;"><?php echo esc_html( $sp['address'] ); ?></span>
								<?php endif; ?>
							</td>
							<td style="font-size:12px;word-break:break-all;">
								<?php echo '' !== $sp['business_hours'] ? esc_html( $sp['business_hours'] ) : '<span style="color:#999;">（未設定）</span>'; ?>
							</td>
							<td>
								<?php if ( $sp['weekday_count'] >= 7 ) : ?>
									<span style="display:inline-block;padding:2px 6px;background:#e6f4ea;color:#137333;border-radius:4px;font-size:12px;font-weight:bold;">全7曜日あり</span>
								<?php elseif ( $sp['weekday_count'] > 0 ) : ?>
									<span style="display:inline-block;padding:2px 6px;background:#fce8e6;color:#c5221f;border-radius:4px;font-size:12px;font-weight:bold;"><?php echo esc_html( (string) $sp['weekday_count'] ); ?>曜日のみ</span>
								<?php else : ?>
									<span style="display:inline-block;padding:2px 6px;background:#fef7e0;color:#b06000;border-radius:4px;font-size:12px;">配列なし</span>
								<?php endif; ?>
							</td>
							<td>
								<form method="post" onsubmit="return confirm('ID: <?php echo esc_js( (string) $sp['id'] ); ?>「<?php echo esc_js( $sp['place_name'] ); ?>」を完全に削除しますか？');">
									<?php wp_nonce_field( 'ym_delete_spot_action' ); ?>
									<input type="hidden" name="ym_delete_spot_id" value="<?php echo esc_attr( (string) $sp['id'] ); ?>">
									<button type="submit" class="button button-small" style="color:#b32d2e;border-color:#b32d2e;">削除</button>
								</form>
							</td>
						</tr>
					<?php endforeach; ?>
				</tbody>
			</table>
		<?php endif; ?>

		<form method="post" style="margin-top:8px;">
			<?php wp_nonce_field( 'ym_repair_hours_action' ); ?>
			<input type="hidden" name="ym_repair_hours" value="1">
			<?php submit_button( '月・火のみの古い営業時間を一括修復する', 'secondary' ); ?>
		</form>
	</div>
	<?php
}

function ym_render_map_shortcode() {
	$api_key = get_option( 'ym_google_maps_api_key', '' );

	wp_enqueue_style( 'ym-map-css', YM_URL . 'assets/map.css', array(), YM_VERSION );

	if ( ! empty( $api_key ) ) {
		wp_enqueue_script(
			'google-maps-api',
			'https://maps.googleapis.com/maps/api/js?key=' . rawurlencode( $api_key ) . '&libraries=places,marker&language=ja&region=JP&loading=async',
			array(),
			null,
			array(
				'in_footer' => true,
				'strategy'  => 'async',
			)
		);
	}

	wp_enqueue_script( 'ym-map-js', YM_URL . 'assets/map.js', array(), YM_VERSION, true );

	$cache_info = YM_API::ensure_snapshot_json();
	$is_debug   = defined( 'WP_DEBUG' ) && WP_DEBUG;

	wp_localize_script(
		'ym-map-js',
		'ymConfig',
		array(
			'siteTitle'   => get_option( 'ym_site_title', 'アピクラ 寄り道お助け隊' ),
			'restUrl'     => esc_url_raw( rest_url( 'yorimichi/v1/' ) ),
			'snapshotUrl' => $cache_info['snapshot_url'],
			'cacheDirUrl' => $cache_info['cache_dir_url'],
			'nonce'       => wp_create_nonce( 'wp_rest' ),
			'hasApiKey'   => ! empty( $api_key ),
			'isAdmin'     => current_user_can( 'manage_options' ),
			'isDebug'     => $is_debug,
			'adminXId'    => get_option( 'ym_admin_x_id', '' ),
			'mainBlogUrl' => get_option( 'ym_main_blog_url', home_url( '/' ) ),
			'hashtag'     => get_option( 'ym_hashtag', '#ずとまよ #寄り道お助け隊' ),
			'pageUrl'     => get_permalink(),
			'serverToday' => wp_date( 'Y-m-d' ),
		)
	);

	return '<div id="ym-app" class="ym-container">読み込み中...</div>';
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