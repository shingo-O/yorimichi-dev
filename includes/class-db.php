<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class YM_DB {

	public const DB_VERSION     = '2.0.9';
	public const CRON_PENDING   = 'ym_process_pending_spots';
	public const CRON_CLEANUP   = 'ym_daily_cleanup';

	public static function activate() {
		self::create_tables();

		// 初回アクティベーション時のみ未登録であれば投入（既存データは一切削除しない）
		$existing_count = wp_count_posts( 'ym_venue' );
		if ( empty( $existing_count->publish ) && empty( $existing_count->draft ) ) {
			self::seed_venues_from_json();
		}

		self::schedule_cron_events();
		update_option( 'ym_db_version', self::DB_VERSION );
	}

	public static function deactivate() {
		wp_clear_scheduled_hook( self::CRON_PENDING );
		wp_clear_scheduled_hook( self::CRON_CLEANUP );
	}

	public static function maybe_upgrade() {
		$installed = (string) get_option( 'ym_db_version', '0' );
		if ( version_compare( $installed, self::DB_VERSION, '<' ) ) {
			self::create_tables();
			wp_clear_scheduled_hook( 'ym_process_pending_spots_cron' );
			self::schedule_cron_events();
			if ( version_compare( $installed, '2.0.1', '<' ) ) {
				self::seed_venues_from_json();
			}
			if ( version_compare( $installed, '2.0.4', '<' ) ) {
				self::migrate_plan_items_v203();
				self::backfill_user_ids_v204();
			}
			if ( version_compare( $installed, '2.0.7', '<' ) ) {
				self::cleanup_google_cached_photos();
			}
			if ( version_compare( $installed, '2.0.8', '<' ) ) {
				self::backfill_user_ids_v208();
			}
			if ( version_compare( $installed, '2.0.9', '<' ) ) {
				self::migrate_site_title_v209();
			}
			update_option( 'ym_db_version', self::DB_VERSION );
		}
	}

	/**
	 * v2.0.7 安全クリーンアップ:
	 * Google Places API 由来のキャッシュ画像と extra_json.photo_url のみを削除（ユーザー投稿画像は完全保護）
	 */
	public static function cleanup_google_cached_photos(): array {
		global $wpdb;
		$deleted_files = 0;
		$cleaned_rows  = 0;

		// 1. yorimichi-cache/photos/ 配下の Google キャッシュ画像のみ削除（YM_Image_Storage 保存先は対象外）
		$upload     = wp_upload_dir();
		$photos_dir = trailingslashit( $upload['basedir'] ) . 'yorimichi-cache/photos';
		if ( is_dir( $photos_dir ) ) {
			$files = glob( $photos_dir . '/*' );
			if ( is_array( $files ) ) {
				foreach ( $files as $file ) {
					if ( is_file( $file ) && @unlink( $file ) ) {
						$deleted_files++;
					}
				}
			}
		}

		// 2. ym_spots.extra_json 内の Google 由来 photo_url 参照のみクリア
		$t_spots = $wpdb->prefix . 'ym_spots';
		$rows    = (array) $wpdb->get_results(
			"SELECT id, extra_json FROM {$t_spots}
			 WHERE extra_json LIKE '%yorimichi-cache/photos/%'
			    OR extra_json LIKE '%places.googleapis.com%'",
			ARRAY_A
		);
		foreach ( $rows as $row ) {
			$extra = json_decode( (string) ( $row['extra_json'] ?? '' ), true );
			if ( ! is_array( $extra ) || empty( $extra['photo_url'] ) ) {
				continue;
			}
			$purl = (string) $extra['photo_url'];
			if ( str_contains( $purl, 'yorimichi-cache/photos/' ) || str_contains( $purl, 'places.googleapis.com' ) ) {
				unset( $extra['photo_url'] );
				$wpdb->update(
					$t_spots,
					array( 'extra_json' => ! empty( $extra ) ? wp_json_encode( $extra, JSON_UNESCAPED_UNICODE ) : '' ),
					array( 'id' => (int) $row['id'] ),
					array( '%s' ),
					array( '%d' )
				);
				$cleaned_rows++;
			}
		}

		if ( class_exists( 'YM_Snapshot_Cache' ) ) {
			YM_Snapshot_Cache::rebuild();
		}

		return array(
			'deleted_files' => $deleted_files,
			'cleaned_rows'  => $cleaned_rows,
		);
	}

	/**
	 * v2.0.3 非破壊マイグレーション:
	 * ym_plan_items の status (candidate / scheduled) と item_type (spot / goods / live / custom) を正規化
	 */
	public static function migrate_plan_items_v203() {
		global $wpdb;
		$t_items = $wpdb->prefix . 'ym_plan_items';

		// 1. status の正規化（candidate / scheduled）
		$wpdb->query(
			"UPDATE {$t_items}
			 SET status = CASE
				WHEN item_type = 'candidate' OR TRIM(COALESCE(custom_time, '')) = '' THEN 'candidate'
				ELSE 'scheduled'
			 END
			 WHERE status IS NULL OR status = '' OR status NOT IN ('candidate', 'scheduled') OR item_type = 'candidate'"
		);

		// 2. item_type を純粋な種別（spot / goods / live / custom）へ正規化
		$wpdb->query(
			"UPDATE {$t_items}
			 SET item_type = CASE
				WHEN spot_id > 0 THEN 'spot'
				WHEN TRIM(COALESCE(custom_title, '')) = 'グッズ受け取り' THEN 'goods'
				WHEN item_type IN ('live', 'official')
					OR TRIM(COALESCE(custom_title, '')) LIKE '%開場'
					OR TRIM(COALESCE(custom_title, '')) LIKE '%開演' THEN 'live'
				ELSE 'custom'
			 END"
		);
	}

	/**
	 * v2.0.4 非破壊バックフィル（Phase 2 下地）:
	 * ym_plans.user_id および ym_users.username と完全一致する既存行の user_id を補完
	 */
	public static function backfill_user_ids_v204() {
		global $wpdb;
		$p         = $wpdb->prefix;
		$t_users   = $p . 'ym_users';
		$t_plans   = $p . 'ym_plans';
		$t_spots   = $p . 'ym_spots';
		$t_q       = $p . 'ym_questions';
		$t_reports = $p . 'ym_spot_reports';

		// ym_plans: owner_user_id が既に設定されている行を user_id へ同期
		$wpdb->query(
			"UPDATE {$t_plans}
			 SET user_id = owner_user_id
			 WHERE user_id = 0 AND owner_user_id > 0"
		);

		// ym_plans: username 完全一致で user_id / owner_user_id を非破壊バックフィル
		$wpdb->query(
			"UPDATE {$t_plans} pl
			 INNER JOIN {$t_users} u ON pl.owner_username = u.username
			 SET pl.user_id = u.id,
			     pl.owner_user_id = CASE WHEN pl.owner_user_id = 0 THEN u.id ELSE pl.owner_user_id END
			 WHERE pl.user_id = 0 AND pl.is_guest = 0"
		);

		// ym_spots / ym_questions / ym_spot_reports: 非匿名かつ user_id = 0 の行を username 完全一致で補完
		foreach ( array( $t_spots, $t_q, $t_reports ) as $tbl ) {
			$wpdb->query(
				"UPDATE {$tbl} t
				 INNER JOIN {$t_users} u ON t.nickname = u.username
				 SET t.user_id = u.id
				 WHERE t.user_id = 0 AND t.post_anonymous = 0"
			);
		}
	}

	/**
	 * v2.0.8 非破壊バックフィル（Phase 2）:
	 * SHOW COLUMNS で安全にガードしたうえで、4テーブルの user_id = 0 レコードを ym_users.username 一致で冪等補完
	 */
	public static function backfill_user_ids_v208() {
		global $wpdb;
		$p         = $wpdb->prefix;
		$t_users   = $p . 'ym_users';
		$t_plans   = $p . 'ym_plans';
		$t_spots   = $p . 'ym_spots';
		$t_q       = $p . 'ym_questions';
		$t_reports = $p . 'ym_spot_reports';

		$has_col = static function ( string $table, string $column ) use ( $wpdb ): bool {
			$found = $wpdb->get_var( $wpdb->prepare( "SHOW COLUMNS FROM {$table} LIKE %s", $column ) );
			return ! empty( $found );
		};

		if ( ! $has_col( $t_users, 'username' ) ) {
			return;
		}

		if ( $has_col( $t_plans, 'user_id' ) ) {
			if ( $has_col( $t_plans, 'owner_user_id' ) ) {
				$wpdb->query(
					"UPDATE {$t_plans}
					 SET user_id = owner_user_id
					 WHERE user_id = 0 AND owner_user_id > 0"
				);
			}
			if ( $has_col( $t_plans, 'owner_username' ) && $has_col( $t_plans, 'is_guest' ) ) {
				$wpdb->query(
					"UPDATE {$t_plans} pl
					 INNER JOIN {$t_users} u ON pl.owner_username = u.username
					 SET pl.user_id = u.id,
					     pl.owner_user_id = CASE WHEN pl.owner_user_id = 0 THEN u.id ELSE pl.owner_user_id END
					 WHERE pl.user_id = 0 AND pl.is_guest = 0"
				);
			}
		}

		foreach ( array( $t_spots, $t_q, $t_reports ) as $tbl ) {
			if ( $has_col( $tbl, 'user_id' ) && $has_col( $tbl, 'nickname' ) && $has_col( $tbl, 'post_anonymous' ) ) {
				$wpdb->query(
					"UPDATE {$tbl} t
					 INNER JOIN {$t_users} u ON t.nickname = u.username
					 SET t.user_id = u.id
					 WHERE t.user_id = 0 AND t.post_anonymous = 0"
				);
			}
		}
	}

	/**
	 * v2.0.9 非破壊マイグレーション:
	 * 旧サイトタイトル「アピクラ 寄り道お助け隊」が未変更のまま残っている場合のみ新名称へ自動移行
	 */
	public static function migrate_site_title_v209(): bool {
		$current = trim( (string) get_option( 'ym_site_title', '' ) );
		if ( 'アピクラ 寄り道お助け隊' !== $current ) {
			return false;
		}
		update_option( 'ym_site_title', 'アピクラ 寄り道お助けマップ' );
		update_option( 'ym_snapshot_version', (string) time() );
		if ( class_exists( 'YM_Snapshot_Cache' ) ) {
			YM_Snapshot_Cache::rebuild();
		}
		return true;
	}

	public static function schedule_cron_events() {
		$tz = wp_timezone();

		if ( ! wp_next_scheduled( self::CRON_PENDING ) ) {
			$next = new DateTimeImmutable( 'tomorrow 04:00:00', $tz );
			wp_schedule_event( $next->getTimestamp(), 'hourly', self::CRON_PENDING );
		}

		if ( ! wp_next_scheduled( self::CRON_CLEANUP ) ) {
			$next = new DateTimeImmutable( 'tomorrow 03:30:00', $tz );
			wp_schedule_event( $next->getTimestamp(), 'daily', self::CRON_CLEANUP );
		}
	}

	public static function create_tables() {
		global $wpdb;
		$charset_collate = $wpdb->get_charset_collate();

		require_once ABSPATH . 'wp-admin/includes/upgrade.php';

		$p = $wpdb->prefix;

		// @deprecated 列（crowd_today_count, crowd_today_date, deadline_date, is_official）はデータ喪失防止のため自動DROPせず保持
		$sql_questions = "CREATE TABLE {$p}ym_questions (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			venue_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
			user_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
			guest_token_hash CHAR(64) NOT NULL DEFAULT '',
			post_anonymous TINYINT(1) NOT NULL DEFAULT 0,
			category VARCHAR(32) NOT NULL DEFAULT 'ramen',
			time_slot VARCHAR(32) NOT NULL DEFAULT 'before_live',
			party_size VARCHAR(32) NOT NULL DEFAULT 'solo',
			transport VARCHAR(32) NOT NULL DEFAULT 'walk',
			is_urgent TINYINT(1) NOT NULL DEFAULT 0,
			is_closed TINYINT(1) NOT NULL DEFAULT 0,
			is_official TINYINT(1) NOT NULL DEFAULT 0,
			is_hidden TINYINT(1) NOT NULL DEFAULT 0,
			deadline_date VARCHAR(20) NOT NULL DEFAULT '',
			title VARCHAR(120) NOT NULL,
			body TEXT NOT NULL,
			extra_json LONGTEXT NULL,
			nickname VARCHAR(60) NOT NULL DEFAULT '名無しの遠征民',
			created_at DATETIME NOT NULL,
			PRIMARY KEY  (id),
			KEY idx_venue (venue_id),
			KEY idx_user (user_id),
			KEY idx_hidden (is_hidden)
		) {$charset_collate};";

		$sql_spots = "CREATE TABLE {$p}ym_spots (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			venue_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
			user_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
			guest_token_hash CHAR(64) NOT NULL DEFAULT '',
			post_anonymous TINYINT(1) NOT NULL DEFAULT 0,
			spot_type VARCHAR(32) NOT NULL DEFAULT 'yorimichi',
			category VARCHAR(32) NOT NULL DEFAULT 'ramen',
			time_slot VARCHAR(32) NOT NULL DEFAULT 'anytime',
			status VARCHAR(24) NOT NULL DEFAULT 'approved',
			retry_count TINYINT UNSIGNED NOT NULL DEFAULT 0,
			tags_json TEXT NULL,
			extra_json LONGTEXT NULL,
			place_name VARCHAR(150) NOT NULL,
			address VARCHAR(255) NOT NULL DEFAULT '',
			business_hours VARCHAR(255) NOT NULL DEFAULT '',
			google_place_id VARCHAR(120) NOT NULL DEFAULT '',
			image_url VARCHAR(500) NOT NULL DEFAULT '',
			image_status VARCHAR(24) NOT NULL DEFAULT 'none',
			lat DECIMAL(10,7) NOT NULL DEFAULT 0,
			lng DECIMAL(10,7) NOT NULL DEFAULT 0,
			comment TEXT NOT NULL,
			nickname VARCHAR(60) NOT NULL DEFAULT '名無しの遠征民',
			likes_count INT UNSIGNED NOT NULL DEFAULT 0,
			crowd_today_count INT UNSIGNED NOT NULL DEFAULT 0,
			crowd_today_date VARCHAR(10) NOT NULL DEFAULT '',
			is_hidden TINYINT(1) NOT NULL DEFAULT 0,
			created_at DATETIME NOT NULL,
			PRIMARY KEY  (id),
			KEY idx_venue (venue_id),
			KEY idx_user (user_id),
			KEY idx_place (google_place_id),
			KEY idx_status (status),
			KEY idx_hidden (is_hidden),
			KEY idx_image_status (image_status)
		) {$charset_collate};";

		$sql_reports = "CREATE TABLE {$p}ym_spot_reports (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			spot_id BIGINT UNSIGNED NOT NULL,
			question_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
			user_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
			guest_token_hash CHAR(64) NOT NULL DEFAULT '',
			post_anonymous TINYINT(1) NOT NULL DEFAULT 0,
			image_url VARCHAR(500) NOT NULL DEFAULT '',
			image_status VARCHAR(24) NOT NULL DEFAULT 'none',
			comment TEXT NOT NULL,
			extra_json LONGTEXT NULL,
			nickname VARCHAR(60) NOT NULL DEFAULT '名無しの遠征民',
			is_hidden TINYINT(1) NOT NULL DEFAULT 0,
			created_at DATETIME NOT NULL,
			PRIMARY KEY  (id),
			KEY idx_spot (spot_id),
			KEY idx_question (question_id),
			KEY idx_question_spot (question_id, spot_id),
			KEY idx_user (user_id),
			KEY idx_hidden (is_hidden)
		) {$charset_collate};";

		$sql_plans = "CREATE TABLE {$p}ym_plans (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			share_code VARCHAR(32) NOT NULL,
			user_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
			owner_user_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
			guest_id VARCHAR(32) NOT NULL DEFAULT '',
			guest_token_hash CHAR(64) NOT NULL DEFAULT '',
			is_guest TINYINT(1) NOT NULL DEFAULT 1,
			owner_username VARCHAR(60) NOT NULL DEFAULT 'ゲスト遠征民',
			venue_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
			title VARCHAR(120) NOT NULL,
			start_date VARCHAR(10) NOT NULL DEFAULT '',
			days_count TINYINT UNSIGNED NOT NULL DEFAULT 1,
			is_public TINYINT(1) NOT NULL DEFAULT 0,
			is_official TINYINT(1) NOT NULL DEFAULT 0,
			is_hidden TINYINT(1) NOT NULL DEFAULT 0,
			note TEXT NULL,
			extra_json LONGTEXT NULL,
			likes_count INT UNSIGNED NOT NULL DEFAULT 0,
			created_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL,
			PRIMARY KEY  (id),
			UNIQUE KEY uniq_share (share_code),
			KEY idx_user (user_id),
			KEY idx_owner_user (owner_user_id),
			KEY idx_owner (owner_username),
			KEY idx_venue (venue_id),
			KEY idx_public_hidden (is_public, is_hidden)
		) {$charset_collate};";

		$sql_items = "CREATE TABLE {$p}ym_plan_items (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			plan_id BIGINT UNSIGNED NOT NULL,
			item_type VARCHAR(20) NOT NULL DEFAULT 'spot',
			status VARCHAR(20) NOT NULL DEFAULT 'scheduled',
			spot_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
			day_number TINYINT UNSIGNED NOT NULL DEFAULT 1,
			target_date VARCHAR(10) NOT NULL DEFAULT '',
			time_slot VARCHAR(32) NOT NULL DEFAULT 'anytime',
			custom_time VARCHAR(10) NOT NULL DEFAULT '',
			end_time VARCHAR(10) NOT NULL DEFAULT '',
			duration_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 60,
			custom_title VARCHAR(150) NOT NULL DEFAULT '',
			memo VARCHAR(255) NOT NULL DEFAULT '',
			place_json LONGTEXT NULL,
			sort_order INT UNSIGNED NOT NULL DEFAULT 0,
			PRIMARY KEY  (id),
			KEY idx_plan (plan_id),
			KEY idx_plan_status (plan_id, status),
			KEY idx_spot (spot_id),
			KEY idx_spot_date (spot_id, target_date)
		) {$charset_collate};";

		$sql_users = "CREATE TABLE {$p}ym_users (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			username VARCHAR(60) NOT NULL,
			display_name VARCHAR(60) NOT NULL DEFAULT '',
			pass_hash VARCHAR(255) NOT NULL,
			default_anonymous TINYINT(1) NOT NULL DEFAULT 0,
			is_official TINYINT(1) NOT NULL DEFAULT 0,
			created_at DATETIME NOT NULL,
			PRIMARY KEY  (id),
			UNIQUE KEY uniq_user (username)
		) {$charset_collate};";

		$sql_sessions = "CREATE TABLE {$p}ym_sessions (
			token_hash CHAR(64) NOT NULL,
			user_id BIGINT UNSIGNED NOT NULL,
			created_at DATETIME NOT NULL,
			expires_at DATETIME NOT NULL,
			last_seen_at DATETIME NOT NULL,
			PRIMARY KEY  (token_hash),
			KEY idx_user (user_id),
			KEY idx_expires (expires_at)
		) {$charset_collate};";

		$sql_api_usage = "CREATE TABLE {$p}ym_api_usage (
			usage_date DATE NOT NULL,
			bucket VARCHAR(32) NOT NULL,
			used_count INT UNSIGNED NOT NULL DEFAULT 0,
			updated_at DATETIME NOT NULL,
			PRIMARY KEY  (usage_date, bucket)
		) {$charset_collate};";

		$sql_rate_limits = "CREATE TABLE {$p}ym_rate_limits (
			bucket_key VARCHAR(96) NOT NULL,
			hit_count INT UNSIGNED NOT NULL DEFAULT 0,
			expires_at INT UNSIGNED NOT NULL,
			PRIMARY KEY  (bucket_key),
			KEY idx_expires (expires_at)
		) {$charset_collate};";

		$sql_likes = "CREATE TABLE {$p}ym_likes (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			user_id BIGINT UNSIGNED NOT NULL,
			target_type VARCHAR(20) NOT NULL,
			target_id BIGINT UNSIGNED NOT NULL,
			created_at DATETIME NOT NULL,
			PRIMARY KEY  (id),
			UNIQUE KEY uniq_user_like (user_id, target_type, target_id),
			KEY idx_target (target_type, target_id)
		) {$charset_collate};";

		$sql_abuse = "CREATE TABLE {$p}ym_abuse_reports (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			target_type VARCHAR(20) NOT NULL,
			target_id BIGINT UNSIGNED NOT NULL,
			ip_hash VARCHAR(64) NOT NULL,
			reason VARCHAR(120) NOT NULL DEFAULT '',
			status VARCHAR(20) NOT NULL DEFAULT 'open',
			created_at DATETIME NOT NULL,
			PRIMARY KEY  (id),
			UNIQUE KEY uniq_report (target_type, target_id, ip_hash),
			KEY idx_target_status (target_type, target_id, status)
		) {$charset_collate};";

		foreach ( array(
			$sql_questions,
			$sql_spots,
			$sql_reports,
			$sql_plans,
			$sql_items,
			$sql_users,
			$sql_sessions,
			$sql_api_usage,
			$sql_rate_limits,
			$sql_likes,
			$sql_abuse,
		) as $sql ) {
			dbDelta( $sql );
		}
	}

	/**
	 * 非破壊（Upsertのみ）の会場データ投入。既存の手動追加会場は一切削除しない。
	 *
	 * @return array{inserted:int,updated:int,error:string}
	 */
	public static function seed_venues_from_json( string $json_path = '' ): array {
		if ( '' === $json_path ) {
			$json_path = YM_PATH . 'data/tour-2027-venues.json';
		}
		if ( ! is_readable( $json_path ) ) {
			error_log( '[YorimichiMap] Venue JSON not readable: ' . $json_path );
			return array( 'inserted' => 0, 'updated' => 0, 'error' => '会場マスターJSONが読み込めませんでした。' );
		}

		$raw  = file_get_contents( $json_path );
		$data = is_string( $raw ) ? json_decode( $raw, true ) : null;
		if ( ! is_array( $data ) || empty( $data['venues'] ) || ! is_array( $data['venues'] ) ) {
			error_log( '[YorimichiMap] Invalid venue JSON: ' . $json_path );
			return array( 'inserted' => 0, 'updated' => 0, 'error' => '会場マスターJSONの形式が不正です。' );
		}

		$tour_name      = sanitize_text_field( (string) ( $data['tour'] ?? '' ) );
		$tour_id        = sanitize_key( (string) ( $data['tour_id'] ?? '' ) );
		$existing_posts = get_posts(
			array(
				'post_type'   => 'ym_venue',
				'numberposts' => -1,
				'post_status' => 'any',
				'orderby'     => 'ID',
				'order'       => 'ASC',
			)
		);

		$used_ids = array();
		$inserted = 0;
		$updated  = 0;

		foreach ( $data['venues'] as $idx => $v ) {
			$title    = sanitize_text_field( (string) ( $v['title'] ?? '' ) );
			$key      = sanitize_key( (string) ( $v['key'] ?? '' ) );
			$hall_key = sanitize_key( (string) ( $v['hall_key'] ?? '' ) );
			if ( '' === $hall_key && '' !== $key ) {
				$hall_key = sanitize_key( (string) preg_replace( '/^\d{4}-/', '', $key ) );
			}
			if ( '' === $title ) {
				continue;
			}

			$matched = null;
			foreach ( $existing_posts as $ep ) {
				if ( in_array( $ep->ID, $used_ids, true ) ) {
					continue;
				}
				$ep_key = (string) get_post_meta( $ep->ID, '_ym_venue_key', true );
				if ( '' !== $key && $ep_key === $key ) {
					$matched = $ep;
					break;
				}
				if ( $ep->post_title === $title ) {
					$matched = $ep;
					break;
				}
			}
			if ( ! $matched ) {
				foreach ( $existing_posts as $ep ) {
					if ( in_array( $ep->ID, $used_ids, true ) ) {
						continue;
					}
					foreach ( (array) ( $v['keywords'] ?? array() ) as $kw ) {
						$kw_str = (string) $kw;
						if ( '' !== $kw_str ) {
							$pos = function_exists( 'mb_strpos' ) ? mb_strpos( $ep->post_title, $kw_str ) : strpos( $ep->post_title, $kw_str );
							if ( false !== $pos ) {
								$matched = $ep;
								break 2;
							}
						}
					}
				}
			}

			if ( $matched ) {
				$post_id = (int) $matched->ID;
				wp_update_post(
					array(
						'ID'          => $post_id,
						'post_title'  => $title,
						'post_status' => 'publish',
						'menu_order'  => $idx + 1,
					)
				);
				++$updated;
			} else {
				$post_id = (int) wp_insert_post(
					array(
						'post_type'   => 'ym_venue',
						'post_title'  => $title,
						'post_status' => 'publish',
						'menu_order'  => $idx + 1,
					)
				);
				if ( $post_id > 0 ) {
					++$inserted;
				}
			}

			if ( $post_id > 0 ) {
				$used_ids[] = $post_id;
				if ( '' !== $key ) {
					update_post_meta( $post_id, '_ym_venue_key', $key );
				}
				if ( '' !== $hall_key ) {
					update_post_meta( $post_id, '_ym_hall_key', $hall_key );
				}
				if ( '' !== $tour_id ) {
					update_post_meta( $post_id, '_ym_tour_id', $tour_id );
				}
				update_post_meta( $post_id, '_ym_tour', $tour_name );
				update_post_meta( $post_id, '_ym_prefecture', sanitize_text_field( (string) ( $v['prefecture'] ?? '' ) ) );
				update_post_meta( $post_id, '_ym_dates', sanitize_text_field( (string) ( $v['dates'] ?? '' ) ) );
				update_post_meta( $post_id, '_ym_event_dates', sanitize_text_field( (string) ( $v['event_dates'] ?? '' ) ) );
				update_post_meta( $post_id, '_ym_lat', (float) ( $v['lat'] ?? 0 ) );
				update_post_meta( $post_id, '_ym_lng', (float) ( $v['lng'] ?? 0 ) );
				update_post_meta( $post_id, '_ym_open_time', sanitize_text_field( (string) ( $v['open_time'] ?? '' ) ) );
				update_post_meta( $post_id, '_ym_start_time', sanitize_text_field( (string) ( $v['start_time'] ?? '' ) ) );
				if ( ! empty( $v['hubs'] ) && is_array( $v['hubs'] ) ) {
					update_post_meta( $post_id, '_ym_hubs_json', wp_json_encode( $v['hubs'], JSON_UNESCAPED_UNICODE ) );
				}
			}
		}

		if ( class_exists( 'YM_Snapshot_Cache' ) ) {
			YM_Snapshot_Cache::rebuild();
		}

		return array( 'inserted' => $inserted, 'updated' => $updated, 'error' => '' );
	}

	public static function seed_default_venues(): array {
		return self::seed_venues_from_json();
	}

	/**
	 * テスト用チェーン店一括投入（APIキー不要・ダミー座標付き）
	 */
	public static function seed_test_chain_spots(): int {
		global $wpdb;
		$table  = $wpdb->prefix . 'ym_spots';
		$venues = get_posts(
			array(
				'post_type'   => 'ym_venue',
				'post_status' => 'publish',
				'numberposts' => 5,
				'orderby'     => 'menu_order ID',
				'order'       => 'ASC',
			)
		);
		if ( empty( $venues ) ) {
			return 0;
		}

		$samples = array(
			array( 'name' => 'テスト喫茶・駅前店', 'cat' => 'cafe', 'slot' => 'before_live', 'dlat' => 0.002, 'dlng' => 0.002 ),
			array( 'name' => 'テストラーメン・本店', 'cat' => 'ramen', 'slot' => 'after_live', 'dlat' => -0.002, 'dlng' => 0.003 ),
		);

		$inserted = 0;
		$now      = current_time( 'mysql' );
		foreach ( $venues as $v ) {
			$v_lat = (float) get_post_meta( $v->ID, '_ym_lat', true );
			$v_lng = (float) get_post_meta( $v->ID, '_ym_lng', true );
			if ( 0.0 === $v_lat && 0.0 === $v_lng ) {
				continue;
			}
			foreach ( $samples as $sp ) {
				$pname  = $sp['name'] . '（' . mb_substr( $v->post_title, 0, 8 ) . '）';
				$exists = $wpdb->get_var(
					$wpdb->prepare( "SELECT id FROM {$table} WHERE venue_id = %d AND place_name = %s", $v->ID, $pname )
				);
				if ( $exists ) {
					continue;
				}
				$wpdb->insert(
					$table,
					array(
						'venue_id'       => (int) $v->ID,
						'spot_type'      => 'chain',
						'category'       => $sp['cat'],
						'time_slot'      => $sp['slot'],
						'status'         => YM_Config::SPOT_STATUS_APPROVED,
						'tags_json'      => wp_json_encode( array( 'near_venue' ) ),
						'extra_json'     => wp_json_encode( array( 'categories' => array( $sp['cat'] ) ), JSON_UNESCAPED_UNICODE ),
						'place_name'     => $pname,
						'business_hours' => '全日 10:00〜22:00',
						'lat'            => $v_lat + $sp['dlat'],
						'lng'            => $v_lng + $sp['dlng'],
						'comment'        => '動作確認用のテストスポットです。',
						'nickname'       => 'テスト遠征民',
						'created_at'     => $now,
					)
				);
				++$inserted;
			}
		}
		return $inserted;
	}

	/**
	 * テスト用チェーン店データの一括削除
	 */
	public static function delete_test_chain_spots(): int {
		global $wpdb;
		$table = $wpdb->prefix . 'ym_spots';
		$ids   = (array) $wpdb->get_col(
			$wpdb->prepare( "SELECT id FROM {$table} WHERE nickname = %s", 'テスト遠征民' )
		);
		if ( empty( $ids ) ) {
			return 0;
		}
		$deleted = (int) $wpdb->query(
			$wpdb->prepare( "DELETE FROM {$table} WHERE nickname = %s", 'テスト遠征民' )
		);
		$in_sql = implode( ',', array_map( 'intval', $ids ) );
		$wpdb->query( "DELETE FROM {$wpdb->prefix}ym_spot_reports WHERE spot_id IN ({$in_sql})" );
		$wpdb->query( "DELETE FROM {$wpdb->prefix}ym_plan_items WHERE spot_id IN ({$in_sql})" );
		return $deleted;
	}

	/**
	 * 日次クリーンアップ（期限切れセッション・レート制限・古いAPI使用量ログ）
	 */
	public static function run_daily_cleanup() {
		global $wpdb;
		$p          = $wpdb->prefix;
		$now_mysql  = current_time( 'mysql' );
		$now_unix   = time();
		$cutoff_day = gmdate( 'Y-m-d', strtotime( '-' . YM_Config::USAGE_RETENTION_DAYS . ' days' ) );

		$wpdb->query( $wpdb->prepare( "DELETE FROM {$p}ym_sessions WHERE expires_at < %s", $now_mysql ) );
		$wpdb->query( $wpdb->prepare( "DELETE FROM {$p}ym_rate_limits WHERE expires_at < %d", $now_unix ) );
		$wpdb->query( $wpdb->prepare( "DELETE FROM {$p}ym_api_usage WHERE usage_date < %s", $cutoff_day ) );
	}
}