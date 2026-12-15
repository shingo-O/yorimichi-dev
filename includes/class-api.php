<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class YM_API {

	public static function register_routes() {
		$ns = 'yorimichi/v1';

		register_rest_route(
			$ns,
			'/data',
			array(
				'methods'             => 'GET',
				'callback'            => array( __CLASS__, 'get_all_data' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/places/autocomplete',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'places_autocomplete' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/places/details',
			array(
				'methods'             => 'GET',
				'callback'            => array( __CLASS__, 'places_details' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/questions',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'create_question' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/questions/(?P<id>\d+)/close',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'toggle_close_question' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/spots',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'create_or_merge_spot' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/spots/(?P<id>\d+)/reports',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'add_spot_report' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/spots/(?P<id>\d+)/like',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'like_spot' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/spots/(?P<id>\d+)/crowd',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'report_spot_crowd' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/shiori',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'save_shiori' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/shiori/(?P<code>[a-zA-Z0-9\-]+)',
			array(
				'methods'             => 'GET',
				'callback'            => array( __CLASS__, 'get_shiori' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/shiori/(?P<code>[a-zA-Z0-9\-]+)/like',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'like_shiori' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/shiori/(?P<code>[a-zA-Z0-9\-]+)/duplicate',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'duplicate_shiori' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/shiori/auth',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'auth_and_get_dashboard' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/report',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'submit_abuse_report' ),
				'permission_callback' => '__return_true',
			)
		);
	}

	/**
	 * Google Places API の weekdayDescriptions（全7曜日）から
	 * 「営業曜日・営業時間」と「定休日」をすべて省略なく整形する
	 */
	private static function format_weekday_descriptions( array $descriptions ): string {
		if ( empty( $descriptions ) ) {
			return '';
		}

		$open_groups = array();
		$closed_days = array();

		foreach ( $descriptions as $line ) {
			$line = trim( (string) $line );
			if ( '' === $line ) {
				continue;
			}
			$parts = preg_split( '/[:：]\s*/u', $line, 2 );
			if ( count( $parts ) < 2 ) {
				$open_groups[ $line ][] = '';
				continue;
			}
			$day_raw   = trim( $parts[0] );
			$hours_raw = trim( $parts[1] );
			$day_short = preg_replace( '/曜日$/u', '', $day_raw );

			if ( false !== mb_strpos( $hours_raw, '定休日' ) || 0 === strcasecmp( $hours_raw, 'Closed' ) ) {
				$closed_days[] = $day_short;
			} else {
				$open_groups[ $hours_raw ][] = $day_short;
			}
		}

		$segments = array();
		foreach ( $open_groups as $hours => $days ) {
			$days = array_values( array_filter( $days ) );
			if ( empty( $days ) ) {
				$segments[] = $hours;
			} elseif ( 7 === count( $days ) ) {
				$segments[] = '全日 ' . $hours;
			} else {
				$segments[] = implode( '・', $days ) . ': ' . $hours;
			}
		}

		if ( ! empty( $closed_days ) ) {
			$segments[] = '定休: ' . implode( '・', $closed_days );
		}

		return implode( ' / ', $segments );
	}

	/**
	 * Places API (New): オートコンプリート候補取得
	 */
	public static function places_autocomplete( WP_REST_Request $request ) {
		$api_key = get_option( 'ym_google_maps_api_key', '' );
		if ( '' === $api_key ) {
			return new WP_Error( 'no_api_key', 'Google Maps APIキーが未設定です。', array( 'status' => 400 ) );
		}

		$params = $request->get_json_params() ?: array();
		$input  = mb_substr( sanitize_text_field( $params['input'] ?? '' ), 0, 80 );
		$lat    = (float) ( $params['lat'] ?? 0 );
		$lng    = (float) ( $params['lng'] ?? 0 );

		if ( '' === $input ) {
			return rest_ensure_response( array( 'suggestions' => array() ) );
		}

		$body = array(
			'input'               => $input,
			'languageCode'        => 'ja',
			'includedRegionCodes' => array( 'jp' ),
		);

		if ( 0.0 !== $lat && 0.0 !== $lng ) {
			$body['locationBias'] = array(
				'circle' => array(
					'center' => array(
						'latitude'  => $lat,
						'longitude' => $lng,
					),
					'radius' => 5000.0,
				),
			);
		}

		$response = wp_remote_post(
			'https://places.googleapis.com/v1/places:autocomplete',
			array(
				'timeout' => 10,
				'headers' => array(
					'Content-Type'     => 'application/json',
					'X-Goog-Api-Key'   => $api_key,
					'X-Goog-FieldMask' => 'suggestions.placePrediction.placeId,suggestions.placePrediction.text,suggestions.placePrediction.structuredFormat',
					'Referer'          => home_url( '/' ),
				),
				'body'    => wp_json_encode( $body, JSON_UNESCAPED_UNICODE ),
			)
		);

		if ( is_wp_error( $response ) ) {
			return new WP_Error( 'places_http_error', $response->get_error_message(), array( 'status' => 502 ) );
		}

		$code = wp_remote_retrieve_response_code( $response );
		$json = json_decode( wp_remote_retrieve_body( $response ), true );

		if ( $code >= 400 || ! is_array( $json ) ) {
			$msg = $json['error']['message'] ?? 'Places API (New) 候補取得エラー';
			return new WP_Error( 'places_api_error', $msg, array( 'status' => $code ?: 500 ) );
		}

		$results = array();
		foreach ( ( $json['suggestions'] ?? array() ) as $item ) {
			if ( empty( $item['placePrediction'] ) ) {
				continue;
			}
			$pred      = $item['placePrediction'];
			$place_id  = preg_replace( '#^places/#', '', (string) ( $pred['placeId'] ?? '' ) );
			$main_text = $pred['structuredFormat']['mainText']['text'] ?? ( $pred['text']['text'] ?? '' );
			$sub_text  = $pred['structuredFormat']['secondaryText']['text'] ?? '';

			if ( '' !== $place_id && '' !== $main_text ) {
				$results[] = array(
					'place_id'       => $place_id,
					'main_text'      => $main_text,
					'secondary_text' => $sub_text,
				);
			}
		}

		return rest_ensure_response( array( 'suggestions' => array_slice( $results, 0, 6 ) ) );
	}

	/**
	 * Places API (New): Place ID から店舗詳細・座標・星評価・レビュー件数・写真メタを取得（24時間キャッシュ付き）
	 */
	public static function places_details( WP_REST_Request $request ) {
		$api_key = get_option( 'ym_google_maps_api_key', '' );
		if ( '' === $api_key ) {
			return new WP_Error( 'no_api_key', 'Google Maps APIキーが未設定です。', array( 'status' => 400 ) );
		}

		$raw_id   = sanitize_text_field( (string) $request->get_param( 'place_id' ) );
		$place_id = preg_replace( '#^places/#', '', $raw_id );

		if ( '' === $place_id ) {
			return new WP_Error( 'invalid_place_id', 'place_id が指定されていません。', array( 'status' => 400 ) );
		}

		$detail = self::get_place_detail_cached( $place_id );
		if ( is_wp_error( $detail ) ) {
			return $detail;
		}

		// すでにローカル保存済みのサムネイル写真があればURLを付与（追加API消費なし）
		$local_photo_url = self::get_local_cached_photo_url( $place_id );
		if ( '' !== $local_photo_url ) {
			$detail['photo_url'] = $local_photo_url;
		}

		return rest_ensure_response( $detail );
	}

	/**
	 * Place ID から詳細データを取得（Transient 24時間キャッシュ）
	 */
	private static function get_place_detail_cached( string $place_id ) {
		$cache_key = 'ym_place_v4_' . md5( $place_id );
		$cached    = get_transient( $cache_key );
		if ( is_array( $cached ) ) {
			return $cached;
		}

		$api_key = get_option( 'ym_google_maps_api_key', '' );
		if ( '' === $api_key ) {
			return new WP_Error( 'no_api_key', 'Google Maps APIキーが未設定です。', array( 'status' => 400 ) );
		}

		$url      = 'https://places.googleapis.com/v1/places/' . rawurlencode( $place_id ) . '?languageCode=ja';
		$response = wp_remote_get(
			$url,
			array(
				'timeout' => 10,
				'headers' => array(
					'Content-Type'     => 'application/json',
					'X-Goog-Api-Key'   => $api_key,
					'X-Goog-FieldMask' => 'id,displayName,formattedAddress,location,regularOpeningHours,rating,userRatingCount,photos',
					'Referer'          => home_url( '/' ),
				),
			)
		);

		if ( is_wp_error( $response ) ) {
			return new WP_Error( 'places_http_error', $response->get_error_message(), array( 'status' => 502 ) );
		}

		$code = wp_remote_retrieve_response_code( $response );
		$json = json_decode( wp_remote_retrieve_body( $response ), true );

		if ( $code >= 400 || ! is_array( $json ) ) {
			$msg = $json['error']['message'] ?? 'Places API (New) 詳細取得エラー';
			return new WP_Error( 'places_api_error', $msg, array( 'status' => $code ?: 500 ) );
		}

		$weekday_list = array();
		$hours_str    = '';
		if ( ! empty( $json['regularOpeningHours']['weekdayDescriptions'] ) && is_array( $json['regularOpeningHours']['weekdayDescriptions'] ) ) {
			$weekday_list = array_values( array_map( 'strval', $json['regularOpeningHours']['weekdayDescriptions'] ) );
			$hours_str    = self::format_weekday_descriptions( $weekday_list );
		}

		$photo_name = '';
		if ( ! empty( $json['photos'][0]['name'] ) && is_string( $json['photos'][0]['name'] ) ) {
			$photo_name = $json['photos'][0]['name'];
		}

		$detail = array(
			'place_id'             => $json['id'] ?? $place_id,
			'place_name'           => $json['displayName']['text'] ?? '',
			'address'              => $json['formattedAddress'] ?? '',
			'lat'                  => (float) ( $json['location']['latitude'] ?? 0 ),
			'lng'                  => (float) ( $json['location']['longitude'] ?? 0 ),
			'business_hours'       => $hours_str,
			'weekday_descriptions' => $weekday_list,
			'rating'               => isset( $json['rating'] ) ? (float) $json['rating'] : null,
			'user_rating_count'    => isset( $json['userRatingCount'] ) ? (int) $json['userRatingCount'] : 0,
			'photo_name'           => $photo_name,
			'photo_url'            => '',
		);
		set_transient( $cache_key, $detail, DAY_IN_SECONDS );

		return $detail;
	}

	/**
	 * ローカルキャッシュ済みの店舗サムネイル写真URLを返す（未保存なら空文字）
	 */
	public static function get_local_cached_photo_url( string $place_id ): string {
		$clean_id = preg_replace( '#^places/#', '', trim( $place_id ) );
		if ( '' === $clean_id ) {
			return '';
		}
		$paths = self::get_cache_paths();
		$hash  = md5( $clean_id );
		$file  = $paths['photos_dir'] . '/' . $hash . '.jpg';
		if ( file_exists( $file ) && filesize( $file ) > 0 ) {
			return $paths['photos_url'] . '/' . $hash . '.jpg';
		}
		return '';
	}

	/**
	 * 店舗登録・回答確定時に1回だけ Google Place Photo を取得してサーバーへローカル保存（API消費上限保護）
	 */
	public static function fetch_and_cache_place_photo( string $place_id, string $photo_name = '' ): string {
		$clean_id = preg_replace( '#^places/#', '', trim( $place_id ) );
		if ( '' === $clean_id ) {
			return '';
		}

		// すでにサーバーに保存済みならAPIを一切叩かない
		$existing_url = self::get_local_cached_photo_url( $clean_id );
		if ( '' !== $existing_url ) {
			return $existing_url;
		}

		$api_key = get_option( 'ym_google_maps_api_key', '' );
		if ( '' === $api_key ) {
			return '';
		}

		if ( '' === $photo_name ) {
			$detail = self::get_place_detail_cached( $clean_id );
			if ( is_array( $detail ) && ! empty( $detail['photo_name'] ) ) {
				$photo_name = (string) $detail['photo_name'];
			}
		}

		if ( '' === $photo_name ) {
			return '';
		}

		// Places API (New) Photo Media エンドポイント（skipHttpRedirect=true で安全なCDN URLを取得）
		$media_endpoint = 'https://places.googleapis.com/v1/' . ltrim( $photo_name, '/' ) . '/media?maxWidthPx=480&skipHttpRedirect=true';
		$meta_res       = wp_remote_get(
			$media_endpoint,
			array(
				'timeout' => 10,
				'headers' => array(
					'X-Goog-Api-Key' => $api_key,
					'Referer'        => home_url( '/' ),
				),
			)
		);

		if ( is_wp_error( $meta_res ) || wp_remote_retrieve_response_code( $meta_res ) >= 400 ) {
			return '';
		}

		$meta_json = json_decode( wp_remote_retrieve_body( $meta_res ), true );
		$photo_uri = $meta_json['photoUri'] ?? '';
		if ( '' === $photo_uri ) {
			return '';
		}

		$img_res = wp_remote_get(
			$photo_uri,
			array(
				'timeout' => 12,
			)
		);

		if ( is_wp_error( $img_res ) || wp_remote_retrieve_response_code( $img_res ) >= 400 ) {
			return '';
		}

		$content_type = (string) wp_remote_retrieve_header( $img_res, 'content-type' );
		$img_body     = wp_remote_retrieve_body( $img_res );

		if ( '' === $img_body || 0 !== strpos( $content_type, 'image/' ) ) {
			return '';
		}

		$paths = self::get_cache_paths();
		$hash  = md5( $clean_id );
		$file  = $paths['photos_dir'] . '/' . $hash . '.jpg';

		if ( false !== file_put_contents( $file, $img_body, LOCK_EX ) && file_exists( $file ) && filesize( $file ) > 0 ) {
			return $paths['photos_url'] . '/' . $hash . '.jpg';
		}

		return '';
	}

	/**
	 * 店舗登録時に Place ID から星評価・レビュー件数・全曜日営業時間・1枚目写真URLを補完して extra_data に格納
	 */
	private static function enrich_spot_extra_from_place( string $place_id, array $extra_data ): array {
		$clean_id = preg_replace( '#^places/#', '', trim( $place_id ) );
		if ( '' === $clean_id ) {
			return $extra_data;
		}

		$detail = self::get_place_detail_cached( $clean_id );
		if ( is_array( $detail ) ) {
			if ( ! isset( $extra_data['rating'] ) && null !== $detail['rating'] ) {
				$extra_data['rating'] = (float) $detail['rating'];
			}
			if ( ! isset( $extra_data['user_rating_count'] ) && (int) $detail['user_rating_count'] > 0 ) {
				$extra_data['user_rating_count'] = (int) $detail['user_rating_count'];
			}
			if ( ! empty( $detail['weekday_descriptions'] ) ) {
				$extra_data['weekday_descriptions'] = $detail['weekday_descriptions'];
			}
			if ( ! empty( $detail['business_hours'] ) ) {
				$extra_data['full_business_hours'] = $detail['business_hours'];
			}
			$photo_name = (string) ( $detail['photo_name'] ?? '' );
			$photo_url  = self::fetch_and_cache_place_photo( $clean_id, $photo_name );
			if ( '' !== $photo_url ) {
				$extra_data['photo_url'] = $photo_url;
			}
		} else {
			$photo_url = self::get_local_cached_photo_url( $clean_id );
			if ( '' !== $photo_url ) {
				$extra_data['photo_url'] = $photo_url;
			}
		}

		return $extra_data;
	}

	/**
	 * 管理画面のNGワード設定（ym_ng_words）に基づく自動チェック
	 */
	public static function check_ng_words( array $texts ) {
		$raw_ng = (string) get_option( 'ym_ng_words', '' );
		if ( '' === trim( $raw_ng ) ) {
			return true;
		}

		$words = preg_split( '/[\r\n,、]+/u', $raw_ng ) ?: array();
		$words = array_values(
			array_filter(
				array_map(
					function ( $w ) {
						$w = trim( (string) $w );
						return '' !== $w ? mb_strtolower( mb_convert_kana( $w, 'KVas', 'UTF-8' ), 'UTF-8' ) : '';
					},
					$words
				)
			)
		);

		if ( empty( $words ) ) {
			return true;
		}

		$combined = '';
		foreach ( $texts as $t ) {
			if ( is_scalar( $t ) ) {
				$combined .= ' ' . (string) $t;
			} elseif ( is_array( $t ) ) {
				$combined .= ' ' . wp_json_encode( $t, JSON_UNESCAPED_UNICODE );
			}
		}

		$normalized = mb_strtolower( mb_convert_kana( $combined, 'KVas', 'UTF-8' ), 'UTF-8' );
		foreach ( $words as $ng ) {
			if ( false !== mb_strpos( $normalized, $ng, 0, 'UTF-8' ) ) {
				return new WP_Error(
					'ng_word_detected',
					'投稿内容に使用できない表現が含まれているため送信できませんでした。表現を見直して再度お試しください。',
					array( 'status' => 400 )
				);
			}
		}

		return true;
	}

	public static function get_cache_paths(): array {
		$upload_dir = wp_upload_dir();
		$dir        = trailingslashit( $upload_dir['basedir'] ) . 'yorimichi-cache';
		$url        = trailingslashit( $upload_dir['baseurl'] ) . 'yorimichi-cache';
		$photos_dir = $dir . '/photos';
		$photos_url = $url . '/photos';

		if ( ! file_exists( $dir ) ) {
			wp_mkdir_p( $dir );
		}
		if ( ! file_exists( $photos_dir ) ) {
			wp_mkdir_p( $photos_dir );
		}

		return array(
			'dir'           => $dir,
			'url'           => $url,
			'photos_dir'    => $photos_dir,
			'photos_url'    => $photos_url,
			'snapshot_file' => $dir . '/snapshot.json',
			'snapshot_url'  => $url . '/snapshot.json',
		);
	}

	public static function ensure_snapshot_json(): array {
		$paths = self::get_cache_paths();
		if ( ! file_exists( $paths['snapshot_file'] ) ) {
			self::rebuild_snapshot_json();
		}
		$ver = file_exists( $paths['snapshot_file'] ) ? (string) filemtime( $paths['snapshot_file'] ) : YM_VERSION;
		return array(
			'snapshot_url'  => $paths['snapshot_url'] . '?v=' . $ver,
			'cache_dir_url' => $paths['url'],
		);
	}

	public static function rebuild_snapshot_json(): array {
		$payload = self::build_payload();
		$paths   = self::get_cache_paths();
		$json    = wp_json_encode( $payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES );
		if ( false !== $json ) {
			file_put_contents( $paths['snapshot_file'], $json, LOCK_EX );
		}
		return $payload;
	}

	public static function write_shiori_json( array $plan ) {
		if ( empty( $plan['share_code'] ) ) {
			return;
		}
		$safe_code = preg_replace( '/[^a-zA-Z0-9\-]/', '', $plan['share_code'] );
		if ( '' === $safe_code ) {
			return;
		}
		$paths = self::get_cache_paths();
		$file  = $paths['dir'] . '/shiori-' . $safe_code . '.json';
		$json  = wp_json_encode( $plan, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES );
		if ( false !== $json ) {
			file_put_contents( $file, $json, LOCK_EX );
		}
	}

	private static function sanitize_extra_json( $raw ): array {
		if ( ! is_array( $raw ) ) {
			return array();
		}
		$clean = array();
		foreach ( $raw as $k => $v ) {
			$safe_key = is_int( $k ) ? $k : sanitize_key( (string) $k );
			if ( '' === $safe_key && 0 !== $safe_key ) {
				continue;
			}
			if ( is_array( $v ) ) {
				$clean[ $safe_key ] = self::sanitize_extra_json( $v );
			} elseif ( is_bool( $v ) || is_int( $v ) || is_float( $v ) ) {
				$clean[ $safe_key ] = $v;
			} else {
				$str = sanitize_text_field( (string) $v );
				if ( '' !== $str ) {
					$clean[ $safe_key ] = $str;
				}
			}
		}
		return $clean;
	}

	private static function decode_json_assoc( ?string $json_str ): array {
		if ( empty( $json_str ) ) {
			return array();
		}
		$decoded = json_decode( $json_str, true );
		return is_array( $decoded ) ? $decoded : array();
	}

	public static function get_all_data() {
		$paths = self::get_cache_paths();
		if ( file_exists( $paths['snapshot_file'] ) ) {
			$raw = file_get_contents( $paths['snapshot_file'] );
			if ( false !== $raw ) {
				$decoded = json_decode( $raw, true );
				if ( is_array( $decoded ) ) {
					return rest_ensure_response( $decoded );
				}
			}
		}
		return rest_ensure_response( self::rebuild_snapshot_json() );
	}

	public static function build_payload(): array {
		global $wpdb;

		$t_questions = $wpdb->prefix . 'ym_questions';
		$t_spots     = $wpdb->prefix . 'ym_spots';
		$t_reports   = $wpdb->prefix . 'ym_spot_reports';
		$t_plans     = $wpdb->prefix . 'ym_plans';
		$t_items     = $wpdb->prefix . 'ym_plan_items';

		$questions_raw = $wpdb->get_results(
			"SELECT * FROM {$t_questions} WHERE is_hidden = 0 ORDER BY id DESC LIMIT 300",
			ARRAY_A
		) ?: array();

		$questions = array();
		foreach ( $questions_raw as $q ) {
			$q['id']          = (int) $q['id'];
			$q['venue_id']    = (int) $q['venue_id'];
			$q['is_urgent']   = (int) $q['is_urgent'];
			$q['is_closed']   = (int) $q['is_closed'];
			$q['is_official'] = (int) $q['is_official'];
			$q['extra']       = self::decode_json_assoc( $q['extra_json'] ?? '' );
			unset( $q['extra_json'] );
			$questions[] = $q;
		}

		$spots_raw = $wpdb->get_results(
			"SELECT * FROM {$t_spots} WHERE is_hidden = 0 ORDER BY id DESC LIMIT 500",
			ARRAY_A
		) ?: array();

		$reports_raw = $wpdb->get_results(
			"SELECT * FROM {$t_reports} WHERE is_hidden = 0 ORDER BY id ASC",
			ARRAY_A
		) ?: array();

		$reports_by_spot = array();
		foreach ( $reports_raw as $r ) {
			$sid                 = (int) $r['spot_id'];
			$r['id']             = (int) $r['id'];
			$r['spot_id']        = $sid;
			$r['question_id']    = (int) $r['question_id'];
			$r['extra']          = self::decode_json_assoc( $r['extra_json'] ?? '' );
			unset( $r['extra_json'] );
			$reports_by_spot[ $sid ][] = $r;
		}

		$crowd_rows = $wpdb->get_results(
			"SELECT i.spot_id, i.target_date, i.time_slot, COUNT(DISTINCT i.plan_id) AS groups_cnt
			 FROM {$t_items} i
			 INNER JOIN {$t_plans} p ON p.id = i.plan_id
			 WHERE p.is_hidden = 0 AND i.item_type = 'spot' AND i.spot_id > 0
			 GROUP BY i.spot_id, i.target_date, i.time_slot",
			ARRAY_A
		) ?: array();

		$crowd_by_spot = array();
		foreach ( $crowd_rows as $cr ) {
			$sid = (int) $cr['spot_id'];
			if ( ! isset( $crowd_by_spot[ $sid ] ) ) {
				$crowd_by_spot[ $sid ] = array(
					'total_groups' => 0,
					'slots'        => array(),
				);
			}
			$cnt = (int) $cr['groups_cnt'];
			$crowd_by_spot[ $sid ]['total_groups'] += $cnt;
			$crowd_by_spot[ $sid ]['slots'][]       = array(
				'date'      => $cr['target_date'],
				'time_slot' => $cr['time_slot'],
				'groups'    => $cnt,
			);
		}

		$today          = wp_date( 'Y-m-d' );
		$spots          = array();
		$spots_by_venue = array();
		foreach ( $spots_raw as $s ) {
			$sid              = (int) $s['id'];
			$vid              = (int) $s['venue_id'];
			$s['id']          = $sid;
			$s['venue_id']    = $vid;
			$s['lat']         = (float) $s['lat'];
			$s['lng']         = (float) $s['lng'];
			$s['likes_count'] = (int) $s['likes_count'];
			$s['tags']        = self::decode_json_assoc( $s['tags_json'] ?? '' );
			$s['extra']       = self::decode_json_assoc( $s['extra_json'] ?? '' );
			unset( $s['tags_json'], $s['extra_json'] );

			// 名物・ご当地との重複カテゴリー配列を統合生成
			$cats = array( $s['category'] );
			if ( ! empty( $s['extra']['categories'] ) && is_array( $s['extra']['categories'] ) ) {
				$cats = array_values( array_unique( array_merge( $cats, $s['extra']['categories'] ) ) );
			}
			$s['categories'] = $cats;

			// 写真・評価・レビュー数・全曜日営業時間をトップレベルにも展開
			$photo_url = (string) ( $s['extra']['photo_url'] ?? '' );
			if ( '' === $photo_url && ! empty( $s['google_place_id'] ) ) {
				$photo_url = self::get_local_cached_photo_url( (string) $s['google_place_id'] );
			}
			$s['photo_url']            = $photo_url;
			$s['rating']               = isset( $s['extra']['rating'] ) ? (float) $s['extra']['rating'] : null;
			$s['user_rating_count']    = (int) ( $s['extra']['user_rating_count'] ?? 0 );
			$s['weekday_descriptions'] = ( ! empty( $s['extra']['weekday_descriptions'] ) && is_array( $s['extra']['weekday_descriptions'] ) ) ? $s['extra']['weekday_descriptions'] : array();
			if ( ! empty( $s['extra']['full_business_hours'] ) ) {
				$s['business_hours'] = (string) $s['extra']['full_business_hours'];
			}

			$s['crowd_today_count'] = ( $s['crowd_today_date'] === $today ) ? (int) $s['crowd_today_count'] : 0;
			$s['reports']           = $reports_by_spot[ $sid ] ?? array();
			$s['crowd_stats']       = $crowd_by_spot[ $sid ] ?? array(
				'total_groups' => 0,
				'slots'        => array(),
			);
			$spots[]                = $s;
			$spots_by_venue[ $vid ] = ( $spots_by_venue[ $vid ] ?? 0 ) + 1;
		}

		$venue_posts = get_posts(
			array(
				'post_type'   => 'ym_venue',
				'numberposts' => -1,
				'orderby'     => 'menu_order ID',
				'order'       => 'ASC',
			)
		);

		$venues = array();
		foreach ( $venue_posts as $vp ) {
			$vid         = (int) $vp->ID;
			$raw_dates   = get_post_meta( $vid, '_ym_event_dates', true );
			$event_dates = array_values( array_filter( array_map( 'trim', explode( ',', (string) $raw_dates ) ) ) );
			$venues[]    = array(
				'id'          => $vid,
				'name'        => $vp->post_title,
				'tour'        => get_post_meta( $vid, '_ym_tour', true ) ?: 'アピクラ電機 2027',
				'prefecture'  => get_post_meta( $vid, '_ym_prefecture', true ),
				'dates'       => get_post_meta( $vid, '_ym_dates', true ),
				'event_dates' => $event_dates,
				'lat'         => (float) get_post_meta( $vid, '_ym_lat', true ),
				'lng'         => (float) get_post_meta( $vid, '_ym_lng', true ),
				'open_time'   => get_post_meta( $vid, '_ym_open_time', true ) ?: '17:00',
				'start_time'  => get_post_meta( $vid, '_ym_start_time', true ) ?: '18:00',
				'end_time'    => '20:30',
				'spot_count'  => (int) ( $spots_by_venue[ $vid ] ?? 0 ),
				'badge_title' => $vp->post_title . ' 遠征マスター',
			);
		}

		$blog_posts = get_posts(
			array(
				'post_type'   => 'ym_blog',
				'numberposts' => -1,
				'orderby'     => 'ID',
				'order'       => 'DESC',
			)
		);

		$blogs = array();
		foreach ( $blog_posts as $bp ) {
			$blogs[] = array(
				'id'       => (int) $bp->ID,
				'venue_id' => (int) get_post_meta( $bp->ID, '_ym_venue_id', true ),
				'title'    => $bp->post_title,
				'url'      => get_post_meta( $bp->ID, '_ym_blog_url', true ),
				'author'   => get_post_meta( $bp->ID, '_ym_author', true ),
				'is_admin' => (int) get_post_meta( $bp->ID, '_ym_is_admin', true ),
			);
		}

		$plans_raw = $wpdb->get_results(
			"SELECT p.*, (SELECT COUNT(*) FROM {$t_items} i WHERE i.plan_id = p.id) AS item_count
			 FROM {$t_plans} p
			 WHERE p.is_public = 1 AND p.is_hidden = 0
			 ORDER BY p.id DESC LIMIT 200",
			ARRAY_A
		) ?: array();

		$public_plans = array();
		foreach ( $plans_raw as $pl ) {
			$pl['id']          = (int) $pl['id'];
			$pl['venue_id']    = (int) $pl['venue_id'];
			$pl['days_count']  = (int) $pl['days_count'];
			$pl['is_official'] = (int) $pl['is_official'];
			$pl['likes_count'] = (int) $pl['likes_count'];
			$pl['item_count']  = (int) $pl['item_count'];
			$public_plans[]    = $pl;
		}

		return array(
			'generated_at' => current_time( 'mysql' ),
			'venues'       => $venues,
			'spots'        => $spots,
			'questions'    => $questions,
			'public_plans' => $public_plans,
			'blogs'        => $blogs,
		);
	}

	public static function create_question( WP_REST_Request $request ) {
		global $wpdb;
		$params = $request->get_json_params() ?: array();

		$venue_id   = absint( $params['venue_id'] ?? 0 );
		$category   = sanitize_key( $params['category'] ?? 'ramen' );
		$time_slot  = sanitize_key( $params['time_slot'] ?? 'before_live' );
		$party_size = sanitize_key( $params['party_size'] ?? 'solo' );
		$transport  = sanitize_key( $params['transport'] ?? 'walk' );
		$is_urgent  = ! empty( $params['is_urgent'] ) ? 1 : 0;
		$title      = mb_substr( sanitize_text_field( $params['title'] ?? '' ), 0, 60 );
		$body       = mb_substr( sanitize_textarea_field( $params['body'] ?? '' ), 0, 140 );
		$nickname   = mb_substr( sanitize_text_field( $params['nickname'] ?? '' ), 0, 30 );
		$extra_data = self::sanitize_extra_json( $params['extra'] ?? array() );

		if ( '' === $title || '' === $body ) {
			return new WP_Error( 'invalid_input', 'タイトルと希望内容は必須です。', array( 'status' => 400 ) );
		}

		$ng_check = self::check_ng_words( array( $title, $body, $nickname, $extra_data ) );
		if ( is_wp_error( $ng_check ) ) {
			return $ng_check;
		}

		$is_official = 0;
		$auth_user   = sanitize_text_field( $params['auth_username'] ?? '' );
		$auth_pass   = (string) ( $params['auth_password'] ?? '' );
		if ( '' !== $auth_user && '' !== $auth_pass ) {
			$u_row = self::verify_user( $auth_user, $auth_pass );
			if ( $u_row ) {
				$nickname    = $u_row['username'];
				$is_official = (int) $u_row['is_official'];
			}
		}
		if ( '' === $nickname ) {
			$nickname = '名無しの遠征民';
		}

		$wpdb->insert(
			$wpdb->prefix . 'ym_questions',
			array(
				'venue_id'    => $venue_id,
				'category'    => $category,
				'time_slot'   => $time_slot,
				'party_size'  => $party_size,
				'transport'   => $transport,
				'is_urgent'   => $is_urgent,
				'is_official' => $is_official,
				'title'       => $title,
				'body'        => $body,
				'extra_json'  => ! empty( $extra_data ) ? wp_json_encode( $extra_data, JSON_UNESCAPED_UNICODE ) : null,
				'nickname'    => $nickname,
				'created_at'  => current_time( 'mysql' ),
			)
		);

		$qid     = (int) $wpdb->insert_id;
		$payload = self::rebuild_snapshot_json();

		return rest_ensure_response(
			array(
				'question_id' => $qid,
				'payload'     => $payload,
			)
		);
	}

	public static function toggle_close_question( WP_REST_Request $request ) {
		global $wpdb;
		$qid    = absint( $request['id'] );
		$params = $request->get_json_params() ?: array();
		$reopen = ! empty( $params['reopen'] ) ? 0 : 1;

		$t_q = $wpdb->prefix . 'ym_questions';
		$q   = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t_q} WHERE id = %d", $qid ), ARRAY_A );
		if ( ! $q ) {
			return new WP_Error( 'not_found', '質問が見つかりません。', array( 'status' => 404 ) );
		}

		$allowed   = current_user_can( 'manage_options' );
		$auth_user = sanitize_text_field( $params['auth_username'] ?? '' );
		$auth_pass = (string) ( $params['auth_password'] ?? '' );

		if ( ! $allowed && '' !== $auth_user && '' !== $auth_pass ) {
			$u = self::verify_user( $auth_user, $auth_pass );
			if ( $u ) {
				if ( ! empty( $u['is_official'] ) ) {
					$allowed = true;
				} elseif ( '名無しの遠征民' !== $q['nickname'] && $u['username'] === $q['nickname'] ) {
					$allowed = true;
				}
			}
		}

		if ( ! $allowed ) {
			return new WP_Error( 'forbidden', 'ステータスの変更は作成者本人（ログイン中）または管理者のみ可能です。', array( 'status' => 403 ) );
		}

		$wpdb->update( $t_q, array( 'is_closed' => $reopen ), array( 'id' => $qid ) );
		return rest_ensure_response( array( 'payload' => self::rebuild_snapshot_json() ) );
	}

	public static function create_or_merge_spot( WP_REST_Request $request ) {
		global $wpdb;
		$params = $request->get_json_params() ?: array();

		$existing_spot_id = absint( $params['existing_spot_id'] ?? 0 );
		$venue_id         = absint( $params['venue_id'] ?? 0 );
		$question_id      = absint( $params['question_id'] ?? 0 );
		$spot_type        = sanitize_key( $params['spot_type'] ?? 'yorimichi' );
		$category         = sanitize_key( $params['category'] ?? 'ramen' );
		$time_slot        = sanitize_key( $params['time_slot'] ?? 'anytime' );
		$place_name       = mb_substr( sanitize_text_field( $params['place_name'] ?? '' ), 0, 120 );
		$address          = mb_substr( sanitize_text_field( $params['address'] ?? '' ), 0, 200 );
		$business_hours   = mb_substr( sanitize_text_field( $params['business_hours'] ?? '' ), 0, 250 );
		$google_place_id  = preg_replace( '#^places/#', '', sanitize_text_field( $params['google_place_id'] ?? '' ) );
		$lat              = (float) ( $params['lat'] ?? 0 );
		$lng              = (float) ( $params['lng'] ?? 0 );
		$comment          = mb_substr( sanitize_textarea_field( $params['comment'] ?? '' ), 0, 140 );
		$nickname         = mb_substr( sanitize_text_field( $params['nickname'] ?? '' ), 0, 30 );
		$tags             = is_array( $params['tags'] ?? null ) ? array_values( array_map( 'sanitize_key', $params['tags'] ) ) : array();
		$extra_data       = self::sanitize_extra_json( $params['extra'] ?? array() );

		// 名物・ご当地の重複カテゴリー対応（categories 配列を正規化）
		$categories = array( $category );
		if ( ! empty( $params['categories'] ) && is_array( $params['categories'] ) ) {
			foreach ( $params['categories'] as $c ) {
				$sk = sanitize_key( (string) $c );
				if ( '' !== $sk ) {
					$categories[] = $sk;
				}
			}
		} elseif ( ! empty( $extra_data['categories'] ) && is_array( $extra_data['categories'] ) ) {
			$categories = array_merge( $categories, $extra_data['categories'] );
		}
		$extra_data['categories'] = array_values( array_unique( $categories ) );

		if ( '' === $place_name || '' === $comment ) {
			return new WP_Error( 'invalid_input', 'お店の名前とコメントは必須です。', array( 'status' => 400 ) );
		}

		$ng_check = self::check_ng_words( array( $place_name, $comment, $nickname, $extra_data ) );
		if ( is_wp_error( $ng_check ) ) {
			return $ng_check;
		}

		$auth_user = sanitize_text_field( $params['auth_username'] ?? '' );
		$auth_pass = (string) ( $params['auth_password'] ?? '' );
		if ( '' !== $auth_user && '' !== $auth_pass ) {
			$u = self::verify_user( $auth_user, $auth_pass );
			if ( $u ) {
				$nickname = $u['username'];
			}
		}
		if ( '' === $nickname ) {
			$nickname = '名無しの遠征民';
		}

		$t_spots   = $wpdb->prefix . 'ym_spots';
		$t_reports = $wpdb->prefix . 'ym_spot_reports';

		$target_spot = null;
		if ( $existing_spot_id > 0 ) {
			$target_spot = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t_spots} WHERE id = %d AND is_hidden = 0", $existing_spot_id ), ARRAY_A );
		}
		if ( ! $target_spot && '' !== $google_place_id ) {
			$target_spot = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t_spots} WHERE google_place_id = %s AND is_hidden = 0", $google_place_id ), ARRAY_A );
		}
		if ( ! $target_spot ) {
			$target_spot = $wpdb->get_row(
				$wpdb->prepare( "SELECT * FROM {$t_spots} WHERE venue_id = %d AND place_name = %s AND is_hidden = 0", $venue_id, $place_name ),
				ARRAY_A
			);
		}

		if ( $target_spot ) {
			$sid = (int) $target_spot['id'];

			$effective_place_id = '' !== $google_place_id ? $google_place_id : (string) ( $target_spot['google_place_id'] ?? '' );
			if ( '' !== $effective_place_id ) {
				$extra_data = self::enrich_spot_extra_from_place( $effective_place_id, $extra_data );
			}

			$wpdb->insert(
				$t_reports,
				array(
					'spot_id'     => $sid,
					'question_id' => $question_id,
					'comment'     => $comment,
					'extra_json'  => ! empty( $extra_data ) ? wp_json_encode( $extra_data, JSON_UNESCAPED_UNICODE ) : null,
					'nickname'    => $nickname,
					'created_at'  => current_time( 'mysql' ),
				)
			);

			$old_tags    = self::decode_json_assoc( $target_spot['tags_json'] ?? '' );
			$merged_tags = array_values( array_unique( array_merge( $old_tags, $tags ) ) );

			$old_extra    = self::decode_json_assoc( $target_spot['extra_json'] ?? '' );
			$merged_extra = self::merge_spot_extra( $old_extra, $extra_data );

			$update_fields = array(
				'tags_json'  => wp_json_encode( $merged_tags ),
				'extra_json' => ! empty( $merged_extra ) ? wp_json_encode( $merged_extra, JSON_UNESCAPED_UNICODE ) : null,
			);
			if ( ! empty( $merged_extra['full_business_hours'] ) ) {
				$update_fields['business_hours'] = mb_substr( sanitize_text_field( (string) $merged_extra['full_business_hours'] ), 0, 250 );
			} elseif ( '' !== $business_hours && empty( $target_spot['business_hours'] ) ) {
				$update_fields['business_hours'] = $business_hours;
			}
			if ( 0.0 !== $lat && 0.0 !== $lng && 0.0 === (float) $target_spot['lat'] ) {
				$update_fields['lat'] = $lat;
				$update_fields['lng'] = $lng;
			}
			if ( '' !== $address && empty( $target_spot['address'] ) ) {
				$update_fields['address'] = $address;
			}
			if ( '' !== $google_place_id && empty( $target_spot['google_place_id'] ) ) {
				$update_fields['google_place_id'] = $google_place_id;
			}
			$wpdb->update( $t_spots, $update_fields, array( 'id' => $sid ) );

			return rest_ensure_response(
				array(
					'spot_id' => $sid,
					'merged'  => true,
					'payload' => self::rebuild_snapshot_json(),
				)
			);
		}

		// 新規スポット登録時は1回だけ星評価・レビュー件数・全曜日営業時間・1枚目写真を補完してローカル保存
		if ( '' !== $google_place_id ) {
			$extra_data = self::enrich_spot_extra_from_place( $google_place_id, $extra_data );
			if ( ! empty( $extra_data['full_business_hours'] ) ) {
				$business_hours = mb_substr( sanitize_text_field( (string) $extra_data['full_business_hours'] ), 0, 250 );
			}
		}

		$wpdb->insert(
			$t_spots,
			array(
				'venue_id'        => $venue_id,
				'spot_type'       => $spot_type,
				'category'        => $category,
				'time_slot'       => $time_slot,
				'tags_json'       => wp_json_encode( $tags ),
				'extra_json'      => ! empty( $extra_data ) ? wp_json_encode( $extra_data, JSON_UNESCAPED_UNICODE ) : null,
				'place_name'      => $place_name,
				'address'         => $address,
				'business_hours'  => $business_hours,
				'google_place_id' => $google_place_id,
				'lat'             => $lat,
				'lng'             => $lng,
				'comment'         => $comment,
				'nickname'        => $nickname,
				'created_at'      => current_time( 'mysql' ),
			)
		);

		$sid = (int) $wpdb->insert_id;
		if ( $question_id > 0 ) {
			$wpdb->insert(
				$t_reports,
				array(
					'spot_id'     => $sid,
					'question_id' => $question_id,
					'comment'     => $comment,
					'extra_json'  => ! empty( $extra_data ) ? wp_json_encode( $extra_data, JSON_UNESCAPED_UNICODE ) : null,
					'nickname'    => $nickname,
					'created_at'  => current_time( 'mysql' ),
				)
			);
		}

		return rest_ensure_response(
			array(
				'spot_id' => $sid,
				'merged'  => false,
				'payload' => self::rebuild_snapshot_json(),
			)
		);
	}

	private static function merge_spot_extra( array $old_extra, array $new_extra ): array {
		$merged = $old_extra;
		foreach ( $new_extra as $k => $v ) {
			if ( is_array( $v ) && isset( $merged[ $k ] ) && is_array( $merged[ $k ] ) ) {
				$merged[ $k ] = array_values( array_unique( array_merge( $merged[ $k ], $v ) ) );
			} elseif ( '' !== $v && null !== $v ) {
				$merged[ $k ] = $v;
			}
		}
		return $merged;
	}

	public static function add_spot_report( WP_REST_Request $request ) {
		global $wpdb;
		$sid        = absint( $request['id'] );
		$params     = $request->get_json_params() ?: array();
		$comment    = mb_substr( sanitize_textarea_field( $params['comment'] ?? '' ), 0, 140 );
		$nickname   = mb_substr( sanitize_text_field( $params['nickname'] ?? '' ), 0, 30 );
		$extra_data = self::sanitize_extra_json( $params['extra'] ?? array() );

		if ( '' === $comment ) {
			return new WP_Error( 'invalid_input', 'コメントを入力してください。', array( 'status' => 400 ) );
		}

		$ng_check = self::check_ng_words( array( $comment, $nickname, $extra_data ) );
		if ( is_wp_error( $ng_check ) ) {
			return $ng_check;
		}

		$auth_user = sanitize_text_field( $params['auth_username'] ?? '' );
		$auth_pass = (string) ( $params['auth_password'] ?? '' );
		if ( '' !== $auth_user && '' !== $auth_pass ) {
			$u = self::verify_user( $auth_user, $auth_pass );
			if ( $u ) {
				$nickname = $u['username'];
			}
		}
		if ( '' === $nickname ) {
			$nickname = '名無しの遠征民';
		}

		$wpdb->insert(
			$wpdb->prefix . 'ym_spot_reports',
			array(
				'spot_id'     => $sid,
				'question_id' => 0,
				'comment'     => $comment,
				'extra_json'  => ! empty( $extra_data ) ? wp_json_encode( $extra_data, JSON_UNESCAPED_UNICODE ) : null,
				'nickname'    => $nickname,
				'created_at'  => current_time( 'mysql' ),
			)
		);

		return rest_ensure_response( array( 'payload' => self::rebuild_snapshot_json() ) );
	}

	public static function like_spot( WP_REST_Request $request ) {
		global $wpdb;
		$sid     = absint( $request['id'] );
		$t_spots = $wpdb->prefix . 'ym_spots';
		$wpdb->query( $wpdb->prepare( "UPDATE {$t_spots} SET likes_count = likes_count + 1 WHERE id = %d", $sid ) );
		$cnt = (int) $wpdb->get_var( $wpdb->prepare( "SELECT likes_count FROM {$t_spots} WHERE id = %d", $sid ) );
		self::rebuild_snapshot_json();
		return rest_ensure_response( array( 'likes_count' => $cnt ) );
	}

	public static function report_spot_crowd( WP_REST_Request $request ) {
		global $wpdb;
		$sid     = absint( $request['id'] );
		$today   = wp_date( 'Y-m-d' );
		$t_spots = $wpdb->prefix . 'ym_spots';

		$row = $wpdb->get_row( $wpdb->prepare( "SELECT crowd_today_count, crowd_today_date FROM {$t_spots} WHERE id = %d", $sid ), ARRAY_A );
		$cnt = ( $row && $row['crowd_today_date'] === $today ) ? ( (int) $row['crowd_today_count'] + 1 ) : 1;

		$wpdb->update(
			$t_spots,
			array(
				'crowd_today_count' => $cnt,
				'crowd_today_date'  => $today,
			),
			array( 'id' => $sid )
		);

		self::rebuild_snapshot_json();
		return rest_ensure_response( array( 'crowd_today_count' => $cnt ) );
	}

	public static function save_shiori( WP_REST_Request $request ) {
		global $wpdb;
		$params     = $request->get_json_params() ?: array();
		$share_code = sanitize_text_field( $params['share_code'] ?? '' );
		$is_guest   = ! empty( $params['is_guest'] ) ? 1 : 0;
		$username   = mb_substr( sanitize_text_field( $params['username'] ?? '' ), 0, 30 );
		$password   = (string) ( $params['password'] ?? '' );
		$title      = mb_substr( sanitize_text_field( $params['title'] ?? '遠征しおり' ), 0, 80 );
		$venue_id   = absint( $params['venue_id'] ?? 0 );
		$start_date = sanitize_text_field( $params['start_date'] ?? '' );
		$days_count = max( 1, min( 7, absint( $params['days_count'] ?? 1 ) ) );
		$is_public  = ( ! $is_guest && ! empty( $params['is_public'] ) ) ? 1 : 0;
		$items      = is_array( $params['items'] ?? null ) ? $params['items'] : array();
		$extra_data = self::sanitize_extra_json( $params['extra'] ?? array() );

		$ng_check = self::check_ng_words( array( $title, $username, $items, $extra_data ) );
		if ( is_wp_error( $ng_check ) ) {
			return $ng_check;
		}

		$is_official = 0;
		$owner_name  = 'ゲスト遠征民';

		if ( ! $is_guest ) {
			if ( '' === $username || mb_strlen( $password ) < 4 || mb_strlen( $password ) > 16 ) {
				return new WP_Error( 'invalid_auth', 'ユーザー名と合言葉（4〜16文字）を入力してください。', array( 'status' => 400 ) );
			}
			$user = self::register_or_login_user( $username, $password );
			if ( is_wp_error( $user ) ) {
				return $user;
			}
			$owner_name  = $user['username'];
			$is_official = (int) $user['is_official'];
		}

		$t_plans = $wpdb->prefix . 'ym_plans';
		$t_items = $wpdb->prefix . 'ym_plan_items';
		$now     = current_time( 'mysql' );

		$existing = null;
		if ( '' !== $share_code ) {
			$existing = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t_plans} WHERE share_code = %s", $share_code ), ARRAY_A );
		}

		if ( $existing ) {
			$plan_id = (int) $existing['id'];
			$wpdb->update(
				$t_plans,
				array(
					'is_guest'       => $is_guest,
					'owner_username' => $owner_name,
					'venue_id'       => $venue_id,
					'title'          => $title,
					'start_date'     => $start_date,
					'days_count'     => $days_count,
					'is_public'      => $is_public,
					'is_official'    => $is_official,
					'extra_json'     => ! empty( $extra_data ) ? wp_json_encode( $extra_data, JSON_UNESCAPED_UNICODE ) : null,
					'updated_at'     => $now,
				),
				array( 'id' => $plan_id )
			);
			$wpdb->delete( $t_items, array( 'plan_id' => $plan_id ) );
		} else {
			$share_code = wp_generate_password( 10, false, false );
			$guest_id   = $is_guest ? ( 'KARI-' . wp_rand( 1000, 9999 ) ) : '';
			$wpdb->insert(
				$t_plans,
				array(
					'share_code'     => $share_code,
					'guest_id'       => $guest_id,
					'is_guest'       => $is_guest,
					'owner_username' => $owner_name,
					'venue_id'       => $venue_id,
					'title'          => $title,
					'start_date'     => $start_date,
					'days_count'     => $days_count,
					'is_public'      => $is_public,
					'is_official'    => $is_official,
					'extra_json'     => ! empty( $extra_data ) ? wp_json_encode( $extra_data, JSON_UNESCAPED_UNICODE ) : null,
					'created_at'     => $now,
					'updated_at'     => $now,
				)
			);
			$plan_id = (int) $wpdb->insert_id;
		}

		foreach ( $items as $idx => $it ) {
			$wpdb->insert(
				$t_items,
				array(
					'plan_id'      => $plan_id,
					'item_type'    => sanitize_key( $it['item_type'] ?? 'spot' ),
					'spot_id'      => (int) ( $it['spot_id'] ?? 0 ),
					'day_number'   => max( 1, absint( $it['day_number'] ?? 1 ) ),
					'target_date'  => sanitize_text_field( $it['target_date'] ?? $start_date ),
					'time_slot'    => sanitize_key( $it['time_slot'] ?? 'anytime' ),
					'custom_time'  => sanitize_text_field( $it['custom_time'] ?? '' ),
					'custom_title' => mb_substr( sanitize_text_field( $it['custom_title'] ?? '' ), 0, 120 ),
					'memo'         => mb_substr( sanitize_text_field( $it['memo'] ?? '' ), 0, 200 ),
					'sort_order'   => (int) $idx,
				)
			);
		}

		$plan_data = self::fetch_plan_with_items( $share_code );
		if ( $plan_data ) {
			self::write_shiori_json( $plan_data );
		}

		return rest_ensure_response(
			array(
				'plan'    => $plan_data,
				'payload' => self::rebuild_snapshot_json(),
			)
		);
	}

	/**
	 * 公開しおりをコピーして自分用のゲストしおり（仮ID）として新規複製する
	 */
	public static function duplicate_shiori( WP_REST_Request $request ) {
		global $wpdb;
		$code   = sanitize_text_field( $request['code'] );
		$source = self::fetch_plan_with_items( $code );
		if ( ! $source ) {
			return new WP_Error( 'not_found', 'コピー元のしおりが見つかりませんでした。', array( 'status' => 404 ) );
		}

		$t_plans        = $wpdb->prefix . 'ym_plans';
		$t_items        = $wpdb->prefix . 'ym_plan_items';
		$now            = current_time( 'mysql' );
		$new_share_code = wp_generate_password( 10, false, false );
		$new_guest_id   = 'KARI-' . wp_rand( 1000, 9999 );
		$new_title      = mb_substr( $source['title'] . '（コピー）', 0, 80 );

		$wpdb->insert(
			$t_plans,
			array(
				'share_code'     => $new_share_code,
				'guest_id'       => $new_guest_id,
				'is_guest'       => 1,
				'owner_username' => 'ゲスト遠征民',
				'venue_id'       => (int) $source['venue_id'],
				'title'          => $new_title,
				'start_date'     => (string) ( $source['start_date'] ?? '' ),
				'days_count'     => max( 1, (int) ( $source['days_count'] ?? 1 ) ),
				'is_public'      => 0,
				'is_official'    => 0,
				'extra_json'     => ! empty( $source['extra'] ) ? wp_json_encode( $source['extra'], JSON_UNESCAPED_UNICODE ) : null,
				'created_at'     => $now,
				'updated_at'     => $now,
			)
		);
		$new_plan_id = (int) $wpdb->insert_id;

		foreach ( ( $source['items'] ?? array() ) as $idx => $it ) {
			$wpdb->insert(
				$t_items,
				array(
					'plan_id'      => $new_plan_id,
					'item_type'    => sanitize_key( $it['item_type'] ?? 'spot' ),
					'spot_id'      => (int) ( $it['spot_id'] ?? 0 ),
					'day_number'   => max( 1, absint( $it['day_number'] ?? 1 ) ),
					'target_date'  => sanitize_text_field( $it['target_date'] ?? '' ),
					'time_slot'    => sanitize_key( $it['time_slot'] ?? 'anytime' ),
					'custom_time'  => sanitize_text_field( $it['custom_time'] ?? '' ),
					'custom_title' => mb_substr( sanitize_text_field( $it['custom_title'] ?? '' ), 0, 120 ),
					'memo'         => mb_substr( sanitize_text_field( $it['memo'] ?? '' ), 0, 200 ),
					'sort_order'   => (int) $idx,
				)
			);
		}

		$plan_data = self::fetch_plan_with_items( $new_share_code );
		if ( $plan_data ) {
			self::write_shiori_json( $plan_data );
		}

		return rest_ensure_response(
			array(
				'plan'    => $plan_data,
				'payload' => self::rebuild_snapshot_json(),
			)
		);
	}

	public static function get_shiori( WP_REST_Request $request ) {
		$code      = sanitize_text_field( $request['code'] );
		$safe_code = preg_replace( '/[^a-zA-Z0-9\-]/', '', $code );
		$paths     = self::get_cache_paths();
		$json_file = $paths['dir'] . '/shiori-' . $safe_code . '.json';

		if ( '' !== $safe_code && file_exists( $json_file ) ) {
			$raw = file_get_contents( $json_file );
			if ( false !== $raw ) {
				$decoded = json_decode( $raw, true );
				if ( is_array( $decoded ) ) {
					return rest_ensure_response( array( 'plan' => $decoded ) );
				}
			}
		}

		$plan = self::fetch_plan_with_items( $code );
		if ( ! $plan ) {
			return new WP_Error( 'not_found', '指定されたしおりが見つかりませんでした。', array( 'status' => 404 ) );
		}
		self::write_shiori_json( $plan );
		return rest_ensure_response( array( 'plan' => $plan ) );
	}

	public static function like_shiori( WP_REST_Request $request ) {
		global $wpdb;
		$code    = sanitize_text_field( $request['code'] );
		$t_plans = $wpdb->prefix . 'ym_plans';
		$wpdb->query( $wpdb->prepare( "UPDATE {$t_plans} SET likes_count = likes_count + 1 WHERE share_code = %s", $code ) );
		$cnt = (int) $wpdb->get_var( $wpdb->prepare( "SELECT likes_count FROM {$t_plans} WHERE share_code = %s", $code ) );
		self::rebuild_snapshot_json();
		return rest_ensure_response( array( 'likes_count' => $cnt ) );
	}

	public static function auth_and_get_dashboard( WP_REST_Request $request ) {
		global $wpdb;
		$params   = $request->get_json_params() ?: array();
		$username = mb_substr( sanitize_text_field( $params['username'] ?? '' ), 0, 30 );
		$password = (string) ( $params['password'] ?? '' );

		if ( '' === $username || mb_strlen( $password ) < 4 || mb_strlen( $password ) > 16 ) {
			return new WP_Error( 'invalid_auth', 'ユーザー名と合言葉（4〜16文字）を入力してください。', array( 'status' => 400 ) );
		}

		$user = self::register_or_login_user( $username, $password );
		if ( is_wp_error( $user ) ) {
			return $user;
		}

		$t_plans = $wpdb->prefix . 'ym_plans';
		$t_items = $wpdb->prefix . 'ym_plan_items';
		$t_spots = $wpdb->prefix . 'ym_spots';

		$plans = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT p.*, (SELECT COUNT(*) FROM {$t_items} i WHERE i.plan_id = p.id) AS item_count
				 FROM {$t_plans} p WHERE p.owner_username = %s AND p.is_hidden = 0 ORDER BY p.updated_at DESC",
				$username
			),
			ARRAY_A
		) ?: array();

		$unlocked_venues = array();
		foreach ( $plans as &$pl ) {
			$pl['id']         = (int) $pl['id'];
			$pl['venue_id']   = (int) $pl['venue_id'];
			$pl['item_count'] = (int) $pl['item_count'];
			if ( $pl['venue_id'] > 0 ) {
				$unlocked_venues[] = $pl['venue_id'];
			}
		}
		unset( $pl );

		$user_spots = $wpdb->get_results(
			$wpdb->prepare( "SELECT id, venue_id FROM {$t_spots} WHERE nickname = %s AND is_hidden = 0", $username ),
			ARRAY_A
		) ?: array();

		$spot_ids = array();
		foreach ( $user_spots as $us ) {
			$spot_ids[] = (int) $us['id'];
			if ( (int) $us['venue_id'] > 0 ) {
				$unlocked_venues[] = (int) $us['venue_id'];
			}
		}

		$total_adopted_groups = 0;
		if ( ! empty( $spot_ids ) ) {
			$in_clause            = implode( ',', array_map( 'intval', $spot_ids ) );
			$total_adopted_groups = (int) $wpdb->get_var(
				"SELECT COUNT(DISTINCT plan_id) FROM {$t_items} WHERE item_type = 'spot' AND spot_id IN ({$in_clause})"
			);
		}

		$legacy_badges = array();
		if ( $total_adopted_groups >= 1 ) {
			$legacy_badges[] = '遠征民の道しるべ';
		}
		if ( $total_adopted_groups >= 5 ) {
			$legacy_badges[] = '伝説のご当地水先案内人';
		}
		if ( count( $spot_ids ) >= 3 ) {
			$legacy_badges[] = 'おせっかい焼き焼きヤンキー';
		}

		return rest_ensure_response(
			array(
				'username'             => $user['username'],
				'is_official'          => (int) $user['is_official'],
				'plans'                => $plans,
				'unlocked_venue_ids'   => array_values( array_unique( $unlocked_venues ) ),
				'total_adopted_groups' => $total_adopted_groups,
				'spots_contributed'    => count( $spot_ids ),
				'legacy_badges'        => $legacy_badges,
			)
		);
	}

	public static function submit_abuse_report( WP_REST_Request $request ) {
		global $wpdb;
		$params      = $request->get_json_params() ?: array();
		$target_type = sanitize_key( $params['target_type'] ?? '' );
		$target_id   = absint( $params['target_id'] ?? 0 );
		$reason      = mb_substr( sanitize_text_field( $params['reason'] ?? '' ), 0, 100 );

		if ( ! in_array( $target_type, array( 'question', 'spot', 'report', 'plan' ), true ) || $target_id <= 0 ) {
			return new WP_Error( 'invalid_report', '不正な通報対象です。', array( 'status' => 400 ) );
		}

		$ip      = sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0' ) );
		$ip_hash = hash( 'sha256', $ip . wp_salt() );
		$t_abuse = $wpdb->prefix . 'ym_abuse_reports';

		$wpdb->query(
			$wpdb->prepare(
				"INSERT IGNORE INTO {$t_abuse} (target_type, target_id, ip_hash, reason, created_at) VALUES (%s, %d, %s, %s, %s)",
				$target_type,
				$target_id,
				$ip_hash,
				$reason,
				current_time( 'mysql' )
			)
		);

		$count = (int) $wpdb->get_var(
			$wpdb->prepare( "SELECT COUNT(*) FROM {$t_abuse} WHERE target_type = %s AND target_id = %d", $target_type, $target_id )
		);

		$hidden = false;
		if ( $count >= 3 ) {
			$table_map = array(
				'question' => $wpdb->prefix . 'ym_questions',
				'spot'     => $wpdb->prefix . 'ym_spots',
				'report'   => $wpdb->prefix . 'ym_spot_reports',
				'plan'     => $wpdb->prefix . 'ym_plans',
			);
			$wpdb->update( $table_map[ $target_type ], array( 'is_hidden' => 1 ), array( 'id' => $target_id ) );
			$hidden = true;
			self::rebuild_snapshot_json();
		}

		return rest_ensure_response(
			array(
				'reported' => true,
				'hidden'   => $hidden,
			)
		);
	}

	/**
	 * 【管理画面用】通報内容の一覧サマリーを取得
	 */
	public static function get_abuse_reports_summary(): array {
		global $wpdb;
		$t_abuse = $wpdb->prefix . 'ym_abuse_reports';
		$rows    = $wpdb->get_results(
			"SELECT target_type, target_id, COUNT(*) AS report_count, MAX(created_at) AS last_reported_at,
			        GROUP_CONCAT(NULLIF(reason, '') SEPARATOR ' / ') AS reasons
			 FROM {$t_abuse}
			 GROUP BY target_type, target_id
			 ORDER BY last_reported_at DESC
			 LIMIT 200",
			ARRAY_A
		) ?: array();

		$table_map = array(
			'question' => $wpdb->prefix . 'ym_questions',
			'spot'     => $wpdb->prefix . 'ym_spots',
			'report'   => $wpdb->prefix . 'ym_spot_reports',
			'plan'     => $wpdb->prefix . 'ym_plans',
		);

		$list = array();
		foreach ( $rows as $r ) {
			$type  = $r['target_type'];
			$tid   = (int) $r['target_id'];
			$table = $table_map[ $type ] ?? '';
			if ( '' === $table ) {
				continue;
			}
			$item = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$table} WHERE id = %d", $tid ), ARRAY_A );
			if ( ! $item ) {
				continue;
			}

			$summary_text = '';
			$author       = '';
			if ( 'question' === $type ) {
				$summary_text = '【' . ( $item['title'] ?? '' ) . '】' . ( $item['body'] ?? '' );
				$author       = $item['nickname'] ?? '';
			} elseif ( 'spot' === $type ) {
				$summary_text = '【' . ( $item['place_name'] ?? '' ) . '】' . ( $item['comment'] ?? '' );
				$author       = $item['nickname'] ?? '';
			} elseif ( 'report' === $type ) {
				$summary_text = (string) ( $item['comment'] ?? '' );
				$author       = $item['nickname'] ?? '';
			} elseif ( 'plan' === $type ) {
				$summary_text = 'しおり：' . ( $item['title'] ?? '' );
				$author       = $item['owner_username'] ?? '';
			}

			$list[] = array(
				'target_type'      => $type,
				'target_id'        => $tid,
				'report_count'     => (int) $r['report_count'],
				'reasons'          => (string) ( $r['reasons'] ?? '' ),
				'last_reported_at' => (string) $r['last_reported_at'],
				'is_hidden'        => (int) ( $item['is_hidden'] ?? 0 ),
				'summary_text'     => $summary_text,
				'author'           => $author,
			);
		}

		return $list;
	}

	/**
	 * 【管理画面用】通報対象コンテンツの「非表示確定（hide）」または「通報解除・復元（restore）」
	 */
	public static function moderate_content( string $target_type, int $target_id, string $action ): bool {
		global $wpdb;
		$table_map = array(
			'question' => $wpdb->prefix . 'ym_questions',
			'spot'     => $wpdb->prefix . 'ym_spots',
			'report'   => $wpdb->prefix . 'ym_spot_reports',
			'plan'     => $wpdb->prefix . 'ym_plans',
		);

		if ( ! isset( $table_map[ $target_type ] ) || $target_id <= 0 ) {
			return false;
		}

		$table   = $table_map[ $target_type ];
		$t_abuse = $wpdb->prefix . 'ym_abuse_reports';

		if ( 'hide' === $action ) {
			$wpdb->update( $table, array( 'is_hidden' => 1 ), array( 'id' => $target_id ) );
		} elseif ( 'restore' === $action ) {
			$wpdb->update( $table, array( 'is_hidden' => 0 ), array( 'id' => $target_id ) );
			$wpdb->delete(
				$t_abuse,
				array(
					'target_type' => $target_type,
					'target_id'   => $target_id,
				)
			);
		} else {
			return false;
		}

		self::rebuild_snapshot_json();
		return true;
	}

	/**
	 * 【管理画面用】会場周辺のチェーン店・イートインコンビニ自動検索＆一括種まき補助ツール
	 */
	public static function seed_chain_spots_for_venue( int $venue_id ) {
		global $wpdb;
		$api_key = get_option( 'ym_google_maps_api_key', '' );
		if ( '' === $api_key ) {
			return new WP_Error( 'no_api_key', 'Google Maps APIキーが未設定です。' );
		}

		$venue = get_post( $venue_id );
		if ( ! $venue || 'ym_venue' !== $venue->post_type ) {
			return new WP_Error( 'invalid_venue', '指定された会場が見つかりません。' );
		}

		$lat = (float) get_post_meta( $venue_id, '_ym_lat', true );
		$lng = (float) get_post_meta( $venue_id, '_ym_lng', true );
		if ( 0.0 === $lat && 0.0 === $lng ) {
			return new WP_Error( 'no_coords', '会場の緯度・経度が未設定です。' );
		}

		$presets = array(
			array(
				'query'    => 'スターバックス OR ドトール OR コメダ珈琲店 OR タリーズ',
				'category' => 'cafe',
				'comment'  => '開演前の時間調整や充電・休憩に使いやすい定番カフェです（初期データ）',
			),
			array(
				'query'    => 'サイゼリヤ OR ガスト OR デニーズ OR マクドナルド',
				'category' => 'meal',
				'comment'  => '開演前後の腹ごしらえや複数人での待機にも入りやすい定番チェーンです（初期データ）',
			),
			array(
				'query'    => 'セブンイレブン OR ファミリーマート OR ローソン',
				'category' => 'other',
				'comment'  => '飲み物・軽食の調達やチケット発券・充電にも便利な会場周辺コンビニです（初期データ）',
			),
		);

		$t_spots      = $wpdb->prefix . 'ym_spots';
		$inserted_cnt = 0;

		foreach ( $presets as $preset ) {
			$body = array(
				'textQuery'      => $preset['query'],
				'languageCode'   => 'ja',
				'regionCode'     => 'JP',
				'maxResultCount' => 3,
				'locationBias'   => array(
					'circle' => array(
						'center' => array(
							'latitude'  => $lat,
							'longitude' => $lng,
						),
						'radius' => 1200.0,
					),
				),
			);

			$res = wp_remote_post(
				'https://places.googleapis.com/v1/places:searchText',
				array(
					'timeout' => 12,
					'headers' => array(
						'Content-Type'     => 'application/json',
						'X-Goog-Api-Key'   => $api_key,
						'X-Goog-FieldMask' => 'places.id,places.displayName,places.formattedAddress,places.location,places.regularOpeningHours,places.rating,places.userRatingCount,places.photos',
						'Referer'          => home_url( '/' ),
					),
					'body'    => wp_json_encode( $body, JSON_UNESCAPED_UNICODE ),
				)
			);

			if ( is_wp_error( $res ) || wp_remote_retrieve_response_code( $res ) >= 400 ) {
				continue;
			}

			$json   = json_decode( wp_remote_retrieve_body( $res ), true );
			$places = $json['places'] ?? array();

			foreach ( $places as $pl ) {
				$pid = preg_replace( '#^places/#', '', (string) ( $pl['id'] ?? '' ) );
				if ( '' === $pid ) {
					continue;
				}

				$exists = $wpdb->get_var(
					$wpdb->prepare( "SELECT id FROM {$t_spots} WHERE venue_id = %d AND google_place_id = %s", $venue_id, $pid )
				);
				if ( $exists ) {
					continue;
				}

				$weekday_list = array();
				$hours_str    = '';
				if ( ! empty( $pl['regularOpeningHours']['weekdayDescriptions'] ) && is_array( $pl['regularOpeningHours']['weekdayDescriptions'] ) ) {
					$weekday_list = array_values( array_map( 'strval', $pl['regularOpeningHours']['weekdayDescriptions'] ) );
					$hours_str    = self::format_weekday_descriptions( $weekday_list );
				}

				$extra = array(
					'categories' => array( $preset['category'] ),
				);
				if ( ! empty( $weekday_list ) ) {
					$extra['weekday_descriptions'] = $weekday_list;
				}
				if ( '' !== $hours_str ) {
					$extra['full_business_hours'] = $hours_str;
				}
				if ( isset( $pl['rating'] ) ) {
					$extra['rating'] = (float) $pl['rating'];
				}
				if ( isset( $pl['userRatingCount'] ) ) {
					$extra['user_rating_count'] = (int) $pl['userRatingCount'];
				}
				$photo_name = (string) ( $pl['photos'][0]['name'] ?? '' );
				$photo_url  = self::fetch_and_cache_place_photo( $pid, $photo_name );
				if ( '' !== $photo_url ) {
					$extra['photo_url'] = $photo_url;
				}

				$wpdb->insert(
					$t_spots,
					array(
						'venue_id'        => $venue_id,
						'spot_type'       => 'local',
						'category'        => $preset['category'],
						'time_slot'       => 'anytime',
						'tags_json'       => wp_json_encode( array( 'walkable' ) ),
						'extra_json'      => wp_json_encode( $extra, JSON_UNESCAPED_UNICODE ),
						'place_name'      => mb_substr( sanitize_text_field( $pl['displayName']['text'] ?? '' ), 0, 120 ),
						'address'         => mb_substr( sanitize_text_field( $pl['formattedAddress'] ?? '' ), 0, 200 ),
						'business_hours'  => mb_substr( sanitize_text_field( $hours_str ), 0, 250 ),
						'google_place_id' => $pid,
						'lat'             => (float) ( $pl['location']['latitude'] ?? 0 ),
						'lng'             => (float) ( $pl['location']['longitude'] ?? 0 ),
						'comment'         => $preset['comment'],
						'nickname'        => '初期ガイドデータ',
						'created_at'      => current_time( 'mysql' ),
					)
				);
				++$inserted_cnt;
			}
		}

		self::rebuild_snapshot_json();
		return $inserted_cnt;
	}

	private static function fetch_plan_with_items( string $code ) {
		global $wpdb;
		$t_plans = $wpdb->prefix . 'ym_plans';
		$t_items = $wpdb->prefix . 'ym_plan_items';

		$plan = $wpdb->get_row(
			$wpdb->prepare( "SELECT * FROM {$t_plans} WHERE (share_code = %s OR guest_id = %s) AND is_hidden = 0", $code, $code ),
			ARRAY_A
		);
		if ( ! $plan ) {
			return null;
		}

		$plan_id = (int) $plan['id'];
		$items   = $wpdb->get_results(
			$wpdb->prepare( "SELECT * FROM {$t_items} WHERE plan_id = %d ORDER BY sort_order ASC, id ASC", $plan_id ),
			ARRAY_A
		) ?: array();

		foreach ( $items as &$it ) {
			$it['id']         = (int) $it['id'];
			$it['spot_id']    = (int) $it['spot_id'];
			$it['day_number'] = (int) $it['day_number'];
		}
		unset( $it );

		$plan['id']          = $plan_id;
		$plan['venue_id']    = (int) $plan['venue_id'];
		$plan['days_count']  = (int) $plan['days_count'];
		$plan['is_public']   = (int) $plan['is_public'];
		$plan['is_official'] = (int) $plan['is_official'];
		$plan['likes_count'] = (int) $plan['likes_count'];
		$plan['extra']       = self::decode_json_assoc( $plan['extra_json'] ?? '' );
		unset( $plan['extra_json'] );
		$plan['items'] = $items;

		return $plan;
	}

	private static function verify_user( string $username, string $password ) {
		global $wpdb;
		$t_users = $wpdb->prefix . 'ym_users';
		$user    = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t_users} WHERE username = %s", $username ), ARRAY_A );
		if ( ! $user || ! wp_check_password( $password, $user['pass_hash'] ) ) {
			return null;
		}
		return $user;
	}

	private static function register_or_login_user( string $username, string $password ) {
		global $wpdb;
		$t_users = $wpdb->prefix . 'ym_users';
		$user    = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t_users} WHERE username = %s", $username ), ARRAY_A );

		if ( $user ) {
			if ( ! wp_check_password( $password, $user['pass_hash'] ) ) {
				return new WP_Error( 'wrong_pass', '合言葉が一致しません。別のユーザー名にするか正しい合言葉を入力してください。', array( 'status' => 401 ) );
			}
			return $user;
		}

		$is_official = current_user_can( 'manage_options' ) ? 1 : 0;
		$wpdb->insert(
			$t_users,
			array(
				'username'    => $username,
				'pass_hash'   => wp_hash_password( $password ),
				'is_official' => $is_official,
				'created_at'  => current_time( 'mysql' ),
			)
		);

		return array(
			'id'          => (int) $wpdb->insert_id,
			'username'    => $username,
			'is_official' => $is_official,
		);
	}
