<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class YM_DB {

	const DB_VERSION = '1.1.0';

	public static function activate() {
		self::create_tables();
		self::seed_default_venues();
		update_option( 'ym_db_version', self::DB_VERSION );
	}

	public static function maybe_upgrade() {
		$installed = get_option( 'ym_db_version', '0' );
		if ( version_compare( $installed, self::DB_VERSION, '<' ) ) {
			self::create_tables();
			self::seed_default_venues();
			update_option( 'ym_db_version', self::DB_VERSION );
		}
	}

	public static function create_tables() {
		global $wpdb;
		$charset_collate = $wpdb->get_charset_collate();

		require_once ABSPATH . 'wp-admin/includes/upgrade.php';

		$t_questions = $wpdb->prefix . 'ym_questions';
		$t_spots     = $wpdb->prefix . 'ym_spots';
		$t_reports   = $wpdb->prefix . 'ym_spot_reports';
		$t_plans     = $wpdb->prefix . 'ym_plans';
		$t_items     = $wpdb->prefix . 'ym_plan_items';
		$t_users     = $wpdb->prefix . 'ym_users';
		$t_abuse     = $wpdb->prefix . 'ym_abuse_reports';

		$sql_questions = "CREATE TABLE {$t_questions} (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			venue_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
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
			PRIMARY KEY (id),
			KEY idx_venue (venue_id),
			KEY idx_hidden (is_hidden)
		) {$charset_collate};";

		$sql_spots = "CREATE TABLE {$t_spots} (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			venue_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
			spot_type VARCHAR(32) NOT NULL DEFAULT 'yorimichi',
			category VARCHAR(32) NOT NULL DEFAULT 'ramen',
			time_slot VARCHAR(32) NOT NULL DEFAULT 'anytime',
			tags_json TEXT NULL,
			extra_json LONGTEXT NULL,
			place_name VARCHAR(150) NOT NULL,
			address VARCHAR(255) NOT NULL DEFAULT '',
			business_hours VARCHAR(255) NOT NULL DEFAULT '',
			google_place_id VARCHAR(120) NOT NULL DEFAULT '',
			lat DECIMAL(10,7) NOT NULL DEFAULT 0,
			lng DECIMAL(10,7) NOT NULL DEFAULT 0,
			comment TEXT NOT NULL,
			nickname VARCHAR(60) NOT NULL DEFAULT '名無しの遠征民',
			likes_count INT UNSIGNED NOT NULL DEFAULT 0,
			crowd_today_count INT UNSIGNED NOT NULL DEFAULT 0,
			crowd_today_date VARCHAR(10) NOT NULL DEFAULT '',
			is_hidden TINYINT(1) NOT NULL DEFAULT 0,
			created_at DATETIME NOT NULL,
			PRIMARY KEY (id),
			KEY idx_venue (venue_id),
			KEY idx_place (google_place_id),
			KEY idx_hidden (is_hidden)
		) {$charset_collate};";

		$sql_reports = "CREATE TABLE {$t_reports} (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			spot_id BIGINT UNSIGNED NOT NULL,
			question_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
			comment TEXT NOT NULL,
			extra_json LONGTEXT NULL,
			nickname VARCHAR(60) NOT NULL DEFAULT '名無しの遠征民',
			is_hidden TINYINT(1) NOT NULL DEFAULT 0,
			created_at DATETIME NOT NULL,
			PRIMARY KEY (id),
			KEY idx_spot (spot_id),
			KEY idx_question (question_id)
		) {$charset_collate};";

		$sql_plans = "CREATE TABLE {$t_plans} (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			share_code VARCHAR(32) NOT NULL,
			guest_id VARCHAR(32) NOT NULL DEFAULT '',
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
			PRIMARY KEY (id),
			UNIQUE KEY uniq_share (share_code),
			KEY idx_owner (owner_username),
			KEY idx_venue (venue_id)
		) {$charset_collate};";

		$sql_items = "CREATE TABLE {$t_items} (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			plan_id BIGINT UNSIGNED NOT NULL,
			item_type VARCHAR(20) NOT NULL DEFAULT 'spot',
			spot_id BIGINT NOT NULL DEFAULT 0,
			day_number TINYINT UNSIGNED NOT NULL DEFAULT 1,
			target_date VARCHAR(10) NOT NULL DEFAULT '',
			time_slot VARCHAR(32) NOT NULL DEFAULT 'anytime',
			custom_time VARCHAR(10) NOT NULL DEFAULT '',
			custom_title VARCHAR(150) NOT NULL DEFAULT '',
			memo VARCHAR(255) NOT NULL DEFAULT '',
			sort_order INT UNSIGNED NOT NULL DEFAULT 0,
			PRIMARY KEY (id),
			KEY idx_plan (plan_id),
			KEY idx_spot_date (spot_id, target_date)
		) {$charset_collate};";

		$sql_users = "CREATE TABLE {$t_users} (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			username VARCHAR(60) NOT NULL,
			pass_hash VARCHAR(255) NOT NULL,
			is_official TINYINT(1) NOT NULL DEFAULT 0,
			created_at DATETIME NOT NULL,
			PRIMARY KEY (id),
			UNIQUE KEY uniq_user (username)
		) {$charset_collate};";

		$sql_abuse = "CREATE TABLE {$t_abuse} (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			target_type VARCHAR(20) NOT NULL,
			target_id BIGINT UNSIGNED NOT NULL,
			ip_hash VARCHAR(64) NOT NULL,
			created_at DATETIME NOT NULL,
			PRIMARY KEY (id),
			UNIQUE KEY uniq_report (target_type, target_id, ip_hash)
		) {$charset_collate};";

		dbDelta( $sql_questions );
		dbDelta( $sql_spots );
		dbDelta( $sql_reports );
		dbDelta( $sql_plans );
		dbDelta( $sql_items );
		dbDelta( $sql_users );
		dbDelta( $sql_abuse );
	}

	public static function seed_default_venues() {
		$existing = get_posts(
			array(
				'post_type'   => 'ym_venue',
				'numberposts' => 1,
				'post_status' => 'any',
			)
		);
		if ( ! empty( $existing ) ) {
			return;
		}

		$venues = array(
			array( '広島文化学園HBGホール', '広島県', '2027/01/26-27, 03/04-05', '2027-01-26,2027-01-27,2027-03-04,2027-03-05', 34.3892200, 132.4534500 ),
			array( '岡山芸術創造劇場ハレノワ 大劇場', '岡山県', '2027/01/29', '2027-01-29', 34.6611800, 133.9288500 ),
			array( '東京ガーデンシアター', '東京都', '2027/02/03-04', '2027-02-03,2027-02-04', 35.6366400, 139.7916100 ),
			array( '札幌文化芸術劇場 hitaru', '北海道', '2027/02/13-14', '2027-02-13,2027-02-14', 43.0611600, 141.3563800 ),
			array( '帯広市民文化ホール 大ホール', '北海道', '2027/02/16', '2027-02-16', 42.9172200, 143.2030500 ),
			array( '熊本城ホール メインホール', '熊本県', '2027/02/26', '2027-02-26', 32.8002800, 130.7058300 ),
			array( '福岡サンパレス', '福岡県', '2027/02/28, 03/01', '2027-02-28,2027-03-01', 33.6033300, 130.4047200 ),
			array( 'レクザムホール 大ホール', '香川県', '2027/03/07', '2027-03-07', 34.3516700, 134.0511100 ),
			array( '愛媛県県民文化会館 メインホール', '愛媛県', '2027/03/09', '2027-03-09', 33.8419400, 132.7852800 ),
			array( 'ロームシアター京都 メインホール', '京都府', '2027/03/23-24', '2027-03-23,2027-03-24', 35.0155600, 135.7819400 ),
			array( '神戸国際会館 こくさいホール', '兵庫県', '2027/03/26', '2027-03-26', 34.6919400, 135.1955600 ),
			array( '仙台サンプラザホール', '宮城県', '2027/04/03-04', '2027-04-03,2027-04-04', 38.2572200, 140.9016700 ),
			array( '郡山市民文化センター 大ホール', '福島県', '2027/04/06', '2027-04-06', 37.3941700, 140.3769400 ),
			array( '盛岡市民文化ホール 大ホール', '岩手県', '2027/04/11', '2027-04-11', 39.7013900, 141.1338900 ),
			array( '新潟県民会館 大ホール', '新潟県', '2027/04/24', '2027-04-24', 37.9169400, 139.0419400 ),
			array( '本多の森 北電ホール', '石川県', '2027/04/26', '2027-04-26', 36.5588900, 136.6633300 ),
			array( 'オーバード・ホール 大ホール', '富山県', '2027/04/28', '2027-04-28', 36.7033300, 137.2133300 ),
			array( 'フェスティバルホール', '大阪府', '2027/05/03-04', '2027-05-03,2027-05-04', 34.6936100, 135.4966700 ),
			array( 'Niterra日本特殊陶業市民会館 フォレストホール', '愛知県', '2027/05/12-13', '2027-05-12,2027-05-13', 35.1469400, 136.9005600 ),
			array( 'アクトシティ浜松 大ホール', '静岡県', '2027/05/15', '2027-05-15', 34.7058300, 137.7372200 ),
			array( 'さいたまスーパーアリーナ', '埼玉県', '2027/05/22-23', '2027-05-22,2027-05-23', 35.8947200, 139.6308300 ),
			array( '那覇文化芸術劇場なはーと 大劇場', '沖縄県', '2027/06/05-06', '2027-06-05,2027-06-06', 26.2163900, 127.6844400 ),
		);

		foreach ( $venues as $v ) {
			$post_id = wp_insert_post(
				array(
					'post_type'   => 'ym_venue',
					'post_title'  => $v[0],
					'post_status' => 'publish',
				)
			);
			if ( $post_id && ! is_wp_error( $post_id ) ) {
				update_post_meta( $post_id, '_ym_tour', 'アピクラ電機 2027' );
				update_post_meta( $post_id, '_ym_prefecture', $v[1] );
				update_post_meta( $post_id, '_ym_dates', $v[2] );
				update_post_meta( $post_id, '_ym_event_dates', $v[3] );
				update_post_meta( $post_id, '_ym_lat', $v[4] );
				update_post_meta( $post_id, '_ym_lng', $v[5] );
			}
		}
	}
}