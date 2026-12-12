<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class YM_API {

	private const RATE_LIMIT_SECONDS    = 60;
	private const MAX_COMMENT_LENGTH    = 140;
	private const MAX_PLACE_NAME_LENGTH = 150;
	private const MAX_ADDRESS_LENGTH    = 255;
	private const MAX_NICKNAME_LENGTH   = 60;
	private const MAX_SPOT_FETCH_LIMIT  = 1000;

	// 日本国内の有効な座標範囲（不正リクエストの除外用）
	private const JAPAN_MIN_LAT = 20.0;
	private const JAPAN_MAX_LAT = 46.0;
	private const JAPAN_MIN_LNG = 122.0;
	private const JAPAN_MAX_LNG = 154.0;

	private const ALLOWED_SPOT_TYPES = array( 'yorimichi', 'past_best', 'local_rec' );
	private const ALLOWED_CATEGORIES = array( 'ramen', 'meibutsu', 'cafe', 'food', 'sightseeing', 'other' );

	public static function register_routes() {
		register_rest_route(
			'yorimichi/v1',
			'/data',
			array(
				'methods'             => 'GET',
				'callback'            => array( __CLASS__, 'get_all_data' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			'yorimichi/v1',
			'/spots',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'create_spot' ),
				'permission_callback' => '__return_true',
			)
		);
	}

	/**
	 * フロントエンド初期描画に必要な全データ（会場・スポット・遠征記）を一括返却する
	 */
	public static function get_all_data() {
		return rest_ensure_response(
			array(
				'venues' => self::fetch_venues(),
				'spots'  => self::fetch_spots(),
				'blogs'  => self::fetch_blogs(),
			)
		);
	}

	/**
	 * 新規寄り道スポットを登録する（スパム・連投防御付き）
	 */
	public static function create_spot( WP_REST_Request $request ) {
		if ( ! self::has_valid_nonce( $request ) ) {
			return new WP_Error( 'invalid_nonce', 'セッションが切れました。ページを再読み込みしてください。', array( 'status' => 403 ) );
		}

		$ip_hash = self::get_hashed_client_ip();
		if ( self::is_rate_limited( $ip_hash ) ) {
			return new WP_Error( 'rate_limited', '連続投稿は60秒空けてから行ってください。', array( 'status' => 429 ) );
		}

		$validated_spot = self::sanitize_and_validate_spot( $request->get_json_params() );
		if ( is_wp_error( $validated_spot ) ) {
			return $validated_spot;
		}

		$inserted_spot = self::insert_spot_record( $validated_spot, $ip_hash );
		if ( is_wp_error( $inserted_spot ) ) {
			return $inserted_spot;
		}

		self::record_rate_limit( $ip_hash );

		return rest_ensure_response(
			array(
				'success' => true,
				'spot'    => $inserted_spot,
			)
		);
	}

	private static function fetch_venues(): array {
		$venue_posts = get_posts(
			array(
				'post_type'   => 'ym_venue',
				'post_status' => 'publish',
				'numberposts' => -1,
				'orderby'     => 'ID',
				'order'       => 'ASC',
			)
		);

		$venues = array();
		foreach ( $venue_posts as $venue_post ) {
			$venues[] = array(
				'id'         => $venue_post->ID,
				'name'       => $venue_post->post_title,
				'tour'       => get_post_meta( $venue_post->ID, '_ym_tour', true ),
				'prefecture' => get_post_meta( $venue_post->ID, '_ym_prefecture', true ),
				'dates'      => get_post_meta( $venue_post->ID, '_ym_dates', true ),
				'lat'        => (float) get_post_meta( $venue_post->ID, '_ym_lat', true ),
				'lng'        => (float) get_post_meta( $venue_post->ID, '_ym_lng', true ),
			);
		}

		return $venues;
	}

	private static function fetch_spots(): array {
		global $wpdb;
		$table_name = YM_DB::get_table_name();
		$limit      = self::MAX_SPOT_FETCH_LIMIT;

		// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$rows = $wpdb->get_results(
			"SELECT id, tour_name, venue_id, spot_type, category, place_name, address, google_place_id, lat, lng, comment, nickname, created_at
			 FROM {$table_name}
			 ORDER BY id DESC
			 LIMIT {$limit}",
			ARRAY_A
		);

		foreach ( $rows as &$row ) {
			$row['id']       = (int) $row['id'];
			$row['venue_id'] = (int) $row['venue_id'];
			$row['lat']      = (float) $row['lat'];
			$row['lng']      = (float) $row['lng'];
		}

		return $rows;
	}

	private static function fetch_blogs(): array {
		$blog_posts = get_posts(
			array(
				'post_type'   => 'ym_blog',
				'post_status' => 'publish',
				'numberposts' => -1,
				'orderby'     => 'date',
				'order'       => 'DESC',
			)
		);

		$blogs = array();
		foreach ( $blog_posts as $blog_post ) {
			$blogs[] = array(
				'id'       => $blog_post->ID,
				'title'    => $blog_post->post_title,
				'venue_id' => (int) get_post_meta( $blog_post->ID, '_ym_venue_id', true ),
				'url'      => get_post_meta( $blog_post->ID, '_ym_blog_url', true ),
				'author'   => get_post_meta( $blog_post->ID, '_ym_author', true ),
				'is_admin' => get_post_meta( $blog_post->ID, '_ym_is_admin', true ) === '1',
			);
		}

		return $blogs;
	}

	private static function has_valid_nonce( WP_REST_Request $request ): bool {
		$nonce = $request->get_header( 'X-WP-Nonce' );
		return (bool) wp_verify_nonce( $nonce, 'wp_rest' );
	}

	/**
	 * 個人情報を保持しないよう、ソルト付きSHA-256でIPアドレスを一方向ハッシュ化する
	 */
	private static function get_hashed_client_ip(): string {
		$raw_ip = isset( $_SERVER['REMOTE_ADDR'] )
			? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) )
			: 'unknown';

		return hash( 'sha256', $raw_ip . wp_salt( 'auth' ) );
	}

	private static function is_rate_limited( string $ip_hash ): bool {
		$transient_key = 'ym_rate_' . substr( $ip_hash, 0, 24 );
		return (bool) get_transient( $transient_key );
	}

	private static function record_rate_limit( string $ip_hash ): void {
		$transient_key = 'ym_rate_' . substr( $ip_hash, 0, 24 );
		set_transient( $transient_key, 1, self::RATE_LIMIT_SECONDS );
	}

	/**
	 * リクエストパラメータを無害化・検証し、正常なら整形済み配列、不正なら WP_Error を返す
	 */
	private static function sanitize_and_validate_spot( $raw_params ) {
		$params = is_array( $raw_params ) ? $raw_params : array();

		$spot_type = in_array( $params['spot_type'] ?? '', self::ALLOWED_SPOT_TYPES, true )
			? $params['spot_type']
			: 'yorimichi';

		$category = in_array( $params['category'] ?? '', self::ALLOWED_CATEGORIES, true )
			? $params['category']
			: 'other';

		$place_name = mb_substr( sanitize_text_field( $params['place_name'] ?? '' ), 0, self::MAX_PLACE_NAME_LENGTH );
		$address    = mb_substr( sanitize_text_field( $params['address'] ?? '' ), 0, self::MAX_ADDRESS_LENGTH );
		$place_id   = mb_substr( sanitize_text_field( $params['google_place_id'] ?? '' ), 0, self::MAX_PLACE_NAME_LENGTH );
		$comment    = sanitize_textarea_field( $params['comment'] ?? '' );
		$nickname   = mb_substr( sanitize_text_field( $params['nickname'] ?? '' ), 0, self::MAX_NICKNAME_LENGTH );
		$venue_id   = absint( $params['venue_id'] ?? 0 );
		$lat        = isset( $params['lat'] ) ? (float) $params['lat'] : 0.0;
		$lng        = isset( $params['lng'] ) ? (float) $params['lng'] : 0.0;

		if ( empty( $nickname ) ) {
			$nickname = ( 'local_rec' === $spot_type ) ? '地元のずとまよファン' : '名無しの遠征民';
		}

		if ( empty( $place_name ) || empty( $comment ) ) {
			return new WP_Error( 'missing_fields', '店名と一言コメントは必須です。', array( 'status' => 400 ) );
		}

		if ( mb_strlen( $comment ) > self::MAX_COMMENT_LENGTH ) {
			return new WP_Error( 'comment_too_long', '一言コメントは140文字以内で入力してください。', array( 'status' => 400 ) );
		}

		if ( self::contains_url( $comment ) || self::contains_url( $place_name ) ) {
			return new WP_Error( 'url_not_allowed', 'スパム防止のためURLは入力できません。', array( 'status' => 400 ) );
		}

		if ( ! self::is_within_japan_bounds( $lat, $lng ) ) {
			return new WP_Error( 'invalid_coords', '日本国内の有効な場所を選択してください。', array( 'status' => 400 ) );
		}

		return array(
			'tour_name'       => 'アピクラ電機 2027',
			'venue_id'        => $venue_id,
			'spot_type'       => $spot_type,
			'category'        => $category,
			'place_name'      => $place_name,
			'address'         => $address,
			'google_place_id' => $place_id,
			'lat'             => $lat,
			'lng'             => $lng,
			'comment'         => $comment,
			'nickname'        => $nickname,
		);
	}

	private static function contains_url( string $text ): bool {
		return (bool) preg_match( '/https?:\/\/|www\./i', $text );
	}

	private static function is_within_japan_bounds( float $lat, float $lng ): bool {
		$is_valid_lat = ( $lat >= self::JAPAN_MIN_LAT && $lat <= self::JAPAN_MAX_LAT );
		$is_valid_lng = ( $lng >= self::JAPAN_MIN_LNG && $lng <= self::JAPAN_MAX_LNG );
		return $is_valid_lat && $is_valid_lng;
	}

	private static function insert_spot_record( array $spot_data, string $ip_hash ) {
		global $wpdb;
		$table_name = YM_DB::get_table_name();

		$inserted = $wpdb->insert(
			$table_name,
			array_merge(
				$spot_data,
				array(
					'ip_hash'    => $ip_hash,
					'created_at' => current_time( 'mysql' ),
				)
			),
			array( '%s', '%d', '%s', '%s', '%s', '%s', '%s', '%f', '%f', '%s', '%s', '%s', '%s' )
		);

		if ( false === $inserted ) {
			return new WP_Error( 'db_error', 'データの保存に失敗しました。', array( 'status' => 500 ) );
		}

		return array_merge(
			array( 'id' => (int) $wpdb->insert_id ),
			$spot_data
		);
	}
}