/**
	 * 過去に「月・火のみ」で保存されたスポットの営業時間を全曜日データで上書き修復する
	 */
	public static function repair_incomplete_spot_hours(): int {
		global $wpdb;

		// 古いキャッシュ（transient）を削除
		$wpdb->query(
			"DELETE FROM {$wpdb->options}
			 WHERE option_name LIKE '\_transient\_ym\_place\_v3\_%'
			    OR option_name LIKE '\_transient\_timeout\_ym\_place\_v3\_%'
			    OR option_name LIKE '\_transient\_ym\_place\_v4\_%'
			    OR option_name LIKE '\_transient\_timeout\_ym\_place\_v4\_%'"
		);

		$spots_table = $wpdb->prefix . 'ym_spots';
		$rows        = $wpdb->get_results(
			"SELECT id, place_name, address, lat, lng, google_place_id, business_hours, extra_json
			 FROM {$spots_table}",
			ARRAY_A
		);

		if ( ! is_array( $rows ) ) {
			return 0;
		}

		$api_key       = trim( (string) get_option( 'ym_google_maps_api_key', '' ) );
		$updated_count = 0;

		foreach ( $rows as $row ) {
			$extra = ! empty( $row['extra_json'] ) ? json_decode( (string) $row['extra_json'], true ) : array();
			if ( ! is_array( $extra ) ) {
				$extra = array();
			}

			$hours = (string) ( $row['business_hours'] ?? '' );

			// すでに3曜日以上の配列が保存済みならスキップ
			if ( ! empty( $extra['weekday_descriptions'] ) && is_array( $extra['weekday_descriptions'] ) && count( $extra['weekday_descriptions'] ) >= 3 ) {
				continue;
			}

			// 水〜日の曜日表記がすでに入っている場合のみスキップ（「定休日」の「日」には反応させない）
			if ( preg_match( '/(水曜日|木曜日|金曜日|土曜日|日曜日|(?:水|木|金|土|日)(?:・|:|：)|全日|無休)/u', $hours ) ) {
				continue;
			}

			$place_id = sanitize_text_field( (string) ( $row['google_place_id'] ?? '' ) );

			// google_place_id が空の古いデータは、店名と座標から Places API で ID を補完検索する
			if ( '' === $place_id && '' !== $api_key && '' !== trim( (string) $row['place_name'] ) ) {
				$query_text = trim( (string) $row['place_name'] . ' ' . (string) $row['address'] );
				$body_arr   = array(
					'textQuery'      => $query_text,
					'languageCode'   => 'ja',
					'maxResultCount' => 1,
				);
				$lat        = (float) ( $row['lat'] ?? 0 );
				$lng        = (float) ( $row['lng'] ?? 0 );
				if ( 0.0 !== $lat && 0.0 !== $lng ) {
					$body_arr['locationBias'] = array(
						'circle' => array(
							'center' => array(
								'latitude'  => $lat,
								'longitude' => $lng,
							),
							'radius' => 500.0,
						),
					);
				}

				$res = wp_remote_post(
					'https://places.googleapis.com/v1/places:searchText',
					array(
						'timeout' => 10,
						'headers' => array(
							'Content-Type'     => 'application/json',
							'X-Goog-Api-Key'   => $api_key,
							'X-Goog-FieldMask' => 'places.id',
							'Referer'          => home_url( '/' ),
						),
						'body'    => wp_json_encode( $body_arr ),
					)
				);

				if ( ! is_wp_error( $res ) && 200 === wp_remote_retrieve_response_code( $res ) ) {
					$search_json = json_decode( wp_remote_retrieve_body( $res ), true );
					if ( ! empty( $search_json['places'][0]['id'] ) ) {
						$place_id = sanitize_text_field( (string) $search_json['places'][0]['id'] );
					}
				}
			}

			if ( '' === $place_id ) {
				continue;
			}

			$extra = self::enrich_spot_extra_from_place( $place_id, $extra );

			// APIキーにリファラー制限がある場合でも確実に取得できるよう、未取得時はリファラー付きで直接再取得
			if ( empty( $extra['weekday_descriptions'] ) && '' !== $api_key ) {
				$detail_res = wp_remote_get(
					'https://places.googleapis.com/v1/places/' . rawurlencode( $place_id ) . '?languageCode=ja',
					array(
						'timeout' => 10,
						'headers' => array(
							'X-Goog-Api-Key'   => $api_key,
							'X-Goog-FieldMask' => 'id,regularOpeningHours.weekdayDescriptions,rating,userRatingCount',
							'Referer'          => home_url( '/' ),
						),
					)
				);
				if ( ! is_wp_error( $detail_res ) && 200 === wp_remote_retrieve_response_code( $detail_res ) ) {
					$d_json = json_decode( wp_remote_retrieve_body( $detail_res ), true );
					if ( ! empty( $d_json['regularOpeningHours']['weekdayDescriptions'] ) && is_array( $d_json['regularOpeningHours']['weekdayDescriptions'] ) ) {
						$w_list                        = array_values( array_map( 'strval', $d_json['regularOpeningHours']['weekdayDescriptions'] ) );
						$extra['weekday_descriptions'] = $w_list;
						$extra['full_business_hours']  = self::format_weekday_descriptions( $w_list );
					}
					if ( ! isset( $extra['rating'] ) && isset( $d_json['rating'] ) ) {
						$extra['rating'] = (float) $d_json['rating'];
					}
					if ( ! isset( $extra['user_rating_count'] ) && isset( $d_json['userRatingCount'] ) ) {
						$extra['user_rating_count'] = (int) $d_json['userRatingCount'];
					}
				}
			}

			$new_hour = ! empty( $extra['full_business_hours'] )
				? mb_substr( sanitize_text_field( (string) $extra['full_business_hours'] ), 0, 200 )
				: $hours;

			if ( $new_hour !== $hours || ! empty( $extra['weekday_descriptions'] ) || $place_id !== (string) ( $row['google_place_id'] ?? '' ) ) {
				$wpdb->update(
					$spots_table,
					array(
						'google_place_id' => $place_id,
						'business_hours'  => $new_hour,
						'extra_json'      => wp_json_encode( $extra, JSON_UNESCAPED_UNICODE ),
					),
					array( 'id' => (int) $row['id'] ),
					array( '%s', '%s', '%s' ),
					array( '%d' )
				);
				++$updated_count;
			}
		}

		if ( $updated_count > 0 ) {
			self::rebuild_snapshot_json();
		}

		return $updated_count;
	}
