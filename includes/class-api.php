<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class YM_API {

	private const RATE_LIMIT_SECONDS    = 60;
	private const MAX_BATCH_SPOTS_COUNT = 10;
	private const MAX_COMMENT_LENGTH    = 140;
	private const MAX_PLACE_NAME_LENGTH = 150;
	private const MAX_ADDRESS_LENGTH    = 255;
	private const MAX_HOURS_LENGTH      = 255;
	private const MAX_WALK_INFO_LENGTH  = 100;
	private const MAX_SPOT_FETCH_LIMIT  = 1000;

	private const JAPAN_MIN_LAT = 20.0;
	private const JAPAN_MAX_LAT = 46.0;
	private const JAPAN_MIN_LNG = 122.0;
	private const JAPAN_MAX_LNG = 154.0;

	private const ALLOWED_SPOT_TYPES = array(
		'yorimichi',
		'past_best',
		'local_rec',
		'night_bus',
		'ramen_squad',
		'cafe_hunter',
	);

	private const ALLOWED_CATEGORIES = array(
		'ramen',
		'meibutsu',
		'cafe',
		'food',
		'sightseeing',
		'other',
	);

	private const ALLOWED_TIME_SLOTS = array(
		'before_live',
		'right_before',
		'after_live',
		'anytime',
	);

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
				'callback'            => array( __CLASS__, 'create_spots' ),
				'permission_callback' => '__return_true',
			)
		);
	}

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
	 * 単体または複数まとめて（最大10件）の寄り道スポットを一括登録する
	 */
	public static function create_spots( WP_REST_Request $request ) {
		if ( ! self::has_valid_nonce( $request ) ) {
			return new WP_Error( 'invalid_nonce', 'セッションが切れました。ページを再読み込みしてください。', array( 'status' => 403 ) );
		}

		$ip_hash = self::get_hashed_client_ip();
		if ( self::is_rate_limited( $ip_hash ) ) {
			return new WP_Error( 'rate_limited', '連続投稿は60秒空けてから行ってください。', array( 'status' => 429 ) );
		}

		$raw_items = self::extract_raw_spot_items( $request->get_json_params() );
		if ( is_wp_error( $raw_items ) ) {
			return $raw_items;
		}

		$validated_items = array();
		foreach ( $raw_items as $index => $raw_item ) {
			$validated = self::sanitize_and_validate_spot( $raw_item, $index + 1 );
			if ( is_wp_error( $validated ) ) {
				return $validated;
			}
			$validated_items[] = $validated;
		}

		$created_spots = array();
		foreach ( $validated_items as $spot_data ) {
			$inserted = self::insert_spot_record( $spot_data, $ip_hash );
			if ( is_wp_error( $inserted ) ) {
				return $inserted;
			}
			$created_spots[] = $inserted;
		}

		self::record_rate_limit( $ip_hash );

		return rest_ensure_response(
			array(
				'success' => true,
				'spots'   => $created_spots,
			)
		);
	}

	private static function extract_raw_spot_items( $body ) {
		if ( ! is_array( $body ) ) {
			return new WP_Error( 'invalid_payload', '送信データの形式が正しくありません。', array( 'status' => 400 ) );
		}

		$items = isset( $body['spots'] ) && is_array( $body['spots'] ) ? $body['spots'] : array( $body );

		if ( empty( $items ) ) {
			return new WP_Error( 'empty_spots', '登録するスポットが選択されていません。', array( 'status' => 400 ) );
		}

		if ( count( $items ) > self::MAX_BATCH_SPOTS_COUNT ) {
			return new WP_Error( 'too_many_spots', '一度にまとめて登録できるのは10件までです。', array( 'status' => 400 ) );
		}

		return $items;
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
			$raw_event_dates = (string) get_post_meta( $venue_post->ID, '_ym_event_dates', true );
			$event_dates     = array_values( array_filter( array_map( 'trim', explode( ',', $raw_event_dates ) ) ) );

			$venues[] = array(
				'id'          => $venue_post->ID,
				'name'        => $venue_post->post_title,
				'tour'        => get_post_meta( $venue_post->ID, '_ym_tour', true ),
				'prefecture'  => get_post_meta( $venue_post->ID, '_ym_prefecture', true ),
				'dates'       => get_post_meta( $venue_post->ID, '_ym_dates', true ),
				'event_dates' => $event_dates,
				'lat'         => (float) get_post_meta( $venue_post->ID, '_ym_lat', true ),
				'lng'         => (float) get_post_meta( $venue_post->ID, '_ym_lng', true ),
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
			"SELECT id, tour_name, venue_id, spot_type, category, time_slot, place_name, address, business_hours, walk_info, google_rating, google_ratings_total, google_place_id, lat, lng, comment, created_at
			 FROM {$table_name}
			 ORDER BY id DESC
			 LIMIT {$limit}",
			ARRAY_A
		);

		foreach ( $rows as &$row ) {
			$row['id']                   = (int) $row['id'];
			$row['venue_id']             = (int) $row['venue_id'];
			$row['lat']                  = (float) $row['lat'];
			$row['lng']                  = (float) $row['lng'];
			$row['google_rating']        = ( null !== $row['google_rating'] && '' !== $row['google_rating'] ) ? (float) $row['google_rating'] : null;
			$row['google_ratings_total'] = ( null !== $row['google_ratings_total'] && '' !== $row['google_ratings_total'] ) ? (int) $row['google_ratings_total'] : null;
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

	private static function sanitize_and_validate_spot( $raw_params, int $item_number ) {
		$params = is_array( $raw_params ) ? $raw_params : array();
		$prefix = ( $item_number > 1 ) ? "{$item_number}件目：" : '';

		$spot_type = in_array( $params['spot_type'] ?? '', self::ALLOWED_SPOT_TYPES, true )
			? $params['spot_type']
			: 'yorimichi';

		$category = in_array( $params['category'] ?? '', self::ALLOWED_CATEGORIES, true )
			? $params['category']
			: 'other';

		$time_slot = in_array( $params['time_slot'] ?? '', self::ALLOWED_TIME_SLOTS, true )
			? $params['time_slot']
			: 'anytime';

		$place_name     = mb_substr( sanitize_text_field( $params['place_name'] ?? '' ), 0, self::MAX_PLACE_NAME_LENGTH );
		$address        = mb_substr( sanitize_text_field( $params['address'] ?? '' ), 0, self::MAX_ADDRESS_LENGTH );
		$business_hours = mb_substr( sanitize_text_field( $params['business_hours'] ?? '' ), 0, self::MAX_HOURS_LENGTH );
		$walk_info      = mb_substr( sanitize_text_field( $params['walk_info'] ?? '' ), 0, self::MAX_WALK_INFO_LENGTH );
		$place_id       = mb_substr( sanitize_text_field( $params['google_place_id'] ?? '' ), 0, self::MAX_PLACE_NAME_LENGTH );
		$comment        = sanitize_textarea_field( $params['comment'] ?? '' );
		$venue_id       = absint( $params['venue_id'] ?? 0 );
		$lat            = isset( $params['lat'] ) ? (float) $params['lat'] : 0.0;
		$lng            = isset( $params['lng'] ) ? (float) $params['lng'] : 0.0;

		$google_rating        = self::sanitize_google_rating( $params['google_rating'] ?? null );
		$google_ratings_total = self::sanitize_ratings_total( $params['google_ratings_total'] ?? null );

		if ( empty( $place_name ) || empty( $comment ) ) {
			return new WP_Error( 'missing_fields', "{$prefix}Googleの候補からお店を選択し、一言コメントを入力してください。", array( 'status' => 400 ) );
		}

		if ( mb_strlen( $comment ) > self::MAX_COMMENT_LENGTH ) {
			return new WP_Error( 'comment_too_long', "{$prefix}一言コメントは140文字以内で入力してください。", array( 'status' => 400 ) );
		}

		if ( self::contains_url( $comment ) || self::contains_url( $place_name ) || self::contains_url( $business_hours ) ) {
			return new WP_Error( 'url_not_allowed', "{$prefix}スパム防止のためURLは入力できません。", array( 'status' => 400 ) );
		}

		if ( ! self::is_within_japan_bounds( $lat, $lng ) ) {
			return new WP_Error( 'invalid_coords', "{$prefix}日本国内の有効な場所を選択してください。", array( 'status' => 400 ) );
		}

		return array(
			'tour_name'            => 'アピクラ電機 2027',
			'venue_id'             => $venue_id,
			'spot_type'            => $spot_type,
			'category'             => $category,
			'time_slot'            => $time_slot,
			'place_name'           => $place_name,
			'address'              => $address,
			'business_hours'       => $business_hours,
			'walk_info'            => $walk_info,
			'google_rating'        => $google_rating,
			'google_ratings_total' => $google_ratings_total,
			'google_place_id'      => $place_id,
			'lat'                  => $lat,
			'lng'                  => $lng,
			'comment'              => $comment,
		);
	}

	private static function sanitize_google_rating( $raw_rating ): ?float {
		if ( null === $raw_rating || '' === $raw_rating || ! is_numeric( $raw_rating ) ) {
			return null;
		}
		$value = round( (float) $raw_rating, 1 );
		if ( $value < 1.0 || $value > 5.0 ) {
			return null;
		}
		return $value;
	}

	private static function sanitize_ratings_total( $raw_total ): ?int {
		if ( null === $raw_total || '' === $raw_total || ! is_numeric( $raw_total ) ) {
			return null;
		}
		$value = (int) $raw_total;
		return $value >= 0 ? $value : null;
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

		$insert_data = array(
			'tour_name'       => $spot_data['tour_name'],
			'venue_id'        => $spot_data['venue_id'],
			'spot_type'       => $spot_data['spot_type'],
			'category'        => $spot_data['category'],
			'time_slot'       => $spot_data['time_slot'],
			'place_name'      => $spot_data['place_name'],
			'address'         => $spot_data['address'],
			'business_hours'  => $spot_data['business_hours'],
			'walk_info'       => $spot_data['walk_info'],
			'google_place_id' => $spot_data['google_place_id'],
			'lat'             => $spot_data['lat'],
			'lng'             => $spot_data['lng'],
			'comment'         => $spot_data['comment'],
			'ip_hash'         => $ip_hash,
			'created_at'      => current_time( 'mysql' ),
		);

		$formats = array( '%s', '%d', '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%s', '%f', '%f', '%s', '%s', '%s' );

		if ( null !== $spot_data['google_rating'] ) {
			$insert_data['google_rating'] = $spot_data['google_rating'];
			$formats[]                    = '%f';
		}

		if ( null !== $spot_data['google_ratings_total'] ) {
			$insert_data['google_ratings_total'] = $spot_data['google_ratings_total'];
			$formats[]                           = '%d';
		}

		$inserted = $wpdb->insert( $table_name, $insert_data, $formats );

		if ( false === $inserted ) {
			return new WP_Error( 'db_error', 'データの保存に失敗しました。', array( 'status' => 500 ) );
		}

		return array_merge(
			array( 'id' => (int) $wpdb->insert_id ),
			$spot_data
		);
	}
}