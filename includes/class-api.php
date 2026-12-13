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
			'/questions/(?P<id>\d+)/close',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'close_question' ),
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
			'/shiori/(?P<code>[A-Za-z0-9\-]{4,24})',
			array(
				'methods'             => 'GET',
				'callback'            => array( __CLASS__, 'get_shiori' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/shiori/(?P<code>[A-Za-z0-9\-]{4,24})/like',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'like_shiori' ),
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

	private static function get_ip_hash() {
		$ip = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : '0.0.0.0';
		return hash( 'sha256', $ip . wp_salt( 'auth' ) );
	}

	private static function check_rate_limit( $action_key, $seconds = 6 ) {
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

	/**
	 * 管理画面で設定されたNGワードチェック
	 */
	private static function contains_ng_word( $text ) {
		$raw = trim( (string) get_option( 'ym_ng_words', '' ) );
		if ( '' === $raw ) {
			return false;
		}
		$words = array_filter( array_map( 'trim', preg_split( '/\r\n|\r|\n/', $raw ) ) );
		foreach ( $words as $w ) {
			if ( '' !== $w && false !== mb_stripos( $text, $w ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * 公式メンバー・関連名称の予約語チェック（なりすまし防止）
	 */
	private static function is_reserved_official_name( $username ) {
		$normalized = mb_strtolower( preg_replace( '/[\s ・\.\-_]+/u', '', $username ) );
		$reserved   = array(
			'acaね',
			'acane',
			'あかね',
			'ずっと真夜中でいいのに',
			'ずとまよ',
			'zutomayo',
			'ztmy',
			'うにぐり',
			'うにぐりくん',
			'ニラちゃん',
			'にらちゃん',
			'グレイ',
			'公式',
			'運営',
			'スタッフ',
			'staff',
			'official',
		);
		foreach ( $reserved as $r ) {
			if ( false !== mb_stripos( $normalized, mb_strtolower( $r ) ) ) {
				return true;
			}
		}
		return false;
	}

	private static function resolve_authenticated_owner( $username, $password ) {
		global $wpdb;
		$username = trim( sanitize_text_field( (string) $username ) );
		$password = trim( (string) $password );
		if ( '' === $username || '' === $password ) {
			return null;
		}
		$owner = $wpdb->get_row(
			$wpdb->prepare( "SELECT * FROM {$wpdb->prefix}ym_shiori_owners WHERE username = %s", $username ),
			ARRAY_A
		);
		if ( $owner && wp_check_password( $password, $owner['password_hash'] ) ) {
			return $owner;
		}
		return null;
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
	 * お助け募集の新規投稿（人数・移動手段・任意締切日対応）
	 */
	public static function create_question( WP_REST_Request $request ) {
		if ( ! self::check_rate_limit( 'question', 8 ) ) {
			return new WP_Error( 'rate_limit', '連続投稿は8秒ほど空けてお試しください。', array( 'status' => 429 ) );
		}

		global $wpdb;
		$params        = $request->get_json_params();
		$venue_id      = absint( $params['venue_id'] ?? 0 );
		$is_urgent     = ! empty( $params['is_urgent'] ) ? 1 : 0;
		$deadline_date = sanitize_text_field( $params['deadline_date'] ?? '' );
		$category      = sanitize_key( $params['category'] ?? 'food' );
		$time_slot     = sanitize_key( $params['time_slot'] ?? 'anytime' );
		$party_size    = sanitize_key( $params['party_size'] ?? 'solo' );
		$transport     = sanitize_key( $params['transport'] ?? 'walk' );
		$title         = sanitize_text_field( $params['title'] ?? '' );
		$body          = sanitize_textarea_field( $params['body'] ?? '' );
		$nickname      = sanitize_text_field( $params['nickname'] ?? '' );

		$owner    = self::resolve_authenticated_owner( $params['auth_username'] ?? '', $params['auth_password'] ?? '' );
		$owner_id = $owner ? (int) $owner['id'] : 0;
		if ( $owner ) {
			$nickname = $owner['username'];
		}

		if ( '' === $title || '' === $body ) {
			return new WP_Error( 'invalid_params', '募集タイトルと内容を入力してください。', array( 'status' => 400 ) );
		}
		if ( self::contains_forbidden_url( $title . ' ' . $body ) ) {
			return new WP_Error( 'spam_url', 'スパム防止のため本文にURLは記載できません。', array( 'status' => 400 ) );
		}
		if ( self::contains_ng_word( $title . ' ' . $body . ' ' . $nickname ) ) {
			return new WP_Error( 'ng_word', '禁止ワードが含まれているため投稿できません。', array( 'status' => 400 ) );
		}

		$title    = mb_substr( $title, 0, 60 );
		$body     = mb_substr( $body, 0, 140 );
		$nickname = '' !== $nickname ? mb_substr( $nickname, 0, 30 ) : '名無しの遠征民';
		$now      = current_time( 'mysql' );

		$wpdb->insert(
			$wpdb->prefix . 'ym_questions',
			array(
				'venue_id'      => $venue_id,
				'owner_id'      => $owner_id,
				'is_urgent'     => $is_urgent,
				'is_closed'     => 0,
				'deadline_date' => $deadline_date,
				'category'      => $category,
				'time_slot'     => $time_slot,
				'party_size'    => $party_size,
				'transport'     => $transport,
				'title'         => $title,
				'body'          => $body,
				'nickname'      => $nickname,
				'ip_hash'       => self::get_ip_hash(),
				'created_at'    => $now,
			)
		);

		$id = (int) $wpdb->insert_id;
		YM_DB::clear_cache();

		return rest_ensure_response(
			array(
				'question_id' => $id,
				'payload'     => YM_DB::get_public_payload(),
			)
		);
	}

	/**
	 * お助け募集の「解決済み（締切）」切り替え
	 */
	public static function close_question( WP_REST_Request $request ) {
		global $wpdb;
		$qid   = absint( $request['id'] );
		$table = $wpdb->prefix . 'ym_questions';
		$q     = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$table} WHERE id = %d", $qid ), ARRAY_A );
		if ( ! $q ) {
			return new WP_Error( 'not_found', '募集が見つかりません。', array( 'status' => 404 ) );
		}

		$params   = $request->get_json_params();
		$owner    = self::resolve_authenticated_owner( $params['auth_username'] ?? '', $params['auth_password'] ?? '' );
		$is_same  = ( $owner && (int) $owner['id'] === (int) $q['owner_id'] )
			|| ( ! empty( $params['is_creator_local'] ) && $q['ip_hash'] === self::get_ip_hash() );

		if ( ! $is_same && ! current_user_can( 'manage_options' ) ) {
			return new WP_Error( 'forbidden', '募集投稿者本人のみ締め切り操作が可能です。', array( 'status' => 403 ) );
		}

		$next_state = ! empty( $params['reopen'] ) ? 0 : 1;
		$wpdb->update( $table, array( 'is_closed' => $next_state ), array( 'id' => $qid ) );
		YM_DB::clear_cache();

		return rest_ensure_response( array( 'payload' => YM_DB::get_public_payload() ) );
	}

	/**
	 * 寄り道スポット登録 ＆ 助っ人回答（同一店舗は自動統合してコメント追記＋時間帯自動集約）
	 */
	public static function create_or_merge_spot( WP_REST_Request $request ) {
		if ( ! self::check_rate_limit( 'spot', 6 ) ) {
			return new WP_Error( 'rate_limit', '連続投稿は6秒ほど空けてお試しください。', array( 'status' => 429 ) );
		}

		global $wpdb;
		$p              = $wpdb->prefix;
		$params         = $request->get_json_params();
		$target_spot_id = absint( $params['existing_spot_id'] ?? 0 );
		$venue_id       = absint( $params['venue_id'] ?? 0 );
		$question_id    = absint( $params['question_id'] ?? 0 );
		$spot_type      = sanitize_key( $params['spot_type'] ?? 'yorimichi' );
		$category       = sanitize_key( $params['category'] ?? 'other' );
		$time_slot      = sanitize_key( $params['time_slot'] ?? 'anytime' );
		$place_name     = sanitize_text_field( $params['place_name'] ?? '' );
		$address        = sanitize_text_field( $params['address'] ?? '' );
		$business_hours = sanitize_text_field( $params['business_hours'] ?? '' );
		$weekday_hours  = is_array( $params['weekday_hours'] ?? null ) ? $params['weekday_hours'] : array();
		$place_id       = sanitize_text_field( $params['google_place_id'] ?? '' );
		$lat            = (float) ( $params['lat'] ?? 0 );
		$lng            = (float) ( $params['lng'] ?? 0 );
		$comment        = sanitize_textarea_field( $params['comment'] ?? '' );
		$nickname       = sanitize_text_field( $params['nickname'] ?? '' );

		$owner    = self::resolve_authenticated_owner( $params['auth_username'] ?? '', $params['auth_password'] ?? '' );
		$owner_id = $owner ? (int) $owner['id'] : 0;
		if ( $owner ) {
			$nickname = $owner['username'];
		}

		$raw_tags = is_array( $params['tags'] ?? null ) ? $params['tags'] : array();
		$allowed  = array( 'reservation', 'early_close', 'cash_only', 'power', 'station' );
		$tags     = array_values( array_intersect( $allowed, array_map( 'sanitize_key', $raw_tags ) ) );

		if ( ( 0 === $target_spot_id && '' === $place_name ) || '' === $comment ) {
			return new WP_Error( 'invalid_params', '店名と一言メモを入力してください。', array( 'status' => 400 ) );
		}
		if ( self::contains_forbidden_url( $place_name . ' ' . $comment ) ) {
			return new WP_Error( 'spam_url', 'スパム防止のためコメント内にURLは記載できません。', array( 'status' => 400 ) );
		}
		if ( self::contains_ng_word( $place_name . ' ' . $comment . ' ' . $nickname ) ) {
			return new WP_Error( 'ng_word', '禁止ワードが含まれているため投稿できません。', array( 'status' => 400 ) );
		}

		$place_name     = mb_substr( $place_name, 0, 80 );
		$address        = mb_substr( $address, 0, 180 );
		$business_hours = mb_substr( $business_hours, 0, 180 );
		$comment        = mb_substr( $comment, 0, 140 );
		$nickname       = '' !== $nickname ? mb_substr( $nickname, 0, 30 ) : '名無しの遠征民';
		$now            = current_time( 'mysql' );

		// 同一店舗検索（指定ID ＞ Google Place ID ＞ 同会場の同名店舗）
		$existing_spot = null;
		if ( $target_spot_id > 0 ) {
			$existing_spot = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$p}ym_spots WHERE id = %d AND is_hidden = 0", $target_spot_id ), ARRAY_A );
		} elseif ( '' !== $place_id ) {
			$existing_spot = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$p}ym_spots WHERE google_place_id = %s AND is_hidden = 0 LIMIT 1", $place_id ), ARRAY_A );
		} else {
			$existing_spot = $wpdb->get_row(
				$wpdb->prepare( "SELECT * FROM {$p}ym_spots WHERE venue_id = %d AND place_name = %s AND is_hidden = 0 LIMIT 1", $venue_id, $place_name ),
				ARRAY_A
			);
		}

		if ( $existing_spot ) {
			// 既存店舗へ統合（補足コメント・回答として追加）
			$spot_id     = (int) $existing_spot['id'];
			$report_type = ( $question_id > 0 ) ? 'answer' : 'comment';

			$wpdb->insert(
				"{$p}ym_spot_reports",
				array(
					'spot_id'      => $spot_id,
					'question_id'  => $question_id,
					'owner_id'     => $owner_id,
					'report_type'  => $report_type,
					'visit_status' => ( $question_id > 0 ) ? 'helper_answer' : 'visited_now',
					'time_slot'    => $time_slot,
					'tags'         => implode( ',', $tags ),
					'comment'      => $comment,
					'nickname'     => $nickname,
					'ip_hash'      => self::get_ip_hash(),
					'created_at'   => $now,
				)
			);

			// 時間帯とタグの自動マージ（すべて選択された場合は anytime へ集約）
			$seen_slots   = array_filter( explode( ',', (string) $existing_spot['time_slots_seen'] ) );
			$seen_slots[] = $existing_spot['time_slot'];
			$seen_slots[] = $time_slot;
			$seen_slots   = array_values( array_unique( $seen_slots ) );

			$next_time_slot = $existing_spot['time_slot'];
			if ( in_array( 'anytime', $seen_slots, true )
				|| ( in_array( 'before_live', $seen_slots, true ) && in_array( 'right_before', $seen_slots, true ) && in_array( 'after_live', $seen_slots, true ) )
			) {
				$next_time_slot = 'anytime';
			}

			$merged_tags = array_values( array_unique( array_filter( array_merge( explode( ',', (string) $existing_spot['tags'] ), $tags ) ) ) );

			$update_fields = array(
				'time_slot'       => $next_time_slot,
				'time_slots_seen' => implode( ',', $seen_slots ),
				'tags'            => implode( ',', $merged_tags ),
			);
			if ( '' === $existing_spot['business_hours'] && '' !== $business_hours ) {
				$update_fields['business_hours'] = $business_hours;
			}
			if ( ( empty( $existing_spot['weekday_hours'] ) || '[]' === $existing_spot['weekday_hours'] ) && ! empty( $weekday_hours ) ) {
				$update_fields['weekday_hours'] = wp_json_encode( $weekday_hours );
			}

			$wpdb->update( "{$p}ym_spots", $update_fields, array( 'id' => $spot_id ) );
			YM_DB::clear_cache();

			return rest_ensure_response(
				array(
					'merged'  => true,
					'spot_id' => $spot_id,
					'payload' => YM_DB::get_public_payload(),
				)
			);
		}

		// 新規スポットとして登録
		$wpdb->insert(
			"{$p}ym_spots",
			array(
				'venue_id'        => $venue_id,
				'owner_id'        => $owner_id,
				'spot_type'       => $spot_type,
				'category'        => $category,
				'time_slot'       => $time_slot,
				'time_slots_seen' => $time_slot,
				'tags'            => implode( ',', $tags ),
				'place_name'      => $place_name,
				'address'         => $address,
				'business_hours'  => $business_hours,
				'weekday_hours'   => wp_json_encode( $weekday_hours ),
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

		$spot_id = (int) $wpdb->insert_id;

		// 質問への回答だった場合は、質問IDとの紐付けレコードも登録
		if ( $question_id > 0 ) {
			$wpdb->insert(
				"{$p}ym_spot_reports",
				array(
					'spot_id'      => $spot_id,
					'question_id'  => $question_id,
					'owner_id'     => $owner_id,
					'report_type'  => 'answer',
					'visit_status' => 'helper_answer',
					'time_slot'    => $time_slot,
					'tags'         => implode( ',', $tags ),
					'comment'      => $comment,
					'nickname'     => $nickname,
					'ip_hash'      => self::get_ip_hash(),
					'created_at'   => $now,
				)
			);
		}

		YM_DB::clear_cache();

		return rest_ensure_response(
			array(
				'merged'  => false,
				'spot_id' => $spot_id,
				'payload' => YM_DB::get_public_payload(),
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

	public static function create_report( WP_REST_Request $request ) {
		if ( ! self::check_rate_limit( 'report', 6 ) ) {
			return new WP_Error( 'rate_limit', '連続投稿は6秒ほど空けてお試しください。', array( 'status' => 429 ) );
		}

		global $wpdb;
		$spot_id      = absint( $request['id'] );
		$params       = $request->get_json_params();
		$question_id  = absint( $params['question_id'] ?? 0 );
		$visit_status = sanitize_key( $params['visit_status'] ?? 'visited_now' );
		$comment      = sanitize_textarea_field( $params['comment'] ?? '' );
		$nickname     = sanitize_text_field( $params['nickname'] ?? '' );
		$raw_x_url    = trim( (string) ( $params['x_post_url'] ?? '' ) );

		$owner    = self::resolve_authenticated_owner( $params['auth_username'] ?? '', $params['auth_password'] ?? '' );
		$owner_id = $owner ? (int) $owner['id'] : 0;
		if ( $owner ) {
			$nickname = $owner['username'];
		}

		if ( '' === $comment ) {
			return new WP_Error( 'invalid_params', '感想・コメントを入力してください。', array( 'status' => 400 ) );
		}
		if ( self::contains_forbidden_url( $comment ) ) {
			return new WP_Error( 'spam_url', 'スパム防止のためコメント欄にURLは書けません。', array( 'status' => 400 ) );
		}
		if ( self::contains_ng_word( $comment . ' ' . $nickname ) ) {
			return new WP_Error( 'ng_word', '禁止ワードが含まれているため投稿できません。', array( 'status' => 400 ) );
		}

		$x_post_url = self::validate_x_post_url( $raw_x_url );
		if ( false === $x_post_url ) {
			return new WP_Error( 'invalid_x_url', 'XポストURLの形式が正しくありません。', array( 'status' => 400 ) );
		}

		$comment  = mb_substr( $comment, 0, 140 );
		$nickname = '' !== $nickname ? mb_substr( $nickname, 0, 30 ) : '名無しの遠征民';
		$now      = current_time( 'mysql' );

		$wpdb->insert(
			$wpdb->prefix . 'ym_spot_reports',
			array(
				'spot_id'      => $spot_id,
				'question_id'  => $question_id,
				'owner_id'     => $owner_id,
				'report_type'  => $question_id > 0 ? 'answer' : 'report',
				'visit_status' => $visit_status,
				'comment'      => $comment,
				'x_post_url'   => $x_post_url,
				'nickname'     => $nickname,
				'ip_hash'      => self::get_ip_hash(),
				'created_at'   => $now,
			)
		);

		YM_DB::clear_cache();

		return rest_ensure_response( array( 'payload' => YM_DB::get_public_payload() ) );
	}

	public static function get_shiori( WP_REST_Request $request ) {
		$code = sanitize_text_field( $request['code'] );
		$plan = YM_DB::get_plan_by_code( $code );
		if ( ! $plan ) {
			return new WP_Error( 'not_found', '指定された旅のしおりが見つかりません。', array( 'status' => 404 ) );
		}
		return rest_ensure_response( array( 'plan' => $plan ) );
	}

	public static function like_shiori( WP_REST_Request $request ) {
		global $wpdb;
		$code  = sanitize_text_field( $request['code'] );
		$table = $wpdb->prefix . 'ym_shiori_plans';
		$wpdb->query( $wpdb->prepare( "UPDATE {$table} SET likes_count = likes_count + 1 WHERE share_code = %s", $code ) );
		$new_count = (int) $wpdb->get_var( $wpdb->prepare( "SELECT likes_count FROM {$table} WHERE share_code = %s", $code ) );
		YM_DB::clear_cache();
		return rest_ensure_response( array( 'likes_count' => $new_count ) );
	}

	public static function auth_owner( WP_REST_Request $request ) {
		$params = $request->get_json_params();
		$owner  = self::resolve_authenticated_owner( $params['username'] ?? '', $params['password'] ?? '' );

		if ( ! $owner ) {
			return new WP_Error( 'auth_failed', 'ユーザー名または合言葉が一致しません。', array( 'status' => 401 ) );
		}

		$dashboard = YM_DB::get_owner_dashboard( (int) $owner['id'] );

		return rest_ensure_response(
			array_merge(
				array(
					'username'    => $owner['username'],
					'is_official' => (int) $owner['is_official'],
				),
				$dashboard
			)
		);
	}

	/**
	 * 旅のしおり保存（仮ID発行 ＋ 本登録引き継ぎ ＋ 自由メモ枠対応）
	 */
	public static function save_shiori( WP_REST_Request $request ) {
		global $wpdb;
		$p          = $wpdb->prefix;
		$params     = $request->get_json_params();
		$share_code = trim( sanitize_text_field( $params['share_code'] ?? '' ) );
		$is_guest   = ! empty( $params['is_guest'] ) ? 1 : 0;
		$username   = trim( sanitize_text_field( $params['username'] ?? '' ) );
		$password   = trim( (string) ( $params['password'] ?? '' ) );
		$title      = trim( sanitize_text_field( $params['title'] ?? '' ) );
		$venue_id   = absint( $params['venue_id'] ?? 0 );
		$start_date = sanitize_text_field( $params['start_date'] ?? '' );
		$days_count = max( 1, min( 7, absint( $params['days_count'] ?? 1 ) ) );
		$is_public  = ! empty( $params['is_public'] ) ? 1 : 0;
		$note       = sanitize_textarea_field( $params['note'] ?? '' );
		$items      = is_array( $params['items'] ?? null ) ? $params['items'] : array();

		if ( '' === $title ) {
			return new WP_Error( 'invalid_title', 'しおりのタイトルを入力してください。', array( 'status' => 400 ) );
		}
		if ( empty( $items ) ) {
			return new WP_Error( 'empty_items', 'しおりに1件以上の予定を入れてください。', array( 'status' => 400 ) );
		}
		if ( self::contains_forbidden_url( $title . ' ' . $note ) ) {
			return new WP_Error( 'spam_url', 'スパム防止のためタイトルやメモにURLは記載できません。', array( 'status' => 400 ) );
		}
		if ( self::contains_ng_word( $title . ' ' . $note . ' ' . $username ) ) {
			return new WP_Error( 'ng_word', '禁止ワードが含まれているため保存できません。', array( 'status' => 400 ) );
		}

		$now      = current_time( 'mysql' );
		$owner_id = 0;

		if ( ! $is_guest ) {
			if ( '' === $username || mb_strlen( $username ) > 30 ) {
				return new WP_Error( 'invalid_username', 'ユーザー名は1〜30文字で入力してください。', array( 'status' => 400 ) );
			}
			if ( mb_strlen( $password ) < 4 || mb_strlen( $password ) > 16 ) {
				return new WP_Error( 'invalid_password', '合言葉は4〜16文字で設定してください。', array( 'status' => 400 ) );
			}

			$owner = $wpdb->get_row(
				$wpdb->prepare( "SELECT * FROM {$p}ym_shiori_owners WHERE username = %s", $username ),
				ARRAY_A
			);

			if ( $owner ) {
				if ( ! wp_check_password( $password, $owner['password_hash'] ) ) {
					return new WP_Error(
						'username_taken',
						'そのユーザー名はすでに使われています。別のユーザー名にするか、正しい合言葉を入力してください。',
						array( 'status' => 409 )
					);
				}
				$owner_id = (int) $owner['id'];
			} else {
				if ( self::is_reserved_official_name( $username ) ) {
					return new WP_Error(
						'reserved_name',
						'公式メンバー・関連名称は予約語のため一般ユーザー名には使用できません。',
						array( 'status' => 400 )
					);
				}
				$wpdb->insert(
					"{$p}ym_shiori_owners",
					array(
						'username'      => $username,
						'password_hash' => wp_hash_password( $password ),
						'is_official'   => 0,
						'created_at'    => $now,
						'updated_at'    => $now,
					)
				);
				$owner_id = (int) $wpdb->insert_id;
			}
		}

		$existing = ( '' !== $share_code )
			? $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$p}ym_shiori_plans WHERE share_code = %s", $share_code ), ARRAY_A )
			: null;

		if ( ! $existing ) {
			$share_code = strtolower( wp_generate_password( 8, false, false ) );
			$guest_id   = 'KARI-' . wp_rand( 1000, 9999 );
			$wpdb->insert(
				"{$p}ym_shiori_plans",
				array(
					'share_code'     => $share_code,
					'guest_id'       => $guest_id,
					'is_guest'       => $is_guest,
					'owner_id'       => $owner_id,
					'owner_username' => $is_guest ? 'ゲスト遠征民' : $username,
					'venue_id'       => $venue_id,
					'title'          => mb_substr( $title, 0, 80 ),
					'start_date'     => $start_date,
					'days_count'     => $days_count,
					'is_public'      => $is_guest ? 0 : $is_public,
					'note'           => mb_substr( $note, 0, 140 ),
					'created_at'     => $now,
					'updated_at'     => $now,
				)
			);
			$plan_id = (int) $wpdb->insert_id;
		} else {
			// 既存しおりの更新（仮しおりからの本登録引き継ぎも許可）
			if ( 0 === (int) $existing['is_guest'] ) {
				if ( $is_guest || (int) $existing['owner_id'] !== $owner_id ) {
					return new WP_Error( 'auth_failed', 'ユーザー名または合言葉が一致しないため編集できません。', array( 'status' => 401 ) );
				}
			}

			$plan_id = (int) $existing['id'];
			$wpdb->update(
				"{$p}ym_shiori_plans",
				array(
					'is_guest'       => $is_guest,
					'owner_id'       => $owner_id,
					'owner_username' => $is_guest ? 'ゲスト遠征民' : $username,
					'venue_id'       => $venue_id,
					'title'          => mb_substr( $title, 0, 80 ),
					'start_date'     => $start_date,
					'days_count'     => $days_count,
					'is_public'      => $is_guest ? 0 : $is_public,
					'note'           => mb_substr( $note, 0, 140 ),
					'updated_at'     => $now,
				),
				array( 'id' => $plan_id )
			);
			$wpdb->delete( "{$p}ym_shiori_items", array( 'plan_id' => $plan_id ) );
		}

		foreach ( $items as $idx => $item ) {
			$item_type    = ( 'memo' === ( $item['item_type'] ?? '' ) ) ? 'memo' : 'spot';
			$spot_id      = ( 'spot' === $item_type ) ? absint( $item['spot_id'] ?? 0 ) : 0;
			$custom_title = sanitize_text_field( $item['custom_title'] ?? '' );

			if ( 'spot' === $item_type && 0 === $spot_id ) {
				continue;
			}
			if ( 'memo' === $item_type && '' === $custom_title ) {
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
					'plan_id'      => $plan_id,
					'item_type'    => $item_type,
					'spot_id'      => $spot_id,
					'day_number'   => $day_num,
					'target_date'  => $target_date,
					'time_slot'    => $time_slot,
					'custom_time'  => mb_substr( $custom_time, 0, 10 ),
					'custom_title' => mb_substr( $custom_title, 0, 80 ),
					'memo'         => mb_substr( $memo, 0, 100 ),
					'sort_order'   => $idx + 1,
				)
			);
		}

		YM_DB::clear_cache();

		return rest_ensure_response(
			array(
				'plan'    => YM_DB::get_plan_by_code( $share_code ),
				'payload' => YM_DB::get_public_payload(),
			)
		);
	}

	/**
	 * 通報受付（しきい値到達で自動一時非表示）
	 */
	public static function submit_abuse_report( WP_REST_Request $request ) {
		if ( ! self::check_rate_limit( 'abuse', 10 ) ) {
			return new WP_Error( 'rate_limit', '連続通報は少し時間を空けてから行ってください。', array( 'status' => 429 ) );
		}

		global $wpdb;
		$p         = $wpdb->prefix;
		$params    = $request->get_json_params();
		$type      = sanitize_key( $params['target_type'] ?? '' );
		$id        = absint( $params['target_id'] ?? 0 );
		$threshold = max( 1, (int) get_option( 'ym_report_hide_threshold', 3 ) );

		$table_map = array(
			'question' => "{$p}ym_questions",
			'spot'     => "{$p}ym_spots",
			'report'   => "{$p}ym_spot_reports",
			'plan'     => "{$p}ym_shiori_plans",
		);

		if ( ! isset( $table_map[ $type ] ) || 0 === $id ) {
			return new WP_Error( 'invalid_target', '通報対象が正しくありません。', array( 'status' => 400 ) );
		}

		$table = $table_map[ $type ];
		$wpdb->query( $wpdb->prepare( "UPDATE {$table} SET report_count = report_count + 1 WHERE id = %d", $id ) );
		$count = (int) $wpdb->get_var( $wpdb->prepare( "SELECT report_count FROM {$table} WHERE id = %d", $id ) );

		$hidden = false;
		if ( $count >= $threshold ) {
			$wpdb->update( $table, array( 'is_hidden' => 1 ), array( 'id' => $id ) );
			$hidden = true;
		}

		YM_DB::clear_cache();

		return rest_ensure_response(
			array(
				'reported' => true,
				'hidden'   => $hidden,
			)
		);
	}
}