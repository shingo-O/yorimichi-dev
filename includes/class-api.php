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
				'callback'            => array( __CLASS__, 'get_data' ),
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
			'/spots',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'create_spot' ),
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
				'callback'            => array( __CLASS__, 'report_crowd' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/spots/(?P<id>\d+)/reports',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'create_report' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/shiori/(?P<code>[A-Za-z0-9]{4,20})',
			array(
				'methods'             => 'GET',
				'callback'            => array( __CLASS__, 'get_shiori' ),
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
			'/shiori/auth',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'auth_owner' ),
				'permission_callback' => '__return_true',
			)
		);
	}

	private static function get_ip_hash() {
		$ip = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : '0.0.0.0';
		return hash( 'sha256', $ip . wp_salt( 'auth' ) );
	}

	private static function check_rate_limit( $action_key, $seconds = 10 ) {
		$key = 'ym_rl_' . $action_key . '_' . substr( self::get_ip_hash(), 0, 16 );
		if ( get_transient( $key ) ) {
			return false;
		}
		set_transient( $key, 1, $seconds );
		return true;
	}

	private static function contains_forbidden_url( $text ) {
		return (bool) preg_match( '/(https?:\/\/|www\.)/i', $text );
	}

	private static function validate_x_post_url( $url ) {
		$url = trim( $url );
		if ( '' === $url ) {
			return '';
		}
		if ( preg_match( '/^https:\/\/(x\.com|twitter\.com)\/[A-Za-z0-9_]{1,30}\/status\/\d+/i', $url ) ) {
			return esc_url_raw( $url );
		}
		return false;
	}

	public static function get_data() {
		return rest_ensure_response( YM_DB::get_public_payload() );
	}

	/**
	 * おせっかい募集の新規投稿
	 */
	public static function create_question( WP_REST_Request $request ) {
		if ( ! self::check_rate_limit( 'question', 10 ) ) {
			return new WP_Error( 'rate_limit', '連続投稿は10秒ほど空けてお試しください。', array( 'status' => 429 ) );
		}

		global $wpdb;
		$params    = $request->get_json_params();
		$venue_id  = absint( $params['venue_id'] ?? 0 );
		$is_urgent = ! empty( $params['is_urgent'] ) ? 1 : 0;
		$category  = sanitize_key( $params['category'] ?? 'food' );
		$time_slot = sanitize_key( $params['time_slot'] ?? 'anytime' );
		$title     = sanitize_text_field( $params['title'] ?? '' );
		$body      = sanitize_textarea_field( $params['body'] ?? '' );
		$nickname  = sanitize_text_field( $params['nickname'] ?? '' );

		if ( '' === $title || '' === $body ) {
			return new WP_Error( 'invalid_params', '募集タイトルと内容を入力してください。', array( 'status' => 400 ) );
		}
		if ( self::contains_forbidden_url( $title . ' ' . $body ) ) {
			return new WP_Error( 'spam_url', 'スパム防止のため本文にURLは記載できません。', array( 'status' => 400 ) );
		}

		$title    = mb_substr( $title, 0, 60 );
		$body     = mb_substr( $body, 0, 140 );
		$nickname = '' !== $nickname ? mb_substr( $nickname, 0, 30 ) : '名無しの遠征民';
		$now      = current_time( 'mysql' );

		$wpdb->insert(
			$wpdb->prefix . 'ym_questions',
			array(
				'venue_id'   => $venue_id,
				'is_urgent'  => $is_urgent,
				'category'   => $category,
				'time_slot'  => $time_slot,
				'title'      => $title,
				'body'       => $body,
				'nickname'   => $nickname,
				'ip_hash'    => self::get_ip_hash(),
				'created_at' => $now,
			)
		);

		$id = (int) $wpdb->insert_id;
		YM_DB::clear_cache();

		return rest_ensure_response(
			array(
				'question' => array(
					'id'         => $id,
					'venue_id'   => $venue_id,
					'is_urgent'  => $is_urgent,
					'category'   => $category,
					'time_slot'  => $time_slot,
					'title'      => $title,
					'body'       => $body,
					'nickname'   => $nickname,
					'created_at' => $now,
				),
			)
		);
	}

	/**
	 * 寄り道スポットの新規投稿（単独投稿＆おせっかい募集への店舗回答共通）
	 */
	public static function create_spot( WP_REST_Request $request ) {
		if ( ! self::check_rate_limit( 'spot', 8 ) ) {
			return new WP_Error( 'rate_limit', '連続投稿は8秒ほど空けてお試しください。', array( 'status' => 429 ) );
		}

		global $wpdb;
		$params      = $request->get_json_params();
		$venue_id    = absint( $params['venue_id'] ?? 0 );
		$question_id = absint( $params['question_id'] ?? 0 );
		$spot_type   = sanitize_key( $params['spot_type'] ?? 'yorimichi' );
		$category    = sanitize_key( $params['category'] ?? 'other' );
		$time_slot   = sanitize_key( $params['time_slot'] ?? 'anytime' );
		$place_name  = sanitize_text_field( $params['place_name'] ?? '' );
		$address     = sanitize_text_field( $params['address'] ?? '' );
		$place_id    = sanitize_text_field( $params['google_place_id'] ?? '' );
		$lat         = (float) ( $params['lat'] ?? 0 );
		$lng         = (float) ( $params['lng'] ?? 0 );
		$comment     = sanitize_textarea_field( $params['comment'] ?? '' );
		$nickname    = sanitize_text_field( $params['nickname'] ?? '' );

		$raw_tags = is_array( $params['tags'] ?? null ) ? $params['tags'] : array();
		$allowed  = array( 'power', 'sit', 'fast', 'station' );
		$tags     = array_values( array_intersect( $allowed, array_map( 'sanitize_key', $raw_tags ) ) );

		if ( '' === $place_name || '' === $comment ) {
			return new WP_Error( 'invalid_params', '店名と一言メモを入力してください。', array( 'status' => 400 ) );
		}
		if ( self::contains_forbidden_url( $place_name . ' ' . $comment ) ) {
			return new WP_Error( 'spam_url', 'スパム防止のためコメント内にURLは記載できません。', array( 'status' => 400 ) );
		}

		$place_name = mb_substr( $place_name, 0, 80 );
		$address    = mb_substr( $address, 0, 180 );
		$comment    = mb_substr( $comment, 0, 140 );
		$nickname   = '' !== $nickname ? mb_substr( $nickname, 0, 30 ) : '名無しの遠征民';
		$now        = current_time( 'mysql' );

		$wpdb->insert(
			$wpdb->prefix . 'ym_spots',
			array(
				'venue_id'        => $venue_id,
				'question_id'     => $question_id,
				'spot_type'       => $spot_type,
				'category'        => $category,
				'time_slot'       => $time_slot,
				'tags'            => implode( ',', $tags ),
				'place_name'      => $place_name,
				'address'         => $address,
				'google_place_id' => $place_id,
				'lat'             => $lat,
				'lng'             => $lng,
				'comment'         => $comment,
				'nickname'        => $nickname,
				'likes_count'     => 0,
				'ip_hash'         => self::get_ip_hash(),
				'created_at'      => $now,
			)
		);

		$id = (int) $wpdb->insert_id;
		YM_DB::clear_cache();

		return rest_ensure_response(
			array(
				'spot' => array(
					'id'                => $id,
					'venue_id'          => $venue_id,
					'question_id'       => $question_id,
					'spot_type'         => $spot_type,
					'category'          => $category,
					'time_slot'         => $time_slot,
					'tags'              => $tags,
					'place_name'        => $place_name,
					'address'           => $address,
					'google_place_id'   => $place_id,
					'lat'               => $lat,
					'lng'               => $lng,
					'comment'           => $comment,
					'nickname'          => $nickname,
					'likes_count'       => 0,
					'crowd_today_count' => 0,
					'crowd_stats'       => array( 'total_groups' => 0, 'slots' => array() ),
					'reports'           => array(),
					'created_at'        => $now,
				),
			)
		);
	}

	public static function like_spot( WP_REST_Request $request ) {
		global $wpdb;
		$spot_id = absint( $request['id'] );
		$table   = $wpdb->prefix . 'ym_spots';

		$wpdb->query( $wpdb->prepare( "UPDATE {$table} SET likes_count = likes_count + 1 WHERE id = %d", $spot_id ) );
		$new_count = (int) $wpdb->get_var( $wpdb->prepare( "SELECT likes_count FROM {$table} WHERE id = %d", $spot_id ) );
		YM_DB::clear_cache();

		return rest_ensure_response( array( 'likes_count' => $new_count ) );
	}

	/**
	 * 当日「混雑・休業かも」報告（当日のみ有効な注意喚起）
	 */
	public static function report_crowd( WP_REST_Request $request ) {
		global $wpdb;
		$spot_id = absint( $request['id'] );
		$table   = $wpdb->prefix . 'ym_spots';
		$today   = current_time( 'Y-m-d' );

		$row = $wpdb->get_row( $wpdb->prepare( "SELECT crowd_reports, crowd_reported_date FROM {$table} WHERE id = %d", $spot_id ), ARRAY_A );
		if ( ! $row ) {
			return new WP_Error( 'not_found', 'スポットが見つかりません。', array( 'status' => 404 ) );
		}

		$next_count = ( $row['crowd_reported_date'] === $today ) ? ( (int) $row['crowd_reports'] + 1 ) : 1;
		$wpdb->update(
			$table,
			array(
				'crowd_reports'       => $next_count,
				'crowd_reported_date' => $today,
			),
			array( 'id' => $spot_id )
		);
		YM_DB::clear_cache();

		return rest_ensure_response( array( 'crowd_today_count' => $next_count ) );
	}

	/**
	 * 感想・余韻レポの追記（XポストURL連携対応）
	 */
	public static function create_report( WP_REST_Request $request ) {
		if ( ! self::check_rate_limit( 'report', 8 ) ) {
			return new WP_Error( 'rate_limit', '連続投稿は8秒ほど空けてお試しください。', array( 'status' => 429 ) );
		}

		global $wpdb;
		$spot_id      = absint( $request['id'] );
		$params       = $request->get_json_params();
		$visit_status = sanitize_key( $params['visit_status'] ?? 'visited_now' );
		$comment      = sanitize_textarea_field( $params['comment'] ?? '' );
		$nickname     = sanitize_text_field( $params['nickname'] ?? '' );
		$raw_x_url    = trim( (string) ( $params['x_post_url'] ?? '' ) );

		if ( '' === $comment ) {
			return new WP_Error( 'invalid_params', '感想コメントを入力してください。', array( 'status' => 400 ) );
		}
		if ( self::contains_forbidden_url( $comment ) ) {
			return new WP_Error( 'spam_url', 'スパム防止のためコメント欄にURLは書けません（XポストURL欄をご利用ください）。', array( 'status' => 400 ) );
		}

		$x_post_url = self::validate_x_post_url( $raw_x_url );
		if ( false === $x_post_url ) {
			return new WP_Error( 'invalid_x_url', 'XポストURLは https://x.com/ユーザー名/status/数字 の形式で入力してください。', array( 'status' => 400 ) );
		}

		$comment  = mb_substr( $comment, 0, 140 );
		$nickname = '' !== $nickname ? mb_substr( $nickname, 0, 30 ) : '名無しの遠征民';
		$now      = current_time( 'mysql' );

		$wpdb->insert(
			$wpdb->prefix . 'ym_spot_reports',
			array(
				'spot_id'      => $spot_id,
				'visit_status' => $visit_status,
				'comment'      => $comment,
				'x_post_url'   => $x_post_url,
				'nickname'     => $nickname,
				'ip_hash'      => self::get_ip_hash(),
				'created_at'   => $now,
			)
		);

		$id = (int) $wpdb->insert_id;
		YM_DB::clear_cache();

		return rest_ensure_response(
			array(
				'report' => array(
					'id'           => $id,
					'visit_status' => $visit_status,
					'comment'      => $comment,
					'x_post_url'   => $x_post_url,
					'nickname'     => $nickname,
					'created_at'   => $now,
				),
			)
		);
	}

	/**
	 * 個別しおりページデータ取得（?shiori=xxxxx）
	 */
	public static function get_shiori( WP_REST_Request $request ) {
		$code = sanitize_text_field( $request['code'] );
		$plan = YM_DB::get_plan_by_code( $code );
		if ( ! $plan ) {
			return new WP_Error( 'not_found', '指定された旅のしおりが見つかりません。', array( 'status' => 404 ) );
		}
		return rest_ensure_response( array( 'plan' => $plan ) );
	}

	/**
	 * ユーザー名（一意）＋合言葉（4〜16文字）で認証＆過去プラン一覧取得
	 */
	public static function auth_owner( WP_REST_Request $request ) {
		global $wpdb;
		$params   = $request->get_json_params();
		$username = trim( sanitize_text_field( $params['username'] ?? '' ) );
		$password = trim( (string) ( $params['password'] ?? '' ) );

		if ( '' === $username || '' === $password ) {
			return new WP_Error( 'invalid_auth', 'ユーザー名と合言葉を入力してください。', array( 'status' => 400 ) );
		}

		$owner = $wpdb->get_row(
			$wpdb->prepare( "SELECT * FROM {$wpdb->prefix}ym_shiori_owners WHERE username = %s", $username ),
			ARRAY_A
		);

		if ( ! $owner || ! wp_check_password( $password, $owner['password_hash'] ) ) {
			return new WP_Error( 'auth_failed', 'ユーザー名または合言葉が一致しません。', array( 'status' => 401 ) );
		}

		$plans = YM_DB::get_plans_by_owner_id( (int) $owner['id'] );

		return rest_ensure_response(
			array(
				'username' => $owner['username'],
				'plans'    => $plans,
			)
		);
	}

	/**
	 * 旅のしおり新規作成・更新（ユニークユーザー名＋4〜16文字合言葉）
	 */
	public static function save_shiori( WP_REST_Request $request ) {
		global $wpdb;
		$p          = $wpdb->prefix;
		$params     = $request->get_json_params();
		$share_code = trim( sanitize_text_field( $params['share_code'] ?? '' ) );
		$username   = trim( sanitize_text_field( $params['username'] ?? '' ) );
		$password   = trim( (string) ( $params['password'] ?? '' ) );
		$title      = trim( sanitize_text_field( $params['title'] ?? '' ) );
		$venue_id   = absint( $params['venue_id'] ?? 0 );
		$start_date = sanitize_text_field( $params['start_date'] ?? '' );
		$days_count = max( 1, min( 7, absint( $params['days_count'] ?? 1 ) ) );
		$is_public  = ! empty( $params['is_public'] ) ? 1 : 0;
		$note       = sanitize_textarea_field( $params['note'] ?? '' );
		$items      = is_array( $params['items'] ?? null ) ? $params['items'] : array();

		if ( '' === $username || mb_strlen( $username ) > 30 ) {
			return new WP_Error( 'invalid_username', 'ユーザー名は1〜30文字で入力してください。', array( 'status' => 400 ) );
		}
		if ( mb_strlen( $password ) < 4 || mb_strlen( $password ) > 16 ) {
			return new WP_Error( 'invalid_password', '合言葉は4〜16文字で設定してください。', array( 'status' => 400 ) );
		}
		if ( '' === $title ) {
			return new WP_Error( 'invalid_title', 'しおりのタイトルを入力してください。', array( 'status' => 400 ) );
		}
		if ( empty( $items ) ) {
			return new WP_Error( 'empty_items', 'しおりに1件以上のお店を入れてください。', array( 'status' => 400 ) );
		}
		if ( self::contains_forbidden_url( $title . ' ' . $note ) ) {
			return new WP_Error( 'spam_url', 'スパム防止のためタイトルやメモにURLは記載できません。', array( 'status' => 400 ) );
		}

		$now   = current_time( 'mysql' );
		$owner = $wpdb->get_row(
			$wpdb->prepare( "SELECT * FROM {$p}ym_shiori_owners WHERE username = %s", $username ),
			ARRAY_A
		);

		// 新規しおり作成時 vs 既存しおり更新時
		if ( '' === $share_code ) {
			if ( $owner ) {
				// すでに存在するユーザー名の場合、合言葉が一致すればそのユーザーの2つ目以降のプランとして作成。不一致なら重複エラー
				if ( ! wp_check_password( $password, $owner['password_hash'] ) ) {
					return new WP_Error(
						'username_taken',
						'そのユーザー名はすでに使われています。別のユーザー名にするか、ご自身の正しい合言葉を入力してください。',
						array( 'status' => 409 )
					);
				}
				$owner_id = (int) $owner['id'];
			} else {
				$wpdb->insert(
					"{$p}ym_shiori_owners",
					array(
						'username'      => $username,
						'password_hash' => wp_hash_password( $password ),
						'created_at'    => $now,
						'updated_at'    => $now,
					)
				);
				$owner_id = (int) $wpdb->insert_id;
			}

			$share_code = strtolower( wp_generate_password( 8, false, false ) );
			$wpdb->insert(
				"{$p}ym_shiori_plans",
				array(
					'share_code'     => $share_code,
					'owner_id'       => $owner_id,
					'owner_username' => $username,
					'venue_id'       => $venue_id,
					'title'          => mb_substr( $title, 0, 80 ),
					'start_date'     => $start_date,
					'days_count'     => $days_count,
					'is_public'      => $is_public,
					'note'           => mb_substr( $note, 0, 140 ),
					'created_at'     => $now,
					'updated_at'     => $now,
				)
			);
			$plan_id = (int) $wpdb->insert_id;
		} else {
			$existing = $wpdb->get_row(
				$wpdb->prepare( "SELECT * FROM {$p}ym_shiori_plans WHERE share_code = %s", $share_code ),
				ARRAY_A
			);
			if ( ! $existing ) {
				return new WP_Error( 'not_found', '編集対象のしおりが見つかりません。', array( 'status' => 404 ) );
			}
			$plan_owner = $wpdb->get_row(
				$wpdb->prepare( "SELECT * FROM {$p}ym_shiori_owners WHERE id = %d", (int) $existing['owner_id'] ),
				ARRAY_A
			);
			if ( ! $plan_owner || $plan_owner['username'] !== $username || ! wp_check_password( $password, $plan_owner['password_hash'] ) ) {
				return new WP_Error( 'auth_failed', 'ユーザー名または合言葉が一致しないため編集できません。', array( 'status' => 401 ) );
			}

			$plan_id = (int) $existing['id'];
			$wpdb->update(
				"{$p}ym_shiori_plans",
				array(
					'venue_id'   => $venue_id,
					'title'      => mb_substr( $title, 0, 80 ),
					'start_date' => $start_date,
					'days_count' => $days_count,
					'is_public'  => $is_public,
					'note'       => mb_substr( $note, 0, 140 ),
					'updated_at' => $now,
				),
				array( 'id' => $plan_id )
			);
			$wpdb->delete( "{$p}ym_shiori_items", array( 'plan_id' => $plan_id ) );
		}

		foreach ( $items as $idx => $item ) {
			$spot_id = absint( $item['spot_id'] ?? 0 );
			if ( ! $spot_id ) {
				continue;
			}
			$day_num     = max( 1, min( 7, absint( $item['day_number'] ?? 1 ) ) );
			$target_date = sanitize_text_field( $item['target_date'] ?? '' );
			$time_slot   = sanitize_key( $item['time_slot'] ?? 'anytime' );
			$custom_time = sanitize_text_field( $item['custom_time'] ?? '' );
			$memo        = sanitize_text_field( $item['memo'] ?? '' );

			$wpdb->insert(
				"{$p}ym_shiori_items",
				array(
					'plan_id'     => $plan_id,
					'spot_id'     => $spot_id,
					'day_number'  => $day_num,
					'target_date' => $target_date,
					'time_slot'   => $time_slot,
					'custom_time' => mb_substr( $custom_time, 0, 10 ),
					'memo'        => mb_substr( $memo, 0, 100 ),
					'sort_order'  => $idx + 1,
				)
			);
		}

		YM_DB::clear_cache();

		return rest_ensure_response(
			array(
				'plan' => YM_DB::get_plan_by_code( $share_code ),
			)
		);
	}
}