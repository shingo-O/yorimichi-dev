<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class YM_DB {

	const DB_VERSION_OPTION = 'ym_db_schema_version';
	const CACHE_KEY         = 'ym_public_payload_v2';

	public static function activate() {
		self::create_tables();
		self::seed_venues();
		update_option( self::DB_VERSION_OPTION, YM_VERSION );
	}

	public static function maybe_upgrade() {
		if ( get_option( self::DB_VERSION_OPTION ) !== YM_VERSION ) {
			self::create_tables();
			self::seed_venues();
			update_option( self::DB_VERSION_OPTION, YM_VERSION );
		}
	}

	public static function clear_cache() {
		delete_transient( self::CACHE_KEY );
	}

	public static function create_tables() {
		global $wpdb;
		require_once ABSPATH . 'wp-admin/includes/upgrade.php';

		$charset = $wpdb->get_charset_collate();
		$p       = $wpdb->prefix;

		$sql_venues = "CREATE TABLE {$p}ym_venues (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			name varchar(120) NOT NULL,
			prefecture varchar(40) NOT NULL,
			dates varchar(120) NOT NULL,
			event_dates text NOT NULL,
			lat double NOT NULL DEFAULT 0,
			lng double NOT NULL DEFAULT 0,
			sort_order int(11) NOT NULL DEFAULT 0,
			PRIMARY KEY  (id)
		) $charset;";

		$sql_questions = "CREATE TABLE {$p}ym_questions (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			venue_id bigint(20) unsigned NOT NULL DEFAULT 0,
			is_urgent tinyint(1) NOT NULL DEFAULT 0,
			category varchar(32) NOT NULL DEFAULT 'food',
			time_slot varchar(32) NOT NULL DEFAULT 'anytime',
			title varchar(120) NOT NULL,
			body varchar(280) NOT NULL,
			nickname varchar(50) NOT NULL DEFAULT '名無しの遠征民',
			ip_hash varchar(64) NOT NULL DEFAULT '',
			created_at datetime NOT NULL,
			PRIMARY KEY  (id),
			KEY venue_id (venue_id)
		) $charset;";

		$sql_spots = "CREATE TABLE {$p}ym_spots (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			venue_id bigint(20) unsigned NOT NULL DEFAULT 0,
			question_id bigint(20) unsigned NOT NULL DEFAULT 0,
			spot_type varchar(32) NOT NULL DEFAULT 'yorimichi',
			category varchar(32) NOT NULL DEFAULT 'other',
			time_slot varchar(32) NOT NULL DEFAULT 'anytime',
			tags varchar(120) NOT NULL DEFAULT '',
			place_name varchar(140) NOT NULL,
			address varchar(255) NOT NULL DEFAULT '',
			google_place_id varchar(140) NOT NULL DEFAULT '',
			lat double NOT NULL DEFAULT 0,
			lng double NOT NULL DEFAULT 0,
			comment varchar(280) NOT NULL,
			nickname varchar(50) NOT NULL DEFAULT '名無しの遠征民',
			likes_count int(11) NOT NULL DEFAULT 0,
			crowd_reports int(11) NOT NULL DEFAULT 0,
			crowd_reported_date varchar(20) NOT NULL DEFAULT '',
			ip_hash varchar(64) NOT NULL DEFAULT '',
			created_at datetime NOT NULL,
			PRIMARY KEY  (id),
			KEY venue_id (venue_id),
			KEY question_id (question_id)
		) $charset;";

		$sql_reports = "CREATE TABLE {$p}ym_spot_reports (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			spot_id bigint(20) unsigned NOT NULL,
			visit_status varchar(32) NOT NULL DEFAULT 'visited_now',
			comment varchar(280) NOT NULL,
			x_post_url varchar(255) NOT NULL DEFAULT '',
			nickname varchar(50) NOT NULL DEFAULT '名無しの遠征民',
			ip_hash varchar(64) NOT NULL DEFAULT '',
			created_at datetime NOT NULL,
			PRIMARY KEY  (id),
			KEY spot_id (spot_id)
		) $charset;";

		$sql_owners = "CREATE TABLE {$p}ym_shiori_owners (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			username varchar(40) NOT NULL,
			password_hash varchar(255) NOT NULL,
			created_at datetime NOT NULL,
			updated_at datetime NOT NULL,
			PRIMARY KEY  (id),
			UNIQUE KEY username (username)
		) $charset;";

		$sql_plans = "CREATE TABLE {$p}ym_shiori_plans (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			share_code varchar(20) NOT NULL,
			owner_id bigint(20) unsigned NOT NULL,
			owner_username varchar(40) NOT NULL,
			venue_id bigint(20) unsigned NOT NULL DEFAULT 0,
			title varchar(120) NOT NULL,
			start_date varchar(20) NOT NULL DEFAULT '',
			days_count int(11) NOT NULL DEFAULT 1,
			is_public tinyint(1) NOT NULL DEFAULT 1,
			note varchar(280) NOT NULL DEFAULT '',
			created_at datetime NOT NULL,
			updated_at datetime NOT NULL,
			PRIMARY KEY  (id),
			UNIQUE KEY share_code (share_code),
			KEY owner_id (owner_id),
			KEY is_public (is_public)
		) $charset;";

		$sql_items = "CREATE TABLE {$p}ym_shiori_items (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			plan_id bigint(20) unsigned NOT NULL,
			spot_id bigint(20) unsigned NOT NULL,
			day_number int(11) NOT NULL DEFAULT 1,
			target_date varchar(20) NOT NULL DEFAULT '',
			time_slot varchar(32) NOT NULL DEFAULT 'anytime',
			custom_time varchar(20) NOT NULL DEFAULT '',
			memo varchar(160) NOT NULL DEFAULT '',
			sort_order int(11) NOT NULL DEFAULT 0,
			PRIMARY KEY  (id),
			KEY plan_id (plan_id),
			KEY spot_id (spot_id)
		) $charset;";

		dbDelta( $sql_venues );
		dbDelta( $sql_questions );
		dbDelta( $sql_spots );
		dbDelta( $sql_reports );
		dbDelta( $sql_owners );
		dbDelta( $sql_plans );
		dbDelta( $sql_items );
	}

	/**
	 * ZUTOMAYO Hall Tour 2027「アピクラ電機」全22会場初期データ
	 */
	public static function seed_venues() {
		global $wpdb;
		$table = $wpdb->prefix . 'ym_venues';
		$count = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$table}" );
		if ( $count > 0 ) {
			return;
		}

		$venues = array(
			array( '広島文化学園HBGホール', '広島県', '2027-01-15,2027-01-16', array( '2027-01-15', '2027-01-16' ), 34.3853, 132.4519 ),
			array( '倉敷市民会館', '岡山県', '2027-01-18,2027-01-19', array( '2027-01-18', '2027-01-19' ), 34.5936, 133.7717 ),
			array( '東京ガーデンシアター', '東京都', '2027-01-26,2027-01-27,2027-03-04,2027-03-05', array( '2027-01-26', '2027-01-27', '2027-03-04', '2027-03-05' ), 35.6373, 139.7924 ),
			array( '高崎芸術劇場 大劇場', '群馬県', '2027-02-02,2027-02-03', array( '2027-02-02', '2027-02-03' ), 36.3204, 139.0155 ),
			array( '大宮ソニックシティ 大ホール', '埼玉県', '2027-02-05', array( '2027-02-05' ), 35.9061, 139.6194 ),
			array( 'アクトシティ浜松 大ホール', '静岡県', '2027-02-09', array( '2027-02-09' ), 34.7056, 137.7371 ),
			array( '神戸国際会館 こくさいホール', '兵庫県', '2027-02-11,2027-02-12', array( '2027-02-11', '2027-02-12' ), 34.6922, 135.1955 ),
			array( 'ロームシアター京都 メインホール', '京都府', '2027-02-14', array( '2027-02-14' ), 35.0159, 135.7819 ),
			array( '仙台サンプラザホール', '宮城県', '2027-02-18,2027-02-19', array( '2027-02-18', '2027-02-19' ), 38.2572, 140.9032 ),
			array( 'けんしん郡山文化センター 大ホール', '福島県', '2027-02-21', array( '2027-02-21' ), 37.3924, 140.3806 ),
			array( 'iichikoグランシアタ', '大分県', '2027-02-26', array( '2027-02-26' ), 33.2372, 131.6012 ),
			array( '福岡サンパレス ホテル＆ホール', '福岡県', '2027-02-28,2027-03-01', array( '2027-02-28', '2027-03-01' ), 33.6033, 130.4042 ),
			array( '神奈川県民ホール 大ホール', '神奈川県', '2027-03-09,2027-03-10', array( '2027-03-09', '2027-03-10' ), 35.4449, 139.6478 ),
			array( '札幌文化芸術劇場 hitaru', '北海道', '2027-03-16,2027-03-17', array( '2027-03-16', '2027-03-17' ), 43.0616, 141.3553 ),
			array( '新潟県民会館 大ホール', '新潟県', '2027-03-22', array( '2027-03-22' ), 37.9163, 139.0358 ),
			array( '本多の森 北電ホール', '石川県', '2027-03-24', array( '2027-03-24' ), 36.5579, 136.6634 ),
			array( '名古屋国際会議場 センチュリーホール', '愛知県', '2027-03-29,2027-03-30', array( '2027-03-29', '2027-03-30' ), 35.1322, 136.8992 ),
			array( '静岡市民文化会館 大ホール', '静岡県', '2027-04-02', array( '2027-04-02' ), 34.9803, 138.3827 ),
			array( 'レクザムホール 大ホール', '香川県', '2027-04-07', array( '2027-04-07' ), 34.3512, 134.0494 ),
			array( '松山市民会館 大ホール', '愛媛県', '2027-04-09', array( '2027-04-09' ), 33.8398, 132.7586 ),
			array( 'フェスティバルホール', '大阪府', '2027-04-19,2027-04-20', array( '2027-04-19', '2027-04-20' ), 34.6937, 135.4963 ),
			array( 'なら100年会館 大ホール', '奈良県', '2027-04-24,2027-04-25', array( '2027-04-24', '2027-04-25' ), 34.6808, 135.8165 ),
		);

		foreach ( $venues as $idx => $v ) {
			$wpdb->insert(
				$table,
				array(
					'name'        => $v[0],
					'prefecture'  => $v[1],
					'dates'       => $v[2],
					'event_dates' => wp_json_encode( $v[3] ),
					'lat'         => $v[4],
					'lng'         => $v[5],
					'sort_order'  => $idx + 1,
				)
			);
		}
	}

	public static function get_venues() {
		global $wpdb;
		$table = $wpdb->prefix . 'ym_venues';
		$rows  = $wpdb->get_results( "SELECT * FROM {$table} ORDER BY sort_order ASC, id ASC", ARRAY_A );
		foreach ( $rows as &$r ) {
			$r['id']          = (int) $r['id'];
			$r['lat']         = (float) $r['lat'];
			$r['lng']         = (float) $r['lng'];
			$decoded          = json_decode( $r['event_dates'], true );
			$r['event_dates'] = is_array( $decoded ) ? $decoded : array();
		}
		return $rows;
	}

	/**
	 * 混雑緩和用：スポットごとの「日付×時間帯別の登録組数」匿名集計
	 */
	public static function get_crowd_stats_by_spot() {
		global $wpdb;
		$items_table = $wpdb->prefix . 'ym_shiori_items';
		$rows        = $wpdb->get_results(
			"SELECT spot_id, target_date, time_slot, COUNT(DISTINCT plan_id) AS group_count
			 FROM {$items_table}
			 GROUP BY spot_id, target_date, time_slot",
			ARRAY_A
		);

		$stats = array();
		foreach ( $rows as $row ) {
			$sid = (int) $row['spot_id'];
			if ( ! isset( $stats[ $sid ] ) ) {
				$stats[ $sid ] = array(
					'total_groups' => 0,
					'slots'        => array(),
				);
			}
			$cnt = (int) $row['group_count'];
			$stats[ $sid ]['total_groups'] += $cnt;
			$stats[ $sid ]['slots'][]       = array(
				'date'      => $row['target_date'],
				'time_slot' => $row['time_slot'],
				'groups'    => $cnt,
			);
		}
		return $stats;
	}

	public static function get_public_payload() {
		$cached = get_transient( self::CACHE_KEY );
		if ( false !== $cached && is_array( $cached ) ) {
			return $cached;
		}

		global $wpdb;
		$p           = $wpdb->prefix;
		$today       = current_time( 'Y-m-d' );
		$venues      = self::get_venues();
		$crowd_stats = self::get_crowd_stats_by_spot();

		// スポット＋感想レポ
		$spots_rows   = $wpdb->get_results( "SELECT * FROM {$p}ym_spots ORDER BY id DESC LIMIT 500", ARRAY_A );
		$reports_rows = $wpdb->get_results( "SELECT * FROM {$p}ym_spot_reports ORDER BY id ASC", ARRAY_A );

		$reports_by_spot = array();
		foreach ( $reports_rows as $rep ) {
			$sid                       = (int) $rep['spot_id'];
			$reports_by_spot[ $sid ][] = array(
				'id'           => (int) $rep['id'],
				'visit_status' => $rep['visit_status'],
				'comment'      => $rep['comment'],
				'x_post_url'   => $rep['x_post_url'],
				'nickname'     => $rep['nickname'],
				'created_at'   => $rep['created_at'],
			);
		}

		$spots = array();
		foreach ( $spots_rows as $s ) {
			$sid               = (int) $s['id'];
			$crowd_today_count = ( $s['crowd_reported_date'] === $today ) ? (int) $s['crowd_reports'] : 0;
			$spots[]           = array(
				'id'                => $sid,
				'venue_id'          => (int) $s['venue_id'],
				'question_id'       => (int) $s['question_id'],
				'spot_type'         => $s['spot_type'],
				'category'          => $s['category'],
				'time_slot'         => $s['time_slot'],
				'tags'              => $s['tags'] ? explode( ',', $s['tags'] ) : array(),
				'place_name'        => $s['place_name'],
				'address'           => $s['address'],
				'google_place_id'   => $s['google_place_id'],
				'lat'               => (float) $s['lat'],
				'lng'               => (float) $s['lng'],
				'comment'           => $s['comment'],
				'nickname'          => $s['nickname'],
				'likes_count'       => (int) $s['likes_count'],
				'crowd_today_count' => $crowd_today_count,
				'crowd_stats'       => isset( $crowd_stats[ $sid ] ) ? $crowd_stats[ $sid ] : array( 'total_groups' => 0, 'slots' => array() ),
				'reports'           => isset( $reports_by_spot[ $sid ] ) ? $reports_by_spot[ $sid ] : array(),
				'created_at'        => $s['created_at'],
			);
		}

		// おせっかい募集掲示板
		$q_rows    = $wpdb->get_results( "SELECT * FROM {$p}ym_questions ORDER BY is_urgent DESC, id DESC LIMIT 200", ARRAY_A );
		$questions = array();
		foreach ( $q_rows as $q ) {
			$questions[] = array(
				'id'         => (int) $q['id'],
				'venue_id'   => (int) $q['venue_id'],
				'is_urgent'  => (int) $q['is_urgent'],
				'category'   => $q['category'],
				'time_slot'  => $q['time_slot'],
				'title'      => $q['title'],
				'body'       => $q['body'],
				'nickname'   => $q['nickname'],
				'created_at' => $q['created_at'],
			);
		}

		// 公開されているみんなのしおり一覧（閲覧専用リスト）
		$plan_rows    = $wpdb->get_results( "SELECT * FROM {$p}ym_shiori_plans WHERE is_public = 1 ORDER BY updated_at DESC LIMIT 100", ARRAY_A );
		$public_plans = array();
		foreach ( $plan_rows as $pl ) {
			$pid            = (int) $pl['id'];
			$item_count     = (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$p}ym_shiori_items WHERE plan_id = %d", $pid ) );
			$public_plans[] = array(
				'id'             => $pid,
				'share_code'     => $pl['share_code'],
				'owner_username' => $pl['owner_username'],
				'venue_id'       => (int) $pl['venue_id'],
				'title'          => $pl['title'],
				'start_date'     => $pl['start_date'],
				'days_count'     => (int) $pl['days_count'],
				'note'           => $pl['note'],
				'item_count'     => $item_count,
				'updated_at'     => $pl['updated_at'],
			);
		}

		// 遠征記リンク集
		$blog_posts = get_posts(
			array(
				'post_type'      => 'ym_blog',
				'post_status'    => 'publish',
				'posts_per_page' => 100,
			)
		);
		$blogs      = array();
		foreach ( $blog_posts as $bp ) {
			$blogs[] = array(
				'id'       => $bp->ID,
				'title'    => $bp->post_title,
				'url'      => get_post_meta( $bp->ID, '_ym_blog_url', true ),
				'author'   => get_post_meta( $bp->ID, '_ym_blog_author', true ),
				'venue_id' => (int) get_post_meta( $bp->ID, '_ym_blog_venue_id', true ),
				'is_admin' => (int) get_post_meta( $bp->ID, '_ym_blog_is_admin', true ),
			);
		}

		$payload = array(
			'venues'       => $venues,
			'spots'        => $spots,
			'questions'    => $questions,
			'public_plans' => $public_plans,
			'blogs'        => $blogs,
		);

		set_transient( self::CACHE_KEY, $payload, 15 );
		return $payload;
	}

	public static function get_plan_by_code( $share_code ) {
		global $wpdb;
		$p    = $wpdb->prefix;
		$plan = $wpdb->get_row(
			$wpdb->prepare( "SELECT * FROM {$p}ym_shiori_plans WHERE share_code = %s", $share_code ),
			ARRAY_A
		);
		if ( ! $plan ) {
			return null;
		}

		$items = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT * FROM {$p}ym_shiori_items WHERE plan_id = %d ORDER BY day_number ASC, sort_order ASC, id ASC",
				(int) $plan['id']
			),
			ARRAY_A
		);

		$formatted_items = array();
		foreach ( $items as $it ) {
			$formatted_items[] = array(
				'id'          => (int) $it['id'],
				'spot_id'     => (int) $it['spot_id'],
				'day_number'  => (int) $it['day_number'],
				'target_date' => $it['target_date'],
				'time_slot'   => $it['time_slot'],
				'custom_time' => $it['custom_time'],
				'memo'        => $it['memo'],
				'sort_order'  => (int) $it['sort_order'],
			);
		}

		return array(
			'id'             => (int) $plan['id'],
			'share_code'     => $plan['share_code'],
			'owner_username' => $plan['owner_username'],
			'venue_id'       => (int) $plan['venue_id'],
			'title'          => $plan['title'],
			'start_date'     => $plan['start_date'],
			'days_count'     => (int) $plan['days_count'],
			'is_public'      => (int) $plan['is_public'],
			'note'           => $plan['note'],
			'updated_at'     => $plan['updated_at'],
			'items'          => $formatted_items,
		);
	}

	public static function get_plans_by_owner_id( $owner_id ) {
		global $wpdb;
		$p    = $wpdb->prefix;
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT * FROM {$p}ym_shiori_plans WHERE owner_id = %d ORDER BY updated_at DESC",
				(int) $owner_id
			),
			ARRAY_A
		);

		$list = array();
		foreach ( $rows as $r ) {
			$cnt    = (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$p}ym_shiori_items WHERE plan_id = %d", (int) $r['id'] ) );
			$list[] = array(
				'id'             => (int) $r['id'],
				'share_code'     => $r['share_code'],
				'owner_username' => $r['owner_username'],
				'venue_id'       => (int) $r['venue_id'],
				'title'          => $r['title'],
				'start_date'     => $r['start_date'],
				'days_count'     => (int) $r['days_count'],
				'is_public'      => (int) $r['is_public'],
				'item_count'     => $cnt,
				'updated_at'     => $r['updated_at'],
			);
		}
		return $list;
	}

	// 管理画面用メソッド群
	public static function get_all_owners() {
		global $wpdb;
		return $wpdb->get_results( "SELECT id, username, created_at FROM {$wpdb->prefix}ym_shiori_owners ORDER BY id DESC LIMIT 200", ARRAY_A );
	}

	public static function reset_owner_password( $owner_id, $new_password ) {
		global $wpdb;
		$wpdb->update(
			$wpdb->prefix . 'ym_shiori_owners',
			array(
				'password_hash' => wp_hash_password( $new_password ),
				'updated_at'    => current_time( 'mysql' ),
			),
			array( 'id' => $owner_id )
		);
	}

	public static function get_spots_raw( $limit = 50 ) {
		global $wpdb;
		return $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$wpdb->prefix}ym_spots ORDER BY id DESC LIMIT %d", $limit ), ARRAY_A );
	}

	public static function get_questions_raw( $limit = 50 ) {
		global $wpdb;
		return $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$wpdb->prefix}ym_questions ORDER BY id DESC LIMIT %d", $limit ), ARRAY_A );
	}

	public static function get_plans_raw( $limit = 50 ) {
		global $wpdb;
		return $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$wpdb->prefix}ym_shiori_plans ORDER BY id DESC LIMIT %d", $limit ), ARRAY_A );
	}

	public static function delete_spot( $spot_id ) {
		global $wpdb;
		$p = $wpdb->prefix;
		$wpdb->delete( "{$p}ym_spots", array( 'id' => $spot_id ) );
		$wpdb->delete( "{$p}ym_spot_reports", array( 'spot_id' => $spot_id ) );
		$wpdb->delete( "{$p}ym_shiori_items", array( 'spot_id' => $spot_id ) );
		self::clear_cache();
	}

	public static function delete_question( $question_id ) {
		global $wpdb;
		$wpdb->delete( "{$wpdb->prefix}ym_questions", array( 'id' => $question_id ) );
		self::clear_cache();
	}

	public static function delete_plan( $plan_id ) {
		global $wpdb;
		$p = $wpdb->prefix;
		$wpdb->delete( "{$p}ym_shiori_plans", array( 'id' => $plan_id ) );
		$wpdb->delete( "{$p}ym_shiori_items", array( 'plan_id' => $plan_id ) );
		self::clear_cache();
	}
}