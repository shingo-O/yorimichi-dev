<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class YM_DB {

	private const DEFAULT_TOUR_NAME  = 'アピクラ電機 2027';
	private const DB_SCHEMA_VERSION  = '0.6.1';
	private const VERSION_OPTION_KEY = 'ym_db_schema_version';

	public static function get_table_name(): string {
		global $wpdb;
		return $wpdb->prefix . 'ym_spots';
	}

	public static function activate(): void {
		self::create_or_update_spots_table();
		self::seed_all_venues_if_missing();
		update_option( self::VERSION_OPTION_KEY, self::DB_SCHEMA_VERSION );
	}

	/**
	 * プラグイン更新時に再有効化の手間なくDBカラムや新規会場データを自動補完する
	 */
	public static function maybe_upgrade(): void {
		if ( get_option( self::VERSION_OPTION_KEY ) === self::DB_SCHEMA_VERSION ) {
			return;
		}
		self::activate();
	}

	private static function create_or_update_spots_table(): void {
		global $wpdb;
		$table_name      = self::get_table_name();
		$charset_collate = $wpdb->get_charset_collate();
		$default_tour    = self::DEFAULT_TOUR_NAME;

		$sql = "CREATE TABLE {$table_name} (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			tour_name varchar(100) NOT NULL DEFAULT '{$default_tour}',
			venue_id bigint(20) unsigned NOT NULL DEFAULT 0,
			spot_type varchar(30) NOT NULL DEFAULT 'yorimichi',
			category varchar(30) NOT NULL DEFAULT 'other',
			time_slot varchar(30) NOT NULL DEFAULT 'anytime',
			place_name varchar(150) NOT NULL,
			address varchar(255) DEFAULT '',
			business_hours varchar(255) DEFAULT '',
			walk_info varchar(100) DEFAULT '',
			google_rating decimal(2,1) DEFAULT NULL,
			google_ratings_total int(10) unsigned DEFAULT NULL,
			google_place_id varchar(150) DEFAULT '',
			lat decimal(10,7) NOT NULL,
			lng decimal(10,7) NOT NULL,
			comment varchar(200) NOT NULL,
			nickname varchar(60) NOT NULL DEFAULT '名無しの遠征民',
			ip_hash varchar(64) NOT NULL DEFAULT '',
			created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
			PRIMARY KEY  (id),
			KEY venue_id (venue_id),
			KEY category (category)
		) {$charset_collate};";

		require_once ABSPATH . 'wp-admin/includes/upgrade.php';
		dbDelta( $sql );
	}

	/**
	 * アピクラ電機 2027 全22会場（36公演）の初期データを未登録分のみ投入する
	 */
	private static function seed_all_venues_if_missing(): void {
		$existing_titles = self::fetch_existing_venue_titles();

		foreach ( self::get_initial_venues_list() as $venue ) {
			if ( in_array( $venue['title'], $existing_titles, true ) ) {
				self::backfill_event_dates_if_empty( $venue );
				continue;
			}
			self::insert_venue_post( $venue );
		}
	}

	private static function fetch_existing_venue_titles(): array {
		$posts = get_posts(
			array(
				'post_type'   => 'ym_venue',
				'numberposts' => -1,
				'post_status' => 'any',
			)
		);

		return array_map(
			static fn( WP_Post $post ) => $post->post_title,
			$posts
		);
	}

	private static function backfill_event_dates_if_empty( array $venue ): void {
		$matched = self::find_venue_post_by_title( $venue['title'] );
		if ( ! $matched ) {
			return;
		}
		if ( empty( get_post_meta( $matched->ID, '_ym_event_dates', true ) ) ) {
			update_post_meta( $matched->ID, '_ym_event_dates', $venue['event_dates'] );
		}
	}

	private static function find_venue_post_by_title( string $title ): ?WP_Post {
		$query = new WP_Query(
			array(
				'post_type'              => 'ym_venue',
				'title'                  => $title,
				'post_status'            => 'any',
				'posts_per_page'         => 1,
				'no_found_rows'          => true,
				'update_post_term_cache' => false,
			)
		);

		return ! empty( $query->posts ) ? $query->posts[0] : null;
	}

	private static function insert_venue_post( array $venue ): void {
		$post_id = wp_insert_post(
			array(
				'post_type'   => 'ym_venue',
				'post_title'  => $venue['title'],
				'post_status' => 'publish',
			)
		);

		if ( ! $post_id || is_wp_error( $post_id ) ) {
			return;
		}

		update_post_meta( $post_id, '_ym_tour', self::DEFAULT_TOUR_NAME );
		update_post_meta( $post_id, '_ym_prefecture', $venue['prefecture'] );
		update_post_meta( $post_id, '_ym_dates', $venue['dates'] );
		update_post_meta( $post_id, '_ym_event_dates', $venue['event_dates'] );
		update_post_meta( $post_id, '_ym_lat', $venue['lat'] );
		update_post_meta( $post_id, '_ym_lng', $venue['lng'] );
	}

	private static function get_initial_venues_list(): array {
		return array(
			array(
				'title'       => '広島文化学園HBGホール',
				'prefecture'  => '広島県',
				'dates'       => '2027/01/15',
				'event_dates' => '2027-01-15',
				'lat'         => '34.3892200',
				'lng'         => '132.4534500',
			),
			array(
				'title'       => '市川市文化会館',
				'prefecture'  => '千葉県',
				'dates'       => '2027/01/18-19',
				'event_dates' => '2027-01-18,2027-01-19',
				'lat'         => '35.7243500',
				'lng'         => '139.9272200',
			),
			array(
				'title'       => 'J:COMホール八王子',
				'prefecture'  => '東京都',
				'dates'       => '2027/01/21',
				'event_dates' => '2027-01-21',
				'lat'         => '35.6548100',
				'lng'         => '139.3374500',
			),
			array(
				'title'       => '東京ガーデンシアター',
				'prefecture'  => '東京都',
				'dates'       => '2027/01/26-27, 03/04-05',
				'event_dates' => '2027-01-26,2027-01-27,2027-03-04,2027-03-05',
				'lat'         => '35.6378300',
				'lng'         => '139.7932500',
			),
			array(
				'title'       => '富士市文化会館ロゼシアター',
				'prefecture'  => '静岡県',
				'dates'       => '2027/02/06',
				'event_dates' => '2027-02-06',
				'lat'         => '35.1578900',
				'lng'         => '138.6756100',
			),
			array(
				'title'       => '神戸国際会館こくさいホール',
				'prefecture'  => '兵庫県',
				'dates'       => '2027/02/15-16',
				'event_dates' => '2027-02-15,2027-02-16',
				'lat'         => '34.6917500',
				'lng'         => '135.1947500',
			),
			array(
				'title'       => 'iichikoグランシアタ',
				'prefecture'  => '大分県',
				'dates'       => '2027/02/21',
				'event_dates' => '2027-02-21',
				'lat'         => '33.2389200',
				'lng'         => '131.6012500',
			),
			array(
				'title'       => '熊本城ホール',
				'prefecture'  => '熊本県',
				'dates'       => '2027/02/23',
				'event_dates' => '2027-02-23',
				'lat'         => '32.8016100',
				'lng'         => '130.7064200',
			),
			array(
				'title'       => 'いわき芸術文化交流館アリオス',
				'prefecture'  => '福島県',
				'dates'       => '2027/02/27',
				'event_dates' => '2027-02-27',
				'lat'         => '37.0543100',
				'lng'         => '140.8884200',
			),
			array(
				'title'       => '松山市民会館',
				'prefecture'  => '愛媛県',
				'dates'       => '2027/03/13',
				'event_dates' => '2027-03-13',
				'lat'         => '33.8384500',
				'lng'         => '132.7581200',
			),
			array(
				'title'       => '福岡サンパレス',
				'prefecture'  => '福岡県',
				'dates'       => '2027/03/15',
				'event_dates' => '2027-03-15',
				'lat'         => '33.6033100',
				'lng'         => '130.4024500',
			),
			array(
				'title'       => '周南市文化会館',
				'prefecture'  => '山口県',
				'dates'       => '2027/03/16',
				'event_dates' => '2027-03-16',
				'lat'         => '34.0592100',
				'lng'         => '131.8124500',
			),
			array(
				'title'       => '名古屋国際会議場センチュリーホール',
				'prefecture'  => '愛知県',
				'dates'       => '2027/03/24-25',
				'event_dates' => '2027-03-24,2027-03-25',
				'lat'         => '35.1328100',
				'lng'         => '136.8981200',
			),
			array(
				'title'       => '本多の森 北電ホール',
				'prefecture'  => '石川県',
				'dates'       => '2027/03/30-31',
				'event_dates' => '2027-03-30,2027-03-31',
				'lat'         => '36.5572100',
				'lng'         => '136.6624500',
			),
			array(
				'title'       => 'なら100年会館',
				'prefecture'  => '奈良県',
				'dates'       => '2027/04/08',
				'event_dates' => '2027-04-08',
				'lat'         => '34.6805500',
				'lng'         => '135.8165200',
			),
			array(
				'title'       => '岡山芸術創造劇場ハレノワ',
				'prefecture'  => '岡山県',
				'dates'       => '2027/04/10-11',
				'event_dates' => '2027-04-10,2027-04-11',
				'lat'         => '34.6611200',
				'lng'         => '133.9278100',
			),
			array(
				'title'       => '札幌文化芸術劇場 hitaru',
				'prefecture'  => '北海道',
				'dates'       => '2027/04/20-21',
				'event_dates' => '2027-04-20,2027-04-21',
				'lat'         => '43.0628100',
				'lng'         => '141.3554200',
			),
			array(
				'title'       => 'フェスティバルホール',
				'prefecture'  => '大阪府',
				'dates'       => '2027/04/27-28',
				'event_dates' => '2027-04-27,2027-04-28',
				'lat'         => '34.6934500',
				'lng'         => '135.4965200',
			),
			array(
				'title'       => 'TACHIKAWA STAGE GARDEN',
				'prefecture'  => '東京都',
				'dates'       => '2027/05/01-02',
				'event_dates' => '2027-05-01,2027-05-02',
				'lat'         => '35.7048100',
				'lng'         => '139.4131200',
			),
			array(
				'title'       => '仙台サンプラザホール',
				'prefecture'  => '宮城県',
				'dates'       => '2027/05/11-12',
				'event_dates' => '2027-05-11,2027-05-12',
				'lat'         => '38.2581200',
				'lng'         => '140.8964500',
			),
			array(
				'title'       => 'カルッツかわさき',
				'prefecture'  => '神奈川県',
				'dates'       => '2027/05/17-18',
				'event_dates' => '2027-05-17,2027-05-18',
				'lat'         => '35.5294500',
				'lng'         => '139.7081200',
			),
			array(
				'title'       => '和歌山県民文化会館',
				'prefecture'  => '和歌山県',
				'dates'       => '2027/05/22-23',
				'event_dates' => '2027-05-22,2027-05-23',
				'lat'         => '34.2259100',
				'lng'         => '135.1674800',
			),
		);
	}
}