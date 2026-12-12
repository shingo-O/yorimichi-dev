<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class YM_DB {

	private const DEFAULT_TOUR_NAME = 'アピクラ電機 2027';

	public static function get_table_name(): string {
		global $wpdb;
		return $wpdb->prefix . 'ym_spots';
	}

	/**
	 * プラグイン有効化時にスポット保存テーブルの作成と代表会場の初期投入を行う
	 */
	public static function activate(): void {
		self::create_spots_table();
		self::seed_initial_venues();
	}

	private static function create_spots_table(): void {
		global $wpdb;
		$table_name      = self::get_table_name();
		$charset_collate = $wpdb->get_charset_collate();
		$default_tour    = self::DEFAULT_TOUR_NAME;

		$sql = "CREATE TABLE {$table_name} (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			tour_name varchar(100) NOT NULL DEFAULT '{$default_tour}',
			venue_id bigint(20) unsigned NOT NULL DEFAULT 0,
			spot_type varchar(20) NOT NULL DEFAULT 'yorimichi',
			category varchar(30) NOT NULL DEFAULT 'other',
			place_name varchar(150) NOT NULL,
			address varchar(255) DEFAULT '',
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
	 * 会場データが未登録の場合のみ代表会場サンプルを自動投入する
	 */
	private static function seed_initial_venues(): void {
		$existing_venues = get_posts(
			array(
				'post_type'   => 'ym_venue',
				'numberposts' => 1,
				'post_status' => 'any',
			)
		);

		if ( ! empty( $existing_venues ) ) {
			return;
		}

		$initial_venues = array(
			array(
				'title'      => '広島文化学園HBGホール',
				'tour'       => self::DEFAULT_TOUR_NAME,
				'prefecture' => '広島県',
				'dates'      => '2027/01/15',
				'lat'        => '34.3892200',
				'lng'        => '132.4534500',
			),
			array(
				'title'      => '東京ガーデンシアター',
				'tour'       => self::DEFAULT_TOUR_NAME,
				'prefecture' => '東京都',
				'dates'      => '2027/01/26-27, 03/04-05',
				'lat'        => '35.6378300',
				'lng'        => '139.7932500',
			),
			array(
				'title'      => 'なら100年会館',
				'tour'       => self::DEFAULT_TOUR_NAME,
				'prefecture' => '奈良県',
				'dates'      => '2027/04/08',
				'lat'        => '34.6805500',
				'lng'        => '135.8165200',
			),
			array(
				'title'      => '和歌山県民文化会館',
				'tour'       => self::DEFAULT_TOUR_NAME,
				'prefecture' => '和歌山県',
				'dates'      => '2027/05/22-23',
				'lat'        => '34.2259100',
				'lng'        => '135.1674800',
			),
		);

		foreach ( $initial_venues as $venue ) {
			self::insert_venue_post( $venue );
		}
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

		update_post_meta( $post_id, '_ym_tour', $venue['tour'] );
		update_post_meta( $post_id, '_ym_prefecture', $venue['prefecture'] );
		update_post_meta( $post_id, '_ym_dates', $venue['dates'] );
		update_post_meta( $post_id, '_ym_lat', $venue['lat'] );
		update_post_meta( $post_id, '_ym_lng', $venue['lng'] );
	}
}