<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class YM_API {

	const ALLOWED_CATEGORIES   = array( 'ramen', 'meibutsu', 'cafe', 'food', 'sightseeing', 'other' );
	const ALLOWED_SPOT_TYPES   = array( 'yorimichi', 'past_best', 'local_rec' );
	const ALLOWED_TIME_SLOTS   = array( 'before_live', 'after_live', 'next_day', 'anytime' );
	const ALLOWED_VISIT_STATUS = array( 'visited_now', 'visited_past' );
	const MAX_COMMENT_LENGTH   = 140;
	const RATE_LIMIT_SECONDS   = 60;

	public static function register_routes() {
		register_rest_route(
			'yorimichi/v1',
			'/data',
			array(
				'methods'             => 'GET',
				'callback'            => array( __CLASS__, 'get_initial_data' ),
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

		register_rest_route(
			'yorimichi/v1',
			'/spots/(?P<id>\d+)/like',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'increment_spot_like' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			'yorimichi/v1',
			'/spots/(?P<id>\d+)/reports',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'create_spot_report' ),
				'permission_callback' => '__return_true',
			)
		);
	}

	public static function get_initial_data() {
		return rest_ensure_response(
			array(
				'venues' => self::fetch_venues(),
				'spots'  => self::fetch_spots_with_reports(),
				'blogs'  => self::fetch_blogs(),
			)
		);
	}

	private static function fetch_venues(): array {
		$posts  = get_posts(
			array(
				'post_type'   => 'ym_venue',
				'numberposts' => -1,
				'orderby'     => 'ID',
				'order'       => 'ASC',
			)
		);
		$venues = array();

		foreach ( $posts as $post ) {
			$event_dates_raw = (string) get_post_meta( $post->ID, '_ym_event_dates', true );
			$event_dates     = array_values( array_filter( array_map( 'trim', explode( ',', $event_dates_raw ) ) ) );

			$venues[] = array(
				'id'          => (int) $post->ID,
				'name'        => $post->post_title,
				'tour'        => get_post_meta( $post->ID, '_ym_tour', true ) ?: 'アピクラ電機 2027',
				'prefecture'  => get_post_meta( $post->ID, '_ym_prefecture', true ) ?: '',
				'dates'       => get_post_meta( $post->ID, '_ym_dates', true ) ?: '',
				'event_dates' => $event_dates,
				'lat'         => (float) get_post_meta( $post->ID, '_ym_lat', true ),
				'lng'         => (float) get_post_meta( $post->ID, '_ym_lng', true ),
			);
		}

		return $venues;
	}

	private static function fetch_spots_with_reports(): array {
		global $wpdb;
		$spots_table   = YM_DB::get_spots_table_name();
		$reports_table = YM_DB::get_reports_table_name();

		$spot_rows   = $wpdb->get_results( "SELECT * FROM {$spots_table} ORDER BY created_at DESC LIMIT 500", ARRAY_A );
		$report_rows = $wpdb->get_results( "SELECT * FROM {$reports_table} ORDER BY created_at ASC LIMIT 2000", ARRAY_A );

		$reports_by_spot = array();
		if ( is_array( $report_rows ) ) {
			foreach ( $report_rows as $r ) {
				$sid = (int) $r['spot_id'];
				if ( ! isset( $reports_by_spot[ $sid ] ) ) {
					$reports_by_spot[ $sid ] = array();
				}
				$reports_by_spot[ $sid ][] = array(
					'id'           => (int) $r['id'],
					'visit_status' => $r['visit_status'],
					'comment'      => $r['comment'],
					'nickname'     => $r['nickname'],
					'created_at'   => $r['created_at'],
				);
			}
		}

		if ( ! is_array( $spot_rows ) ) {
			return array();
		}

		$spots = array();
		foreach ( $spot_rows as $row ) {
			$sid     = (int) $row['id'];
			$spots[] = array(
				'id'              => $sid,
				'venue_id'        => (int) $row['venue_id'],
				'spot_type'       => $row['spot_type'],
				'category'        => $row['category'],
				'time_slot'       => $row['time_slot'] ?: 'anytime',
				'place_name'      => $row['place_name'],
				'address'         => $row['address'],
				'google_place_id' => $row['google_place_id'],
				'lat'             => (float) $row['lat'],
				'lng'             => (float) $row['lng'],
				'comment'         => $row['comment'],
				'nickname'        => $row['nickname'],
				'likes_count'     => (int) ( $row['likes_count'] ?? 0 ),
				'created_at'      => $row['created_at'],
				'reports'         => $reports_by_spot[ $sid ] ?? array(),
			);
		}

		return $spots;
	}

	private static function fetch_blogs(): array {
		$posts = get_posts(
			array(
				'post_type'   => 'ym_blog',
				'numberposts' => -1,
				'orderby'     => 'date',
				'order'       => 'DESC',
			)
		);
		$blogs = array();

		foreach ( $posts as $post ) {
			$url = get_post_meta( $post->ID, '_ym_blog_url', true );
			if ( empty( $url ) ) {
				continue;
			}
			$blogs[] = array(
				'id'       => (int) $post->ID,
				'title'    => $post->post_title,
				'venue_id' => (int) get_post_meta( $post->ID, '_ym_venue_id', true ),
				'url'      => $url,
				'author'   => get_post_meta( $post->ID, '_ym_author', true ) ?: '遠征民',
				'is_admin' => '1' === get_post_meta( $post->ID, '_ym_is_admin', true ),
			);
		}

		return $blogs;
	}

	public static function create_spot( WP_REST_Request $request ) {
		$params = $request->get_json_params();
		if ( ! is_array( $params ) ) {
			return new WP_Error( 'invalid_payload', 'リクエスト形式が不正です。', array( 'status' => 400 ) );
		}

		$ip_hash = self::get_hashed_client_ip();
		if ( self::is_rate_limited( $ip_hash ) ) {
			return new WP_Error( 'rate_limited', '連続投稿は制限されています。1分ほど待ってから再度お試しください。', array( 'status' => 429 ) );
		}

		$place_name = sanitize_text_field( $params['place_name'] ?? '' );
		$comment    = sanitize_textarea_field( $params['comment'] ?? '' );
		$lat        = isset( $params['lat'] ) ? (float) $params['lat'] : 0.0;
		$lng        = isset( $params['lng'] ) ? (float) $params['lng'] : 0.0;

		if ( empty( $place_name ) || empty( $comment ) || 0.0 === $lat || 0.0 === $lng ) {
			return new WP_Error( 'missing_fields', '店名・場所・コメントは必須です。', array( 'status' => 400 ) );
		}

		if ( mb_strlen( $comment ) > self::MAX_COMMENT_LENGTH ) {
			return new WP_Error( 'comment_too_long', 'コメントは140文字以内で入力してください。', array( 'status' => 400 ) );
		}

		if ( self::contains_url( $comment ) || self::contains_url( $place_name ) ) {
			return new WP_Error( 'url_not_allowed', 'スパム対策のため、URLの書き込みは禁止されています。', array( 'status' => 400 ) );
		}

		$spot_type = in_array( $params['spot_type'] ?? '', self::ALLOWED_SPOT_TYPES, true ) ? $params['spot_type'] : 'yorimichi';
		$category  = in_array( $params['category'] ?? '', self::ALLOWED_CATEGORIES, true ) ? $params['category'] : 'other';
		$time_slot = in_array( $params['time_slot'] ?? '', self::ALLOWED_TIME_SLOTS, true ) ? $params['time_slot'] : 'anytime';
		$nickname  = sanitize_text_field( $params['nickname'] ?? '' );

		if ( empty( $nickname ) ) {
			$nickname = ( 'local_rec' === $spot_type ) ? '地元のずとまろ' : '名無しの遠征民';
		}

		global $wpdb;
		$table_name = YM_DB::get_spots_table_name();
		$data       = array(
			'venue_id'        => absint( $params['venue_id'] ?? 0 ),
			'spot_type'       => $spot_type,
			'category'        => $category,
			'time_slot'       => $time_slot,
			'place_name'      => mb_substr( $place_name, 0, 120 ),
			'address'         => mb_substr( sanitize_text_field( $params['address'] ?? '' ), 0, 200 ),
			'google_place_id' => mb_substr( sanitize_text_field( $params['google_place_id'] ?? '' ), 0, 120 ),
			'lat'             => $lat,
			'lng'             => $lng,
			'comment'         => $comment,
			'nickname'        => mb_substr( $nickname, 0, 40 ),
			'likes_count'     => 0,
			'ip_hash'         => $ip_hash,
			'created_at'      => current_time( 'mysql' ),
		);

		$inserted = $wpdb->insert( $table_name, $data );
		if ( false === $inserted ) {
			return new WP_Error( 'db_error', 'データベースへの保存に失敗しました。', array( 'status' => 500 ) );
		}

		self::record_rate_limit( $ip_hash );

		$created_spot = array(
			'id'              => (int) $wpdb->insert_id,
			'venue_id'        => $data['venue_id'],
			'spot_type'       => $data['spot_type'],
			'category'        => $data['category'],
			'time_slot'       => $data['time_slot'],
			'place_name'      => $data['place_name'],
			'address'         => $data['address'],
			'google_place_id' => $data['google_place_id'],
			'lat'             => $data['lat'],
			'lng'             => $data['lng'],
			'comment'         => $data['comment'],
			'nickname'        => $data['nickname'],
			'likes_count'     => 0,
			'created_at'      => $data['created_at'],
			'reports'         => array(),
		);

		return rest_ensure_response(
			array(
				'success' => true,
				'spot'    => $created_spot,
			)
		);
	}

	public static function increment_spot_like( WP_REST_Request $request ) {
		global $wpdb;
		$spot_id     = absint( $request['id'] );
		$spots_table = YM_DB::get_spots_table_name();

		$exists = $wpdb->get_var( $wpdb->prepare( "SELECT id FROM {$spots_table} WHERE id = %d", $spot_id ) );
		if ( ! $exists ) {
			return new WP_Error( 'not_found', '指定されたスポットが見つかりません。', array( 'status' => 404 ) );
		}

		$wpdb->query( $wpdb->prepare( "UPDATE {$spots_table} SET likes_count = likes_count + 1 WHERE id = %d", $spot_id ) );
		$new_count = (int) $wpdb->get_var( $wpdb->prepare( "SELECT likes_count FROM {$spots_table} WHERE id = %d", $spot_id ) );

		return rest_ensure_response(
			array(
				'success'     => true,
				'likes_count' => $new_count,
			)
		);
	}

	public static function create_spot_report( WP_REST_Request $request ) {
		$spot_id = absint( $request['id'] );
		$params  = $request->get_json_params();

		if ( ! is_array( $params ) ) {
			return new WP_Error( 'invalid_payload', 'リクエスト形式が不正です。', array( 'status' => 400 ) );
		}

		$ip_hash = self::get_hashed_client_ip();
		if ( self::is_rate_limited( $ip_hash ) ) {
			return new WP_Error( 'rate_limited', '連続投稿は制限されています。1分ほど待ってから再度お試しください。', array( 'status' => 429 ) );
		}

		global $wpdb;
		$spots_table   = YM_DB::get_spots_table_name();
		$reports_table = YM_DB::get_reports_table_name();

		$spot_exists = $wpdb->get_var( $wpdb->prepare( "SELECT id FROM {$spots_table} WHERE id = %d", $spot_id ) );
		if ( ! $spot_exists ) {
			return new WP_Error( 'not_found', '指定されたスポットが見つかりません。', array( 'status' => 404 ) );
		}

		$comment = sanitize_textarea_field( $params['comment'] ?? '' );
		if ( empty( $comment ) ) {
			return new WP_Error( 'missing_fields', '1行感想を入力してください。', array( 'status' => 400 ) );
		}
		if ( mb_strlen( $comment ) > self::MAX_COMMENT_LENGTH ) {
			return new WP_Error( 'comment_too_long', '感想は140文字以内で入力してください。', array( 'status' => 400 ) );
		}
		if ( self::contains_url( $comment ) ) {
			return new WP_Error( 'url_not_allowed', 'スパム対策のため、URLの書き込みは禁止されています。', array( 'status' => 400 ) );
		}

		$visit_status = in_array( $params['visit_status'] ?? '', self::ALLOWED_VISIT_STATUS, true )
			? $params['visit_status']
			: 'visited_now';
		$nickname     = sanitize_text_field( $params['nickname'] ?? '' );
		if ( empty( $nickname ) ) {
			$nickname = '名無しの遠征民';
		}

		$data     = array(
			'spot_id'      => $spot_id,
			'visit_status' => $visit_status,
			'comment'      => $comment,
			'nickname'     => mb_substr( $nickname, 0, 40 ),
			'ip_hash'      => $ip_hash,
			'created_at'   => current_time( 'mysql' ),
		);
		$inserted = $wpdb->insert( $reports_table, $data );
		if ( false === $inserted ) {
			return new WP_Error( 'db_error', '感想の保存に失敗しました。', array( 'status' => 500 ) );
		}

		self::record_rate_limit( $ip_hash );

		return rest_ensure_response(
			array(
				'success' => true,
				'report'  => array(
					'id'           => (int) $wpdb->insert_id,
					'visit_status' => $data['visit_status'],
					'comment'      => $data['comment'],
					'nickname'     => $data['nickname'],
					'created_at'   => $data['created_at'],
				),
			)
		);
	}

	private static function get_hashed_client_ip(): string {
		$raw_ip = sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0' ) );
		return hash( 'sha256', $raw_ip . wp_salt() );
	}

	private static function is_rate_limited( string $ip_hash ): bool {
		return false !== get_transient( 'ym_rate_' . substr( $ip_hash, 0, 20 ) );
	}

	private static function record_rate_limit( string $ip_hash ) {
		set_transient( 'ym_rate_' . substr( $ip_hash, 0, 20 ), 1, self::RATE_LIMIT_SECONDS );
	}

	private static function contains_url( string $text ): bool {
		return (bool) preg_match( '/(https?:\/\/|www\.|[a-z0-9\-]+\.(com|jp|net|org|io|co|me)\b)/i', $text );
	}
}