<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class YM_Security {

	/**
	 * 信頼済みプロキシ設定時のみ転送ヘッダーを参照し、それ以外は REMOTE_ADDR を使用
	 */
	public static function get_client_ip(): string {
		$remote = isset( $_SERVER['REMOTE_ADDR'] ) ? trim( sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) ) : '0.0.0.0';
		$trust_proxy = (bool) get_option( 'ym_trust_proxy_headers', false );

		if ( $trust_proxy ) {
			if ( ! empty( $_SERVER['HTTP_CF_CONNECTING_IP'] ) ) {
				$cf = trim( sanitize_text_field( wp_unslash( $_SERVER['HTTP_CF_CONNECTING_IP'] ) ) );
				if ( filter_var( $cf, FILTER_VALIDATE_IP ) ) {
					return $cf;
				}
			}
			if ( ! empty( $_SERVER['HTTP_X_FORWARDED_FOR'] ) ) {
				$parts = explode( ',', sanitize_text_field( wp_unslash( $_SERVER['HTTP_X_FORWARDED_FOR'] ) ) );
				$first = trim( $parts[0] ?? '' );
				if ( filter_var( $first, FILTER_VALIDATE_IP ) ) {
					return $first;
				}
			}
		}

		return filter_var( $remote, FILTER_VALIDATE_IP ) ? $remote : '0.0.0.0';
	}

	public static function get_ip_hash(): string {
		return hash( 'sha256', self::get_client_ip() . wp_salt( 'auth' ) );
	}

	/**
	 * レート制限バケツのスコープキーを生成（ログイン時は user_id、ゲスト時は guest_token + IP、それ以外は IP）
	 */
	public static function build_rate_limit_bucket_key( string $action, string $scope_key = '' ): string {
		$ip_part = substr( self::get_ip_hash(), 0, 16 );
		if ( '' !== $scope_key ) {
			return substr( $action . '_' . $scope_key . '_' . $ip_part, 0, 96 );
		}
		return substr( $action . '_' . substr( self::get_ip_hash(), 0, 24 ), 0, 96 );
	}

	/**
	 * WordPress管理者（初期データ種まき作業等）はレート制限を免除する。
	 */
	public static function is_admin_rate_limit_exempt(): bool {
		return function_exists( 'current_user_can' ) && current_user_can( 'manage_options' );
	}

	/**
	 * 検証前のレート制限確認のみ（カウント消費しない）。
	 * 制限超過時は残り待機秒数（1以上の整数）、通過時は 0 を返す。
	 */
	public static function get_rate_limit_retry_after( string $action, int $max_hits, int $window_seconds, string $scope_key = '' ): int {
		if ( self::is_admin_rate_limit_exempt() ) {
			return 0;
		}
		global $wpdb;
		$table      = $wpdb->prefix . 'ym_rate_limits';
		$bucket_key = self::build_rate_limit_bucket_key( $action, $scope_key );
		$now        = time();

		$row = $wpdb->get_row(
			$wpdb->prepare( "SELECT hit_count, expires_at FROM {$table} WHERE bucket_key = %s", $bucket_key ),
			ARRAY_A
		);

		if ( ! $row || (int) $row['expires_at'] <= $now ) {
			return 0;
		}
		if ( (int) $row['hit_count'] < $max_hits ) {
			return 0;
		}
		return max( 1, (int) $row['expires_at'] - $now );
	}

	/**
	 * 検証前のレート制限確認のみ（カウント消費しない）。入力ミスでロックされるのを防止。
	 */
	public static function is_rate_limit_ok( string $action, int $max_hits, int $window_seconds, string $scope_key = '' ): bool {
		return 0 === self::get_rate_limit_retry_after( $action, $max_hits, $window_seconds, $scope_key );
	}

	/**
	 * DB保存成功後にカウント消費する
	 */
	public static function consume_rate_limit( string $action, int $window_seconds, string $scope_key = '' ): void {
		if ( self::is_admin_rate_limit_exempt() ) {
			return;
		}
		global $wpdb;
		$table      = $wpdb->prefix . 'ym_rate_limits';
		$bucket_key = self::build_rate_limit_bucket_key( $action, $scope_key );
		$now        = time();
		$expires    = $now + $window_seconds;

		$wpdb->query(
			$wpdb->prepare(
				"INSERT INTO {$table} (bucket_key, hit_count, expires_at)
				 VALUES (%s, 1, %d)
				 ON DUPLICATE KEY UPDATE
				 hit_count  = IF(expires_at < %d, 1, hit_count + 1),
				 expires_at = IF(expires_at < %d, %d, expires_at)",
				$bucket_key,
				$expires,
				$now,
				$now,
				$expires
			)
		);
	}

	public static function hash_token( string $raw_token ): string {
		return hash( 'sha256', $raw_token . wp_salt( 'secure_auth' ) );
	}

	public static function verify_guest_token( string $raw_token, string $stored_hash ): bool {
		if ( '' === $raw_token || '' === $stored_hash ) {
			return false;
		}
		return hash_equals( $stored_hash, self::hash_token( $raw_token ) );
	}

	/**
	 * セッションを専用テーブルに発行（平文トークンはDB保存しない）
	 */
	public static function create_session( int $user_id ): string {
		global $wpdb;
		$raw_token = bin2hex( random_bytes( 32 ) );
		$hash      = self::hash_token( $raw_token );
		$now       = current_time( 'mysql' );
		$expires   = wp_date( 'Y-m-d H:i:s', time() + YM_Config::SESSION_TTL_SECONDS );

		$wpdb->insert(
			$wpdb->prefix . 'ym_sessions',
			array(
				'token_hash'   => $hash,
				'user_id'      => $user_id,
				'created_at'   => $now,
				'expires_at'   => $expires,
				'last_seen_at' => $now,
			),
			array( '%s', '%d', '%s', '%s', '%s' )
		);

		return $raw_token;
	}

	/**
	 * ヘッダーのみからトークン取得（クエリパラメータはアクセスログ漏洩防止のため禁止）
	 */
	public static function extract_request_token( WP_REST_Request $request ): string {
		$auth = (string) $request->get_header( 'authorization' );
		if ( preg_match( '/^Bearer\s+([A-Za-z0-9._-]+)$/i', trim( $auth ), $m ) ) {
			return $m[1];
		}
		$custom = trim( (string) $request->get_header( 'x_ym_auth_token' ) );
		return preg_match( '/^[A-Za-z0-9._-]+$/', $custom ) ? $custom : '';
	}

	public static function get_current_user_row( WP_REST_Request $request ): ?array {
		global $wpdb;
		$raw = self::extract_request_token( $request );
		if ( '' === $raw ) {
			return null;
		}

		$hash = self::hash_token( $raw );
		$p    = $wpdb->prefix;
		$now  = current_time( 'mysql' );

		$user = $wpdb->get_row(
			$wpdb->prepare(
				"SELECT u.id, u.username, u.display_name, u.default_anonymous, u.is_official
				 FROM {$p}ym_sessions s
				 INNER JOIN {$p}ym_users u ON u.id = s.user_id
				 WHERE s.token_hash = %s AND s.expires_at >= %s
				 LIMIT 1",
				$hash,
				$now
			),
			ARRAY_A
		);

		if ( ! $user ) {
			return null;
		}

		$wpdb->update(
			"{$p}ym_sessions",
			array( 'last_seen_at' => $now ),
			array( 'token_hash' => $hash ),
			array( '%s' ),
			array( '%s' )
		);

		return $user;
	}

	public static function revoke_session( WP_REST_Request $request ): void {
		global $wpdb;
		$raw = self::extract_request_token( $request );
		if ( '' === $raw ) {
			return;
		}
		$wpdb->delete( $wpdb->prefix . 'ym_sessions', array( 'token_hash' => self::hash_token( $raw ) ), array( '%s' ) );
	}

	public static function revoke_all_user_sessions( int $user_id ): void {
		global $wpdb;
		$wpdb->delete( $wpdb->prefix . 'ym_sessions', array( 'user_id' => $user_id ), array( '%d' ) );
	}

	public static function haversine_km( float $lat1, float $lng1, float $lat2, float $lng2 ): float {
		$earth = 6371.0;
		$d_lat = deg2rad( $lat2 - $lat1 );
		$d_lng = deg2rad( $lng2 - $lng1 );
		$a     = sin( $d_lat / 2 ) ** 2
			+ cos( deg2rad( $lat1 ) ) * cos( deg2rad( $lat2 ) ) * sin( $d_lng / 2 ) ** 2;
		return $earth * 2 * atan2( sqrt( $a ), sqrt( max( 0.0, 1.0 - $a ) ) );
	}

	/**
	 * (0, 0) バイパスを塞いだ厳格エリア制限
	 */
	public static function is_within_allowed_area( float $lat, float $lng, int $venue_id, ?array $lodging_hub = null ): bool {
		if ( ! is_finite( $lat ) || ! is_finite( $lng ) ) {
			return false;
		}
		if ( abs( $lat ) < 0.0001 && abs( $lng ) < 0.0001 ) {
			return false;
		}
		if ( abs( $lat ) > 90.0 || abs( $lng ) > 180.0 ) {
			return false;
		}

		$v_lat = (float) get_post_meta( $venue_id, '_ym_lat', true );
		$v_lng = (float) get_post_meta( $venue_id, '_ym_lng', true );
		if ( abs( $v_lat ) > 0.0001 && abs( $v_lng ) > 0.0001 ) {
			if ( self::haversine_km( $lat, $lng, $v_lat, $v_lng ) <= YM_Config::VENUE_RADIUS_KM ) {
				return true;
			}
		}

		$hubs_json = (string) get_post_meta( $venue_id, '_ym_hubs_json', true );
		$hubs      = '' !== $hubs_json ? json_decode( $hubs_json, true ) : array();
		if ( is_array( $hubs ) ) {
			foreach ( $hubs as $hub ) {
				$h_lat = (float) ( $hub['lat'] ?? 0 );
				$h_lng = (float) ( $hub['lng'] ?? 0 );
				if ( abs( $h_lat ) > 0.0001 && abs( $h_lng ) > 0.0001 ) {
					if ( self::haversine_km( $lat, $lng, $h_lat, $h_lng ) <= YM_Config::HUB_RADIUS_KM ) {
						return true;
					}
				}
			}
		}

		if ( is_array( $lodging_hub ) ) {
			$l_lat = (float) ( $lodging_hub['lat'] ?? 0 );
			$l_lng = (float) ( $lodging_hub['lng'] ?? 0 );
			if ( abs( $l_lat ) > 0.0001 && abs( $l_lng ) > 0.0001 ) {
				if ( self::haversine_km( $lat, $lng, $l_lat, $l_lng ) <= YM_Config::HOTEL_RADIUS_KM ) {
					return true;
				}
			}
		}

		return false;
	}

	/**
	 * 自サイトアップロード領域（yorimichi-images/）配下のみ許可
	 */
	public static function is_allowed_local_image_url( string $url ): bool {
		$url = trim( $url );
		if ( '' === $url ) {
			return true;
		}

		$upload_dir  = wp_upload_dir();
		$allowed_base = trailingslashit( $upload_dir['baseurl'] ) . YM_Config::IMAGE_DIR_NAME . '/';
		if ( false !== strpos( $url, '..' ) || false !== strpos( $url, '\\' ) ) {
			return false;
		}
		if ( 0 !== strpos( $url, $allowed_base ) ) {
			return false;
		}
		$parsed = wp_parse_url( $url );
		$base_p = wp_parse_url( $allowed_base );
		return ( $parsed['scheme'] ?? '' ) === ( $base_p['scheme'] ?? '' )
			&& ( $parsed['host'] ?? '' ) === ( $base_p['host'] ?? '' );
	}

	/**
	 * ゲスト投稿者識別用ブラウザトークンをヘッダーまたはJSONボディから抽出
	 */
	public static function extract_guest_token( WP_REST_Request $request ): string {
		$header = trim( (string) $request->get_header( 'x_ym_guest_token' ) );
		if ( preg_match( '/^[A-Za-z0-9._-]{16,128}$/', $header ) ) {
			return $header;
		}
		$params = $request->get_json_params();
		if ( is_array( $params ) && ! empty( $params['guest_token'] ) ) {
			$raw = trim( (string) $params['guest_token'] );
			if ( preg_match( '/^[A-Za-z0-9._-]{16,128}$/', $raw ) ) {
				return $raw;
			}
		}
		return '';
	}

	/**
	 * URL・外部リンク混入チェック（追記レポ等のスパム対策）
	 */
	public static function contains_url( string $text ): bool {
		if ( '' === trim( $text ) ) {
			return false;
		}
		return (bool) preg_match( '#(https?://|www\.|[a-z0-9\-]+\.(com|jp|net|org|info|biz|co\.jp|ne\.jp|xyz|tk|me|io)(?:/|\b))#i', $text );
	}

	/**
	 * 誤検知（おおおおお・わああああ・-----等）を減らした連続文字スパム判定
	 */
	public static function is_spam_repeated_chars( string $text ): bool {
		// 長音・笑い・記号・母音の自然な伸ばしを除外し、同じ非記号文字の10連続以上をスパム扱い
		$normalized = preg_replace( '/[ー〜~\-\.\!！\?？w笑あいうえおアイウエオ]/u', '', $text );
		if ( ! is_string( $normalized ) || '' === $normalized ) {
			return false;
		}
		return (bool) preg_match( '/(.)\1{9,}/u', $normalized );
	}

	/**
	 * Cloudflare Turnstile が有効かどうか（サイトキー・シークレットキーの両方が非空の場合のみ有効）
	 */
	public static function is_turnstile_enabled(): bool {
		$site_key   = trim( (string) get_option( 'ym_turnstile_site_key', '' ) );
		$secret_key = trim( (string) get_option( 'ym_turnstile_secret_key', '' ) );
		return '' !== $site_key && '' !== $secret_key;
	}

	/**
	 * Cloudflare Turnstile トークンをサーバー側で検証（キー未設定時は自動バイパス）
	 */
	public static function verify_turnstile_token( string $token, string $remote_ip = '' ): bool {
		if ( ! self::is_turnstile_enabled() ) {
			return true;
		}
		$token = trim( $token );
		if ( '' === $token ) {
			return false;
		}
		$secret_key = trim( (string) get_option( 'ym_turnstile_secret_key', '' ) );
		$body       = array(
			'secret'   => $secret_key,
			'response' => $token,
		);
		$ip         = '' !== trim( $remote_ip ) ? trim( $remote_ip ) : self::get_client_ip();
		if ( '' !== $ip && '0.0.0.0' !== $ip && filter_var( $ip, FILTER_VALIDATE_IP ) ) {
			$body['remoteip'] = $ip;
		}

		$response = wp_remote_post(
			'https://challenges.cloudflare.com/turnstile/v0/siteverify',
			array(
				'timeout' => 5,
				'body'    => $body,
			)
		);
		if ( is_wp_error( $response ) ) {
			return false;
		}
		if ( 200 !== (int) wp_remote_retrieve_response_code( $response ) ) {
			return false;
		}
		$decoded = json_decode( (string) wp_remote_retrieve_body( $response ), true );
		return is_array( $decoded ) && isset( $decoded['success'] ) && true === $decoded['success'];
	}
}