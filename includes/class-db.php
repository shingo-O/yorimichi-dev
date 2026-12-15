<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class YM_DB {

	const DB_VERSION = '1.2.2';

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
			reason VARCHAR(120) NOT NULL DEFAULT '',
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
		global $wpdb;

		// ZUTOMAYO Hall Tour 2027「アピクラ電機」LÚ.NIM.LÀL 全23会場・36公演
		$venues = array(
			array( '広島文化学園HBGホール', '広島県', '2027/01/15', '2027-01-15', 34.3892200, 132.4534500, '17:00', '18:00', array( '広島文化学園' ) ),
			array( '市川市文化会館 大ホール', '千葉県', '2027/01/18-19', '2027-01-18,2027-01-19', 35.7224500, 139.9271100, '17:30', '18:30', array( '市川市文化会館' ) ),
			array( 'J:COMホール八王子', '東京都', '2027/01/21', '2027-01-21', 35.6548300, 139.3389700, '18:00', '19:00', array( '八王子' ) ),
			array( 'SGCホール有明', '東京都', '2027/01/26-27', '2027-01-26,2027-01-27', 35.6290510, 139.7879390, '18:00', '19:00', array( 'SGCホール有明' ) ),
			array( '富士市文化会館ロゼシアター', '静岡県', '2027/02/06', '2027-02-06', 35.1588300, 138.6725800, '17:00', '18:00', array( 'ロゼシアター', '富士市文化会館' ) ),
			array( '神戸国際会館こくさいホール', '兵庫県', '2027/02/15-16', '2027-02-15,2027-02-16', 34.6919400, 135.1955600, '18:00', '19:00', array( '神戸国際会館' ) ),
			array( 'iichikoグランシアタ', '大分県', '2027/02/21', '2027-02-21', 33.2371900, 131.6033900, '17:00', '18:00', array( 'iichiko' ) ),
			array( '熊本城ホール メインホール', '熊本県', '2027/02/23', '2027-02-23', 32.8002800, 130.7058300, '18:00', '19:00', array( '熊本城ホール' ) ),
			array( 'いわき芸術文化交流館アリオス アルパイン大ホール', '福島県', '2027/02/27', '2027-02-27', 37.0583600, 140.8878300, '17:00', '18:00', array( 'アリオス', 'いわき芸術文化' ) ),
			array( '東京ガーデンシアター', '東京都', '2027/03/04-05', '2027-03-04,2027-03-05', 35.6366400, 139.7916100, '18:00', '19:00', array( '東京ガーデンシアター' ) ),
			array( '松山市民会館 大ホール', '愛媛県', '2027/03/13', '2027-03-13', 33.8398900, 132.7582500, '17:00', '18:00', array( '松山市民会館' ) ),
			array( '福岡サンパレス', '福岡県', '2027/03/15', '2027-03-15', 33.6033300, 130.4047200, '18:00', '19:00', array( '福岡サンパレス' ) ),
			array( 'KDDI維新ホール', '山口県', '2027/03/16', '2027-03-16', 34.0933300, 131.3961100, '18:00', '19:00', array( 'KDDI維新ホール' ) ),
			array( '愛知県芸術劇場 大ホール', '愛知県', '2027/03/24-25', '2027-03-24,2027-03-25', 35.1711100, 136.9125000, '17:30', '18:30', array( '愛知県芸術劇場' ) ),
			array( '金沢歌劇座', '石川県', '2027/03/30-31', '2027-03-30,2027-03-31', 36.5578600, 136.6596900, '18:00', '19:00', array( '金沢歌劇座' ) ),
			array( 'なら100年会館 大ホール', '奈良県', '2027/04/08', '2027-04-08', 34.6806700, 135.8168900, '18:00', '19:00', array( 'なら100年会館' ) ),
			array( '岡山芸術創造劇場ハレノワ 大劇場', '岡山県', '2027/04/10-11', '2027-04-10,2027-04-11', 34.6611800, 133.9288500, '17:00', '18:00', array( 'ハレノワ', '岡山芸術創造劇場' ) ),
			array( '札幌文化芸術劇場 hitaru', '北海道', '2027/04/20-21', '2027-04-20,2027-04-21', 43.0611600, 141.3563800, '18:00', '19:00', array( 'hitaru', '札幌文化芸術劇場' ) ),
			array( 'フェスティバルホール', '大阪府', '2027/04/27-28', '2027-04-27,2027-04-28', 34.6936100, 135.4966700, '18:00', '19:00', array( 'フェスティバルホール' ) ),
			array( '立川ステージガーデン', '東京都', '2027/05/01-02', '2027-05-01,2027-05-02', 35.7042800, 139.4133900, '17:00', '18:00', array( '立川ステージガーデン', 'TACHIKAWA' ) ),
			array( '仙台サンプラザホール', '宮城県', '2027/05/11-12', '2027-05-11,2027-05-12', 38.2572200, 140.9016700, '18:00', '19:00', array( '仙台サンプラザ' ) ),
			array( 'カルッツかわさき ホール', '神奈川県', '2027/05/17-18', '2027-05-17,2027-05-18', 35.5300300, 139.7088600, '18:00', '19:00', array( 'カルッツかわさき' ) ),
			array( '和歌山県民文化会館 大ホール', '和歌山県', '2027/05/22-23', '2027-05-22,2027-05-23', 34.2266100, 135.1686700, '17:00', '18:00', array( '和歌山県民文化会館' ) ),
		);

		$existing_posts = get_posts(
			array(
				'post_type'   => 'ym_venue',
				'numberposts' => -1,
				'post_status' => 'any',
				'orderby'     => 'ID',
				'order'       => 'ASC',
			)
		);

		$used_post_ids  = array();
		$first_venue_id = 0;

		foreach ( $venues as $idx => $v ) {
			$matched_post = null;
			foreach ( $existing_posts as $ep ) {
				if ( in_array( $ep->ID, $used_post_ids, true ) ) {
					continue;
				}
				if ( $ep->post_title === $v[0] ) {
					$matched_post = $ep;
					break;
				}
				foreach ( $v[8] as $kw ) {
					if ( false !== mb_strpos( $ep->post_title, $kw ) ) {
						$matched_post = $ep;
						break 2;
					}
				}
			}

			if ( $matched_post ) {
				$post_id = (int) $matched_post->ID;
				wp_update_post(
					array(
						'ID'          => $post_id,
						'post_title'  => $v[0],
						'post_status' => 'publish',
						'menu_order'  => $idx + 1,
					)
				);
			} else {
				$post_id = (int) wp_insert_post(
					array(
						'post_type'   => 'ym_venue',
						'post_title'  => $v[0],
						'post_status' => 'publish',
						'menu_order'  => $idx + 1,
					)
				);
			}

			if ( $post_id > 0 ) {
				$used_post_ids[] = $post_id;
				if ( 0 === $first_venue_id ) {
					$first_venue_id = $post_id;
				}
				update_post_meta( $post_id, '_ym_tour', 'アピクラ電機 2027' );
				update_post_meta( $post_id, '_ym_prefecture', $v[1] );
				update_post_meta( $post_id, '_ym_dates', $v[2] );
				update_post_meta( $post_id, '_ym_event_dates', $v[3] );
				update_post_meta( $post_id, '_ym_lat', $v[4] );
				update_post_meta( $post_id, '_ym_lng', $v[5] );
				update_post_meta( $post_id, '_ym_open_time', $v[6] );
				update_post_meta( $post_id, '_ym_start_time', $v[7] );
			}
		}

		// 別ツアーの誤登録会場を削除し、紐づいていたテストデータがあれば初日会場へ付け替え
		foreach ( $existing_posts as $ep ) {
			$old_id = (int) $ep->ID;
			if ( ! in_array( $old_id, $used_post_ids, true ) ) {
				if ( $first_venue_id > 0 ) {
					$wpdb->update( $wpdb->prefix . 'ym_spots', array( 'venue_id' => $first_venue_id ), array( 'venue_id' => $old_id ), array( '%d' ), array( '%d' ) );
					$wpdb->update( $wpdb->prefix . 'ym_questions', array( 'venue_id' => $first_venue_id ), array( 'venue_id' => $old_id ), array( '%d' ), array( '%d' ) );
					$wpdb->update( $wpdb->prefix . 'ym_plans', array( 'venue_id' => $first_venue_id ), array( 'venue_id' => $old_id ), array( '%d' ), array( '%d' ) );
				}
				wp_delete_post( $old_id, true );
			}
		}

		// 古い静的JSONキャッシュを削除して次回読み込み時に再生成
		$upload_dir    = wp_upload_dir();
		$snapshot_path = trailingslashit( $upload_dir['basedir'] ) . 'yorimichi-cache/snapshot.json';
		if ( file_exists( $snapshot_path ) ) {
			@unlink( $snapshot_path );
		}
	}

	/**
	 * テスト用：実在する会場周辺のチェーン店・ファミレス・ファストフードを複数会場へ一括登録
	 */
	public static function seed_test_chain_spots(): int {
		global $wpdb;
		$table = $wpdb->prefix . 'ym_spots';
		$now   = current_time( 'mysql' );

		$venues = get_posts(
			array(
				'post_type'   => 'ym_venue',
				'numberposts' => -1,
				'post_status' => 'publish',
			)
		);

		$find_venue_id = static function ( string $keyword ) use ( $venues ): int {
			foreach ( $venues as $v ) {
				if ( false !== mb_strpos( $v->post_title, $keyword ) ) {
					return (int) $v->ID;
				}
			}
			return ! empty( $venues ) ? (int) $venues[0]->ID : 0;
		};

		$samples = array(
			// 1. 広島文化学園HBGホール
			array(
				'venue_kw'       => '広島文化学園',
				'spot_type'      => 'local',
				'category'       => 'food',
				'time_slot'      => 'after_live',
				'place_name'     => 'マクドナルド 広島本通店',
				'address'        => '広島県広島市中区本通8-26',
				'business_hours' => '06:30〜23:00',
				'lat'            => 34.3932100,
				'lng'            => 132.4593500,
				'comment'        => '本通商店街内の大型店。23時頃まで営業しているので終演後にサクッと食べて帰るのに便利。',
			),
			array(
				'venue_kw'       => '広島文化学園',
				'spot_type'      => 'local',
				'category'       => 'food',
				'time_slot'      => 'after_live',
				'place_name'     => 'ガスト 広島大手町店',
				'address'        => '広島県広島市中区大手町2-7-7',
				'business_hours' => '07:00〜翌02:00',
				'lat'            => 34.3924800,
				'lng'            => 132.4551200,
				'comment'        => 'ホールから徒歩圏内のファミレス。深夜まで開いているので終演後の感想戦・打ち上げに安心。',
			),
			array(
				'venue_kw'       => '広島文化学園',
				'spot_type'      => 'past',
				'category'       => 'cafe',
				'time_slot'      => 'before_live',
				'place_name'     => 'コメダ珈琲店 広島大手町店',
				'address'        => '広島県広島市中区大手町2-1-4',
				'business_hours' => '07:00〜22:00',
				'lat'            => 34.3936500,
				'lng'            => 132.4554200,
				'comment'        => 'ゆったり座れて電源席もあるため、物販終了後から開場までの時間つぶしやスマホ充電に最適。',
			),
			array(
				'venue_kw'       => '広島文化学園',
				'spot_type'      => 'yorimichi',
				'category'       => 'cafe',
				'time_slot'      => 'before_live',
				'place_name'     => 'ドトールコーヒーショップ 広島本通店',
				'address'        => '広島県広島市中区本通7-29',
				'business_hours' => '07:30〜21:00',
				'lat'            => 34.3931800,
				'lng'            => 132.4586100,
				'comment'        => '商店街沿いで立ち寄りやすく、開演前の休憩やコーヒー補給に使いやすい定番カフェ。',
			),

			// 2. 東京ガーデンシアター
			array(
				'venue_kw'       => '東京ガーデンシアター',
				'spot_type'      => 'local',
				'category'       => 'food',
				'time_slot'      => 'anytime',
				'place_name'     => 'サイゼリヤ 有明ガーデン店',
				'address'        => '東京都江東区有明2-1-8 有明ガーデン 5F',
				'business_hours' => '11:00〜23:00',
				'lat'            => 35.6373500,
				'lng'            => 139.7924800,
				'comment'        => '会場隣接の有明ガーデン5F。公演日は混み合うので開演前の早め利用がおすすめ。',
			),
			array(
				'venue_kw'       => '東京ガーデンシアター',
				'spot_type'      => 'yorimichi',
				'category'       => 'food',
				'time_slot'      => 'before_live',
				'place_name'     => 'マクドナルド 有明ガーデン店',
				'address'        => '東京都江東区有明2-1-8 有明ガーデン 5F',
				'business_hours' => '10:00〜21:00',
				'lat'            => 35.6371800,
				'lng'            => 139.7921500,
				'comment'        => '有明ガーデン内のフードコートエリア。開演直前の軽食にサクッと使えて便利。',
			),
			array(
				'venue_kw'       => '東京ガーデンシアター',
				'spot_type'      => 'past',
				'category'       => 'cafe',
				'time_slot'      => 'before_live',
				'place_name'     => 'タリーズコーヒー 有明ガーデン店',
				'address'        => '東京都江東区有明2-1-8 有明ガーデン 2F',
				'business_hours' => '08:00〜21:00',
				'lat'            => 35.6369200,
				'lng'            => 139.7928200,
				'comment'        => '施設内の落ち着いたカフェ。開場待ちの休憩スポットとして使い勝手が良い。',
			),
			array(
				'venue_kw'       => '東京ガーデンシアター',
				'spot_type'      => 'local',
				'category'       => 'food',
				'time_slot'      => 'after_live',
				'place_name'     => 'デニーズ 有明店',
				'address'        => '東京都江東区有明3-7-2',
				'business_hours' => '24時間営業',
				'lat'            => 35.6321800,
				'lng'            => 139.7939500,
				'comment'        => '国際展示場駅・有明駅エリアの24時間営業ファミレス。終演後の避難先として心強い。',
			),

			// 3. SGCホール有明
			array(
				'venue_kw'       => 'SGCホール有明',
				'spot_type'      => 'local',
				'category'       => 'food',
				'time_slot'      => 'after_live',
				'place_name'     => 'デニーズ 有明店（SGCホール徒歩圏）',
				'address'        => '東京都江東区有明3-7-2',
				'business_hours' => '24時間営業',
				'lat'            => 35.6321800,
				'lng'            => 139.7939500,
				'comment'        => 'SGCホール有明からも徒歩圏内の24時間ファミレス。終演後にゆっくり余韻に浸れます。',
			),
			array(
				'venue_kw'       => 'SGCホール有明',
				'spot_type'      => 'yorimichi',
				'category'       => 'cafe',
				'time_slot'      => 'before_live',
				'place_name'     => 'プロント 有明セントラルタワー店',
				'address'        => '東京都江東区有明3-7-18 有明セントラルタワー 2F',
				'business_hours' => '07:30〜22:00',
				'lat'            => 35.6317500,
				'lng'            => 139.7926500,
				'comment'        => '国際展示場駅すぐそば。昼はカフェ、夜はサカバ営業なので開演前も終演後も使える。',
			),

			// 4. なら100年会館 大ホール
			array(
				'venue_kw'       => 'なら100年会館',
				'spot_type'      => 'past',
				'category'       => 'cafe',
				'time_slot'      => 'before_live',
				'place_name'     => 'スターバックス コーヒー JR奈良駅旧駅舎店',
				'address'        => '奈良県奈良市三条本町1-1 ビエラ奈良',
				'business_hours' => '07:00〜22:00',
				'lat'            => 34.6808900,
				'lng'            => 135.8191500,
				'comment'        => 'JR奈良駅すぐ目の前のレトロな旧駅舎店舗。会場へ行く前の休憩にぴったり。',
			),
			array(
				'venue_kw'       => 'なら100年会館',
				'spot_type'      => 'local',
				'category'       => 'food',
				'time_slot'      => 'after_live',
				'place_name'     => 'サイゼリヤ JR奈良駅前店',
				'address'        => '奈良県奈良市三条本町1-1 ビエラ奈良 2F',
				'business_hours' => '10:00〜23:00',
				'lat'            => 34.6805500,
				'lng'            => 135.8188500,
				'comment'        => 'JR奈良駅直結のビエラ奈良2F。雨の日でも濡れずに移動でき、終演後の食事にも使える。',
			),
			array(
				'venue_kw'       => 'なら100年会館',
				'spot_type'      => 'yorimichi',
				'category'       => 'food',
				'time_slot'      => 'before_live',
				'place_name'     => 'マクドナルド JR奈良駅前店',
				'address'        => '奈良県奈良市三条本町1-1',
				'business_hours' => '06:30〜23:00',
				'lat'            => 34.6812200,
				'lng'            => 135.8194800,
				'comment'        => '駅ロータリー横で分かりやすく、開演直前の軽食や時間調整に便利。',
			),

			// 5. いわき芸術文化交流館アリオス
			array(
				'venue_kw'       => 'アリオス',
				'spot_type'      => 'local',
				'category'       => 'cafe',
				'time_slot'      => 'before_live',
				'place_name'     => 'スターバックス コーヒー いわきラトブ店',
				'address'        => '福島県いわき市平字田町120 ラトブ 1F',
				'business_hours' => '07:00〜22:00',
				'lat'            => 37.0576500,
				'lng'            => 140.8919500,
				'comment'        => 'いわき駅南口すぐの商業施設ラトブ1F。遠征の待ち合わせや開演前の休憩に使いやすい。',
			),
		);

		$inserted = 0;
		foreach ( $samples as $item ) {
			$venue_id = $find_venue_id( $item['venue_kw'] );
			if ( $venue_id <= 0 ) {
				continue;
			}

			// 重複登録チェック（同じ会場・同じ店名）
			$exists = (int) $wpdb->get_var(
				$wpdb->prepare(
					"SELECT COUNT(*) FROM {$table} WHERE venue_id = %d AND place_name = %s",
					$venue_id,
					$item['place_name']
				)
			);
			if ( $exists > 0 ) {
				continue;
			}

			$res = $wpdb->insert(
				$table,
				array(
					'venue_id'        => $venue_id,
					'spot_type'       => $item['spot_type'],
					'category'        => $item['category'],
					'time_slot'       => $item['time_slot'],
					'place_name'      => $item['place_name'],
					'address'         => $item['address'],
					'business_hours'  => $item['business_hours'],
					'google_place_id' => '',
					'lat'             => $item['lat'],
					'lng'             => $item['lng'],
					'comment'         => $item['comment'],
					'nickname'        => 'テスト遠征民',
					'likes_count'     => 1,
					'is_hidden'       => 0,
					'created_at'      => $now,
				),
				array( '%d', '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%f', '%f', '%s', '%s', '%d', '%d', '%s' )
			);

			if ( false !== $res ) {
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
		$rows  = $wpdb->query(
			$wpdb->prepare(
				"DELETE FROM {$table} WHERE nickname = %s",
				'テスト遠征民'
			)
		);
		return ( false !== $rows ) ? (int) $rows : 0;
	}
}