/**
	 * 【管理画面用】登録済みスポット一覧と営業時間データの状態を取得
	 */
	public static function get_admin_spots_list(): array {
		global $wpdb;
		$spots_table = $wpdb->prefix . 'ym_spots';
		$rows        = $wpdb->get_results(
			"SELECT id, venue_id, category, place_name, address, business_hours, google_place_id, extra_json, is_hidden, created_at
			 FROM {$spots_table}
			 ORDER BY id DESC",
			ARRAY_A
		);

		if ( ! is_array( $rows ) ) {
			return array();
		}

		$list = array();
		foreach ( $rows as $row ) {
			$extra = ! empty( $row['extra_json'] ) ? json_decode( (string) $row['extra_json'], true ) : array();
			if ( ! is_array( $extra ) ) {
				$extra = array();
			}

			$weekday_count = ( ! empty( $extra['weekday_descriptions'] ) && is_array( $extra['weekday_descriptions'] ) )
				? count( $extra['weekday_descriptions'] )
				: 0;

			$hours_display = ! empty( $extra['full_business_hours'] )
				? (string) $extra['full_business_hours']
				: (string) ( $row['business_hours'] ?? '' );

			$venue_id   = (int) ( $row['venue_id'] ?? 0 );
			$venue_name = $venue_id > 0 ? get_the_title( $venue_id ) : '';

			$list[] = array(
				'id'              => (int) $row['id'],
				'venue_id'        => $venue_id,
				'venue_name'      => '' !== $venue_name ? $venue_name : '未指定',
				'place_name'      => (string) ( $row['place_name'] ?? '' ),
				'address'         => (string) ( $row['address'] ?? '' ),
				'business_hours'  => $hours_display,
				'weekday_count'   => $weekday_count,
				'google_place_id' => (string) ( $row['google_place_id'] ?? '' ),
				'is_hidden'       => (int) ( $row['is_hidden'] ?? 0 ),
				'created_at'      => (string) ( $row['created_at'] ?? '' ),
			);
		}

		return $list;
	}

	/**
	 * 【管理画面用】指定スポットをDBから完全削除し、JSONキャッシュを再生成
	 */
	public static function delete_spot_completely( int $spot_id ): bool {
		global $wpdb;
		if ( $spot_id <= 0 ) {
			return false;
		}

		$spots_table   = $wpdb->prefix . 'ym_spots';
		$reports_table = $wpdb->prefix . 'ym_spot_reports';
		$items_table   = $wpdb->prefix . 'ym_plan_items';

		$deleted = $wpdb->delete( $spots_table, array( 'id' => $spot_id ), array( '%d' ) );
		if ( false === $deleted ) {
			return false;
		}

		$wpdb->delete( $reports_table, array( 'spot_id' => $spot_id ), array( '%d' ) );
		$wpdb->delete( $items_table, array( 'spot_id' => $spot_id ), array( '%d' ) );

		self::rebuild_snapshot_json();
		return true;
	}

	/**
	 * 【管理画面用】地図アイコンタップ時の詳細キャッシュ（transient）を全消去
	 */
	public static function clear_all_place_detail_transients(): int {
		global $wpdb;
		$deleted = $wpdb->query(
			"DELETE FROM {$wpdb->options}
			 WHERE option_name LIKE '\_transient\_ym\_place\_%'
			    OR option_name LIKE '\_transient\_timeout\_ym\_place\_%'"
		);
		return is_numeric( $deleted ) ? (int) $deleted : 0;
	}
}