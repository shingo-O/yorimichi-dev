<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class YM_DB {

	const DB_VERSION_OPTION = 'ym_db_schema_version';
	const CACHE_KEY         = 'ym_public_payload_v3';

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
			badge_title varchar(80) NOT NULL DEFAULT '',
			dates varchar(120) NOT NULL,
			event_dates text NOT NULL,
			open_time varchar(10) NOT NULL DEFAULT '17:00',
			start_time varchar(10) NOT NULL DEFAULT '18:00',
			end_time varchar(10) NOT NULL DEFAULT '20:30',
			lat double NOT NULL DEFAULT 0,
			lng double NOT NULL DEFAULT 0,
			sort_order int(11) NOT NULL DEFAULT 0,
			PRIMARY KEY  (id)
		) $charset;";

		$sql_questions = "CREATE TABLE {$p}ym_questions (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			venue_id bigint(20) unsigned NOT NULL DEFAULT 0,
			owner_id bigint(20) unsigned NOT NULL DEFAULT 0,
			is_urgent tinyint(1) NOT NULL DEFAULT 0,
			is_closed tinyint(1) NOT NULL DEFAULT 0,
			deadline_date varchar(20) NOT NULL DEFAULT '',
			category varchar(32) NOT NULL DEFAULT 'food',
			time_slot varchar(32) NOT NULL DEFAULT 'anytime',
			party_size varchar(20) NOT NULL DEFAULT 'solo',
			transport varchar(20) NOT NULL DEFAULT 'walk',
			title varchar(120) NOT NULL,
			body varchar(280) NOT NULL,
			nickname varchar(50) NOT NULL DEFAULT '名無しの遠征民',
			report_count int(11) NOT NULL DEFAULT 0,
			is_hidden tinyint(1) NOT NULL DEFAULT 0,
			ip_hash varchar(64) NOT NULL DEFAULT '',
			created_at datetime NOT NULL,
			PRIMARY KEY  (id),
			KEY venue_id (venue_id),
			KEY is_hidden (is_hidden)
		) $charset;";

		$sql_spots = "CREATE TABLE {$p}ym_spots (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			venue_id bigint(20) unsigned NOT NULL DEFAULT 0,
			owner_id bigint(20) unsigned NOT NULL DEFAULT 0,
			spot_type varchar(32) NOT NULL DEFAULT 'yorimichi',
			category varchar(32) NOT NULL DEFAULT 'other',
			time_slot varchar(32) NOT NULL DEFAULT 'anytime',
			time_slots_seen varchar(120) NOT NULL DEFAULT '',
			tags varchar(160) NOT NULL DEFAULT '',
			place_name varchar(140) NOT NULL,
			address varchar(255) NOT NULL DEFAULT '',
			business_hours varchar(255) NOT NULL DEFAULT '',
			weekday_hours text NOT NULL,
			google_place_id varchar(140) NOT NULL DEFAULT '',
			lat double NOT NULL DEFAULT 0,
			lng double NOT NULL DEFAULT 0,
			comment varchar(280) NOT NULL,
			nickname varchar(50) NOT NULL DEFAULT '名無しの遠征民',
			likes_count int(11) NOT NULL DEFAULT 0,
			crowd_reports int(11) NOT NULL DEFAULT 0,
			crowd_reported_date varchar(20) NOT NULL DEFAULT '',
			report_count int(11) NOT NULL DEFAULT 0,
			is_hidden tinyint(1) NOT NULL DEFAULT 0,
			ip_hash varchar(64) NOT NULL DEFAULT '',
			created_at datetime NOT NULL,
			PRIMARY KEY  (id),
			KEY venue_id (venue_id),
			KEY google_place_id (google_place_id),
			KEY is_hidden (is_hidden)
		) $charset;";

		$sql_reports = "CREATE TABLE {$p}ym_spot_reports (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			spot_id bigint(20) unsigned NOT NULL,
			question_id bigint(20) unsigned NOT NULL DEFAULT 0,
			owner_id bigint(20) unsigned NOT NULL DEFAULT 0,
			report_type varchar(20) NOT NULL DEFAULT 'report',
			visit_status varchar(32) NOT NULL DEFAULT 'visited_now',
			time_slot varchar(32) NOT NULL DEFAULT 'anytime',
			tags varchar(160) NOT NULL DEFAULT '',
			comment varchar(280) NOT NULL,
			x_post_url varchar(255) NOT NULL DEFAULT '',
			nickname varchar(50) NOT NULL DEFAULT '名無しの遠征民',
			report_count int(11) NOT NULL DEFAULT 0,
			is_hidden tinyint(1) NOT NULL DEFAULT 0,
			ip_hash varchar(64) NOT NULL DEFAULT '',
			created_at datetime NOT NULL,
			PRIMARY KEY  (id),
			KEY spot_id (spot_id),
			KEY question_id (question_id),
			KEY is_hidden (is_hidden)
		) $charset;";

		$sql_owners = "CREATE TABLE {$p}ym_shiori_owners (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			username varchar(40) NOT NULL,
			password_hash varchar(255) NOT NULL,
			is_official tinyint(1) NOT NULL DEFAULT 0,
			created_at datetime NOT NULL,
			updated_at datetime NOT NULL,
			PRIMARY KEY  (id),
			UNIQUE KEY username (username)
		) $charset;";

		$sql_plans = "CREATE TABLE {$p}ym_shiori_plans (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			share_code varchar(24) NOT NULL,
			guest_id varchar(24) NOT NULL DEFAULT '',
			is_guest tinyint(1) NOT NULL DEFAULT 0,
			owner_id bigint(20) unsigned NOT NULL DEFAULT 0,
			owner_username varchar(40) NOT NULL DEFAULT 'ゲスト遠征民',
			venue_id bigint(20) unsigned NOT NULL DEFAULT 0,
			title varchar(120) NOT NULL,
			start_date varchar(20) NOT NULL DEFAULT '',
			days_count int(11) NOT NULL DEFAULT 1,
			is_public tinyint(1) NOT NULL DEFAULT 1,
			note varchar(280) NOT NULL DEFAULT '',
			likes_count int(11) NOT NULL DEFAULT 0,
			report_count int(11) NOT NULL DEFAULT 0,
			is_hidden tinyint(1) NOT NULL DEFAULT 0,
			created_at datetime NOT NULL,
			updated_at datetime NOT NULL,
			PRIMARY KEY  (id),
			UNIQUE KEY share_code (share_code),
			KEY guest_id (guest_id),
			KEY owner_id (owner_id),
			KEY is_public (is_public)
		) $charset;";

		$sql_items = "CREATE TABLE {$p}ym_shiori_items (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			plan_id bigint(20) unsigned NOT NULL,
			item_type varchar(20) NOT NULL DEFAULT 'spot',
			spot_id bigint(20) unsigned NOT NULL DEFAULT 0,
			day_number int(11) NOT NULL DEFAULT 1,
			target_date varchar(20) NOT NULL DEFAULT '',
			time_slot varchar(32) NOT NULL DEFAULT 'anytime',
			custom_time varchar(20) NOT NULL DEFAULT '',
			custom_title varchar(120) NOT NULL DEFAULT '',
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
	 * ZUTOMAYO Hall Tour 2027「アピクラ電機」全22会場初期データ（ご当地記念称号＆開演時間付き）
	 */
	public static function seed_venues() {
		global $wpdb;
		$table = $wpdb->prefix . 'ym_venues';
		$count = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$table}" );
		if ( $count > 0 ) {
			return;
		}

		$venues = array(
			array( '広島文化学園HBGホール', '広島県', '広島・初日開幕お助け隊', '2027-01-15', array( '2027-01-15' ), 34.3853, 132.4519 ),
			array( '市川市文化会館', '千葉県', '市川・総武線寄り道隊', '2027-01-18,2027-01-19', array( '2027-01-18', '2027-01-19' ), 35.7248, 139.9277 ),
			array( 'J:COMホール八王子', '東京都', '八王子・高尾お助け隊', '2027-01-21', array( '2027-01-21' ), 35.6548, 139.3382 ),
			array( '東京ガーデンシアター', '東京都', '有明ガーデン遠征お助け隊', '2027-01-26,2027-01-27,2027-03-04,2027-03-05', array( '2027-01-26', '2027-01-27', '2027-03-04', '2027-03-05' ), 35.6373, 139.7924 ),
			array( '富士市文化会館ロゼシアター', '静岡県', '富士・富士山麓お助け隊', '2027-02-06', array( '2027-02-06' ), 35.1612, 138.6762 ),
			array( '神戸国際会館こくさいホール', '兵庫県', '神戸・三宮お助け隊', '2027-02-15,2027-02-16', array( '2027-02-15', '2027-02-16' ), 34.6922, 135.1955 ),
			array( 'iichikoグランシアタ', '大分県', '大分・おんせん県お助け隊', '2027-02-21', array( '2027-02-21' ), 33.2372, 131.6012 ),
			array( '熊本城ホール', '熊本県', '熊本・火の国お助け隊', '2027-02-23', array( '2027-02-23' ), 32.8003, 130.7037 ),
			array( 'いわき芸術文化交流館アリオス', '福島県', 'いわき・浜通りお助け隊', '2027-02-27', array( '2027-02-27' ), 37.0531, 140.8878 ),
			array( '松山市民会館', '愛媛県', '松山・道後お助け隊', '2027-03-13', array( '2027-03-13' ), 33.8398, 132.7586 ),
			array( '福岡サンパレス', '福岡県', '博多・豚骨お助け隊', '2027-03-15', array( '2027-03-15' ), 33.6033, 130.4042 ),
			array( '周南市文化会館', '山口県', '山口・瀬戸内お助け隊', '2027-03-16', array( '2027-03-16' ), 34.0628, 131.8105 ),
			array( '名古屋国際会議場センチュリーホール', '愛知県', '名古屋・なごやめしお助け隊', '2027-03-24,2027-03-25', array( '2027-03-24', '2027-03-25' ), 35.1322, 136.8992 ),
			array( '本多の森 北電ホール', '石川県', '金沢・兼六園お助け隊', '2027-03-30,2027-03-31', array( '2027-03-30', '2027-03-31' ), 36.5579, 136.6634 ),
			array( 'なら100年会館', '奈良県', 'なら100年・鹿と寄り道隊', '2027-04-08', array( '2027-04-08' ), 34.6808, 135.8165 ),
			array( '岡山芸術創造劇場ハレノワ', '岡山県', '岡山・晴れの国お助け隊', '2027-04-10,2027-04-11', array( '2027-04-10', '2027-04-11' ), 34.6584, 133.9286 ),
			array( '札幌文化芸術劇場 hitaru', '北海道', '札幌・北の大地お助け隊', '2027-04-20,2027-04-21', array( '2027-04-20', '2027-04-21' ), 43.0616, 141.3553 ),
			array( 'フェスティバルホール', '大阪府', 'なにわ・粉もんお助け隊', '2027-04-27,2027-04-28', array( '2027-04-27', '2027-04-28' ), 34.6937, 135.4963 ),
			array( 'TACHIKAWA STAGE GARDEN', '東京都', '立川・多摩遠征お助け隊', '2027-05-01,2027-05-02', array( '2027-05-01', '2027-05-02' ), 35.7024, 139.4126 ),
			array( '仙台サンプラザホール', '宮城県', '仙台・杜の都お助け隊', '2027-05-11,2027-05-12', array( '2027-05-11', '2027-05-12' ), 38.2572, 140.9032 ),
			array( 'カルッツかわさき', '神奈川県', '川崎・京浜お助け隊', '2027-05-17,2027-05-18', array( '2027-05-17', '2027-05-18' ), 35.5316, 139.7082 ),
			array( '和歌山県民文化会館', '和歌山県', '紀州・千秋楽お助け隊', '2027-05-22,2027-05-23', array( '2027-05-22', '2027-05-23' ), 34.2259, 135.1675 ),
		);

		foreach ( $venues as $idx => $v ) {
			$wpdb->insert(
				$table,
				array(
					'name'        => $v[0],
					'prefecture'  => $v[1],
					'badge_title' => $v[2],
					'dates'       => $v[3],
					'event_dates' => wp_json_encode( $v[4] ),
					'open_time'   => '17:00',
					'start_time'  => '18:00',
					'end_time'    => '20:30',
					'lat'         => $v[5],
					'lng'         => $v[6],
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
	 * 混雑緩和用：スポットごとの「日付×時間帯別の予定組数」匿名集計（仮しおり・限定公開も含めて正確に計上）
	 */
	public static function get_crowd_stats_by_spot() {
		global $wpdb;
		$p    = $wpdb->prefix;
		$rows = $wpdb->get_results(
			"SELECT i.spot_id, i.target_date, i.time_slot, COUNT(DISTINCT i.plan_id) AS group_count
			 FROM {$p}ym_shiori_items i
			 INNER JOIN {$p}ym_shiori_plans pl ON i.plan_id = pl.id
			 WHERE i.spot_id > 0 AND pl.is_hidden = 0
			 GROUP BY i.spot_id, i.target_date, i.time_slot",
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
		$venue_map   = array();
		foreach ( $venues as $v ) {
			$venue_map[ $v['id'] ] = $v;
		}
		$crowd_stats = self::get_crowd_stats_by_spot();

		// 公式認証済みユーザー名一覧
		$official_usernames = $wpdb->get_col( "SELECT username FROM {$p}ym_shiori_owners WHERE is_official = 1" );
		$official_lookup    = array_flip( is_array( $official_usernames ) ? $official_usernames : array() );

		// 店舗ごとのコメント・回答・レポ一覧
		$spots_rows   = $wpdb->get_results( "SELECT * FROM {$p}ym_spots WHERE is_hidden = 0 ORDER BY id DESC LIMIT 600", ARRAY_A );
		$reports_rows = $wpdb->get_results( "SELECT * FROM {$p}ym_spot_reports WHERE is_hidden = 0 ORDER BY id ASC", ARRAY_A );

		$reports_by_spot = array();
		foreach ( $reports_rows as $rep ) {
			$sid                       = (int) $rep['spot_id'];
			$nick                      = $rep['nickname'];
			$reports_by_spot[ $sid ][] = array(
				'id'           => (int) $rep['id'],
				'question_id'  => (int) $rep['question_id'],
				'report_type'  => $rep['report_type'],
				'visit_status' => $rep['visit_status'],
				'time_slot'    => $rep['time_slot'],
				'tags'         => $rep['tags'] ? explode( ',', $rep['tags'] ) : array(),
				'comment'      => $rep['comment'],
				'x_post_url'   => $rep['x_post_url'],
				'nickname'     => $nick,
				'is_official'  => isset( $official_lookup[ $nick ] ) ? 1 : 0,
				'created_at'   => $rep['created_at'],
			);
		}

		$spots = array();
		foreach ( $spots_rows as $s ) {
			$sid               = (int) $s['id'];
			$crowd_today_count = ( $s['crowd_reported_date'] === $today ) ? (int) $s['crowd_reports'] : 0;
			$weekday_hours     = json_decode( (string) $s['weekday_hours'], true );
			$nick              = $s['nickname'];
			$spots[]           = array(
				'id'                => $sid,
				'venue_id'          => (int) $s['venue_id'],
				'spot_type'         => $s['spot_type'],
				'category'          => $s['category'],
				'time_slot'         => $s['time_slot'],
				'tags'              => $s['tags'] ? explode( ',', $s['tags'] ) : array(),
				'place_name'        => $s['place_name'],
				'address'           => $s['address'],
				'business_hours'    => $s['business_hours'],
				'weekday_hours'     => is_array( $weekday_hours ) ? $weekday_hours : array(),
				'google_place_id'   => $s['google_place_id'],
				'lat'               => (float) $s['lat'],
				'lng'               => (float) $s['lng'],
				'comment'           => $s['comment'],
				'nickname'          => $nick,
				'is_official'       => isset( $official_lookup[ $nick ] ) ? 1 : 0,
				'likes_count'       => (int) $s['likes_count'],
				'crowd_today_count' => $crowd_today_count,
				'crowd_stats'       => isset( $crowd_stats[ $sid ] ) ? $crowd_stats[ $sid ] : array( 'total_groups' => 0, 'slots' => array() ),
				'reports'           => isset( $reports_by_spot[ $sid ] ) ? $reports_by_spot[ $sid ] : array(),
				'created_at'        => $s['created_at'],
			);
		}

		// お助け募集掲示板（デフォルト解決済み期限：対象会場の最終ライブ日）
		$q_rows    = $wpdb->get_results( "SELECT * FROM {$p}ym_questions WHERE is_hidden = 0 ORDER BY id DESC LIMIT 300", ARRAY_A );
		$questions = array();
		foreach ( $q_rows as $q ) {
			$vid            = (int) $q['venue_id'];
			$effective_dead = trim( (string) $q['deadline_date'] );
			if ( '' === $effective_dead && isset( $venue_map[ $vid ] ) && ! empty( $venue_map[ $vid ]['event_dates'] ) ) {
				$edates         = $venue_map[ $vid ]['event_dates'];
				$effective_dead = end( $edates );
			}
			$auto_closed = ( '' !== $effective_dead && $today > $effective_dead ) ? 1 : 0;
			$is_closed   = ( (int) $q['is_closed'] === 1 || $auto_closed === 1 ) ? 1 : 0;
			$nick        = $q['nickname'];

			$questions[] = array(
				'id'            => (int) $q['id'],
				'venue_id'      => $vid,
				'is_urgent'     => (int) $q['is_urgent'],
				'is_closed'     => $is_closed,
				'deadline_date' => $effective_dead,
				'category'      => $q['category'],
				'time_slot'     => $q['time_slot'],
				'party_size'    => $q['party_size'],
				'transport'     => $q['transport'],
				'title'         => $q['title'],
				'body'          => $q['body'],
				'nickname'      => $nick,
				'is_official'   => isset( $official_lookup[ $nick ] ) ? 1 : 0,
				'created_at'    => $q['created_at'],
			);
		}

		// 公開されているみんなのしおり一覧（本登録＆公開設定のみ表示）
		$plan_rows    = $wpdb->get_results( "SELECT * FROM {$p}ym_shiori_plans WHERE is_public = 1 AND is_guest = 0 AND is_hidden = 0 ORDER BY updated_at DESC LIMIT 120", ARRAY_A );
		$public_plans = array();
		foreach ( $plan_rows as $pl ) {
			$pid            = (int) $pl['id'];
			$item_count     = (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$p}ym_shiori_items WHERE plan_id = %d", $pid ) );
			$public_plans[] = array(
				'id'             => $pid,
				'share_code'     => $pl['share_code'],
				'owner_username' => $pl['owner_username'],
				'is_official'    => isset( $official_lookup[ $pl['owner_username'] ] ) ? 1 : 0,
				'venue_id'       => (int) $pl['venue_id'],
				'title'          => $pl['title'],
				'start_date'     => $pl['start_date'],
				'days_count'     => (int) $pl['days_count'],
				'note'           => $pl['note'],
				'likes_count'    => (int) $pl['likes_count'],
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

	public static function get_plan_by_code( $code_or_guest_id ) {
		global $wpdb;
		$p    = $wpdb->prefix;
		$plan = $wpdb->get_row(
			$wpdb->prepare(
				"SELECT * FROM {$p}ym_shiori_plans WHERE (share_code = %s OR guest_id = %s) AND is_hidden = 0",
				$code_or_guest_id,
				$code_or_guest_id
			),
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
				'id'           => (int) $it['id'],
				'item_type'    => $it['item_type'],
				'spot_id'      => (int) $it['spot_id'],
				'day_number'   => (int) $it['day_number'],
				'target_date'  => $it['target_date'],
				'time_slot'    => $it['time_slot'],
				'custom_time'  => $it['custom_time'],
				'custom_title' => $it['custom_title'],
				'memo'         => $it['memo'],
				'sort_order'   => (int) $it['sort_order'],
			);
		}

		return array(
			'id'             => (int) $plan['id'],
			'share_code'     => $plan['share_code'],
			'guest_id'       => $plan['guest_id'],
			'is_guest'       => (int) $plan['is_guest'],
			'owner_username' => $plan['owner_username'],
			'venue_id'       => (int) $plan['venue_id'],
			'title'          => $plan['title'],
			'start_date'     => $plan['start_date'],
			'days_count'     => (int) $plan['days_count'],
			'is_public'      => (int) $plan['is_public'],
			'note'           => $plan['note'],
			'likes_count'    => (int) $plan['likes_count'],
			'updated_at'     => $plan['updated_at'],
			'items'          => $formatted_items,
		);
	}

	/**
	 * ユーザーのしおり一覧＋限定記念称号（古参称号＆全22会場ご当地バッジ）
	 */
	public static function get_owner_dashboard( $owner_id ) {
		global $wpdb;
		$p        = $wpdb->prefix;
		$owner_id = (int) $owner_id;

		$rows = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT * FROM {$p}ym_shiori_plans WHERE owner_id = %d AND is_hidden = 0 ORDER BY updated_at DESC",
				$owner_id
			),
			ARRAY_A
		);

		$plans          = array();
		$active_venues  = array();
		foreach ( $rows as $r ) {
			$cnt = (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$p}ym_shiori_items WHERE plan_id = %d", (int) $r['id'] ) );
			if ( (int) $r['venue_id'] > 0 ) {
				$active_venues[ (int) $r['venue_id'] ] = true;
			}
			$plans[] = array(
				'id'             => (int) $r['id'],
				'share_code'     => $r['share_code'],
				'owner_username' => $r['owner_username'],
				'venue_id'       => (int) $r['venue_id'],
				'title'          => $r['title'],
				'start_date'     => $r['start_date'],
				'days_count'     => (int) $r['days_count'],
				'is_public'      => (int) $r['is_public'],
				'likes_count'    => (int) $r['likes_count'],
				'item_count'     => $cnt,
				'updated_at'     => $r['updated_at'],
			);
		}

		// スポット投稿・質問投稿・助っ人回答の会場と実績を集計
		$spot_rows = $wpdb->get_results(
			$wpdb->prepare( "SELECT id, venue_id, place_name, likes_count FROM {$p}ym_spots WHERE owner_id = %d AND is_hidden = 0", $owner_id ),
			ARRAY_A
		);
		$rep_rows  = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT r.id, r.report_type, s.venue_id, s.id AS spot_id, s.place_name
				 FROM {$p}ym_spot_reports r
				 INNER JOIN {$p}ym_spots s ON r.spot_id = s.id
				 WHERE r.owner_id = %d AND r.is_hidden = 0",
				$owner_id
			),
			ARRAY_A
		);
		$q_venues  = $wpdb->get_col(
			$wpdb->prepare( "SELECT DISTINCT venue_id FROM {$p}ym_questions WHERE owner_id = %d AND is_hidden = 0 AND venue_id > 0", $owner_id )
		);

		$has_answer = false;
		foreach ( $spot_rows as $sr ) {
			if ( (int) $sr['venue_id'] > 0 ) {
				$active_venues[ (int) $sr['venue_id'] ] = true;
			}
		}
		foreach ( $rep_rows as $rr ) {
			if ( 'answer' === $rr['report_type'] ) {
				$has_answer = true;
			}
			if ( (int) $rr['venue_id'] > 0 ) {
				$active_venues[ (int) $rr['venue_id'] ] = true;
			}
		}
		foreach ( $q_venues as $qv ) {
			$active_venues[ (int) $qv ] = true;
		}

		// しおり採用組数の合計
		$total_adopted_groups = 0;
		$my_spot_ids          = array_unique( array_merge( wp_list_pluck( $spot_rows, 'id' ), wp_list_pluck( $rep_rows, 'spot_id' ) ) );
		if ( ! empty( $my_spot_ids ) ) {
			$ids_in               = implode( ',', array_map( 'intval', $my_spot_ids ) );
			$total_adopted_groups = (int) $wpdb->get_var(
				"SELECT COUNT(DISTINCT plan_id) FROM {$p}ym_shiori_items WHERE spot_id IN ({$ids_in})"
			);
		}

		// 古参称号リスト
		$legacy_badges = array( 'アピクラ電機 2027 初期お助け隊' );
		if ( $has_answer || ! empty( $spot_rows ) ) {
			$legacy_badges[] = 'アピクラ遠征・蟹助け隊員';
		}
		if ( count( $active_venues ) >= 3 ) {
			$legacy_badges[] = '全国行脚・遠征エキスパート';
		}

		return array(
			'plans'                => $plans,
			'legacy_badges'        => $legacy_badges,
			'unlocked_venue_ids'   => array_map( 'intval', array_keys( $active_venues ) ),
			'total_adopted_groups' => $total_adopted_groups,
			'spots_contributed'    => count( $my_spot_ids ),
		);
	}

	// 管理画面用メソッド群
	public static function get_all_owners() {
		global $wpdb;
		return $wpdb->get_results( "SELECT id, username, is_official, created_at FROM {$wpdb->prefix}ym_shiori_owners ORDER BY id DESC LIMIT 200", ARRAY_A );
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

	public static function toggle_owner_official( $owner_id ) {
		global $wpdb;
		$table = $wpdb->prefix . 'ym_shiori_owners';
		$wpdb->query( $wpdb->prepare( "UPDATE {$table} SET is_official = 1 - is_official WHERE id = %d", $owner_id ) );
		self::clear_cache();
	}

	public static function create_official_owner( $username, $password ) {
		global $wpdb;
		$now = current_time( 'mysql' );
		$wpdb->replace(
			$wpdb->prefix . 'ym_shiori_owners',
			array(
				'username'      => $username,
				'password_hash' => wp_hash_password( $password ),
				'is_official'   => 1,
				'created_at'    => $now,
				'updated_at'    => $now,
			)
		);
		self::clear_cache();
	}

	public static function restore_reported_item( $type, $id ) {
		global $wpdb;
		$p   = $wpdb->prefix;
		$map = array(
			'question' => "{$p}ym_questions",
			'spot'     => "{$p}ym_spots",
			'report'   => "{$p}ym_spot_reports",
			'plan'     => "{$p}ym_shiori_plans",
		);
		if ( isset( $map[ $type ] ) ) {
			$wpdb->update(
				$map[ $type ],
				array(
					'report_count' => 0,
					'is_hidden'    => 0,
				),
				array( 'id' => $id )
			);
			self::clear_cache();
		}
	}

	public static function get_spots_raw( $limit = 50 ) {
		global $wpdb;
		return $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$wpdb->prefix}ym_spots ORDER BY report_count DESC, id DESC LIMIT %d", $limit ), ARRAY_A );
	}

	public static function get_questions_raw( $limit = 50 ) {
		global $wpdb;
		return $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$wpdb->prefix}ym_questions ORDER BY report_count DESC, id DESC LIMIT %d", $limit ), ARRAY_A );
	}

	public static function get_plans_raw( $limit = 50 ) {
		global $wpdb;
		return $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$wpdb->prefix}ym_shiori_plans ORDER BY report_count DESC, id DESC LIMIT %d", $limit ), ARRAY_A );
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