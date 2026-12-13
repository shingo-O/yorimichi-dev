<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class YM_DB {

	const DB_VERSION = '0.7.0';

	public static function get_spots_table_name(): string {
		global $wpdb;
		return $wpdb->prefix . 'ym_spots';
	}

	public static function get_reports_table_name(): string {
		global $wpdb;
		return $wpdb->prefix . 'ym_spot_reports';
	}

	public static function activate() {
		self::create_or_update_tables();
		self::seed_initial_venues();
		update_option( 'ym_db_version', self::DB_VERSION );
	}

	public static function maybe_upgrade() {
		$installed_version = get_option( 'ym_db_version', '' );
		if ( self::DB_VERSION !== $installed_version ) {
			self::create_or_update_tables();
			self::seed_initial_venues();
			update_option( 'ym_db_version', self::DB_VERSION );
		}
	}

	public static function create_or_update_tables() {
		global $wpdb;
		$spots_table     = self::get_spots_table_name();
		$reports_table   = self::get_reports_table_name();
		$charset_collate = $wpdb->get_charset_collate();

		$sql_spots = "CREATE TABLE {$spots_table} (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			tour_name varchar(100) NOT NULL DEFAULT 'アピクラ電機 2027',
			venue_id bigint(20) unsigned NOT NULL DEFAULT 0,
			spot_type varchar(20) NOT NULL DEFAULT 'yorimichi',
			category varchar(30) NOT NULL DEFAULT 'other',
			time_slot varchar(20) NOT NULL DEFAULT 'anytime',
			place_name varchar(150) NOT NULL,
			address varchar(255) DEFAULT '',
			google_place_id varchar(150) DEFAULT '',
			lat decimal(10,7) NOT NULL,
			lng decimal(10,7) NOT NULL,
			comment varchar(200) NOT NULL,
			nickname varchar(60) NOT NULL DEFAULT '名無しの遠征民',
			likes_count int(11) unsigned NOT NULL DEFAULT 0,
			ip_hash varchar(64) NOT NULL DEFAULT '',
			created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
			PRIMARY KEY  (id),
			KEY venue_id (venue_id),
			KEY category (category),
			KEY time_slot (time_slot)
		) {$charset_collate};";

		$sql_reports = "CREATE TABLE {$reports_table} (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			spot_id bigint(20) unsigned NOT NULL,
			visit_status varchar(20) NOT NULL DEFAULT 'visited_now',
			comment varchar(200) NOT NULL,
			nickname varchar(60) NOT NULL DEFAULT '名無しの遠征民',
			ip_hash varchar(64) NOT NULL DEFAULT '',
			created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
			PRIMARY KEY  (id),
			KEY spot_id (spot_id)
		) {$charset_collate};";

		require_once ABSPATH . 'wp-admin/includes/upgrade.php';
		dbDelta( $sql_spots );
		dbDelta( $sql_reports );
	}

	/**
	 * 初回有効化時のみ代表会場サンプルを自動投入（WP_Query使用）
	 */
	private static function seed_initial_venues() {
		$query = new WP_Query(
			array(
				'post_type'      => 'ym_venue',
				'posts_per_page' => 1,
				'post_status'    => 'any',
				'fields'         => 'ids',
			)
		);

		if ( $query->have_posts() ) {
			return;
		}

		$initial_venues = array(
			array(
				'title'       => '広島文化学園HBGホール',
				'tour'        => 'アピクラ電機 2027',
				'prefecture'  => '広島県',
				'dates'       => '2027/01/15',
				'event_dates' => '2027-01-15',
				'lat'         => '34.3892200',
				'lng'         => '132.4534500',
			),
			array(
				'title'       => '東京ガーデンシアター',
				'tour'        => 'アピクラ電機 2027',
				'prefecture'  => '東京都',
				'dates'       => '2027/01/26-27, 03/04-05',
				'event_dates' => '2027-01-26,2027-01-27,2027-03-04,2027-03-05',
				'lat'         => '35.6378300',
				'lng'         => '139.7932500',
			),
			array(
				'title'       => 'なら100年会館',
				'tour'        => 'アピクラ電機 2027',
				'prefecture'  => '奈良県',
				'dates'       => '2027/04/08',
				'event_dates' => '2027-04-08',
				'lat'         => '34.6805500',
				'lng'         => '135.8165200',
			),
			array(
				'title'       => '和歌山県民文化会館',
				'tour'        => 'アピクラ電機 2027',
				'prefecture'  => '和歌山県',
				'dates'       => '2027/05/22-23',
				'event_dates' => '2027-05-22,2027-05-23',
				'lat'         => '34.2259100',
				'lng'         => '135.1674800',
			),
		);

		foreach ( $initial_venues as $venue ) {
			$post_id = wp_insert_post(
				array(
					'post_type'   => 'ym_venue',
					'post_title'  => $venue['title'],
					'post_status' => 'publish',
				)
			);
			if ( $post_id && ! is_wp_error( $post_id ) ) {
				update_post_meta( $post_id, '_ym_tour', $venue['tour'] );
				update_post_meta( $post_id, '_ym_prefecture', $venue['prefecture'] );
				update_post_meta( $post_id, '_ym_dates', $venue['dates'] );
				update_post_meta( $post_id, '_ym_event_dates', $venue['event_dates'] );
				update_post_meta( $post_id, '_ym_lat', $venue['lat'] );
				update_post_meta( $post_id, '_ym_lng', $venue['lng'] );
			}
		}
	}
}