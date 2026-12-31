<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class YM_Places_Client {

	public const BUCKET_REALTIME     = 'realtime';
	public const BUCKET_PENDING_CRON = 'pending_cron';
	public const BUCKET_MAP_PING     = 'map_ping';

	public const VENUE_SYNC_MAX_DISTANCE_M  = 500.0;
	public const VENUE_SYNC_NO_CHANGE_M     = 1.0;
	public const VENUE_SYNC_SEARCH_RADIUS_M = 5000.0;
	public const VENUE_SYNC_COORD_PRECISION = 7;

	public static function get_server_api_key(): string {
		// フロント用キーと完全分離（IP制限キーを設定）。移行中は旧キーへフォールバック。
		$key = trim( (string) get_option( 'ym_google_maps_server_api_key', '' ) );
		if ( '' === $key ) {
			$key = trim( (string) get_option( 'ym_google_maps_api_key', '' ) );
		}
		return $key;
	}

	public static function get_daily_limit(): int {
		$raw = get_option( 'ym_daily_api_limit', null );
		if ( null === $raw || '' === $raw ) {
			$raw = get_option( 'ym_google_daily_api_limit', YM_Config::DEFAULT_DAILY_API_LIMIT );
		}
		return max( 1, (int) $raw );
	}

	public static function get_total_usage_today(): int {
		return self::get_usage( self::BUCKET_REALTIME )
			+ self::get_usage( self::BUCKET_PENDING_CRON )
			+ self::get_usage( self::BUCKET_MAP_PING );
	}

	public static function can_consume_quota( int $needed = 1 ): bool {
		return ( self::get_total_usage_today() + $needed ) <= self::get_daily_limit();
	}

	private static function build_request_headers( string $api_key, string $field_mask = '' ): array {
		$headers = array(
			'X-Goog-Api-Key' => $api_key,
		);
		if ( '' !== $field_mask ) {
			$headers['X-Goog-FieldMask'] = $field_mask;
		}
		// 旧共用キー（リファラー制限）への移行フォールバック時のみ Referer を付与
		if ( '' === trim( (string) get_option( 'ym_google_maps_server_api_key', '' ) ) ) {
			$headers['Referer'] = home_url( '/' );
		}
		return $headers;
	}

	/**
	 * Places API (New) オートコンプリート（日次上限ロック付き）
	 *
	 * @return array|WP_Error
	 */
	public static function autocomplete( string $input, float $bias_lat = 0.0, float $bias_lng = 0.0 ) {
		$api_key = self::get_server_api_key();
		if ( '' === $api_key ) {
			return new WP_Error( 'no_api_key', 'Google Maps APIキーが未設定です。', array( 'status' => 400 ) );
		}
		if ( ! self::can_consume_quota() ) {
			return new WP_Error( 'daily_quota_exceeded', '本日の検索上限に達しました。時間をおいてお試しください。', array( 'status' => 429 ) );
		}

		$body = array(
			'input'               => $input,
			'languageCode'        => 'ja',
			'includedRegionCodes' => array( 'jp' ),
		);
		if ( abs( $bias_lat ) > 0.0001 && abs( $bias_lng ) > 0.0001 ) {
			$body['locationBias'] = array(
				'circle' => array(
					'center' => array(
						'latitude'  => $bias_lat,
						'longitude' => $bias_lng,
					),
					'radius' => 5000.0,
				),
			);
		}

		self::increment_usage( self::BUCKET_REALTIME );
		$headers                 = self::build_request_headers(
			$api_key,
			'suggestions.placePrediction.placeId,suggestions.placePrediction.text,suggestions.placePrediction.structuredFormat'
		);
		$headers['Content-Type'] = 'application/json';

		$res = wp_remote_post(
			'https://places.googleapis.com/v1/places:autocomplete',
			array(
				'timeout' => 10,
				'headers' => $headers,
				'body'    => wp_json_encode( $body, JSON_UNESCAPED_UNICODE ),
			)
		);

		if ( is_wp_error( $res ) ) {
			return new WP_Error( 'places_http_error', $res->get_error_message(), array( 'status' => 502 ) );
		}
		$code = (int) wp_remote_retrieve_response_code( $res );
		$json = json_decode( (string) wp_remote_retrieve_body( $res ), true );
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
		return array_slice( $results, 0, 6 );
	}

	/**
	 * Places API (New) 店舗詳細取得（日次上限ロック付き）
	 *
	 * @return array|WP_Error
	 */
	public static function fetch_place_details( string $place_id, string $bucket = self::BUCKET_REALTIME ) {
		$api_key = self::get_server_api_key();
		if ( '' === $api_key ) {
			return new WP_Error( 'no_api_key', 'Google Maps APIキーが未設定です。', array( 'status' => 400 ) );
		}
		if ( ! self::can_consume_quota() ) {
			return new WP_Error( 'daily_quota_exceeded', '本日の詳細取得上限に達しました。時間をおいてお試しください。', array( 'status' => 429 ) );
		}

		self::increment_usage( $bucket );
		$res = wp_remote_get(
			'https://places.googleapis.com/v1/places/' . rawurlencode( $place_id ) . '?languageCode=ja',
			array(
				'timeout' => 10,
				'headers' => self::build_request_headers(
					$api_key,
					'id,displayName,formattedAddress,location,regularOpeningHours,rating,userRatingCount,types'
				),
			)
		);

		if ( is_wp_error( $res ) ) {
			return new WP_Error( 'places_http_error', $res->get_error_message(), array( 'status' => 502 ) );
		}
		$code = (int) wp_remote_retrieve_response_code( $res );
		$json = json_decode( (string) wp_remote_retrieve_body( $res ), true );
		if ( $code >= 400 || ! is_array( $json ) ) {
			$msg = $json['error']['message'] ?? 'Places API (New) 詳細取得エラー';
			return new WP_Error( 'places_api_error', $msg, array( 'status' => $code ?: 500 ) );
		}

		return $json;
	}

	/**
	 * Places API (New) 近傍最寄りハブ検索（遠方ホテル等の座標ぼかし用）
	 *
	 * @return array{name:string,lat:float,lng:float}|null
	 */
	public static function find_nearest_blur_hub( float $lat, float $lng, float $radius_m = 2000.0 ): ?array {
		$api_key = self::get_server_api_key();
		if ( '' === $api_key || ! self::can_consume_quota() ) {
			return null;
		}
		self::increment_usage( self::BUCKET_REALTIME );
		$headers                 = self::build_request_headers(
			$api_key,
			'places.displayName,places.location'
		);
		$headers['Content-Type'] = 'application/json';

		$res = wp_remote_post(
			'https://places.googleapis.com/v1/places:searchNearby',
			array(
				'timeout' => 8,
				'headers' => $headers,
				'body'    => wp_json_encode(
					array(
						'includedTypes'       => array( 'train_station', 'subway_station', 'bus_station', 'convenience_store' ),
						'maxResultCount'      => 1,
						'rankPreference'      => 'DISTANCE',
						'languageCode'        => 'ja',
						'locationRestriction' => array(
							'circle' => array(
								'center' => array(
									'latitude'  => $lat,
									'longitude' => $lng,
								),
								'radius' => $radius_m,
							),
						),
					),
					JSON_UNESCAPED_UNICODE
				),
			)
		);

		if ( is_wp_error( $res ) || wp_remote_retrieve_response_code( $res ) >= 400 ) {
			return null;
		}
		$json = json_decode( (string) wp_remote_retrieve_body( $res ), true );
		$pl   = $json['places'][0] ?? null;
		if ( ! is_array( $pl ) || empty( $pl['location'] ) ) {
			return null;
		}
		return array(
			'name' => sanitize_text_field( (string) ( $pl['displayName']['text'] ?? '最寄り駅・周辺ハブ' ) ),
			'lat'  => (float) ( $pl['location']['latitude'] ?? $lat ),
			'lng'  => (float) ( $pl['location']['longitude'] ?? $lng ),
		);
	}

	public static function get_usage( string $bucket, ?string $date = null ): int {
		global $wpdb;
		$day = $date ?: wp_date( 'Y-m-d' );
		$val = $wpdb->get_var(
			$wpdb->prepare(
				"SELECT used_count FROM {$wpdb->prefix}ym_api_usage WHERE usage_date = %s AND bucket = %s",
				$day,
				$bucket
			)
		);
		return (int) $val;
	}

	public static function increment_usage( string $bucket, ?string $date = null ): void {
		global $wpdb;
		$day = $date ?: wp_date( 'Y-m-d' );
		$now = current_time( 'mysql' );
		$wpdb->query(
			$wpdb->prepare(
				"INSERT INTO {$wpdb->prefix}ym_api_usage (usage_date, bucket, used_count, updated_at)
				 VALUES (%s, %s, 1, %s)
				 ON DUPLICATE KEY UPDATE used_count = used_count + 1, updated_at = %s",
				$day,
				$bucket,
				$now,
				$now
			)
		);
	}

	/**
	 * Places API (New) テキスト検索
	 *
	 * @return array{state:string,place:?array,error:string}
	 *   state: 'found' | 'not_found' | 'api_error'
	 */
	public static function search_text( string $query, float $bias_lat, float $bias_lng, float $radius_m = 20000.0 ): array {
		$api_key = self::get_server_api_key();
		if ( '' === $api_key ) {
			return array( 'state' => 'api_error', 'place' => null, 'error' => 'missing_server_key' );
		}

		$body = array(
			'textQuery'      => $query,
			'languageCode'   => 'ja',
			'regionCode'     => 'JP',
			'maxResultCount' => 1,
		);
		if ( abs( $bias_lat ) > 0.0001 && abs( $bias_lng ) > 0.0001 ) {
			$body['locationBias'] = array(
				'circle' => array(
					'center' => array(
						'latitude'  => $bias_lat,
						'longitude' => $bias_lng,
					),
					'radius' => min( 50000.0, max( 100.0, $radius_m ) ),
				),
			);
		}

		$headers = self::build_request_headers(
			$api_key,
			'places.id,places.displayName,places.formattedAddress,places.location,places.regularOpeningHours,places.rating,places.userRatingCount,places.types'
		);
		$headers['Content-Type'] = 'application/json';

		$res = wp_remote_post(
			'https://places.googleapis.com/v1/places:searchText',
			array(
				'timeout' => 10,
				'headers' => $headers,
				'body'    => wp_json_encode( $body, JSON_UNESCAPED_UNICODE ),
			)
		);

		if ( is_wp_error( $res ) ) {
			error_log( '[YorimichiMap] Places API WP_Error: ' . $res->get_error_message() );
			return array( 'state' => 'api_error', 'place' => null, 'error' => $res->get_error_message() );
		}

		$code = (int) wp_remote_retrieve_response_code( $res );
		$json = json_decode( (string) wp_remote_retrieve_body( $res ), true );

		if ( 200 !== $code || ! is_array( $json ) || isset( $json['error'] ) ) {
			$msg = isset( $json['error']['status'] ) ? (string) $json['error']['status'] : "HTTP {$code}";
			error_log( '[YorimichiMap] Places API Error: ' . $msg );
			return array( 'state' => 'api_error', 'place' => null, 'error' => $msg );
		}

		$places = $json['places'] ?? array();
		if ( empty( $places ) || ! is_array( $places[0] ?? null ) ) {
			return array( 'state' => 'not_found', 'place' => null, 'error' => '' );
		}

		return array( 'state' => 'found', 'place' => $places[0], 'error' => '' );
	}

	/**
	 * 2点間の直線距離をHaversine法（メートル）で算出
	 */
	public static function calc_haversine_distance_m( float $lat1, float $lng1, float $lat2, float $lng2 ): float {
		$earth_radius_m = 6371000.0;
		$d_lat          = deg2rad( $lat2 - $lat1 );
		$d_lng          = deg2rad( $lng2 - $lng1 );
		$a              = sin( $d_lat / 2 ) * sin( $d_lat / 2 )
			+ cos( deg2rad( $lat1 ) ) * cos( deg2rad( $lat2 ) )
			* sin( $d_lng / 2 ) * sin( $d_lng / 2 );
		$c              = 2 * atan2( sqrt( $a ), sqrt( max( 0.0, 1.0 - $a ) ) );
		return $earth_radius_m * $c;
	}

	/**
	 * JSON会場エントリに対応する既存の ym_venue 投稿を特定（get_page_by_title不使用）
	 *
	 * @param array<string,mixed> $venue_entry
	 * @param array<int,WP_Post>  $existing_posts
	 * @param array<int,int>      $used_ids
	 */
	private static function find_venue_post_for_json_entry( array $venue_entry, array $existing_posts, array $used_ids ): ?WP_Post {
		$title = sanitize_text_field( (string) ( $venue_entry['title'] ?? '' ) );
		$key   = sanitize_key( (string) ( $venue_entry['key'] ?? '' ) );

		foreach ( $existing_posts as $ep ) {
			if ( in_array( (int) $ep->ID, $used_ids, true ) ) {
				continue;
			}
			$ep_key = (string) get_post_meta( $ep->ID, '_ym_venue_key', true );
			if ( '' !== $key && $ep_key === $key ) {
				return $ep;
			}
			if ( '' !== $title && $ep->post_title === $title ) {
				return $ep;
			}
		}

		foreach ( $existing_posts as $ep ) {
			if ( in_array( (int) $ep->ID, $used_ids, true ) ) {
				continue;
			}
			foreach ( (array) ( $venue_entry['keywords'] ?? array() ) as $kw ) {
				$kw_str = (string) $kw;
				if ( '' !== $kw_str ) {
					$pos = function_exists( 'mb_strpos' ) ? mb_strpos( $ep->post_title, $kw_str ) : strpos( $ep->post_title, $kw_str );
					if ( false !== $pos ) {
						return $ep;
					}
				}
			}
		}

		return null;
	}

	/**
	 * 全23会場の座標を Places API (New) で手動一括再取得（誤ヒット防止500mガード付き）
	 *
	 * @return array{error:string,dry_run:bool,executed_at:string,summary:array<string,int>,rows:array<int,array<string,mixed>>,export_json:string}
	 */
	public static function refresh_tour_venue_coordinates(
		bool $dry_run = true,
		float $max_distance_m = self::VENUE_SYNC_MAX_DISTANCE_M,
		string $json_path = ''
	): array {
		$empty_result = array(
			'error'       => '',
			'dry_run'     => $dry_run,
			'executed_at' => wp_date( 'Y-m-d H:i:s' ),
			'summary'     => array(
				'total'       => 0,
				'updated'     => 0,
				'unchanged'   => 0,
				'review_skip' => 0,
				'failed'      => 0,
			),
			'rows'        => array(),
			'export_json' => '',
		);

		if ( '' === self::get_server_api_key() ) {
			$empty_result['error'] = 'Google Maps サーバー用APIキーが未設定のため実行できません。';
			return $empty_result;
		}

		if ( '' === $json_path ) {
			$json_path = YM_PATH . 'data/tour-2027-venues.json';
		}
		if ( ! is_readable( $json_path ) ) {
			$empty_result['error'] = '会場マスターJSON（data/tour-2027-venues.json）が読み込めませんでした。';
			return $empty_result;
		}

		$raw  = file_get_contents( $json_path );
		$data = is_string( $raw ) ? json_decode( $raw, true ) : null;
		if ( ! is_array( $data ) || empty( $data['venues'] ) || ! is_array( $data['venues'] ) ) {
			$empty_result['error'] = '会場マスターJSONの形式が不正です。';
			return $empty_result;
		}

		$venue_count = count( $data['venues'] );
		if ( ! self::can_consume_quota( $venue_count ) ) {
			$remaining             = max( 0, self::get_daily_limit() - self::get_total_usage_today() );
			$empty_result['error'] = sprintf(
				'本日のAPI上限残枠（残り %d 回）が全 %d 会場の取得数に満たないため中止しました。',
				$remaining,
				$venue_count
			);
			return $empty_result;
		}

		$existing_posts = get_posts(
			array(
				'post_type'   => 'ym_venue',
				'numberposts' => -1,
				'post_status' => 'any',
				'orderby'     => 'ID',
				'order'       => 'ASC',
			)
		);

		$export_data       = $data;
		$used_ids          = array();
		$rows              = array();
		$updated_count     = 0;
		$unchanged_count   = 0;
		$review_skip_count = 0;
		$failed_count      = 0;
		$db_updated        = false;

		foreach ( $data['venues'] as $idx => $v ) {
			$title      = sanitize_text_field( (string) ( $v['title'] ?? '' ) );
			$prefecture = sanitize_text_field( (string) ( $v['prefecture'] ?? '' ) );
			$old_lat    = (float) ( $v['lat'] ?? 0 );
			$old_lng    = (float) ( $v['lng'] ?? 0 );
			$matched    = self::find_venue_post_for_json_entry( $v, $existing_posts, $used_ids );
			if ( $matched ) {
				$used_ids[] = (int) $matched->ID;
			}

			// 会場名に都道府県が含まれない場合は補完して同名施設との誤ヒットを抑える
			$has_pref = '' !== $prefecture
				&& ( function_exists( 'mb_strpos' ) ? false !== mb_strpos( $title, $prefecture ) : false !== strpos( $title, $prefecture ) );
			$query    = $has_pref ? $title : trim( $prefecture . ' ' . $title );

			self::increment_usage( self::BUCKET_REALTIME );
			$res = self::search_text( $query, $old_lat, $old_lng, self::VENUE_SYNC_SEARCH_RADIUS_M );

			if ( 'found' !== ( $res['state'] ?? '' ) || empty( $res['place']['location'] ) ) {
				++$failed_count;
				$rows[] = array(
					'title'          => $title,
					'google_name'    => '',
					'google_address' => '',
					'old_lat'        => $old_lat,
					'old_lng'        => $old_lng,
					'new_lat'        => null,
					'new_lng'        => null,
					'distance_m'     => null,
					'status'         => 'failed',
					'status_label'   => '失敗',
				);
				continue;
			}

			$place          = $res['place'];
			$new_lat        = round( (float) ( $place['location']['latitude'] ?? 0 ), self::VENUE_SYNC_COORD_PRECISION );
			$new_lng        = round( (float) ( $place['location']['longitude'] ?? 0 ), self::VENUE_SYNC_COORD_PRECISION );
			$google_name    = sanitize_text_field( (string) ( $place['displayName']['text'] ?? '' ) );
			$google_address = sanitize_text_field( (string) ( $place['formattedAddress'] ?? '' ) );
			$distance_m     = ( abs( $old_lat ) > 0.0001 && abs( $old_lng ) > 0.0001 )
				? round( self::calc_haversine_distance_m( $old_lat, $old_lng, $new_lat, $new_lng ), 1 )
				: 0.0;

			if ( $distance_m > $max_distance_m ) {
				// 誤ヒットによる別施設への自動上書きを防止
				++$review_skip_count;
				$rows[] = array(
					'title'          => $title,
					'google_name'    => $google_name,
					'google_address' => $google_address,
					'old_lat'        => $old_lat,
					'old_lng'        => $old_lng,
					'new_lat'        => $new_lat,
					'new_lng'        => $new_lng,
					'distance_m'     => $distance_m,
					'status'         => 'review_skip',
					'status_label'   => '要確認スキップ',
				);
				continue;
			}

			$is_same_coord = ( $distance_m < self::VENUE_SYNC_NO_CHANGE_M )
				|| ( round( $old_lat, self::VENUE_SYNC_COORD_PRECISION ) === $new_lat
					&& round( $old_lng, self::VENUE_SYNC_COORD_PRECISION ) === $new_lng );

			if ( $is_same_coord ) {
				++$unchanged_count;
				$rows[] = array(
					'title'          => $title,
					'google_name'    => $google_name,
					'google_address' => $google_address,
					'old_lat'        => $old_lat,
					'old_lng'        => $old_lng,
					'new_lat'        => $new_lat,
					'new_lng'        => $new_lng,
					'distance_m'     => $distance_m,
					'status'         => 'unchanged',
					'status_label'   => '変化なし',
				);
				continue;
			}

			++$updated_count;
			$export_data['venues'][ $idx ]['lat'] = $new_lat;
			$export_data['venues'][ $idx ]['lng'] = $new_lng;

			if ( ! $dry_run && $matched ) {
				update_post_meta( (int) $matched->ID, '_ym_lat', $new_lat );
				update_post_meta( (int) $matched->ID, '_ym_lng', $new_lng );
				$db_updated = true;
			}

			$rows[] = array(
				'title'          => $title,
				'google_name'    => $google_name,
				'google_address' => $google_address,
				'old_lat'        => $old_lat,
				'old_lng'        => $old_lng,
				'new_lat'        => $new_lat,
				'new_lng'        => $new_lng,
				'distance_m'     => $distance_m,
				'status'         => $dry_run ? 'would_update' : 'updated',
				'status_label'   => $dry_run ? '更新候補（ドライラン）' : '更新済',
			);
		}

		if ( ! $dry_run && $db_updated && class_exists( 'YM_Snapshot_Cache' ) ) {
			YM_Snapshot_Cache::rebuild();
		}

		$export_json = (string) wp_json_encode( $export_data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT );

		return array(
			'error'       => '',
			'dry_run'     => $dry_run,
			'executed_at' => wp_date( 'Y-m-d H:i:s' ),
			'summary'     => array(
				'total'       => count( $rows ),
				'updated'     => $updated_count,
				'unchanged'   => $unchanged_count,
				'review_skip' => $review_skip_count,
				'failed'      => $failed_count,
			),
			'rows'        => $rows,
			'export_json' => $export_json,
		);
	}

	/**
	 * 保留キュー消化 Cron（サブ枠を独立カウント・APIエラー時は誤破棄せずリトライ）
	 */
	public static function process_pending_spots_cron(): void {
		global $wpdb;
		$table = $wpdb->prefix . 'ym_spots';

		$daily_limit = self::get_daily_limit();
		$sub_limit   = max( 1, (int) floor( $daily_limit * YM_Config::PENDING_SUB_LIMIT_RATIO ) );
		$sub_used    = self::get_usage( self::BUCKET_PENDING_CRON );
		$total_used  = self::get_total_usage_today();

		// 当日の全体残り枠が枯渇している場合も保留処理を停止（当日優先）
		$total_remaining = $daily_limit - $total_used;
		$sub_remaining   = $sub_limit - $sub_used;
		$budget          = min( YM_Config::PENDING_BATCH_PER_RUN, $sub_remaining, $total_remaining );

		if ( $budget <= 0 ) {
			return;
		}

		$pending_rows = (array) $wpdb->get_results(
			$wpdb->prepare(
				"SELECT id, venue_id, place_name, extra_json, retry_count
				 FROM {$table}
				 WHERE status = %s AND is_hidden = 0 AND retry_count < %d
				 ORDER BY id ASC
				 LIMIT %d",
				YM_Config::SPOT_STATUS_PENDING,
				YM_Config::PENDING_MAX_RETRIES,
				$budget
			),
			ARRAY_A
		);

		if ( empty( $pending_rows ) ) {
			return;
		}

		$dirty = false;
		foreach ( $pending_rows as $row ) {
			$spot_id  = (int) $row['id'];
			$venue_id = (int) $row['venue_id'];
			$v_lat    = (float) get_post_meta( $venue_id, '_ym_lat', true );
			$v_lng    = (float) get_post_meta( $venue_id, '_ym_lng', true );

			self::increment_usage( self::BUCKET_PENDING_CRON );
			$result = self::search_text( (string) $row['place_name'], $v_lat, $v_lng, YM_Config::VENUE_RADIUS_KM * 1000.0 );

			if ( 'api_error' === $result['state'] ) {
				// API・通信障害時は破棄せず retry_count のみ進めて次回へ
				$wpdb->update(
					$table,
					array( 'retry_count' => (int) $row['retry_count'] + 1 ),
					array( 'id' => $spot_id ),
					array( '%d' ),
					array( '%d' )
				);
				// クォータ・認証エラーなら残りのループも即中断
				if ( in_array( $result['error'], array( 'RESOURCE_EXHAUSTED', 'PERMISSION_DENIED', 'missing_server_key' ), true ) ) {
					break;
				}
				continue;
			}

			if ( 'not_found' === $result['state'] ) {
				$wpdb->update(
					$table,
					array(
						'status'    => YM_Config::SPOT_STATUS_REJECTED,
						'is_hidden' => 1,
					),
					array( 'id' => $spot_id ),
					array( '%s', '%d' ),
					array( '%d' )
				);
				$dirty = true;
				continue;
			}

			$place = $result['place'];
			$lat   = (float) ( $place['location']['latitude'] ?? 0 );
			$lng   = (float) ( $place['location']['longitude'] ?? 0 );

			if ( ! YM_Security::is_within_allowed_area( $lat, $lng, $venue_id ) ) {
				$wpdb->update(
					$table,
					array(
						'status'    => YM_Config::SPOT_STATUS_REJECTED,
						'is_hidden' => 1,
					),
					array( 'id' => $spot_id ),
					array( '%s', '%d' ),
					array( '%d' )
				);
				$dirty = true;
				continue;
			}

			$extra = ! empty( $row['extra_json'] ) ? json_decode( (string) $row['extra_json'], true ) : array();
			if ( ! is_array( $extra ) ) {
				$extra = array();
			}
			$weekday_desc = $place['regularOpeningHours']['weekdayDescriptions'] ?? array();
			if ( is_array( $weekday_desc ) && ! empty( $weekday_desc ) ) {
				$extra['weekday_descriptions'] = array_map( 'sanitize_text_field', $weekday_desc );
				$extra['full_business_hours']  = implode( ' / ', $extra['weekday_descriptions'] );
			}
			if ( isset( $place['rating'] ) ) {
				$extra['rating'] = (float) $place['rating'];
			}
			if ( isset( $place['userRatingCount'] ) ) {
				$extra['user_rating_count'] = (int) $place['userRatingCount'];
			}

			$wpdb->update(
				$table,
				array(
					'status'          => YM_Config::SPOT_STATUS_APPROVED,
					'google_place_id' => preg_replace( '#^places/#', '', sanitize_text_field( (string) ( $place['id'] ?? '' ) ) ),
					'address'         => sanitize_text_field( (string) ( $place['formattedAddress'] ?? '' ) ),
					'business_hours'  => mb_substr( (string) ( $extra['full_business_hours'] ?? '' ), 0, 255 ),
					'lat'             => $lat,
					'lng'             => $lng,
					'extra_json'      => wp_json_encode( $extra, JSON_UNESCAPED_UNICODE ),
				),
				array( 'id' => $spot_id ),
				array( '%s', '%s', '%s', '%s', '%f', '%f', '%s' ),
				array( '%d' )
			);
			$dirty = true;
		}

		if ( $dirty ) {
			YM_Snapshot_Cache::rebuild();
		}
	}
}