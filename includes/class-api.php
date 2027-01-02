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
			'/spots/(?P<id>\d+)/update',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'update_spot' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/spots/(?P<id>\d+)/delete',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'delete_spot' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/reports/(?P<id>\d+)/update',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'update_report' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/reports/(?P<id>\d+)/delete',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'delete_report' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/questions/(?P<id>\d+)/update',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'update_question' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/questions/(?P<id>\d+)/delete',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'delete_question' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/questions/(?P<id>\d+)/helpful',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'toggle_question_helpful' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/questions/(?P<id>\d+)/save',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'toggle_question_save' ),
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
			'/spots/(?P<id>\d+)/bookmark',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'bookmark_spot' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/spots/(?P<id>\d+)/visit',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'visit_spot' ),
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
			'/shiori/(?P<id>\d+)/delete',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'delete_shiori' ),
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

		// v2.0 簡易アカウント＆マイページAPI
		register_rest_route(
			$ns,
			'/auth/register',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'auth_register' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/auth/login',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'auth_login' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/auth/logout',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'auth_logout' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/auth/me',
			array(
				'methods'             => 'GET',
				'callback'            => array( __CLASS__, 'auth_me' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/auth/claim-guest-data',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'auth_claim_guest_data' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/auth/profile',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'auth_update_profile' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/auth/reissue-password',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'auth_reissue_password' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/auth/delete-account',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'auth_delete_account' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			$ns,
			'/upload',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'upload_image' ),
				'permission_callback' => '__return_true',
			)
		);

		// 通報API（/report と互換エイリアス /abuse/report の両方を受付）
		register_rest_route(
			$ns,
			'/report',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'submit_abuse_report' ),
				'permission_callback' => '__return_true',
			)
		);
		register_rest_route(
			$ns,
			'/abuse/report',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'submit_abuse_report' ),
				'permission_callback' => '__return_true',
			)
		);
	}

	/* ==========================================================================
	   共通ヘルパー（JSON・営業時間整形・NGワード・画像キャッシュ）
	   ========================================================================== */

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

	private static function check_honeypot( array $params ) {
		foreach ( array( 'website', 'hp_field', 'hp_email' ) as $key ) {
			if ( ! empty( $params[ $key ] ) ) {
				return new WP_Error( 'spam_detected', '不正なリクエストです。', array( 'status' => 400 ) );
			}
		}
		return true;
	}

	/**
	 * 誤爆の少ない厳選NGワード初期プリセット（35語・飲食/遠征の一般語は含めない）
	 *
	 * @return string[]
	 */
	public static function get_default_ng_words_preset(): array {
		return array(
			'殺す',
			'ころす',
			'死ね',
			'しね',
			'殺害予告',
			'爆破予告',
			'襲撃予告',
			'火をつける',
			'放火する',
			'自殺しろ',
			'消えろクズ',
			'きえろくず',
			'くたばれ',
			'ゴミクズ',
			'キチガイ',
			'きちがい',
			'池沼',
			'ガイジ',
			'がいじ',
			'ブス死ね',
			'デブ死ね',
			'援交',
			'援助交際',
			'パパ活募集',
			'ママ活募集',
			'裏垢女子',
			'無修正動画',
			'児童ポルノ',
			'違法薬物',
			'大麻販売',
			'覚醒剤',
			'闇バイト',
			'即日融資',
			'副業で月収',
			'LINE誘導',
		);
	}

	/**
	 * NGワード照合用の正規化（全角英数→半角、半角カナ→全角、小文字化、カタカナ→ひらがな、長音以外の記号・空白除去）
	 */
	public static function normalize_for_ng_check( string $text ): string {
		$s = mb_convert_kana( $text, 'asKV', 'UTF-8' );
		$s = mb_strtolower( $s, 'UTF-8' );
		$s = mb_convert_kana( $s, 'c', 'UTF-8' );
		$s = preg_replace( '/[^\p{L}\p{N}ー]+/u', '', $s );
		return is_string( $s ) ? $s : '';
	}

	/**
	 * 管理画面保存時のNGワード整形（前後空白トリム・空行除去・重複排除）
	 */
	public static function sanitize_ng_words_option( string $raw ): string {
		$lines = preg_split( '/\r\n|\r|\n/u', $raw ) ?: array();
		$seen  = array();
		$clean = array();
		foreach ( $lines as $line ) {
			$w = trim( sanitize_text_field( (string) $line ) );
			if ( '' === $w ) {
				continue;
			}
			$norm = self::normalize_for_ng_check( $w );
			if ( '' === $norm || isset( $seen[ $norm ] ) ) {
				continue;
			}
			$seen[ $norm ] = true;
			$clean[]       = $w;
		}
		return implode( "\n", $clean );
	}

	/**
	 * 管理画面の簡易テスト用：入力テキストがどの登録NGワードに一致するか検証
	 */
	public static function test_ng_words_text( string $text ): array {
		$raw_ng = (string) get_option( 'ym_ng_words', '' );
		if ( '' === trim( $raw_ng ) ) {
			return array( 'blocked' => false, 'matched' => array() );
		}
		$normalized_text = self::normalize_for_ng_check( $text );
		if ( '' === $normalized_text ) {
			return array( 'blocked' => false, 'matched' => array() );
		}
		$raw_words = preg_split( '/[\r\n,、]+/u', $raw_ng ) ?: array();
		$matched   = array();
		foreach ( $raw_words as $rw ) {
			$rw = trim( (string) $rw );
			if ( '' === $rw ) {
				continue;
			}
			$norm_ng = self::normalize_for_ng_check( $rw );
			if ( '' !== $norm_ng && false !== mb_strpos( $normalized_text, $norm_ng, 0, 'UTF-8' ) ) {
				$matched[] = $rw;
			}
		}
		return array(
			'blocked' => ! empty( $matched ),
			'matched' => array_values( array_unique( $matched ) ),
		);
	}

	public static function check_ng_words( array $texts ) {
		$raw_ng = (string) get_option( 'ym_ng_words', '' );
		if ( '' === trim( $raw_ng ) ) {
			return true;
		}

		$words = preg_split( '/[\r\n,、]+/u', $raw_ng ) ?: array();
		$words = array_values(
			array_filter(
				array_map(
					static function ( $w ) {
						$w = trim( (string) $w );
						return '' !== $w ? self::normalize_for_ng_check( $w ) : '';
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

		$normalized = self::normalize_for_ng_check( $combined );
		if ( '' === $normalized ) {
			return true;
		}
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

	public static function ensure_snapshot_json(): array {
		return YM_Snapshot_Cache::ensure_snapshot();
	}

	public static function rebuild_snapshot_json(): array {
		$res = YM_Snapshot_Cache::rebuild();
		return is_array( $res ) ? $res : YM_Snapshot_Cache::build_full_payload();
	}

	public static function get_all_data() {
		$paths = YM_Snapshot_Cache::get_cache_paths();
		if ( file_exists( $paths['snapshot_path'] ) ) {
			$raw = file_get_contents( $paths['snapshot_path'] );
			if ( false !== $raw ) {
				$decoded = json_decode( $raw, true );
				if ( is_array( $decoded ) ) {
					return rest_ensure_response( $decoded );
				}
			}
		}
		return rest_ensure_response( self::rebuild_snapshot_json() );
	}

	/**
	 * 現在の送信者コンテキスト解決（ヘッダートークン優先、互換でボディ認証も許容）
	 *
	 * @return array{user:?array,user_id:int,guest_token_hash:string,post_anonymous:int,nickname:string,is_official:int}
	 */
	private static function resolve_actor( WP_REST_Request $request, array $params ): array {
		$user = YM_Security::get_current_user_row( $request );
		if ( ! $user ) {
			$auth_user = sanitize_text_field( (string) ( $params['auth_username'] ?? '' ) );
			$auth_pass = (string) ( $params['auth_password'] ?? '' );
			if ( '' !== $auth_user && '' !== $auth_pass ) {
				$legacy = self::verify_user( $auth_user, $auth_pass );
				if ( $legacy ) {
					$user = $legacy;
				}
			}
		}

		$guest_raw  = YM_Security::extract_guest_token( $request );
		$guest_hash = '' !== $guest_raw ? YM_Security::hash_token( $guest_raw ) : '';

		if ( $user ) {
			$explicit_anon = isset( $params['post_anonymous'] ) ? (int) ! empty( $params['post_anonymous'] ) : (int) ! empty( $user['default_anonymous'] );
			$display       = trim( (string) ( $user['display_name'] ?? '' ) );
			$uname         = '' !== $display ? $display : (string) $user['username'];
			return array(
				'user'             => $user,
				'user_id'          => (int) $user['id'],
				'guest_token_hash' => $guest_hash,
				'post_anonymous'   => $explicit_anon,
				'nickname'         => $explicit_anon ? '名無しの遠征民' : mb_substr( $uname, 0, 30 ),
				'is_official'      => (int) ( $user['is_official'] ?? 0 ),
			);
		}

		$req_nick = mb_substr( sanitize_text_field( (string) ( $params['nickname'] ?? '' ) ), 0, 30 );
		$is_anon  = ! empty( $params['post_anonymous'] ) || '' === $req_nick ? 1 : 0;
		return array(
			'user'             => null,
			'user_id'          => 0,
			'guest_token_hash' => $guest_hash,
			'post_anonymous'   => $is_anon,
			'nickname'         => '' !== $req_nick ? $req_nick : '名無しの遠征民',
			'is_official'      => 0,
		);
	}

	/**
	 * 遠方ホテル等の生座標を最寄り駅・周辺ハブへぼかす（API消費抑制＋フォールバック付き）
	 *
	 * @return array{label:string,lat:float,lng:float,is_blurred:bool}
	 */
	private static function blur_private_hotel_location( float $lat, float $lng, int $venue_id ): array {
		if ( abs( $lat ) < 0.0001 && abs( $lng ) < 0.0001 ) {
			return array( 'label' => '宿泊先周辺エリア', 'lat' => 0.0, 'lng' => 0.0, 'is_blurred' => true );
		}

		$hub = YM_Places_Client::find_nearest_blur_hub( $lat, $lng, 2000.0 );
		if ( is_array( $hub ) ) {
			return array(
				'label'      => $hub['name'] . ' 周辺',
				'lat'        => round( (float) $hub['lat'], 4 ),
				'lng'        => round( (float) $hub['lng'], 4 ),
				'is_blurred' => true,
			);
		}

		// Places APIが使えない場合でも会場ハブまたは1.5km単位の粗いグリッドへ丸めて生座標は保存しない
		$hubs_json = (string) get_post_meta( $venue_id, '_ym_hubs_json', true );
		$hubs      = '' !== $hubs_json ? json_decode( $hubs_json, true ) : array();
		if ( is_array( $hubs ) ) {
			$best      = null;
			$best_dist = 3.0;
			foreach ( $hubs as $h ) {
				$h_lat = (float) ( $h['lat'] ?? 0 );
				$h_lng = (float) ( $h['lng'] ?? 0 );
				if ( abs( $h_lat ) > 0.0001 && abs( $h_lng ) > 0.0001 ) {
					$d = YM_Security::haversine_km( $lat, $lng, $h_lat, $h_lng );
					if ( $d <= $best_dist ) {
						$best_dist = $d;
						$best      = $h;
					}
				}
			}
			if ( is_array( $best ) ) {
				return array(
					'label'      => sanitize_text_field( (string) ( $best['name'] ?? '最寄り駅' ) ) . ' 周辺',
					'lat'        => round( (float) $best['lat'], 4 ),
					'lng'        => round( (float) $best['lng'], 4 ),
					'is_blurred' => true,
				);
			}
		}

		return array(
			'label'      => '宿泊先周辺エリア（ぼかし座標）',
			'lat'        => round( $lat / 0.015 ) * 0.015,
			'lng'        => round( $lng / 0.015 ) * 0.015,
			'is_blurred' => true,
		);
	}

	/* ==========================================================================
	   Google Places API (New) エンドポイント（サーバーキー＆日次クォータロック）
	   ========================================================================== */

	public static function places_autocomplete( WP_REST_Request $request ) {
		$params = $request->get_json_params() ?: array();
		$input  = mb_substr( sanitize_text_field( (string) ( $params['input'] ?? '' ) ), 0, 80 );
		$lat    = (float) ( $params['lat'] ?? 0 );
		$lng    = (float) ( $params['lng'] ?? 0 );

		if ( '' === $input ) {
			return rest_ensure_response( array( 'suggestions' => array() ) );
		}

		$suggestions = YM_Places_Client::autocomplete( $input, $lat, $lng );
		if ( is_wp_error( $suggestions ) ) {
			return $suggestions;
		}
		return rest_ensure_response( array( 'suggestions' => $suggestions ) );
	}

	public static function places_details( WP_REST_Request $request ) {
		$raw_id   = sanitize_text_field( (string) $request->get_param( 'place_id' ) );
		$place_id = preg_replace( '#^places/#', '', $raw_id );

		if ( '' === $place_id ) {
			return new WP_Error( 'invalid_place_id', 'place_id が指定されていません。', array( 'status' => 400 ) );
		}

		$detail = self::get_place_detail_cached( $place_id );
		if ( is_wp_error( $detail ) ) {
			return $detail;
		}

		return rest_ensure_response( $detail );
	}

	private static function get_place_detail_cached( string $place_id ) {
		$cache_key = 'ym_place_v4_' . md5( $place_id );
		$cached    = get_transient( $cache_key );
		if ( is_array( $cached ) ) {
			return $cached;
		}

		$json = YM_Places_Client::fetch_place_details( $place_id, YM_Places_Client::BUCKET_REALTIME );
		if ( is_wp_error( $json ) ) {
			return $json;
		}

		$weekday_list = array();
		$hours_str    = '';
		if ( ! empty( $json['regularOpeningHours']['weekdayDescriptions'] ) && is_array( $json['regularOpeningHours']['weekdayDescriptions'] ) ) {
			$weekday_list = array_values( array_map( 'strval', $json['regularOpeningHours']['weekdayDescriptions'] ) );
			$hours_str    = self::format_weekday_descriptions( $weekday_list );
		}

		$detail = array(
			'place_id'             => preg_replace( '#^places/#', '', (string) ( $json['id'] ?? $place_id ) ),
			'place_name'           => (string) ( $json['displayName']['text'] ?? '' ),
			'address'              => (string) ( $json['formattedAddress'] ?? '' ),
			'lat'                  => (float) ( $json['location']['latitude'] ?? 0 ),
			'lng'                  => (float) ( $json['location']['longitude'] ?? 0 ),
			'business_hours'       => $hours_str,
			'weekday_descriptions' => $weekday_list,
			'rating'               => isset( $json['rating'] ) ? (float) $json['rating'] : null,
			'user_rating_count'    => (int) ( $json['userRatingCount'] ?? 0 ),
			'photo_name'           => (string) ( $json['photos'][0]['name'] ?? '' ),
		);

		set_transient( $cache_key, $detail, DAY_IN_SECONDS );
		return $detail;
	}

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
		}

		return $extra_data;
	}

	/* ==========================================================================
	   お助け募集（Questions）
	   ========================================================================== */

	private static function resolve_rate_limit_scope( array $actor ): string {
		if ( ! empty( $actor['user_id'] ) && (int) $actor['user_id'] > 0 ) {
			return 'u' . (int) $actor['user_id'];
		}
		if ( ! empty( $actor['guest_token_hash'] ) ) {
			return 'g' . substr( (string) $actor['guest_token_hash'], 0, 12 );
		}
		return '';
	}

	private static function rate_limit_error( int $retry_after, string $daily_message = '' ): WP_Error {
		$wait = max( 1, $retry_after );
		$msg  = '' !== $daily_message
			? $daily_message
			: "投稿が連続しています。あと {$wait} 秒ほど待ってからもう一度お試しください。";
		return new WP_Error(
			'ym_rate_limited',
			$msg,
			array(
				'status'      => 429,
				'retry_after' => $wait,
			)
		);
	}

	public static function create_question( WP_REST_Request $request ) {
		global $wpdb;
		$params = $request->get_json_params() ?: array();

		$hp = self::check_honeypot( $params );
		if ( is_wp_error( $hp ) ) {
			return $hp;
		}

		$actor    = self::resolve_actor( $request, $params );
		$rl_scope = self::resolve_rate_limit_scope( $actor );

		$cd_wait = YM_Security::get_rate_limit_retry_after( 'question_cd', 1, YM_Config::RL_QUESTION_COOLDOWN_SEC, $rl_scope );
		if ( $cd_wait > 0 ) {
			return self::rate_limit_error( $cd_wait );
		}
		$day_wait = YM_Security::get_rate_limit_retry_after( 'question_day', YM_Config::RL_QUESTION_PER_DAY, DAY_IN_SECONDS, $rl_scope );
		if ( $day_wait > 0 ) {
			return self::rate_limit_error( $day_wait, '本日の募集投稿上限に達しました。時間をおいてからお試しください。' );
		}

		$venue_id       = absint( $params['venue_id'] ?? 0 );
		$category       = YM_Config::normalize_category( (string) ( $params['category'] ?? 'ramen' ) );
		$raw_time_slot  = sanitize_key( (string) ( $params['time_slot'] ?? '' ) );
		$raw_party_size = sanitize_key( (string) ( $params['party_size'] ?? '' ) );
		$raw_transport  = sanitize_key( (string) ( $params['transport'] ?? '' ) );

		$missing_conds = array();
		if ( '' === $raw_time_slot || ! array_key_exists( $raw_time_slot, YM_Config::TIME_SLOTS ) ) {
			$missing_conds[] = '時間帯';
		}
		if ( ! in_array( $raw_party_size, array( 'solo', 'pair', 'group' ), true ) ) {
			$missing_conds[] = '人数';
		}
		if ( ! in_array( $raw_transport, array( 'walk', 'car' ), true ) ) {
			$missing_conds[] = '移動手段';
		}
		if ( ! empty( $missing_conds ) ) {
			return new WP_Error( 'invalid_input', '条件（' . implode( '・', $missing_conds ) . '）を選択してください。', array( 'status' => 400 ) );
		}

		$time_slot  = YM_Config::normalize_time_slot( $raw_time_slot );
		$party_size = $raw_party_size;
		$transport  = $raw_transport;
		$is_urgent  = ! empty( $params['is_urgent'] ) ? 1 : 0;
		$title      = mb_substr( sanitize_text_field( (string) ( $params['title'] ?? '' ) ), 0, 60 );
		$body       = mb_substr( sanitize_textarea_field( (string) ( $params['body'] ?? '' ) ), 0, 140 );
		$extra_data = self::sanitize_extra_json( $params['extra'] ?? array() );
		if ( ! empty( $params['also_local_food'] ) ) {
			$extra_data['also_local_food'] = true;
		}

		if ( '' === $title ) {
			return new WP_Error( 'invalid_input', 'タイトルは必須です。', array( 'status' => 400 ) );
		}
		if ( YM_Security::is_spam_repeated_chars( trim( $title . ' ' . $body ) ) ) {
			return new WP_Error( 'spam_detected', '連続した文字が多すぎるため送信できませんでした。', array( 'status' => 400 ) );
		}

		$ng_check = self::check_ng_words( array( $title, $body, $actor['nickname'], $extra_data ) );
		if ( is_wp_error( $ng_check ) ) {
			return $ng_check;
		}

		// ホテル座標が含まれる場合は生座標を破棄し最寄りハブ座標へぼかす
		if ( isset( $extra_data['lodging_lat'], $extra_data['lodging_lng'] ) ) {
			$blurred                     = self::blur_private_hotel_location( (float) $extra_data['lodging_lat'], (float) $extra_data['lodging_lng'], $venue_id );
			$extra_data['lodging_label'] = $blurred['label'];
			$extra_data['lodging_lat']   = $blurred['lat'];
			$extra_data['lodging_lng']   = $blurred['lng'];
		}

		$extra_json_str = ! empty( $extra_data ) ? wp_json_encode( $extra_data, JSON_UNESCAPED_UNICODE ) : '';
		$inserted       = $wpdb->insert(
			$wpdb->prefix . 'ym_questions',
			array(
				'venue_id'         => $venue_id,
				'user_id'          => (int) $actor['user_id'],
				'guest_token_hash' => (string) $actor['guest_token_hash'],
				'post_anonymous'   => (int) $actor['post_anonymous'],
				'category'         => $category,
				'time_slot'        => $time_slot,
				'party_size'       => $party_size,
				'transport'        => $transport,
				'is_urgent'        => $is_urgent,
				'is_official'      => (int) $actor['is_official'],
				'title'            => $title,
				'body'             => $body,
				'extra_json'       => $extra_json_str,
				'nickname'         => (string) $actor['nickname'],
				'created_at'       => current_time( 'mysql' ),
			),
			array( '%d', '%d', '%s', '%d', '%s', '%s', '%s', '%s', '%d', '%d', '%s', '%s', '%s', '%s', '%s' )
		);

		$qid = (int) $wpdb->insert_id;
		if ( false === $inserted || $qid <= 0 ) {
			error_log( '[yorimichi-map] create_question DB insert failed: ' . (string) $wpdb->last_error );
			return new WP_Error( 'db_error', '保存に失敗しました。しばらくしてからもう一度お試しください。', array( 'status' => 500 ) );
		}

		// DB保存成功後にのみレート制限を消費
		YM_Security::consume_rate_limit( 'question_cd', YM_Config::RL_QUESTION_COOLDOWN_SEC, $rl_scope );
		YM_Security::consume_rate_limit( 'question_day', DAY_IN_SECONDS, $rl_scope );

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

		$actor = self::resolve_actor( $request, $params );
		if ( ! $actor['user'] || (int) $actor['user']['id'] <= 0 ) {
			return new WP_Error( 'auth_required', 'ステータスの変更にはログインが必要です。', array( 'status' => 401 ) );
		}

		if ( ! self::is_record_owned_by_user( $q, $actor['user'], true ) ) {
			return new WP_Error( 'forbidden', 'ステータスの変更は作成者本人のみ可能です。', array( 'status' => 403 ) );
		}

		$updated = $wpdb->update( $t_q, array( 'is_closed' => $reopen ), array( 'id' => $qid ), array( '%d' ), array( '%d' ) );
		if ( false === $updated ) {
			error_log( '[yorimichi-map] toggle_close_question DB update failed: ' . (string) $wpdb->last_error );
			return new WP_Error( 'db_error', 'ステータスの更新に失敗しました。', array( 'status' => 500 ) );
		}
		return rest_ensure_response(
			array(
				'question_id' => $qid,
				'is_closed'   => (int) $reopen,
				'payload'     => self::rebuild_snapshot_json(),
				'mypage'      => self::build_user_mypage_data( $actor['user'] ),
			)
		);
	}

	/* ==========================================================================
	   おすすめスポット＆回答（Spots & Reports & Likes）
	   ========================================================================== */

	public static function create_or_merge_spot( WP_REST_Request $request ) {
		global $wpdb;
		$params = $request->get_json_params() ?: array();

		$hp = self::check_honeypot( $params );
		if ( is_wp_error( $hp ) ) {
			return $hp;
		}

		$cd_wait = YM_Security::get_rate_limit_retry_after( 'spot_cd', 1, YM_Config::RL_SPOT_COOLDOWN_SEC );
		if ( $cd_wait > 0 ) {
			return self::rate_limit_error( $cd_wait );
		}
		$day_wait = YM_Security::get_rate_limit_retry_after( 'spot_day', YM_Config::RL_SPOT_PER_DAY, DAY_IN_SECONDS );
		if ( $day_wait > 0 ) {
			return self::rate_limit_error( $day_wait, '本日のスポット投稿上限に達しました。' );
		}

		$existing_spot_id = absint( $params['existing_spot_id'] ?? 0 );
		$venue_id         = absint( $params['venue_id'] ?? 0 );
		$question_id      = absint( $params['question_id'] ?? 0 );
		$spot_type        = sanitize_key( (string) ( $params['spot_type'] ?? 'yorimichi' ) );
		$category         = YM_Config::normalize_category( (string) ( $params['category'] ?? 'ramen' ) );
		$time_slot        = YM_Config::normalize_time_slot( (string) ( $params['time_slot'] ?? 'anytime' ) );
		$place_name       = mb_substr( sanitize_text_field( (string) ( $params['place_name'] ?? '' ) ), 0, 120 );
		$address          = mb_substr( sanitize_text_field( (string) ( $params['address'] ?? '' ) ), 0, 200 );
		$business_hours   = mb_substr( sanitize_text_field( (string) ( $params['business_hours'] ?? '' ) ), 0, 250 );
		$google_place_id  = preg_replace( '#^places/#', '', sanitize_text_field( (string) ( $params['google_place_id'] ?? '' ) ) );
		$lat              = (float) ( $params['lat'] ?? 0 );
		$lng              = (float) ( $params['lng'] ?? 0 );
		$comment          = mb_substr( sanitize_textarea_field( (string) ( $params['comment'] ?? '' ) ), 0, 140 );
		$tags             = is_array( $params['tags'] ?? null ) ? YM_Config::normalize_tags( $params['tags'] ) : array();
		$extra_data       = self::sanitize_extra_json( $params['extra'] ?? array() );
		$image_url        = trim( (string) ( $params['image_url'] ?? '' ) );

		if ( '' !== $image_url && ! YM_Security::is_allowed_local_image_url( $image_url ) ) {
			return new WP_Error( 'invalid_image_url', '許可されていない画像URLです。', array( 'status' => 400 ) );
		}
		$image_status = YM_Config::IMAGE_STATUS_NONE;
		if ( '' !== $image_url ) {
			$approval_mode = (string) get_option( 'ym_image_approval_mode', 'instant' );
			$image_status  = ( 'manual' === $approval_mode ) ? YM_Config::IMAGE_STATUS_PENDING : YM_Config::IMAGE_STATUS_APPROVED;
		}

		$categories = array( $category );
		if ( ! empty( $params['categories'] ) && is_array( $params['categories'] ) ) {
			foreach ( $params['categories'] as $c ) {
				$categories[] = YM_Config::normalize_category( (string) $c );
			}
		} elseif ( ! empty( $extra_data['categories'] ) && is_array( $extra_data['categories'] ) ) {
			foreach ( $extra_data['categories'] as $c ) {
				$categories[] = YM_Config::normalize_category( (string) $c );
			}
		}
		$extra_data['categories'] = array_values( array_unique( $categories ) );

		if ( '' === $place_name || '' === $comment ) {
			return new WP_Error( 'invalid_input', 'お店の名前とコメントは必須です。', array( 'status' => 400 ) );
		}
		if ( YM_Security::is_spam_repeated_chars( $place_name . ' ' . $comment ) ) {
			return new WP_Error( 'spam_detected', '連続した文字が多すぎるため送信できませんでした。', array( 'status' => 400 ) );
		}

		// 新規スポットは実在確認（既存スポット選択 / Google Place ID / 地図座標タップ）を必須化し自由テキストスパムを防止
		if ( $existing_spot_id <= 0 && '' === $google_place_id && ( abs( $lat ) < 0.0001 || abs( $lng ) < 0.0001 ) ) {
			return new WP_Error( 'place_required', '地図上のピンまたは検索候補から実在する店舗・施設を選択してください。', array( 'status' => 400 ) );
		}

		// 新規登録時のエリア距離制限（会場20km以内 OR 主要駅・空港ハブ10km以内）
		if ( $existing_spot_id <= 0 && $venue_id > 0 && abs( $lat ) > 0.0001 && abs( $lng ) > 0.0001 ) {
			if ( ! YM_Security::is_within_allowed_area( $lat, $lng, $venue_id ) ) {
				return new WP_Error( 'outside_area', '選択された会場・主要駅周辺エリア（会場20km / 駅10km圏内）から離れすぎています。', array( 'status' => 400 ) );
			}
		}

		$actor    = self::resolve_actor( $request, $params );
		$ng_check = self::check_ng_words( array( $place_name, $comment, $actor['nickname'], $extra_data ) );
		if ( is_wp_error( $ng_check ) ) {
			return $ng_check;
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
			$sid                = (int) $target_spot['id'];
			$effective_place_id = '' !== $google_place_id ? $google_place_id : (string) ( $target_spot['google_place_id'] ?? '' );
			if ( '' !== $effective_place_id ) {
				$extra_data = self::enrich_spot_extra_from_place( $effective_place_id, $extra_data );
			}

			$wpdb->insert(
				$t_reports,
				array(
					'spot_id'          => $sid,
					'question_id'      => $question_id,
					'user_id'          => $actor['user_id'],
					'guest_token_hash' => $actor['guest_token_hash'],
					'post_anonymous'   => $actor['post_anonymous'],
					'image_url'        => $image_url,
					'image_status'     => $image_status,
					'comment'          => $comment,
					'extra_json'       => ! empty( $extra_data ) ? wp_json_encode( $extra_data, JSON_UNESCAPED_UNICODE ) : null,
					'nickname'         => $actor['nickname'],
					'created_at'       => current_time( 'mysql' ),
				)
			);

			$old_tags    = self::decode_json_assoc( $target_spot['tags_json'] ?? '' );
			$merged_tags = YM_Config::normalize_tags( array_merge( $old_tags, $tags ) );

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

			YM_Security::consume_rate_limit( 'spot_cd', YM_Config::RL_SPOT_COOLDOWN_SEC );
			YM_Security::consume_rate_limit( 'spot_day', DAY_IN_SECONDS );

			return rest_ensure_response(
				array(
					'spot_id' => $sid,
					'merged'  => true,
					'payload' => self::rebuild_snapshot_json(),
				)
			);
		}

		if ( '' !== $google_place_id ) {
			$extra_data = self::enrich_spot_extra_from_place( $google_place_id, $extra_data );
			if ( ! empty( $extra_data['full_business_hours'] ) ) {
				$business_hours = mb_substr( sanitize_text_field( (string) $extra_data['full_business_hours'] ), 0, 250 );
			}
		}

		$wpdb->insert(
			$t_spots,
			array(
				'venue_id'         => $venue_id,
				'user_id'          => $actor['user_id'],
				'guest_token_hash' => $actor['guest_token_hash'],
				'post_anonymous'   => $actor['post_anonymous'],
				'spot_type'        => $spot_type,
				'category'         => $category,
				'time_slot'        => $time_slot,
				'status'           => YM_Config::SPOT_STATUS_APPROVED,
				'tags_json'        => wp_json_encode( $tags ),
				'extra_json'       => ! empty( $extra_data ) ? wp_json_encode( $extra_data, JSON_UNESCAPED_UNICODE ) : null,
				'place_name'       => $place_name,
				'address'          => $address,
				'business_hours'   => $business_hours,
				'google_place_id'  => $google_place_id,
				'image_url'        => $image_url,
				'image_status'     => $image_status,
				'lat'              => $lat,
				'lng'              => $lng,
				'comment'          => $comment,
				'nickname'         => $actor['nickname'],
				'created_at'       => current_time( 'mysql' ),
			)
		);

		$sid = (int) $wpdb->insert_id;
		if ( $sid <= 0 ) {
			return new WP_Error( 'db_error', '保存に失敗しました。', array( 'status' => 500 ) );
		}
		if ( $question_id > 0 ) {
			$wpdb->insert(
				$t_reports,
				array(
					'spot_id'          => $sid,
					'question_id'      => $question_id,
					'user_id'          => $actor['user_id'],
					'guest_token_hash' => $actor['guest_token_hash'],
					'post_anonymous'   => $actor['post_anonymous'],
					'image_url'        => $image_url,
					'image_status'     => $image_status,
					'comment'          => $comment,
					'extra_json'       => ! empty( $extra_data ) ? wp_json_encode( $extra_data, JSON_UNESCAPED_UNICODE ) : null,
					'nickname'         => $actor['nickname'],
					'created_at'       => current_time( 'mysql' ),
				)
			);
		}

		YM_Security::consume_rate_limit( 'spot_cd', YM_Config::RL_SPOT_COOLDOWN_SEC );
		YM_Security::consume_rate_limit( 'spot_day', DAY_IN_SECONDS );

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
		$sid    = absint( $request['id'] );
		$params = $request->get_json_params() ?: array();

		$hp = self::check_honeypot( $params );
		if ( is_wp_error( $hp ) ) {
			return $hp;
		}

		$cd_wait = YM_Security::get_rate_limit_retry_after( 'report_cd', 1, YM_Config::RL_REPORT_COOLDOWN_SEC );
		if ( $cd_wait > 0 ) {
			return self::rate_limit_error( $cd_wait );
		}
		$day_wait = YM_Security::get_rate_limit_retry_after( 'report_day', YM_Config::RL_REPORT_PER_DAY, DAY_IN_SECONDS );
		if ( $day_wait > 0 ) {
			return self::rate_limit_error( $day_wait, '本日の追記レポ上限に達しました。' );
		}

		$question_id = absint( $params['question_id'] ?? 0 );
		$comment     = mb_substr( sanitize_textarea_field( (string) ( $params['comment'] ?? '' ) ), 0, 140 );
		$extra_data  = self::sanitize_extra_json( $params['extra'] ?? array() );
		$image_url   = trim( (string) ( $params['image_url'] ?? '' ) );

		if ( '' === $comment ) {
			return new WP_Error( 'invalid_input', 'コメントを入力してください。', array( 'status' => 400 ) );
		}
		if ( YM_Security::contains_url( $comment ) ) {
			return new WP_Error( 'url_forbidden', '追記レポにはURLやリンクを含めることはできません。', array( 'status' => 400 ) );
		}
		if ( YM_Security::is_spam_repeated_chars( $comment ) ) {
			return new WP_Error( 'spam_detected', '連続した文字が多すぎるため送信できませんでした。', array( 'status' => 400 ) );
		}
		if ( '' !== $image_url && ! YM_Security::is_allowed_local_image_url( $image_url ) ) {
			return new WP_Error( 'invalid_image_url', '許可されていない画像URLです。', array( 'status' => 400 ) );
		}

		$image_status = YM_Config::IMAGE_STATUS_NONE;
		if ( '' !== $image_url ) {
			$approval_mode = (string) get_option( 'ym_image_approval_mode', 'instant' );
			$image_status  = ( 'manual' === $approval_mode ) ? YM_Config::IMAGE_STATUS_PENDING : YM_Config::IMAGE_STATUS_APPROVED;
		}

		$actor    = self::resolve_actor( $request, $params );
		$ng_check = self::check_ng_words( array( $comment, $actor['nickname'], $extra_data ) );
		if ( is_wp_error( $ng_check ) ) {
			return $ng_check;
		}

		$spot_row = $wpdb->get_row(
			$wpdb->prepare( "SELECT id, user_id, guest_token_hash FROM {$wpdb->prefix}ym_spots WHERE id = %d AND is_hidden = 0", $sid ),
			ARRAY_A
		);
		if ( ! $spot_row ) {
			return new WP_Error( 'not_found', '対象のスポットが見つかりませんでした。', array( 'status' => 404 ) );
		}

		// スポット登録者本人は追加コメント不可（スポットの編集から内容を変更する）
		$is_spot_owner = ( (int) $actor['user_id'] > 0 && (int) $spot_row['user_id'] === (int) $actor['user_id'] )
			|| ( '' !== (string) $actor['guest_token_hash'] && (string) $spot_row['guest_token_hash'] === (string) $actor['guest_token_hash'] );
		if ( $is_spot_owner ) {
			return new WP_Error(
				'owner_cannot_report',
				'登録者本人は追加コメントを投稿できません。スポットの編集から内容を変更してください。',
				array( 'status' => 403 )
			);
		}

		// 1スポットにつき1ユーザー（または1ゲストトークン）あたり1回のみ投稿可能
		$t_reports      = $wpdb->prefix . 'ym_spot_reports';
		$already_exists = 0;
		if ( (int) $actor['user_id'] > 0 ) {
			$already_exists = (int) $wpdb->get_var(
				$wpdb->prepare(
					"SELECT id FROM {$t_reports} WHERE spot_id = %d AND user_id = %d AND is_hidden = 0 LIMIT 1",
					$sid,
					(int) $actor['user_id']
				)
			);
		} elseif ( '' !== (string) $actor['guest_token_hash'] ) {
			$already_exists = (int) $wpdb->get_var(
				$wpdb->prepare(
					"SELECT id FROM {$t_reports} WHERE spot_id = %d AND user_id = 0 AND guest_token_hash = %s AND is_hidden = 0 LIMIT 1",
					$sid,
					(string) $actor['guest_token_hash']
				)
			);
		}
		if ( $already_exists > 0 ) {
			return new WP_Error(
				'already_reported',
				'このスポットへの感想はすでに投稿済みです。マイページまたは詳細から編集してください。',
				array( 'status' => 409 )
			);
		}

		$inserted = $wpdb->insert(
			$t_reports,
			array(
				'spot_id'          => $sid,
				'question_id'      => $question_id,
				'user_id'          => (int) $actor['user_id'],
				'guest_token_hash' => (string) $actor['guest_token_hash'],
				'post_anonymous'   => (int) $actor['post_anonymous'],
				'image_url'        => $image_url,
				'image_status'     => $image_status,
				'comment'          => $comment,
				'extra_json'       => ! empty( $extra_data ) ? wp_json_encode( $extra_data, JSON_UNESCAPED_UNICODE ) : '',
				'nickname'         => (string) $actor['nickname'],
				'created_at'       => current_time( 'mysql' ),
			),
			array( '%d', '%d', '%d', '%s', '%d', '%s', '%s', '%s', '%s', '%s', '%s' )
		);
		if ( false === $inserted || (int) $wpdb->insert_id <= 0 ) {
			error_log( '[yorimichi-map] add_spot_report DB insert failed: ' . (string) $wpdb->last_error );
			return new WP_Error( 'db_error', 'コメントの保存に失敗しました。しばらくしてからもう一度お試しください。', array( 'status' => 500 ) );
		}

		YM_Security::consume_rate_limit( 'report_cd', YM_Config::RL_REPORT_COOLDOWN_SEC );
		YM_Security::consume_rate_limit( 'report_day', DAY_IN_SECONDS );

		return rest_ensure_response(
			array(
				'payload' => self::rebuild_snapshot_json(),
				'mypage'  => $actor['user'] ? self::build_user_mypage_data( $actor['user'] ) : null,
			)
		);
	}

	public static function like_spot( WP_REST_Request $request ) {
		global $wpdb;
		$user = YM_Security::get_current_user_row( $request );
		if ( ! $user ) {
			return new WP_Error( 'auth_required', '「いいね」を押すにはログイン（無料・ニックネームのみ）が必要です。', array( 'status' => 401 ) );
		}

		$sid     = absint( $request['id'] );
		$uid     = (int) $user['id'];
		$t_spots = $wpdb->prefix . 'ym_spots';
		$t_likes = $wpdb->prefix . 'ym_likes';

		$spot_exists = (int) $wpdb->get_var(
			$wpdb->prepare( "SELECT id FROM {$t_spots} WHERE id = %d AND is_hidden = 0", $sid )
		);
		if ( $spot_exists <= 0 ) {
			return new WP_Error( 'not_found', '対象のスポットが見つかりませんでした。', array( 'status' => 404 ) );
		}

		$exists = (int) $wpdb->get_var(
			$wpdb->prepare(
				"SELECT id FROM {$t_likes} WHERE user_id = %d AND target_type = 'spot' AND target_id = %d",
				$uid,
				$sid
			)
		);

		$liked = false;
		if ( $exists > 0 ) {
			$deleted = $wpdb->delete( $t_likes, array( 'id' => $exists ), array( '%d' ) );
			if ( $deleted ) {
				$wpdb->query( $wpdb->prepare( "UPDATE {$t_spots} SET likes_count = GREATEST(0, likes_count - 1) WHERE id = %d", $sid ) );
			}
			$liked = false;
		} else {
			$inserted = $wpdb->query(
				$wpdb->prepare(
					"INSERT IGNORE INTO {$t_likes} (user_id, target_type, target_id, created_at) VALUES (%d, 'spot', %d, %s)",
					$uid,
					$sid,
					current_time( 'mysql' )
				)
			);
			if ( $inserted ) {
				$wpdb->query( $wpdb->prepare( "UPDATE {$t_spots} SET likes_count = likes_count + 1 WHERE id = %d", $sid ) );
			}
			$liked = true;
		}

		$payload = self::rebuild_snapshot_json();
		$cnt     = (int) $wpdb->get_var( $wpdb->prepare( "SELECT likes_count FROM {$t_spots} WHERE id = %d", $sid ) );
		return rest_ensure_response(
			array(
				'likes_count' => $cnt,
				'liked'       => $liked,
				'payload'     => $payload,
			)
		);
	}

	private static function toggle_user_spot_mark( WP_REST_Request $request, string $target_type ) {
		global $wpdb;
		$user = YM_Security::get_current_user_row( $request );
		if ( ! $user ) {
			return new WP_Error( 'auth_required', 'ログインが必要です。', array( 'status' => 401 ) );
		}
		$sid     = absint( $request['id'] );
		$uid     = (int) $user['id'];
		$t_likes = $wpdb->prefix . 'ym_likes';

		$spot_row = $wpdb->get_row(
			$wpdb->prepare( "SELECT id FROM {$wpdb->prefix}ym_spots WHERE id = %d AND is_hidden = 0", $sid ),
			ARRAY_A
		);
		if ( ! $spot_row ) {
			return new WP_Error( 'not_found', '対象のスポットが見つかりませんでした。', array( 'status' => 404 ) );
		}

		$match_types = ( 'spot_saved' === $target_type ) ? array( 'spot_saved', 'wishlist' ) : array( $target_type );
		$placeholders = implode( ',', array_fill( 0, count( $match_types ), '%s' ) );
		$exists = (int) $wpdb->get_var(
			$wpdb->prepare(
				"SELECT COUNT(*) FROM {$t_likes} WHERE user_id = %d AND target_type IN ({$placeholders}) AND target_id = %d",
				array_merge( array( $uid ), $match_types, array( $sid ) )
			)
		);

		$active = false;
		if ( $exists > 0 ) {
			$wpdb->query(
				$wpdb->prepare(
					"DELETE FROM {$t_likes} WHERE user_id = %d AND target_type IN ({$placeholders}) AND target_id = %d",
					array_merge( array( $uid ), $match_types, array( $sid ) )
				)
			);
			$active = false;
		} else {
			$wpdb->query(
				$wpdb->prepare(
					"INSERT IGNORE INTO {$t_likes} (user_id, target_type, target_id, created_at) VALUES (%d, %s, %d, %s)",
					$uid,
					$target_type,
					$sid,
					current_time( 'mysql' )
				)
			);
			$active = true;
		}

		$saved_ids = array_map(
			'intval',
			(array) $wpdb->get_col(
				$wpdb->prepare(
					"SELECT DISTINCT target_id FROM {$t_likes} WHERE user_id = %d AND target_type IN ('spot_saved', 'wishlist')",
					$uid
				)
			)
		);

		return rest_ensure_response(
			array(
				'spot_id'        => $sid,
				'active'         => $active,
				'saved'          => $active,
				'saved_spot_ids' => $saved_ids,
				'type'           => $target_type,
			)
		);
	}

	public static function bookmark_spot( WP_REST_Request $request ) {
		return self::toggle_user_spot_mark( $request, 'spot_saved' );
	}

	public static function visit_spot( WP_REST_Request $request ) {
		return self::toggle_user_spot_mark( $request, 'visited' );
	}

	/* ==========================================================================
	   旅のしおり（Shiori）
	   ========================================================================== */

	/**
	 * 共通の所有者判定ヘルパー（Phase 2: user_id ベース統一）
	 * ログイン時は user_id の厳密一致を正とし、未バックフィル旧データ（user_id === 0）のみ互換フォールバックを許可する。
	 */
	private static function is_record_owned_by_user(
		array $record,
		?array $user,
		bool $allow_admin = true,
		?WP_REST_Request $request = null,
		bool $allow_guest_token = false
	): bool {
		if ( $allow_admin && current_user_can( 'manage_options' ) ) {
			return true;
		}
		if ( $user && (int) ( $user['id'] ?? 0 ) > 0 ) {
			$uid     = (int) $user['id'];
			$rec_uid = (int) ( $record['user_id'] ?? 0 );
			if ( 0 === $rec_uid && ! empty( $record['owner_user_id'] ) ) {
				$rec_uid = (int) $record['owner_user_id'];
			}
			if ( $rec_uid > 0 ) {
				return $rec_uid === $uid;
			}
			// 旧データ互換（user_id = 0 の未バックフィル行のみ）
			$uname = (string) ( $user['username'] ?? '' );
			if ( '' !== $uname ) {
				if ( array_key_exists( 'owner_username', $record ) ) {
					if ( empty( $record['is_guest'] ) && 'ゲスト遠征民' !== (string) $record['owner_username'] && (string) $record['owner_username'] === $uname ) {
						return true;
					}
				} elseif ( array_key_exists( 'nickname', $record ) && (string) $record['nickname'] === $uname ) {
					return true;
				}
			}
		}
		if ( $allow_guest_token && $request && ! empty( $record['guest_token_hash'] ) ) {
			$guest_raw = YM_Security::extract_guest_token( $request );
			if ( '' !== $guest_raw && YM_Security::verify_guest_token( $guest_raw, (string) $record['guest_token_hash'] ) ) {
				return true;
			}
		}
		return false;
	}

	private static function can_request_edit_plan_row( array $existing, WP_REST_Request $request, array $actor ): bool {
		if ( $actor['user'] && ! empty( $actor['user']['is_official'] ) ) {
			return true;
		}
		return self::is_record_owned_by_user(
			$existing,
			$actor['user'] ?? null,
			true,
			$request,
			! empty( $existing['is_guest'] )
		);
	}

	public static function save_shiori( WP_REST_Request $request ) {
		global $wpdb;
		$params = $request->get_json_params() ?: array();

		$hp = self::check_honeypot( $params );
		if ( is_wp_error( $hp ) ) {
			return $hp;
		}

		$share_code = sanitize_text_field( (string) ( $params['share_code'] ?? '' ) );
		$is_create  = ( '' === $share_code );

		if ( $is_create ) {
			if ( ! YM_Security::is_rate_limit_ok( 'shiori_cd', 1, YM_Config::RL_SHIORI_COOLDOWN_SEC ) ) {
				return new WP_Error( 'rate_limited', '少し時間を空けてから作成してください。', array( 'status' => 429 ) );
			}
			if ( ! YM_Security::is_rate_limit_ok( 'shiori_create_day', YM_Config::RL_SHIORI_CREATE_PER_DAY, DAY_IN_SECONDS ) ) {
				return new WP_Error( 'rate_limited', '本日の新規しおり作成上限に達しました。', array( 'status' => 429 ) );
			}
		}
		if ( ! YM_Security::is_rate_limit_ok( 'shiori_day', YM_Config::RL_SHIORI_PER_DAY, DAY_IN_SECONDS ) ) {
			return new WP_Error( 'rate_limited', '本日のしおり保存上限に達しました。', array( 'status' => 429 ) );
		}

		$title      = mb_substr( sanitize_text_field( (string) ( $params['title'] ?? '遠征しおり' ) ), 0, 80 );
		$venue_id   = absint( $params['venue_id'] ?? 0 );
		$start_raw  = trim( sanitize_text_field( (string) ( $params['start_date'] ?? '' ) ) );
		$start_date = '';
		if ( preg_match( '/^(\d{4})-(\d{2})-(\d{2})$/', $start_raw, $dm ) && checkdate( (int) $dm[2], (int) $dm[3], (int) $dm[1] ) ) {
			$start_date = $start_raw;
		}
		$days_count = max( 1, min( YM_Config::SHIORI_MAX_DAYS, absint( $params['days_count'] ?? 1 ) ) );
		$note       = mb_substr( sanitize_textarea_field( (string) ( $params['note'] ?? '' ) ), 0, 500 );
		$items      = is_array( $params['items'] ?? null ) ? array_slice( $params['items'], 0, YM_Config::SHIORI_MAX_ITEMS ) : array();
		$extra_data = self::sanitize_extra_json( $params['extra'] ?? array() );
		if ( ! empty( $params['also_local_food'] ) ) {
			$extra_data['also_local_food'] = true;
		}

		// 参加公演日（live_dates）のバリデーション・サニタイズ
		$raw_live_dates = null;
		if ( isset( $params['live_dates'] ) && is_array( $params['live_dates'] ) ) {
			$raw_live_dates = $params['live_dates'];
		} elseif ( isset( $extra_data['live_dates'] ) && is_array( $extra_data['live_dates'] ) ) {
			$raw_live_dates = $extra_data['live_dates'];
		}
		if ( is_array( $raw_live_dates ) ) {
			$clean_live_dates = array();
			foreach ( $raw_live_dates as $ld ) {
				$ld_str = trim( sanitize_text_field( (string) $ld ) );
				if ( preg_match( '/^(\d{4})-(\d{2})-(\d{2})$/', $ld_str, $lm ) && checkdate( (int) $lm[2], (int) $lm[3], (int) $lm[1] ) ) {
					$clean_live_dates[] = $ld_str;
				}
			}
			$clean_live_dates = array_values( array_unique( $clean_live_dates ) );
			sort( $clean_live_dates );
			$clean_live_dates = array_slice( $clean_live_dates, 0, YM_Config::SHIORI_MAX_DAYS );
			if ( ! empty( $clean_live_dates ) ) {
				$extra_data['live_dates'] = $clean_live_dates;
			} else {
				unset( $extra_data['live_dates'] );
			}
		}

		$actor    = self::resolve_actor( $request, $params );
		$ng_check = self::check_ng_words( array( $title, $note, $actor['nickname'], $items, $extra_data ) );
		if ( is_wp_error( $ng_check ) ) {
			return $ng_check;
		}

		// ホテル等プライベート地点：本人用に正確座標を保持しつつ、公開マスク用のぼかし座標も併せて算出・保存する
		if ( ! empty( $extra_data['private_spots'] ) && is_array( $extra_data['private_spots'] ) ) {
			$normalized_list = array();
			foreach ( array_slice( $extra_data['private_spots'], 0, 20 ) as $ps ) {
				if ( ! is_array( $ps ) ) {
					continue;
				}
				$ptype = sanitize_key( (string) ( $ps['type'] ?? 'other' ) );
				$plat  = (float) ( $ps['lat'] ?? 0 );
				$plng  = (float) ( $ps['lng'] ?? 0 );
				if ( in_array( $ptype, array( 'hotel', 'lodging' ), true ) && abs( $plat ) > 0.0001 && abs( $plng ) > 0.0001 ) {
					$blurred           = self::blur_private_hotel_location( $plat, $plng, $venue_id );
					$ps['blurred_lat'] = $blurred['lat'];
					$ps['blurred_lng'] = $blurred['lng'];
					$ps['hub_label']   = $blurred['label'];
				}
				$normalized_list[] = $ps;
			}
			$extra_data['private_spots'] = $normalized_list;
		}

		$is_guest   = $actor['user'] ? 0 : 1;
		$owner_uid  = $actor['user_id'];
		$owner_name = $actor['user'] ? ( (string) ( $actor['user']['display_name'] ?: $actor['user']['username'] ) ) : 'ゲスト遠征民';
		// 未ログイン（ゲスト）作成のしおりは公開のみ許可し、非公開管理は10秒登録後に解放する
		$is_public  = $is_guest ? 1 : ( ! empty( $params['is_public'] ) ? 1 : 0 );

		$t_plans = $wpdb->prefix . 'ym_plans';
		$t_items = $wpdb->prefix . 'ym_plan_items';
		$now     = current_time( 'mysql' );

		$existing = null;
		if ( '' !== $share_code ) {
			$existing = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$t_plans} WHERE share_code = %s", $share_code ), ARRAY_A );
		}

		$final_owner_uid = $owner_uid;

		if ( $existing ) {
			if ( ! self::can_request_edit_plan_row( $existing, $request, $actor ) ) {
				return new WP_Error( 'forbidden', 'このしおりを編集する権限がありません。「コピーして使う」で自分用のしおりを作成してください。', array( 'status' => 403 ) );
			}

			$existing_uid      = (int) ( $existing['owner_user_id'] ?? 0 );
			$existing_is_guest = ! empty( $existing['is_guest'] );
			$guest_raw         = YM_Security::extract_guest_token( $request );
			$matches_guest     = $existing_is_guest && '' !== $guest_raw && ! empty( $existing['guest_token_hash'] )
				&& YM_Security::verify_guest_token( $guest_raw, (string) $existing['guest_token_hash'] );
			$is_actual_owner   = $actor['user'] && (
				$existing_uid === $owner_uid
				|| $matches_guest
				|| ( 0 === $existing_uid && ! $existing_is_guest && 'ゲスト遠征民' !== (string) ( $existing['owner_username'] ?? '' ) && (string) $existing['owner_username'] === (string) $actor['user']['username'] )
			);

			if ( $is_actual_owner ) {
				$final_owner_uid = $owner_uid;
				$save_guest_hash = '' !== $actor['guest_token_hash'] ? $actor['guest_token_hash'] : (string) $existing['guest_token_hash'];
				$save_is_guest   = 0;
				$save_owner_name = $owner_name;
				$save_official   = $actor['is_official'];
				$save_is_public  = ! empty( $params['is_public'] ) ? 1 : 0;
			} else {
				$final_owner_uid = $existing_uid;
				$save_guest_hash = (string) $existing['guest_token_hash'];
				$save_is_guest   = $existing_is_guest ? 1 : 0;
				$save_owner_name = (string) $existing['owner_username'];
				$save_official   = (int) ( $existing['is_official'] ?? 0 );
				$save_is_public  = $existing_is_guest ? 1 : ( ! empty( $params['is_public'] ) ? 1 : 0 );
			}

			$plan_id = (int) $existing['id'];
			$wpdb->query( 'START TRANSACTION' );
			$upd_res = $wpdb->update(
				$t_plans,
				array(
					'owner_user_id'    => $final_owner_uid,
					'guest_token_hash' => $save_guest_hash,
					'is_guest'         => $save_is_guest,
					'owner_username'   => $save_owner_name,
					'venue_id'         => $venue_id,
					'title'            => $title,
					'start_date'       => $start_date,
					'days_count'       => $days_count,
					'is_public'        => $save_is_public,
					'is_official'      => $save_official,
					'note'             => $note,
					'extra_json'       => ! empty( $extra_data ) ? wp_json_encode( $extra_data, JSON_UNESCAPED_UNICODE ) : null,
					'updated_at'       => $now,
				),
				array( 'id' => $plan_id )
			);
			$del_res = $wpdb->delete( $t_items, array( 'plan_id' => $plan_id ), array( '%d' ) );
			if ( false === $upd_res || false === $del_res ) {
				$wpdb->query( 'ROLLBACK' );
				return new WP_Error( 'save_failed', 'しおりの保存に失敗しました。', array( 'status' => 500 ) );
			}
		} else {
			$share_code = wp_generate_password( 10, false, false );
			$guest_id   = $is_guest ? ( 'KARI-' . wp_rand( 1000, 9999 ) ) : '';
			$wpdb->query( 'START TRANSACTION' );
			$ins_res = $wpdb->insert(
				$t_plans,
				array(
					'share_code'       => $share_code,
					'user_id'          => $owner_uid,
					'owner_user_id'    => $owner_uid,
					'guest_id'         => $guest_id,
					'guest_token_hash' => $actor['guest_token_hash'],
					'is_guest'         => $is_guest,
					'owner_username'   => $owner_name,
					'venue_id'         => $venue_id,
					'title'            => $title,
					'start_date'       => $start_date,
					'days_count'       => $days_count,
					'is_public'        => $is_public,
					'is_official'      => $actor['is_official'],
					'note'             => $note,
					'extra_json'       => ! empty( $extra_data ) ? wp_json_encode( $extra_data, JSON_UNESCAPED_UNICODE ) : null,
					'created_at'       => $now,
					'updated_at'       => $now,
				)
			);
			$plan_id = (int) $wpdb->insert_id;
			if ( false === $ins_res || $plan_id <= 0 ) {
				$wpdb->query( 'ROLLBACK' );
				return new WP_Error( 'save_failed', 'しおりの作成に失敗しました。', array( 'status' => 500 ) );
			}
		}

		$seen_candidate_spot_ids = array();
		foreach ( $items as $idx => $it ) {
			if ( ! is_array( $it ) ) {
				continue;
			}
			$norm = self::normalize_plan_item_for_db( $it, $days_count, $start_date );
			if ( 'candidate' === $norm['status'] && $norm['spot_id'] > 0 ) {
				if ( isset( $seen_candidate_spot_ids[ $norm['spot_id'] ] ) ) {
					continue;
				}
				$seen_candidate_spot_ids[ $norm['spot_id'] ] = true;
			}
			$item_res = $wpdb->insert(
				$t_items,
				array(
					'plan_id'          => $plan_id,
					'item_type'        => $norm['item_type'],
					'status'           => $norm['status'],
					'spot_id'          => $norm['spot_id'],
					'day_number'       => $norm['day_number'],
					'target_date'      => $norm['target_date'],
					'time_slot'        => $norm['time_slot'],
					'custom_time'      => $norm['custom_time'],
					'end_time'         => $norm['end_time'],
					'duration_minutes' => $norm['duration_minutes'],
					'custom_title'     => $norm['custom_title'],
					'memo'             => $norm['memo'],
					'place_json'       => $norm['place_json'],
					'sort_order'       => (int) $idx,
				)
			);
			if ( false === $item_res ) {
				$wpdb->query( 'ROLLBACK' );
				return new WP_Error( 'save_failed', 'しおりの予定データの保存に失敗しました。', array( 'status' => 500 ) );
			}
		}

		$wpdb->query( 'COMMIT' );

		if ( $is_create ) {
			YM_Security::consume_rate_limit( 'shiori_cd', YM_Config::RL_SHIORI_COOLDOWN_SEC );
			YM_Security::consume_rate_limit( 'shiori_create_day', DAY_IN_SECONDS );
		}
		YM_Security::consume_rate_limit( 'shiori_day', DAY_IN_SECONDS );

		$plan_data = self::fetch_plan_with_items( $share_code );
		if ( $plan_data ) {
			YM_Snapshot_Cache::delete_shiori_json( $share_code );
			$plan_data['can_edit']      = true;
			$plan_data['owner_user_id'] = (int) $final_owner_uid;
		}

		return rest_ensure_response(
			array(
				'plan'    => $plan_data,
				'payload' => self::rebuild_snapshot_json(),
			)
		);
	}

	public static function duplicate_shiori( WP_REST_Request $request ) {
		global $wpdb;
		if ( ! YM_Security::is_rate_limit_ok( 'shiori_cd', 1, YM_Config::RL_SHIORI_COOLDOWN_SEC ) ) {
			return new WP_Error( 'rate_limited', '少し時間を空けてから作成してください。', array( 'status' => 429 ) );
		}
		if ( ! YM_Security::is_rate_limit_ok( 'shiori_create_day', YM_Config::RL_SHIORI_CREATE_PER_DAY, DAY_IN_SECONDS ) ) {
			return new WP_Error( 'rate_limited', '本日の新規しおり作成上限に達しました。', array( 'status' => 429 ) );
		}
		if ( ! YM_Security::is_rate_limit_ok( 'shiori_day', YM_Config::RL_SHIORI_PER_DAY, DAY_IN_SECONDS ) ) {
			return new WP_Error( 'rate_limited', '本日のしおり保存上限に達しました。', array( 'status' => 429 ) );
		}

		$code   = sanitize_text_field( (string) $request['code'] );
		$source = self::fetch_plan_with_items( $code );
		if ( ! $source ) {
			return new WP_Error( 'not_found', 'コピー元のしおりが見つかりませんでした。', array( 'status' => 404 ) );
		}

		$actor          = self::resolve_actor( $request, array() );
		$is_guest       = $actor['user'] ? 0 : 1;
		$owner_uid      = $actor['user_id'];
		$owner_name     = $actor['user'] ? ( (string) ( $actor['user']['display_name'] ?: $actor['user']['username'] ) ) : 'ゲスト遠征民';
		$t_plans        = $wpdb->prefix . 'ym_plans';
		$t_items        = $wpdb->prefix . 'ym_plan_items';
		$now            = current_time( 'mysql' );
		$new_share_code = wp_generate_password( 10, false, false );
		$new_guest_id   = $is_guest ? ( 'KARI-' . wp_rand( 1000, 9999 ) ) : '';
		$new_title      = mb_substr( $source['title'] . '（コピー）', 0, 80 );

		$wpdb->query( 'START TRANSACTION' );
		$ins_res = $wpdb->insert(
			$t_plans,
			array(
				'share_code'       => $new_share_code,
				'user_id'          => $owner_uid,
				'owner_user_id'    => $owner_uid,
				'guest_id'         => $new_guest_id,
				'guest_token_hash' => $actor['guest_token_hash'],
				'is_guest'         => $is_guest,
				'owner_username'   => $owner_name,
				'venue_id'         => (int) $source['venue_id'],
				'title'            => $new_title,
				'start_date'       => (string) ( $source['start_date'] ?? '' ),
				'days_count'       => max( 1, (int) ( $source['days_count'] ?? 1 ) ),
				'is_public'        => $is_guest ? 1 : 0,
				'is_official'      => $actor['is_official'],
				'note'             => (string) ( $source['note'] ?? '' ),
				'extra_json'       => ! empty( $source['extra'] ) ? wp_json_encode( $source['extra'], JSON_UNESCAPED_UNICODE ) : null,
				'created_at'       => $now,
				'updated_at'       => $now,
			)
		);
		$new_plan_id = (int) $wpdb->insert_id;
		if ( false === $ins_res || $new_plan_id <= 0 ) {
			$wpdb->query( 'ROLLBACK' );
			return new WP_Error( 'save_failed', 'しおりのコピーに失敗しました。', array( 'status' => 500 ) );
		}

		$copy_days               = max( 1, (int) ( $source['days_count'] ?? 1 ) );
		$copy_date               = (string) ( $source['start_date'] ?? '' );
		$seen_candidate_spot_ids = array();
		foreach ( ( $source['items'] ?? array() ) as $idx => $it ) {
			if ( ! is_array( $it ) ) {
				continue;
			}
			$norm = self::normalize_plan_item_for_db( $it, $copy_days, $copy_date );
			if ( 'candidate' === $norm['status'] && $norm['spot_id'] > 0 ) {
				if ( isset( $seen_candidate_spot_ids[ $norm['spot_id'] ] ) ) {
					continue;
				}
				$seen_candidate_spot_ids[ $norm['spot_id'] ] = true;
			}
			$item_res = $wpdb->insert(
				$t_items,
				array(
					'plan_id'          => $new_plan_id,
					'item_type'        => $norm['item_type'],
					'status'           => $norm['status'],
					'spot_id'          => $norm['spot_id'],
					'day_number'       => $norm['day_number'],
					'target_date'      => $norm['target_date'],
					'time_slot'        => $norm['time_slot'],
					'custom_time'      => $norm['custom_time'],
					'end_time'         => $norm['end_time'],
					'duration_minutes' => $norm['duration_minutes'],
					'custom_title'     => $norm['custom_title'],
					'memo'             => $norm['memo'],
					'place_json'       => $norm['place_json'],
					'sort_order'       => (int) $idx,
				)
			);
			if ( false === $item_res ) {
				$wpdb->query( 'ROLLBACK' );
				return new WP_Error( 'save_failed', 'しおり予定のコピーに失敗しました。', array( 'status' => 500 ) );
			}
		}

		$wpdb->query( 'COMMIT' );

		YM_Security::consume_rate_limit( 'shiori_cd', YM_Config::RL_SHIORI_COOLDOWN_SEC );
		YM_Security::consume_rate_limit( 'shiori_create_day', DAY_IN_SECONDS );
		YM_Security::consume_rate_limit( 'shiori_day', DAY_IN_SECONDS );

		$plan_data = self::fetch_plan_with_items( $new_share_code );
		if ( $plan_data ) {
			$plan_data['can_edit']      = true;
			$plan_data['owner_user_id'] = (int) $owner_uid;
		}

		return rest_ensure_response(
			array(
				'plan'    => $plan_data,
				'payload' => self::rebuild_snapshot_json(),
			)
		);
	}

	public static function get_shiori( WP_REST_Request $request ) {
		global $wpdb;
		$code    = sanitize_text_field( (string) $request['code'] );
		$t_plans = $wpdb->prefix . 'ym_plans';
		$db_row  = $wpdb->get_row(
			$wpdb->prepare(
				"SELECT id, owner_user_id, owner_username, is_guest, is_public, guest_token_hash FROM {$t_plans} WHERE share_code = %s AND is_hidden = 0",
				$code
			),
			ARRAY_A
		);
		if ( ! $db_row ) {
			return new WP_Error( 'not_found', '指定されたしおりが見つかりませんでした。', array( 'status' => 404 ) );
		}

		$actor    = self::resolve_actor( $request, array() );
		$can_edit = self::can_request_edit_plan_row( $db_row, $request, $actor );

		$plan = self::fetch_plan_with_items( $code );
		if ( ! $plan ) {
			return new WP_Error( 'not_found', '指定されたしおりが見つかりませんでした。', array( 'status' => 404 ) );
		}
		YM_Snapshot_Cache::delete_shiori_json( $code );
		if ( ! $can_edit ) {
			$plan = self::mask_plan_private_locations_for_public( $plan );
		}
		$plan['can_edit'] = $can_edit;
		return rest_ensure_response( array( 'plan' => $plan ) );
	}

	private static function is_private_lodging_text( string $text ): bool {
		$t = mb_strtolower( trim( $text ) );
		if ( '' === $t ) {
			return false;
		}
		foreach ( array( 'ホテル', '旅館', '宿', 'ゲストハウス', 'カプセル', 'hotel', 'inn', 'hostel', 'lodging' ) as $kw ) {
			if ( false !== mb_strpos( $t, $kw ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * 他人・未ログイン閲覧用にしおり内のホテル等プライベート地点をぼかし・マスクする
	 */
	public static function mask_plan_private_locations_for_public( array $plan ): array {
		$venue_id = absint( $plan['venue_id'] ?? 0 );
		if ( ! empty( $plan['extra']['private_spots'] ) && is_array( $plan['extra']['private_spots'] ) ) {
			$masked_spots = array();
			foreach ( $plan['extra']['private_spots'] as $ps ) {
				if ( ! is_array( $ps ) ) {
					continue;
				}
				$ptype = sanitize_key( (string) ( $ps['type'] ?? 'other' ) );
				$is_lodging = in_array( $ptype, array( 'hotel', 'lodging' ), true ) || self::is_private_lodging_text( (string) ( $ps['name'] ?? '' ) );
				if ( $is_lodging ) {
					$plat = (float) ( $ps['lat'] ?? 0 );
					$plng = (float) ( $ps['lng'] ?? 0 );
					if ( ! empty( $ps['blurred_lat'] ) && ! empty( $ps['blurred_lng'] ) ) {
						$ps['lat'] = (float) $ps['blurred_lat'];
						$ps['lng'] = (float) $ps['blurred_lng'];
					} elseif ( abs( $plat ) > 0.0001 && abs( $plng ) > 0.0001 ) {
						$blurred         = self::blur_private_hotel_location( $plat, $plng, $venue_id );
						$ps['lat']       = $blurred['lat'];
						$ps['lng']       = $blurred['lng'];
						$ps['hub_label'] = $blurred['label'];
					}
					$ps['name']       = (string) ( $ps['hub_label'] ?? '宿泊エリア（周辺）' );
					$ps['is_blurred'] = true;
				}
				unset( $ps['blurred_lat'], $ps['blurred_lng'] );
				$masked_spots[] = $ps;
			}
			$plan['extra']['private_spots'] = $masked_spots;
		}
		if ( ! empty( $plan['items'] ) && is_array( $plan['items'] ) ) {
			foreach ( $plan['items'] as &$it ) {
				if ( ! is_array( $it ) || absint( $it['spot_id'] ?? 0 ) > 0 || empty( $it['place'] ) || ! is_array( $it['place'] ) ) {
					continue;
				}
				$pname = (string) ( $it['place']['place_name'] ?? '' );
				$title = (string) ( $it['custom_title'] ?? '' );
				if ( self::is_private_lodging_text( $pname ) || self::is_private_lodging_text( $title ) ) {
					$plat = (float) ( $it['place']['lat'] ?? 0 );
					$plng = (float) ( $it['place']['lng'] ?? 0 );
					if ( abs( $plat ) > 0.0001 && abs( $plng ) > 0.0001 ) {
						$blurred = self::blur_private_hotel_location( $plat, $plng, $venue_id );
						$it['place']['lat']        = $blurred['lat'];
						$it['place']['lng']        = $blurred['lng'];
						$it['place']['place_name'] = $blurred['label'];
					} else {
						$it['place']['place_name'] = '宿泊エリア（周辺）';
					}
					$it['place']['address']         = '';
					$it['place']['google_place_id'] = '';
					$it['place']['is_blurred']      = true;
					if ( self::is_private_lodging_text( $title ) ) {
						$it['custom_title'] = '宿泊先（周辺エリア）';
					}
				}
			}
			unset( $it );
		}
		return $plan;
	}

	private static function normalize_plan_item_for_db( array $it, int $days_count, string $default_date ): array {
		$spot_id      = absint( $it['spot_id'] ?? 0 );
		$raw_type     = sanitize_key( (string) ( $it['item_type'] ?? '' ) );
		$raw_status   = sanitize_key( (string) ( $it['status'] ?? '' ) );
		$custom_time  = sanitize_text_field( (string) ( $it['custom_time'] ?? '' ) );
		$end_time     = sanitize_text_field( (string) ( $it['end_time'] ?? '' ) );
		$custom_title = mb_substr( sanitize_text_field( (string) ( $it['custom_title'] ?? '' ) ), 0, 120 );
		$trimmed_ttl  = trim( $custom_title );

		$status = ( 'candidate' === $raw_status || 'candidate' === $raw_type || '' === trim( $custom_time ) )
			? 'candidate'
			: 'scheduled';

		if ( 'candidate' === $status ) {
			$custom_time = '';
			$end_time    = '';
		}

		if ( $spot_id > 0 ) {
			$item_type = 'spot';
		} elseif ( 'グッズ受け取り' === $trimmed_ttl ) {
			$item_type = 'goods';
		} elseif ( in_array( $raw_type, array( 'live', 'official' ), true ) || str_ends_with( $trimmed_ttl, '開場' ) || str_ends_with( $trimmed_ttl, '開演' ) ) {
			$item_type = 'live';
		} else {
			$item_type = 'custom';
		}

		$place_json = null;
		$raw_place  = ( isset( $it['place'] ) && is_array( $it['place'] ) ) ? $it['place'] : null;
		if ( 0 === $spot_id && $raw_place ) {
			$clean_place = array(
				'place_name'      => mb_substr( sanitize_text_field( (string) ( $raw_place['place_name'] ?? '' ) ), 0, 150 ),
				'address'         => mb_substr( sanitize_text_field( (string) ( $raw_place['address'] ?? '' ) ), 0, 255 ),
				'business_hours'  => mb_substr( sanitize_text_field( (string) ( $raw_place['business_hours'] ?? '' ) ), 0, 255 ),
				'google_place_id' => mb_substr( sanitize_text_field( (string) ( $raw_place['google_place_id'] ?? '' ) ), 0, 120 ),
				'lat'             => (float) ( $raw_place['lat'] ?? 0 ),
				'lng'             => (float) ( $raw_place['lng'] ?? 0 ),
			);
			if ( '' !== $clean_place['place_name'] || 0.0 !== $clean_place['lat'] || 0.0 !== $clean_place['lng'] ) {
				$place_json = wp_json_encode( $clean_place, JSON_UNESCAPED_UNICODE );
			}
		}

		return array(
			'item_type'        => $item_type,
			'status'           => $status,
			'spot_id'          => $spot_id,
			'day_number'       => max( 1, min( max( 1, $days_count ), absint( $it['day_number'] ?? 1 ) ) ),
			'target_date'      => sanitize_text_field( (string) ( $it['target_date'] ?? $default_date ) ),
			'time_slot'        => sanitize_key( (string) ( $it['time_slot'] ?? 'anytime' ) ),
			'custom_time'      => $custom_time,
			'end_time'         => $end_time,
			'duration_minutes' => max( 15, min( 720, absint( $it['duration_minutes'] ?? 60 ) ) ),
			'custom_title'     => $custom_title,
			'memo'             => mb_substr( sanitize_text_field( (string) ( $it['memo'] ?? '' ) ), 0, 200 ),
			'place_json'       => $place_json,
		);
	}

	public static function delete_shiori( WP_REST_Request $request ) {
		global $wpdb;
		$is_admin = current_user_can( 'manage_options' );
		$actor    = self::resolve_actor( $request, array() );
		$user     = $actor['user'];
		if ( ! $is_admin && ! $user && '' === (string) $actor['guest_token_hash'] ) {
			return new WP_Error( 'auth_required', 'しおりを削除する権限を確認できませんでした。', array( 'status' => 401 ) );
		}

		$plan_id = absint( $request['id'] );
		$t_plans = $wpdb->prefix . 'ym_plans';
		$t_items = $wpdb->prefix . 'ym_plan_items';
		$t_likes = $wpdb->prefix . 'ym_likes';

		$plan = $wpdb->get_row(
			$wpdb->prepare(
				"SELECT id, share_code, owner_user_id, owner_username, guest_token_hash, is_guest, is_public FROM {$t_plans} WHERE id = %d",
				$plan_id
			),
			ARRAY_A
		);
		if ( ! $plan ) {
			return new WP_Error( 'not_found', '削除対象のしおりが見つかりませんでした。', array( 'status' => 404 ) );
		}

		$is_owner = $is_admin || self::can_request_edit_plan_row( $plan, $request, $actor );

		if ( ! $is_owner ) {
			return new WP_Error( 'forbidden', 'このしおりを削除する権限がありません。', array( 'status' => 403 ) );
		}

		$wpdb->query( 'START TRANSACTION' );
		$del_items = $wpdb->delete( $t_items, array( 'plan_id' => $plan_id ), array( '%d' ) );
		$del_likes = $wpdb->delete(
			$t_likes,
			array(
				'target_type' => 'plan',
				'target_id'   => $plan_id,
			),
			array( '%s', '%d' )
		);
		$del_plan  = $wpdb->delete( $t_plans, array( 'id' => $plan_id ), array( '%d' ) );

		if ( false === $del_items || false === $del_likes || false === $del_plan ) {
			$wpdb->query( 'ROLLBACK' );
			return new WP_Error( 'delete_failed', 'しおりの削除処理に失敗しました。', array( 'status' => 500 ) );
		}
		$wpdb->query( 'COMMIT' );

		$share_code = (string) ( $plan['share_code'] ?? '' );
		if ( '' !== $share_code ) {
			YM_Snapshot_Cache::delete_shiori_json( $share_code );
		}
		$payload = self::rebuild_snapshot_json();

		return rest_ensure_response(
			array(
				'deleted'    => true,
				'deleted_id' => $plan_id,
				'share_code' => $share_code,
				'payload'    => $payload,
			)
		);
	}

	public static function like_shiori( WP_REST_Request $request ) {
		global $wpdb;
		$user = YM_Security::get_current_user_row( $request );
		if ( ! $user ) {
			return new WP_Error( 'auth_required', '「いいね」を押すにはログイン（無料・ニックネームのみ）が必要です。', array( 'status' => 401 ) );
		}

		$code    = sanitize_text_field( (string) $request['code'] );
		$t_plans = $wpdb->prefix . 'ym_plans';
		$plan    = $wpdb->get_row( $wpdb->prepare( "SELECT id, likes_count FROM {$t_plans} WHERE share_code = %s AND is_hidden = 0", $code ), ARRAY_A );
		if ( ! $plan ) {
			return new WP_Error( 'not_found', '指定されたしおりが見つかりませんでした。', array( 'status' => 404 ) );
		}

		$pid     = (int) $plan['id'];
		$uid     = (int) $user['id'];
		$t_likes = $wpdb->prefix . 'ym_likes';
		$exists  = (int) $wpdb->get_var(
			$wpdb->prepare( "SELECT id FROM {$t_likes} WHERE user_id = %d AND target_type = 'plan' AND target_id = %d", $uid, $pid )
		);

		$liked = false;
		if ( $exists > 0 ) {
			$deleted = $wpdb->delete( $t_likes, array( 'id' => $exists ), array( '%d' ) );
			if ( $deleted ) {
				$wpdb->query( $wpdb->prepare( "UPDATE {$t_plans} SET likes_count = GREATEST(0, likes_count - 1) WHERE id = %d", $pid ) );
			}
			$liked = false;
		} else {
			$inserted = $wpdb->query(
				$wpdb->prepare(
					"INSERT IGNORE INTO {$t_likes} (user_id, target_type, target_id, created_at) VALUES (%d, 'plan', %d, %s)",
					$uid,
					$pid,
					current_time( 'mysql' )
				)
			);
			if ( $inserted ) {
				$wpdb->query( $wpdb->prepare( "UPDATE {$t_plans} SET likes_count = likes_count + 1 WHERE id = %d", $pid ) );
			}
			$liked = true;
		}

		$cnt     = (int) $wpdb->get_var( $wpdb->prepare( "SELECT likes_count FROM {$t_plans} WHERE id = %d", $pid ) );
		$payload = self::rebuild_snapshot_json();

		return rest_ensure_response(
			array(
				'likes_count' => $cnt,
				'liked'       => $liked,
				'payload'     => $payload,
			)
		);
	}

	/* ==========================================================================
	   簡易アカウント＆マイページ（ワンステップ新規作成 / ログイン / 再発行）
	   ========================================================================== */

	private static function format_user_public( array $user ): array {
		$display = trim( (string) ( $user['display_name'] ?? '' ) );
		return array(
			'id'                => (int) $user['id'],
			'username'          => (string) $user['username'],
			'display_name'      => '' !== $display ? $display : (string) $user['username'],
			'default_anonymous' => (int) ( $user['default_anonymous'] ?? 0 ),
			'is_official'       => (int) ( $user['is_official'] ?? 0 ),
		);
	}

	private static function build_user_mypage_data( array $user ): array {
		global $wpdb;
		$uid     = (int) $user['id'];
		$uname   = (string) $user['username'];
		$p       = $wpdb->prefix;

		$plan_rows = (array) $wpdb->get_results(
			$wpdb->prepare(
				"SELECT pl.id, pl.share_code, pl.user_id, pl.owner_user_id, pl.owner_username, pl.venue_id, pl.title, pl.start_date, pl.days_count, pl.is_public, pl.is_official, pl.is_guest, pl.note, pl.extra_json, pl.likes_count, pl.created_at, pl.updated_at,
				        u.display_name AS user_display_name
				 FROM {$p}ym_plans pl
				 LEFT JOIN {$p}ym_users u ON pl.user_id = u.id AND pl.user_id > 0
				 WHERE (pl.user_id = %d OR (pl.user_id = 0 AND pl.owner_user_id = %d) OR (pl.user_id = 0 AND pl.owner_user_id = 0 AND pl.owner_username = %s)) AND pl.is_hidden = 0
				 ORDER BY pl.updated_at DESC",
				$uid,
				$uid,
				$uname
			),
			ARRAY_A
		);

		$plans = YM_Snapshot_Cache::hydrate_plans_batch( $plan_rows );
		foreach ( $plans as $idx => &$hp ) {
			$hp['owner_user_id'] = (int) ( $plan_rows[ $idx ]['owner_user_id'] ?? 0 );
			$hp['created_at']    = (string) ( $plan_rows[ $idx ]['created_at'] ?? '' );
			$hp['item_count']    = is_array( $hp['items'] ?? null ) ? count( $hp['items'] ) : 0;
		}
		unset( $hp );

		$spots = (array) $wpdb->get_results(
			$wpdb->prepare(
				"SELECT s.id, s.venue_id, s.place_name, s.category, s.comment, s.likes_count, s.created_at,
				        (SELECT COUNT(*) FROM {$p}ym_spot_reports r
				         WHERE r.spot_id = s.id AND r.is_hidden = 0
				           AND NOT (r.user_id = %d OR (r.user_id = 0 AND r.nickname = %s))) AS other_reports_count
				 FROM {$p}ym_spots s
				 WHERE (s.user_id = %d OR (s.user_id = 0 AND s.nickname = %s)) AND s.is_hidden = 0
				 ORDER BY s.id DESC LIMIT 100",
				$uid,
				$uname,
				$uid,
				$uname
			),
			ARRAY_A
		);

		$reports = (array) $wpdb->get_results(
			$wpdb->prepare(
				"SELECT r.id, r.spot_id, r.comment, r.created_at, COALESCE(s.place_name, '') AS place_name
				 FROM {$p}ym_spot_reports r
				 LEFT JOIN {$p}ym_spots s ON s.id = r.spot_id
				 WHERE (r.user_id = %d OR (r.user_id = 0 AND r.nickname = %s)) AND r.is_hidden = 0
				 ORDER BY r.id DESC LIMIT 100",
				$uid,
				$uname
			),
			ARRAY_A
		);

		$questions = (array) $wpdb->get_results(
			$wpdb->prepare(
				"SELECT q.id, q.venue_id, q.title, q.body, q.category, q.time_slot, q.party_size, q.transport, q.is_urgent, q.is_closed, q.post_anonymous, q.extra_json, q.created_at,
				        (SELECT COUNT(*) FROM {$p}ym_spot_reports r WHERE r.question_id = q.id AND r.is_hidden = 0) AS answers_count
				 FROM {$p}ym_questions q
				 WHERE (q.user_id = %d OR (q.user_id = 0 AND q.nickname = %s)) AND q.is_hidden = 0
				 ORDER BY q.id DESC LIMIT 100",
				$uid,
				$uname
			),
			ARRAY_A
		);
		foreach ( $questions as &$qr ) {
			$qr['id']             = (int) ( $qr['id'] ?? 0 );
			$qr['venue_id']       = (int) ( $qr['venue_id'] ?? 0 );
			$qr['is_urgent']      = (int) ( $qr['is_urgent'] ?? 0 );
			$qr['is_closed']      = (int) ( $qr['is_closed'] ?? 0 );
			$qr['is_resolved']    = (int) ( $qr['is_closed'] ?? 0 );
			$qr['post_anonymous'] = (int) ( $qr['post_anonymous'] ?? 0 );
			$qr['extra']          = ! empty( $qr['extra_json'] ) ? ( json_decode( (string) $qr['extra_json'], true ) ?: array() ) : array();
			$qr['answers_count']  = (int) ( $qr['answers_count'] ?? 0 );
			unset( $qr['extra_json'] );
		}
		unset( $qr );

		$liked_spots = (array) $wpdb->get_results(
			$wpdb->prepare(
				"SELECT s.id, s.venue_id, s.place_name, s.category
				 FROM {$p}ym_likes l
				 INNER JOIN {$p}ym_spots s ON s.id = l.target_id
				 WHERE l.user_id = %d AND l.target_type = 'spot' AND s.is_hidden = 0
				 ORDER BY l.id DESC LIMIT 100",
				$uid
			),
			ARRAY_A
		);

		$wishlist_spots = (array) $wpdb->get_results(
			$wpdb->prepare(
				"SELECT s.id, s.venue_id, s.place_name, s.category
				 FROM {$p}ym_likes l
				 INNER JOIN {$p}ym_spots s ON s.id = l.target_id
				 WHERE l.user_id = %d AND l.target_type IN ('spot_saved', 'wishlist') AND s.is_hidden = 0
				 GROUP BY s.id
				 ORDER BY MAX(l.id) DESC LIMIT 200",
				$uid
			),
			ARRAY_A
		);

		$visited_spots = (array) $wpdb->get_results(
			$wpdb->prepare(
				"SELECT s.id, s.venue_id, s.place_name, s.category
				 FROM {$p}ym_likes l
				 INNER JOIN {$p}ym_spots s ON s.id = l.target_id
				 WHERE l.user_id = %d AND l.target_type = 'visited' AND s.is_hidden = 0
				 ORDER BY l.id DESC LIMIT 200",
				$uid
			),
			ARRAY_A
		);

		$liked_plan_ids = array_map(
			'intval',
			(array) $wpdb->get_col(
				$wpdb->prepare(
					"SELECT target_id FROM {$p}ym_likes WHERE user_id = %d AND target_type = 'plan'",
					$uid
				)
			)
		);

		$helpful_question_ids = array_map(
			'intval',
			(array) $wpdb->get_col(
				$wpdb->prepare(
					"SELECT target_id FROM {$p}ym_likes WHERE user_id = %d AND target_type = 'question_helpful'",
					$uid
				)
			)
		);

		$saved_questions = (array) $wpdb->get_results(
			$wpdb->prepare(
				"SELECT q.id, q.venue_id, q.title, q.category, q.is_closed, q.created_at
				 FROM {$p}ym_likes l
				 INNER JOIN {$p}ym_questions q ON q.id = l.target_id
				 WHERE l.user_id = %d AND l.target_type = 'question_saved' AND q.is_hidden = 0
				 ORDER BY l.id DESC LIMIT 100",
				$uid
			),
			ARRAY_A
		);

		foreach ( $saved_questions as &$sq_row ) {
			$sq_row['id']        = (int) ( $sq_row['id'] ?? 0 );
			$sq_row['venue_id']  = (int) ( $sq_row['venue_id'] ?? 0 );
			$sq_row['is_closed'] = (int) ( $sq_row['is_closed'] ?? 0 );
		}
		unset( $sq_row );

		return array(
			'user'                 => self::format_user_public( $user ),
			'plans'                => $plans,
			'spots'                => $spots,
			'reports'              => $reports,
			'questions'            => $questions,
			'liked_spots'          => $liked_spots,
			'wishlist_spots'       => $wishlist_spots,
			'visited_spots'        => $visited_spots,
			'saved_questions'      => $saved_questions,
			'liked_spot_ids'       => array_map( static fn( array $r ): int => (int) $r['id'], $liked_spots ),
			'wishlist_spot_ids'    => array_map( static fn( array $r ): int => (int) $r['id'], $wishlist_spots ),
			'saved_spot_ids'       => array_map( static fn( array $r ): int => (int) $r['id'], $wishlist_spots ),
			'visited_spot_ids'     => array_map( static fn( array $r ): int => (int) $r['id'], $visited_spots ),
			'liked_plan_ids'       => $liked_plan_ids,
			'helpful_question_ids' => $helpful_question_ids,
			'saved_question_ids'   => array_map( static fn( array $r ): int => (int) $r['id'], $saved_questions ),
		);
	}

	public static function auth_register( WP_REST_Request $request ) {
		global $wpdb;
		$params   = $request->get_json_params() ?: array();
		$nickname = mb_substr( sanitize_text_field( (string) ( $params['nickname'] ?? '' ) ), 0, 30 );

		if ( '' === $nickname ) {
			return new WP_Error( 'invalid_nickname', 'ニックネームを入力してください（あとから変更できます）。', array( 'status' => 400 ) );
		}
		if ( ! YM_Security::is_rate_limit_ok( 'auth_register', YM_Config::RL_REGISTER_PER_HOUR, HOUR_IN_SECONDS ) ) {
			return new WP_Error( 'rate_limited', 'アカウント作成の試行回数が上限に達しました。1時間ほど経ってから再度お試しください。', array( 'status' => 429 ) );
		}
		if ( YM_Security::is_turnstile_enabled() ) {
			$turnstile_token = trim( (string) ( $params['turnstile_token'] ?? '' ) );
			if ( '' === $turnstile_token ) {
				return new WP_Error( 'turnstile_required', 'ボット対策の確認を完了してから送信してください。', array( 'status' => 400 ) );
			}
			if ( ! YM_Security::verify_turnstile_token( $turnstile_token, YM_Security::get_client_ip() ) ) {
				return new WP_Error( 'turnstile_failed', 'ボット対策の確認に失敗しました。もう一度お試しください。', array( 'status' => 403 ) );
			}
		}

		$ng_check = self::check_ng_words( array( $nickname ) );
		if ( is_wp_error( $ng_check ) ) {
			return $ng_check;
		}

		$t_users = $wpdb->prefix . 'ym_users';
		$gen_id  = '';
		for ( $i = 0; $i < 10; $i++ ) {
			$candidate = 'yorimichi_' . strtolower( wp_generate_password( 8, false, false ) );
			$exists    = $wpdb->get_var( $wpdb->prepare( "SELECT id FROM {$t_users} WHERE username = %s", $candidate ) );
			if ( ! $exists ) {
				$gen_id = $candidate;
				break;
			}
		}
		if ( '' === $gen_id ) {
			$gen_id = 'yorimichi_' . time();
		}

		$gen_pass    = wp_generate_password( 12, false, false );
		$is_official = current_user_can( 'manage_options' ) ? 1 : 0;

		$wpdb->insert(
			$t_users,
			array(
				'username'          => $gen_id,
				'display_name'      => $nickname,
				'pass_hash'         => wp_hash_password( $gen_pass ),
				'default_anonymous' => 0,
				'is_official'       => $is_official,
				'created_at'        => current_time( 'mysql' ),
			)
		);
		$uid = (int) $wpdb->insert_id;
		if ( $uid <= 0 ) {
			return new WP_Error( 'db_error', 'アカウント作成に失敗しました。', array( 'status' => 500 ) );
		}

		YM_Security::consume_rate_limit( 'auth_register', HOUR_IN_SECONDS );
		$token = YM_Security::create_session( $uid );

		$user_row = array(
			'id'                => $uid,
			'username'          => $gen_id,
			'display_name'      => $nickname,
			'default_anonymous' => 0,
			'is_official'       => $is_official,
		);

		return rest_ensure_response(
			array(
				'token'              => $token,
				'user'               => self::format_user_public( $user_row ),
				'generated_username' => $gen_id,
				'generated_password' => $gen_pass,
			)
		);
	}

	public static function auth_login( WP_REST_Request $request ) {
		$params   = $request->get_json_params() ?: array();
		$username = mb_substr( sanitize_text_field( (string) ( $params['username'] ?? '' ) ), 0, 60 );
		$password = (string) ( $params['password'] ?? '' );

		if ( '' === $username || '' === $password ) {
			return new WP_Error( 'invalid_auth', 'ログインIDとパスワードを入力してください。', array( 'status' => 400 ) );
		}
		if ( ! YM_Security::is_rate_limit_ok( 'auth_login', YM_Config::RL_LOGIN_PER_10MIN, 10 * MINUTE_IN_SECONDS ) ) {
			return new WP_Error( 'rate_limited', 'ログイン試行回数が上限に達しました。10分ほど待ってから再度お試しください。', array( 'status' => 429 ) );
		}
		if ( YM_Security::is_turnstile_enabled() ) {
			$turnstile_token = trim( (string) ( $params['turnstile_token'] ?? '' ) );
			if ( '' === $turnstile_token ) {
				return new WP_Error( 'turnstile_required', 'ボット対策の確認を完了してから送信してください。', array( 'status' => 400 ) );
			}
			if ( ! YM_Security::verify_turnstile_token( $turnstile_token, YM_Security::get_client_ip() ) ) {
				return new WP_Error( 'turnstile_failed', 'ボット対策の確認に失敗しました。もう一度お試しください。', array( 'status' => 403 ) );
			}
		}

		$user = self::verify_user( $username, $password );
		if ( ! $user ) {
			YM_Security::consume_rate_limit( 'auth_login', 10 * MINUTE_IN_SECONDS );
			return new WP_Error( 'wrong_credentials', 'ログインIDまたはパスワードが正しくありません。', array( 'status' => 401 ) );
		}

		$token = YM_Security::create_session( (int) $user['id'] );
		return rest_ensure_response(
			array_merge(
				array( 'token' => $token ),
				self::build_user_mypage_data( $user )
			)
		);
	}

	public static function auth_logout( WP_REST_Request $request ) {
		YM_Security::revoke_session( $request );
		return rest_ensure_response( array( 'logged_out' => true ) );
	}

	public static function auth_me( WP_REST_Request $request ) {
		$user = YM_Security::get_current_user_row( $request );
		if ( ! $user ) {
			return new WP_Error( 'unauthorized', 'ログインが必要です。', array( 'status' => 401 ) );
		}
		return rest_ensure_response( self::build_user_mypage_data( $user ) );
	}

	/**
	 * 未ログイン時のゲストしおり＆しおり候補をログインアカウントへ安全に自動引き継ぎ
	 * guest_token_hash の厳密一致（hash_equals）かつ user_id = 0 のゲスト所有レコードのみ昇格を許可
	 */
	public static function auth_claim_guest_data( WP_REST_Request $request ) {
		global $wpdb;
		$user = YM_Security::get_current_user_row( $request );
		if ( ! $user ) {
			return new WP_Error( 'unauthorized', 'ログインが必要です。', array( 'status' => 401 ) );
		}

		$uid             = (int) $user['id'];
		$uname           = (string) $user['username'];
		$params          = $request->get_json_params() ?: array();
		$header_gtoken   = YM_Security::extract_guest_token( $request );
		$raw_guest_plans = isset( $params['guest_plans'] ) && is_array( $params['guest_plans'] ) ? array_slice( $params['guest_plans'], 0, 50 ) : array();
		$raw_spot_ids    = isset( $params['guest_spot_ids'] ) && is_array( $params['guest_spot_ids'] ) ? array_slice( $params['guest_spot_ids'], 0, 100 ) : array();

		$p       = $wpdb->prefix;
		$t_plans = $p . 'ym_plans';
		$t_spots = $p . 'ym_spots';
		$t_likes = $p . 'ym_likes';

		$claimed_plans_count = 0;
		$claimed_spots_count = 0;

		if ( ! empty( $raw_guest_plans ) ) {
			$wpdb->query( 'START TRANSACTION' );
			$tx_ok = true;
			foreach ( $raw_guest_plans as $gp ) {
				if ( is_string( $gp ) ) {
					$code  = sanitize_text_field( $gp );
					$token = $header_gtoken;
				} elseif ( is_array( $gp ) ) {
					$code  = sanitize_text_field( (string) ( $gp['share_code'] ?? '' ) );
					$token = trim( (string) ( $gp['guest_token'] ?? $header_gtoken ) );
				} else {
					continue;
				}
				if ( '' === $code || '' === $token ) {
					continue;
				}
				$plan_row = $wpdb->get_row(
					$wpdb->prepare(
						"SELECT id, guest_token_hash FROM {$t_plans}
						 WHERE share_code = %s AND user_id = 0 AND owner_user_id = 0 AND is_guest = 1 AND is_hidden = 0",
						$code
					),
					ARRAY_A
				);
				if ( ! $plan_row || '' === (string) ( $plan_row['guest_token_hash'] ?? '' ) ) {
					continue;
				}
				if ( ! YM_Security::verify_guest_token( $token, (string) $plan_row['guest_token_hash'] ) ) {
					continue;
				}
				$upd = $wpdb->update(
					$t_plans,
					array(
						'user_id'          => $uid,
						'owner_user_id'    => $uid,
						'owner_username'   => $uname,
						'is_guest'         => 0,
						'guest_token_hash' => '',
					),
					array( 'id' => (int) $plan_row['id'] ),
					array( '%d', '%d', '%s', '%d', '%s' ),
					array( '%d' )
				);
				if ( false === $upd ) {
					$tx_ok = false;
					break;
				}
				$claimed_plans_count++;
			}
			if ( $tx_ok ) {
				$wpdb->query( 'COMMIT' );
			} else {
				$wpdb->query( 'ROLLBACK' );
				$claimed_plans_count = 0;
			}
		}

		$clean_spot_ids = array_values( array_unique( array_filter( array_map( 'absint', $raw_spot_ids ) ) ) );
		if ( ! empty( $clean_spot_ids ) ) {
			$in_sql    = implode( ',', array_fill( 0, count( $clean_spot_ids ), '%d' ) );
			$valid_ids = array_map(
				'intval',
				(array) $wpdb->get_col(
					$wpdb->prepare(
						"SELECT id FROM {$t_spots} WHERE id IN ({$in_sql}) AND is_hidden = 0",
						$clean_spot_ids
					)
				)
			);
			$now_mysql = current_time( 'mysql' );
			foreach ( $valid_ids as $sid ) {
				$ins = $wpdb->query(
					$wpdb->prepare(
						"INSERT IGNORE INTO {$t_likes} (user_id, target_type, target_id, created_at) VALUES (%d, 'spot_saved', %d, %s)",
						$uid,
						$sid,
						$now_mysql
					)
				);
				if ( $ins > 0 ) {
					$claimed_spots_count++;
				}
			}
		}

		if ( $claimed_plans_count > 0 ) {
			self::rebuild_snapshot_json();
		}

		return rest_ensure_response(
			array(
				'claimed_plans_count' => $claimed_plans_count,
				'claimed_spots_count' => $claimed_spots_count,
				'mypage'              => self::build_user_mypage_data( $user ),
			)
		);
	}

	public static function auth_update_profile( WP_REST_Request $request ) {
		global $wpdb;
		$user = YM_Security::get_current_user_row( $request );
		if ( ! $user ) {
			return new WP_Error( 'unauthorized', 'ログインが必要です。', array( 'status' => 401 ) );
		}

		$params            = $request->get_json_params() ?: array();
		$display_name      = mb_substr( sanitize_text_field( (string) ( $params['display_name'] ?? $user['display_name'] ) ), 0, 30 );
		$default_anonymous = isset( $params['default_anonymous'] ) ? (int) ! empty( $params['default_anonymous'] ) : (int) $user['default_anonymous'];

		if ( '' === $display_name ) {
			return new WP_Error( 'invalid_nickname', 'ニックネームを入力してください。', array( 'status' => 400 ) );
		}
		$ng_check = self::check_ng_words( array( $display_name ) );
		if ( is_wp_error( $ng_check ) ) {
			return $ng_check;
		}

		$wpdb->update(
			$wpdb->prefix . 'ym_users',
			array(
				'display_name'      => $display_name,
				'default_anonymous' => $default_anonymous,
			),
			array( 'id' => (int) $user['id'] ),
			array( '%s', '%d' ),
			array( '%d' )
		);

		$user['display_name']      = $display_name;
		$user['default_anonymous'] = $default_anonymous;

		// ニックネーム変更を過去投稿・公開しおりの最新表示名へ即時反映するためスナップショットを再生成
		$payload = self::rebuild_snapshot_json();

		return rest_ensure_response(
			array(
				'user'    => self::format_user_public( $user ),
				'payload' => $payload,
				'mypage'  => self::build_user_mypage_data( $user ),
			)
		);
	}

	public static function auth_reissue_password( WP_REST_Request $request ) {
		global $wpdb;
		$user = YM_Security::get_current_user_row( $request );
		if ( ! $user ) {
			return new WP_Error( 'unauthorized', 'ログインが必要です。', array( 'status' => 401 ) );
		}

		$uid      = (int) $user['id'];
		$new_pass = wp_generate_password( 12, false, false );

		$wpdb->update(
			$wpdb->prefix . 'ym_users',
			array( 'pass_hash' => wp_hash_password( $new_pass ) ),
			array( 'id' => $uid ),
			array( '%s' ),
			array( '%d' )
		);

		YM_Security::revoke_all_user_sessions( $uid );
		$token = YM_Security::create_session( $uid );

		return rest_ensure_response(
			array(
				'token'              => $token,
				'username'           => (string) $user['username'],
				'generated_password' => $new_pass,
				'user'               => self::format_user_public( $user ),
			)
		);
	}

	/**
	 * ユーザーアカウントの安全な削除（本人削除API・管理画面削除の共通処理）
	 *
	 * @param int $user_id 対象ユーザーID.
	 * @return array|WP_Error
	 */
	public static function delete_user_account_by_id( int $user_id ) {
		global $wpdb;
		if ( $user_id <= 0 ) {
			return new WP_Error( 'invalid_user', '対象アカウントが不正です。', array( 'status' => 400 ) );
		}

		$p            = $wpdb->prefix;
		$t_users      = $p . 'ym_users';
		$t_sessions   = $p . 'ym_sessions';
		$t_likes      = $p . 'ym_likes';
		$t_plans      = $p . 'ym_plans';
		$t_plan_items = $p . 'ym_plan_items';
		$t_spots      = $p . 'ym_spots';
		$t_questions  = $p . 'ym_questions';
		$t_reports    = $p . 'ym_spot_reports';
		$share_codes  = array();

		$wpdb->query( 'START TRANSACTION' );

		$user_row = $wpdb->get_row(
			$wpdb->prepare( "SELECT id, username FROM {$t_users} WHERE id = %d FOR UPDATE", $user_id ),
			ARRAY_A
		);
		if ( ! $user_row ) {
			$wpdb->query( 'ROLLBACK' );
			return new WP_Error( 'user_not_found', '対象アカウントが見つかりません。', array( 'status' => 404 ) );
		}

		// 1. 本人の ym_likes を削除
		$ok = $wpdb->delete( $t_likes, array( 'user_id' => $user_id ), array( '%d' ) );
		if ( false === $ok ) {
			$wpdb->query( 'ROLLBACK' );
			return new WP_Error( 'db_error', 'いいねデータの削除に失敗しました。', array( 'status' => 500 ) );
		}

		// 2. 本人が所有する ym_plans と ym_plan_items を削除
		$plan_rows = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT id, share_code FROM {$t_plans} WHERE user_id = %d OR owner_user_id = %d",
				$user_id,
				$user_id
			),
			ARRAY_A
		);
		if ( ! empty( $plan_rows ) ) {
			$plan_ids = array();
			foreach ( $plan_rows as $pr ) {
				$pid = (int) ( $pr['id'] ?? 0 );
				if ( $pid > 0 ) {
					$plan_ids[] = $pid;
				}
				$sc = trim( (string) ( $pr['share_code'] ?? '' ) );
				if ( '' !== $sc ) {
					$share_codes[] = $sc;
				}
			}
			if ( ! empty( $plan_ids ) ) {
				$placeholders = implode( ',', array_fill( 0, count( $plan_ids ), '%d' ) );
				$del_items    = $wpdb->query( $wpdb->prepare( "DELETE FROM {$t_plan_items} WHERE plan_id IN ({$placeholders})", $plan_ids ) );
				if ( false === $del_items ) {
					$wpdb->query( 'ROLLBACK' );
					return new WP_Error( 'db_error', 'しおり項目の削除に失敗しました。', array( 'status' => 500 ) );
				}
				$del_plans = $wpdb->query( $wpdb->prepare( "DELETE FROM {$t_plans} WHERE id IN ({$placeholders})", $plan_ids ) );
				if ( false === $del_plans ) {
					$wpdb->query( 'ROLLBACK' );
					return new WP_Error( 'db_error', 'しおりの削除に失敗しました。', array( 'status' => 500 ) );
				}
			}
		}

		// 3. 公開データ保護のため、スポット・募集・コメントは匿名化して切り離し
		foreach ( array( $t_spots, $t_questions, $t_reports ) as $tbl ) {
			$upd = $wpdb->query(
				$wpdb->prepare(
					"UPDATE {$tbl} SET user_id = 0, post_anonymous = 1, nickname = %s WHERE user_id = %d",
					'名無しの遠征民',
					$user_id
				)
			);
			if ( false === $upd ) {
				$wpdb->query( 'ROLLBACK' );
				return new WP_Error( 'db_error', '公開データの匿名切り離しに失敗しました。', array( 'status' => 500 ) );
			}
		}

		// 4. セッションおよびユーザー本体を削除
		$del_sessions = $wpdb->delete( $t_sessions, array( 'user_id' => $user_id ), array( '%d' ) );
		if ( false === $del_sessions ) {
			$wpdb->query( 'ROLLBACK' );
			return new WP_Error( 'db_error', 'セッションの削除に失敗しました。', array( 'status' => 500 ) );
		}
		$del_user = $wpdb->delete( $t_users, array( 'id' => $user_id ), array( '%d' ) );
		if ( false === $del_user ) {
			$wpdb->query( 'ROLLBACK' );
			return new WP_Error( 'db_error', 'アカウントの削除に失敗しました。', array( 'status' => 500 ) );
		}

		$wpdb->query( 'COMMIT' );

		// 削除したしおりの静的キャッシュファイルを除去
		foreach ( array_unique( $share_codes ) as $code ) {
			YM_Snapshot_Cache::delete_shiori_json( $code );
		}

		// スナップショットキャッシュを再生成しバージョンを更新
		$payload = self::rebuild_snapshot_json();
		update_option( 'ym_snapshot_version', (string) time(), false );

		return array(
			'deleted'  => true,
			'user_id'  => $user_id,
			'username' => (string) $user_row['username'],
			'payload'  => $payload,
		);
	}

	public static function auth_delete_account( WP_REST_Request $request ) {
		$user = YM_Security::get_current_user_row( $request );
		if ( ! $user ) {
			return new WP_Error( 'unauthorized', 'ログインが必要です。', array( 'status' => 401 ) );
		}

		$res = self::delete_user_account_by_id( (int) $user['id'] );
		if ( is_wp_error( $res ) ) {
			return $res;
		}

		return rest_ensure_response(
			array(
				'deleted' => true,
				'payload' => $res['payload'],
			)
		);
	}

	public static function upload_image( WP_REST_Request $request ) {
		if ( ! YM_Security::is_rate_limit_ok( 'upload_hour', YM_Config::RL_UPLOAD_PER_HOUR, HOUR_IN_SECONDS ) ) {
			return new WP_Error( 'rate_limited', '画像アップロード回数の上限に達しました。時間をおいてお試しください。', array( 'status' => 429 ) );
		}

		$files = $request->get_file_params();
		$file  = $files['image'] ?? ( $_FILES['image'] ?? null );
		if ( ! is_array( $file ) ) {
			return new WP_Error( 'no_file', '画像ファイルが見つかりませんでした。', array( 'status' => 400 ) );
		}

		$stored_url = YM_Image_Storage::store_uploaded_image( $file );
		if ( is_wp_error( $stored_url ) ) {
			return $stored_url;
		}

		YM_Security::consume_rate_limit( 'upload_hour', HOUR_IN_SECONDS );
		$approval_mode = (string) get_option( 'ym_image_approval_mode', 'instant' );
		$image_status  = ( 'manual' === $approval_mode ) ? YM_Config::IMAGE_STATUS_PENDING : YM_Config::IMAGE_STATUS_APPROVED;

		return rest_ensure_response(
			array(
				'image_url'    => $stored_url,
				'image_status' => $image_status,
			)
		);
	}

	public static function auth_and_get_dashboard( WP_REST_Request $request ) {
		global $wpdb;
		$params   = $request->get_json_params() ?: array();
		$username = mb_substr( sanitize_text_field( (string) ( $params['username'] ?? '' ) ), 0, 60 );
		$password = (string) ( $params['password'] ?? '' );

		if ( '' === $username || mb_strlen( $password ) < 4 || mb_strlen( $password ) > 32 ) {
			return new WP_Error( 'invalid_auth', 'ユーザーIDとパスワード（4〜32文字）を入力してください。', array( 'status' => 400 ) );
		}
		if ( ! YM_Security::is_rate_limit_ok( 'auth_login', YM_Config::RL_LOGIN_PER_10MIN, 10 * MINUTE_IN_SECONDS ) ) {
			return new WP_Error( 'rate_limited', 'ログイン試行回数が上限に達しました。10分ほど待ってから再度お試しください。', array( 'status' => 429 ) );
		}

		$user = self::register_or_login_user( $username, $password );
		if ( is_wp_error( $user ) ) {
			YM_Security::consume_rate_limit( 'auth_login', 10 * MINUTE_IN_SECONDS );
			return $user;
		}

		$token = YM_Security::create_session( (int) $user['id'] );
		$data  = self::build_user_mypage_data( $user );

		return rest_ensure_response(
			array_merge(
				$data,
				array(
					'token'       => $token,
					'username'    => (string) $user['username'],
					'is_official' => (int) ( $user['is_official'] ?? 0 ),
				)
			)
		);
	}

	/* ==========================================================================
	   通報・モデレーション・管理補助
	   ========================================================================== */

	public static function submit_abuse_report( WP_REST_Request $request ) {
		global $wpdb;
		if ( ! YM_Security::is_rate_limit_ok( 'abuse_hour', YM_Config::RL_ABUSE_PER_HOUR, HOUR_IN_SECONDS ) ) {
			return new WP_Error( 'rate_limited', '通報回数の上限に達しました。時間をおいてお試しください。', array( 'status' => 429 ) );
		}

		$params      = $request->get_json_params() ?: array();
		$target_type = sanitize_key( (string) ( $params['target_type'] ?? '' ) );
		$target_id   = absint( $params['target_id'] ?? 0 );
		$reason      = mb_substr( sanitize_text_field( (string) ( $params['reason'] ?? '' ) ), 0, 100 );

		if ( ! in_array( $target_type, array( 'question', 'spot', 'report', 'plan' ), true ) || $target_id <= 0 ) {
			return new WP_Error( 'invalid_report', '不正な通報対象です。', array( 'status' => 400 ) );
		}

		$ip_hash = YM_Security::get_ip_hash();
		$t_abuse = $wpdb->prefix . 'ym_abuse_reports';

		$inserted = $wpdb->query(
			$wpdb->prepare(
				"INSERT IGNORE INTO {$t_abuse} (target_type, target_id, ip_hash, reason, created_at) VALUES (%s, %d, %s, %s, %s)",
				$target_type,
				$target_id,
				$ip_hash,
				$reason,
				current_time( 'mysql' )
			)
		);
		YM_Security::consume_rate_limit( 'abuse_hour', HOUR_IN_SECONDS );

		// 新規通報時のメール通知（ON時：個別指定メール優先、未入力時は admin_email へフォールバック）
		if ( $inserted && $wpdb->rows_affected > 0 && '1' === (string) get_option( 'ym_report_notify_enabled', '0' ) ) {
			$notify_to = sanitize_email( (string) get_option( 'ym_abuse_notify_email', '' ) );
			if ( '' === $notify_to ) {
				$notify_to = sanitize_email( (string) get_option( 'admin_email', '' ) );
			}
			if ( '' !== $notify_to && is_email( $notify_to ) ) {
				$site_title = (string) get_option( 'ym_site_title', 'アピクラ 寄り道お助けマップ' );
				$subject    = '[' . $site_title . '] 新規通報を受け付けました（' . $target_type . ' #' . $target_id . '）';
				$body_lines = array(
					'新しい通報が送信されました。',
					'',
					'対象種別: ' . $target_type,
					'対象ID: ' . $target_id,
					'通報理由: ' . ( '' !== $reason ? $reason : '（未入力）' ),
					'管理画面: ' . admin_url( 'options-general.php?page=ym-settings&ym_tab=abuse#ym-all-posts' ),
				);
				wp_mail( $notify_to, $subject, implode( "\n", $body_lines ) );
			}
		}

		$count = (int) $wpdb->get_var(
			$wpdb->prepare( "SELECT COUNT(*) FROM {$t_abuse} WHERE target_type = %s AND target_id = %d", $target_type, $target_id )
		);

		$hidden = false;
		if ( $count >= YM_Config::ABUSE_AUTO_HIDE_THRESHOLD ) {
			$table_map = array(
				'question' => $wpdb->prefix . 'ym_questions',
				'spot'     => $wpdb->prefix . 'ym_spots',
				'report'   => $wpdb->prefix . 'ym_spot_reports',
				'plan'     => $wpdb->prefix . 'ym_plans',
			);
			$target_table = $table_map[ $target_type ];
			$label_col    = 'spot' === $target_type ? 'place_name' : ( 'report' === $target_type ? 'comment' : 'title' );
			$before_row   = $wpdb->get_row(
				$wpdb->prepare( "SELECT is_hidden, {$label_col} AS item_label FROM {$target_table} WHERE id = %d", $target_id ),
				ARRAY_A
			);
			$was_visible  = is_array( $before_row ) && 0 === (int) ( $before_row['is_hidden'] ?? 0 );

			$wpdb->update( $target_table, array( 'is_hidden' => 1 ), array( 'id' => $target_id ) );
			if ( 'plan' === $target_type ) {
				$code = (string) $wpdb->get_var( $wpdb->prepare( "SELECT share_code FROM {$table_map['plan']} WHERE id = %d", $target_id ) );
				if ( '' !== $code ) {
					YM_Snapshot_Cache::delete_shiori_json( $code );
				}
			}
			$hidden = true;
			self::rebuild_snapshot_json();

			if ( $was_visible ) {
				$item_label = mb_substr( trim( (string) ( $before_row['item_label'] ?? '' ) ), 0, 80 );
				self::send_abuse_auto_hide_email( $target_type, $target_id, $item_label, $reason );
			}
		}

		return rest_ensure_response(
			array(
				'reported' => true,
				'hidden'   => $hidden,
			)
		);
	}

	/**
	 * 通報による自動一時非表示発動時の通知メール送信（ym_abuse_notify_email 未設定時は送信しない）
	 */
	private static function send_abuse_auto_hide_email( string $target_type, int $target_id, string $item_label, string $reason ): void {
		$to = sanitize_email( (string) get_option( 'ym_abuse_notify_email', '' ) );
		if ( '' === $to || ! is_email( $to ) ) {
			return;
		}
		$type_labels = array(
			'question' => 'お助け募集',
			'spot'     => 'おすすめスポット',
			'report'   => 'コメント・回答',
			'plan'     => '旅のしおり',
		);
		$type_label = $type_labels[ $target_type ] ?? $target_type;
		$site_title = trim( (string) get_option( 'ym_site_title', 'アピクラ 寄り道お助けマップ' ) );
		$subject    = sprintf( '[%s] 通報により自動一時非表示が発生しました（%s #%d）', $site_title, $type_label, $target_id );
		$admin_url  = admin_url( 'options-general.php?page=ym-settings&ym_tab=abuse#ym-all-posts' );
		$now_str    = wp_date( 'Y-m-d H:i:s T' );

		$lines = array(
			'通報数が閾値に達したため、以下の投稿を自動で一時非表示にしました。',
			'',
			'対象種別: ' . $type_label,
			'対象ID: #' . $target_id,
			'タイトル／内容: ' . ( '' !== $item_label ? $item_label : '（取得なし）' ),
			'通報理由: ' . ( '' !== $reason ? $reason : '（未入力）' ),
			'発生日時: ' . $now_str,
			'',
			'管理画面で確認・復旧する:',
			$admin_url,
		);
		$sent = wp_mail( $to, $subject, implode( "\n", $lines ) );
		if ( ! $sent ) {
			error_log( sprintf( '[yorimichi-map] Failed to send abuse auto-hide notification email for %s #%d.', $target_type, $target_id ) );
		}
	}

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

	public static function seed_chain_spots_for_venue( int $venue_id ) {
		global $wpdb;
		$api_key = YM_Places_Client::get_server_api_key();
		if ( '' === $api_key ) {
			return new WP_Error( 'no_api_key', 'サーバー用 Google Maps API キーが未設定です。' );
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
				'category' => 'dining',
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
			if ( ! YM_Places_Client::can_consume_quota() ) {
				break;
			}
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

			$headers = array(
				'Content-Type'     => 'application/json',
				'X-Goog-Api-Key'   => $api_key,
				'X-Goog-FieldMask' => 'places.id,places.displayName,places.formattedAddress,places.location,places.regularOpeningHours,places.rating,places.userRatingCount',
			);
			if ( '' === trim( (string) get_option( 'ym_google_maps_server_api_key', '' ) ) ) {
				$headers['Referer'] = home_url( '/' );
			}

			YM_Places_Client::increment_usage( YM_Places_Client::BUCKET_REALTIME );
			$res = wp_remote_post(
				'https://places.googleapis.com/v1/places:searchText',
				array(
					'timeout' => 12,
					'headers' => $headers,
					'body'    => wp_json_encode( $body, JSON_UNESCAPED_UNICODE ),
				)
			);

			if ( is_wp_error( $res ) || wp_remote_retrieve_response_code( $res ) >= 400 ) {
				continue;
			}

			$json   = json_decode( (string) wp_remote_retrieve_body( $res ), true );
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

				$wpdb->insert(
					$t_spots,
					array(
						'venue_id'        => $venue_id,
						'spot_type'       => 'local',
						'category'        => $preset['category'],
						'time_slot'       => 'anytime',
						'status'          => YM_Config::SPOT_STATUS_APPROVED,
						'tags_json'       => wp_json_encode( array( 'near_venue' ) ),
						'extra_json'      => wp_json_encode( $extra, JSON_UNESCAPED_UNICODE ),
						'place_name'      => mb_substr( sanitize_text_field( (string) ( $pl['displayName']['text'] ?? '' ) ), 0, 120 ),
						'address'         => mb_substr( sanitize_text_field( (string) ( $pl['formattedAddress'] ?? '' ) ), 0, 200 ),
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
		$t_users = $wpdb->prefix . 'ym_users';
		$plan    = $wpdb->get_row(
			$wpdb->prepare(
				"SELECT pl.id, pl.share_code, pl.user_id, pl.owner_username, pl.venue_id, pl.title, pl.start_date, pl.days_count, pl.is_public, pl.is_official, pl.is_guest, pl.note, pl.extra_json, pl.likes_count, pl.created_at, pl.updated_at,
				        u.display_name AS user_display_name
				 FROM {$t_plans} pl
				 LEFT JOIN {$t_users} u ON pl.user_id = u.id AND pl.user_id > 0
				 WHERE pl.share_code = %s AND pl.is_hidden = 0",
				$code
			),
			ARRAY_A
		);
		if ( ! $plan ) {
			return null;
		}
		$hydrated = YM_Snapshot_Cache::hydrate_plans_batch( array( $plan ) );
		return $hydrated[0] ?? null;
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
				return new WP_Error( 'wrong_pass', 'パスワードが一致しません。別のユーザーIDにするか正しいパスワードを入力してください。', array( 'status' => 401 ) );
			}
			return $user;
		}

		$ng_check = self::check_ng_words( array( $username ) );
		if ( is_wp_error( $ng_check ) ) {
			return $ng_check;
		}

		$is_official = current_user_can( 'manage_options' ) ? 1 : 0;
		$wpdb->insert(
			$t_users,
			array(
				'username'          => $username,
				'display_name'      => $username,
				'pass_hash'         => wp_hash_password( $password ),
				'default_anonymous' => 0,
				'is_official'       => $is_official,
				'created_at'        => current_time( 'mysql' ),
			)
		);
		$uid = (int) $wpdb->insert_id;
		if ( $uid <= 0 ) {
			return new WP_Error( 'db_error', 'ユーザー登録に失敗しました。', array( 'status' => 500 ) );
		}

		return array(
			'id'                => $uid,
			'username'          => $username,
			'display_name'      => $username,
			'default_anonymous' => 0,
			'is_official'       => $is_official,
		);
	}

	public static function repair_incomplete_spot_hours(): int {
		global $wpdb;
		$wpdb->query(
			"DELETE FROM {$wpdb->options}
			 WHERE option_name LIKE '\_transient\_ym\_place\_v3\_%'
			    OR option_name LIKE '\_transient\_timeout\_ym\_place\_v3\_%'
			    OR option_name LIKE '\_transient\_ym\_place\_v4\_%'
			    OR option_name LIKE '\_transient\_timeout\_ym\_place\_v4\_%'"
		);

		$spots_table = $wpdb->prefix . 'ym_spots';
		$rows        = $wpdb->get_results(
			"SELECT id, place_name, address, lat, lng, google_place_id, business_hours, extra_json FROM {$spots_table}",
			ARRAY_A
		);
		if ( ! is_array( $rows ) ) {
			return 0;
		}

		$updated_count = 0;
		foreach ( $rows as $row ) {
			if ( ! YM_Places_Client::can_consume_quota() ) {
				break;
			}
			$extra = self::decode_json_assoc( $row['extra_json'] ?? '' );
			$hours = (string) ( $row['business_hours'] ?? '' );

			if ( ! empty( $extra['weekday_descriptions'] ) && is_array( $extra['weekday_descriptions'] ) && count( $extra['weekday_descriptions'] ) >= 3 ) {
				continue;
			}
			if ( preg_match( '/(水曜日|木曜日|金曜日|土曜日|日曜日|(?:水|木|金|土|日)(?:・|:|：)|全日|無休)/u', $hours ) ) {
				continue;
			}

			$place_id = sanitize_text_field( (string) ( $row['google_place_id'] ?? '' ) );
			if ( '' === $place_id && '' !== trim( (string) $row['place_name'] ) ) {
				$query_text = trim( (string) $row['place_name'] . ' ' . (string) $row['address'] );
				YM_Places_Client::increment_usage( YM_Places_Client::BUCKET_REALTIME );
				$res = YM_Places_Client::search_text( $query_text, (float) ( $row['lat'] ?? 0 ), (float) ( $row['lng'] ?? 0 ), 500.0 );
				if ( 'found' === $res['state'] && ! empty( $res['place']['id'] ) ) {
					$place_id = preg_replace( '#^places/#', '', sanitize_text_field( (string) $res['place']['id'] ) );
				}
			}
			if ( '' === $place_id ) {
				continue;
			}

			$extra    = self::enrich_spot_extra_from_place( $place_id, $extra );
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

	public static function update_spot( WP_REST_Request $request ) {
		global $wpdb;
		$is_admin = current_user_can( 'manage_options' );
		$user     = YM_Security::get_current_user_row( $request );
		if ( ! $is_admin && ! $user ) {
			return new WP_Error( 'auth_required', 'ログインが必要です。', array( 'status' => 401 ) );
		}

		$spot_id = absint( $request['id'] );
		$t_spots = $wpdb->prefix . 'ym_spots';
		$spot    = $wpdb->get_row(
			$wpdb->prepare( "SELECT id, user_id, nickname, place_name, category, comment FROM {$t_spots} WHERE id = %d AND is_hidden = 0", $spot_id ),
			ARRAY_A
		);
		if ( ! $spot ) {
			return new WP_Error( 'not_found', '対象スポットが見つかりませんでした。', array( 'status' => 404 ) );
		}

		if ( ! self::is_record_owned_by_user( $spot, $user, true ) ) {
			return new WP_Error( 'forbidden', 'このスポットを編集する権限がありません。', array( 'status' => 403 ) );
		}

		$params     = (array) $request->get_json_params();
		$place_name = mb_substr( sanitize_text_field( (string) ( $params['place_name'] ?? $spot['place_name'] ) ), 0, 120 );
		$category   = sanitize_key( (string) ( $params['category'] ?? $spot['category'] ) );
		$comment    = mb_substr( sanitize_textarea_field( (string) ( $params['comment'] ?? $spot['comment'] ) ), 0, 500 );
		if ( '' === trim( $place_name ) ) {
			return new WP_Error( 'invalid_params', '店名・スポット名を入力してください。', array( 'status' => 400 ) );
		}

		$updated = $wpdb->update(
			$t_spots,
			array(
				'place_name' => $place_name,
				'category'   => $category ?: (string) $spot['category'],
				'comment'    => $comment,
			),
			array( 'id' => $spot_id ),
			array( '%s', '%s', '%s' ),
			array( '%d' )
		);
		if ( false === $updated ) {
			return new WP_Error( 'save_failed', 'スポットの更新に失敗しました。', array( 'status' => 500 ) );
		}

		$payload = self::rebuild_snapshot_json();
		return rest_ensure_response(
			array(
				'updated' => true,
				'payload' => $payload,
				'mypage'  => $user ? self::build_user_mypage_data( $user ) : null,
			)
		);
	}

	public static function delete_spot( WP_REST_Request $request ) {
		global $wpdb;
		$is_admin = current_user_can( 'manage_options' );
		$user     = YM_Security::get_current_user_row( $request );
		if ( ! $is_admin && ! $user ) {
			return new WP_Error( 'auth_required', 'ログインが必要です。', array( 'status' => 401 ) );
		}

		$spot_id   = absint( $request['id'] );
		$p         = $wpdb->prefix;
		$t_spots   = $p . 'ym_spots';
		$t_reports = $p . 'ym_spot_reports';
		$t_users   = $p . 'ym_users';

		$spot = $wpdb->get_row(
			$wpdb->prepare( "SELECT id, user_id, nickname, place_name FROM {$t_spots} WHERE id = %d AND is_hidden = 0", $spot_id ),
			ARRAY_A
		);
		if ( ! $spot ) {
			return new WP_Error( 'not_found', '対象スポットが見つかりませんでした。', array( 'status' => 404 ) );
		}

		if ( ! self::is_record_owned_by_user( $spot, $user, true ) ) {
			return new WP_Error( 'forbidden', 'このスポットを削除する権限がありません。', array( 'status' => 403 ) );
		}

		$uid           = $user ? (int) $user['id'] : 0;
		$uname         = $user ? (string) $user['username'] : '';
		$exclude_uid   = $uid > 0 ? $uid : (int) $spot['user_id'];
		$exclude_uname = '' !== $uname ? $uname : (string) $spot['nickname'];

		$wpdb->query( 'START TRANSACTION' );

		// 削除者以外の有効コメントのうち最も投稿が早いものを検索
		$next_report = $wpdb->get_row(
			$wpdb->prepare(
				"SELECT id, user_id, guest_token_hash, post_anonymous, nickname
				 FROM {$t_reports}
				 WHERE spot_id = %d AND is_hidden = 0
				   AND NOT (user_id = %d OR (user_id = 0 AND nickname = %s))
				 ORDER BY created_at ASC, id ASC
				 LIMIT 1",
				$spot_id,
				$exclude_uid,
				$exclude_uname
			),
			ARRAY_A
		);

		if ( $next_report ) {
			$new_uid   = (int) ( $next_report['user_id'] ?? 0 );
			$new_nick  = (string) ( $next_report['nickname'] ?? '名無しの遠征民' );
			$new_anon  = (int) ( $next_report['post_anonymous'] ?? 0 );
			$new_ghash = (string) ( $next_report['guest_token_hash'] ?? '' );

			if ( $new_uid > 0 ) {
				$new_user = $wpdb->get_row(
					$wpdb->prepare( "SELECT username, display_name FROM {$t_users} WHERE id = %d", $new_uid ),
					ARRAY_A
				);
				if ( $new_user && 0 === $new_anon ) {
					$new_nick = (string) ( $new_user['display_name'] ?: $new_user['username'] );
				}
			}

			$upd = $wpdb->update(
				$t_spots,
				array(
					'user_id'          => $new_uid,
					'nickname'         => $new_nick,
					'post_anonymous'   => $new_anon,
					'guest_token_hash' => $new_ghash,
				),
				array( 'id' => $spot_id ),
				array( '%d', '%s', '%d', '%s' ),
				array( '%d' )
			);
			if ( false === $upd ) {
				$wpdb->query( 'ROLLBACK' );
				return new WP_Error( 'transfer_failed', '所有権の引き継ぎ処理に失敗しました。', array( 'status' => 500 ) );
			}

			$wpdb->query( 'COMMIT' );
			$payload = self::rebuild_snapshot_json();
			return rest_ensure_response(
				array(
					'transferred'        => true,
					'deleted'            => false,
					'new_owner_user_id'  => $new_uid,
					'new_owner_nickname' => $new_nick,
					'payload'            => $payload,
					'mypage'             => $user ? self::build_user_mypage_data( $user ) : null,
				)
			);
		}

		// 他人のコメントがない場合は関連データを含めて完全削除
		$del_rep   = $wpdb->delete( $t_reports, array( 'spot_id' => $spot_id ), array( '%d' ) );
		$del_items = $wpdb->delete( $p . 'ym_plan_items', array( 'spot_id' => $spot_id ), array( '%d' ) );
		$del_likes = $wpdb->query(
			$wpdb->prepare(
				"DELETE FROM {$p}ym_likes WHERE target_type IN ('spot', 'wishlist', 'visited') AND target_id = %d",
				$spot_id
			)
		);
		$del_abuse = $wpdb->delete( $p . 'ym_abuse_reports', array( 'target_type' => 'spot', 'target_id' => $spot_id ), array( '%s', '%d' ) );
		$del_spot  = $wpdb->delete( $t_spots, array( 'id' => $spot_id ), array( '%d' ) );

		if ( false === $del_rep || false === $del_items || false === $del_likes || false === $del_abuse || false === $del_spot ) {
			$wpdb->query( 'ROLLBACK' );
			return new WP_Error( 'delete_failed', 'スポットの削除処理に失敗しました。', array( 'status' => 500 ) );
		}

		$wpdb->query( 'COMMIT' );
		$payload = self::rebuild_snapshot_json();
		return rest_ensure_response(
			array(
				'deleted'     => true,
				'transferred' => false,
				'payload'     => $payload,
				'mypage'      => $user ? self::build_user_mypage_data( $user ) : null,
			)
		);
	}

	public static function update_report( WP_REST_Request $request ) {
		global $wpdb;
		$is_admin = current_user_can( 'manage_options' );
		$user     = YM_Security::get_current_user_row( $request );
		if ( ! $is_admin && ! $user ) {
			return new WP_Error( 'auth_required', 'ログインが必要です。', array( 'status' => 401 ) );
		}

		$report_id = absint( $request['id'] );
		$t_reports = $wpdb->prefix . 'ym_spot_reports';
		$rep       = $wpdb->get_row(
			$wpdb->prepare( "SELECT id, user_id, nickname, comment FROM {$t_reports} WHERE id = %d AND is_hidden = 0", $report_id ),
			ARRAY_A
		);
		if ( ! $rep ) {
			return new WP_Error( 'not_found', '対象コメントが見つかりませんでした。', array( 'status' => 404 ) );
		}

		if ( ! self::is_record_owned_by_user( $rep, $user, true ) ) {
			return new WP_Error( 'forbidden', 'このコメントを編集する権限がありません。', array( 'status' => 403 ) );
		}

		$params  = (array) $request->get_json_params();
		$comment = mb_substr( sanitize_textarea_field( (string) ( $params['comment'] ?? '' ) ), 0, 500 );
		if ( '' === trim( $comment ) ) {
			return new WP_Error( 'invalid_params', 'コメント内容を入力してください。', array( 'status' => 400 ) );
		}

		$updated = $wpdb->update(
			$t_reports,
			array( 'comment' => $comment ),
			array( 'id' => $report_id ),
			array( '%s' ),
			array( '%d' )
		);
		if ( false === $updated ) {
			return new WP_Error( 'save_failed', 'コメントの更新に失敗しました。', array( 'status' => 500 ) );
		}

		$payload = self::rebuild_snapshot_json();
		return rest_ensure_response(
			array(
				'updated' => true,
				'payload' => $payload,
				'mypage'  => $user ? self::build_user_mypage_data( $user ) : null,
			)
		);
	}

	public static function delete_report( WP_REST_Request $request ) {
		global $wpdb;
		$is_admin = current_user_can( 'manage_options' );
		$user     = YM_Security::get_current_user_row( $request );
		if ( ! $is_admin && ! $user ) {
			return new WP_Error( 'auth_required', 'ログインが必要です。', array( 'status' => 401 ) );
		}

		$report_id = absint( $request['id'] );
		$t_reports = $wpdb->prefix . 'ym_spot_reports';
		$rep       = $wpdb->get_row(
			$wpdb->prepare( "SELECT id, user_id, nickname FROM {$t_reports} WHERE id = %d AND is_hidden = 0", $report_id ),
			ARRAY_A
		);
		if ( ! $rep ) {
			return new WP_Error( 'not_found', '対象コメントが見つかりませんでした。', array( 'status' => 404 ) );
		}

		if ( ! self::is_record_owned_by_user( $rep, $user, true ) ) {
			return new WP_Error( 'forbidden', 'このコメントを削除する権限がありません。', array( 'status' => 403 ) );
		}

		$deleted = $wpdb->delete( $t_reports, array( 'id' => $report_id ), array( '%d' ) );
		if ( false === $deleted ) {
			return new WP_Error( 'delete_failed', 'コメントの削除に失敗しました。', array( 'status' => 500 ) );
		}

		$payload = self::rebuild_snapshot_json();
		return rest_ensure_response(
			array(
				'deleted' => true,
				'payload' => $payload,
				'mypage'  => $user ? self::build_user_mypage_data( $user ) : null,
			)
		);
	}

	public static function update_question( WP_REST_Request $request ) {
		global $wpdb;
		$is_admin = current_user_can( 'manage_options' );
		$user     = YM_Security::get_current_user_row( $request );
		if ( ! $is_admin && ! $user ) {
			return new WP_Error( 'auth_required', 'ログインが必要です。', array( 'status' => 401 ) );
		}

		$qid         = absint( $request['id'] );
		$t_questions = $wpdb->prefix . 'ym_questions';
		$q           = $wpdb->get_row(
			$wpdb->prepare(
				"SELECT id, venue_id, user_id, nickname, title, body, category, time_slot, party_size, transport, is_urgent, post_anonymous, extra_json
				 FROM {$t_questions} WHERE id = %d AND is_hidden = 0",
				$qid
			),
			ARRAY_A
		);
		if ( ! $q ) {
			return new WP_Error( 'not_found', '対象のお助け募集が見つかりませんでした。', array( 'status' => 404 ) );
		}

		if ( ! self::is_record_owned_by_user( $q, $user, true ) ) {
			return new WP_Error( 'forbidden', 'この募集を編集する権限がありません。', array( 'status' => 403 ) );
		}

		$params     = (array) $request->get_json_params();
		$title      = mb_substr( sanitize_text_field( (string) ( $params['title'] ?? $q['title'] ) ), 0, 60 );
		$body       = mb_substr( sanitize_textarea_field( (string) ( $params['body'] ?? $q['body'] ) ), 0, 140 );
		$category   = YM_Config::normalize_category( (string) ( $params['category'] ?? $q['category'] ) );
		$time_slot  = YM_Config::normalize_time_slot( (string) ( $params['time_slot'] ?? $q['time_slot'] ) );
		$party_size = sanitize_key( (string) ( $params['party_size'] ?? $q['party_size'] ) );
		$transport  = sanitize_key( (string) ( $params['transport'] ?? $q['transport'] ) );
		$is_urgent  = isset( $params['is_urgent'] ) ? ( ! empty( $params['is_urgent'] ) ? 1 : 0 ) : (int) $q['is_urgent'];
		$post_anon  = isset( $params['post_anonymous'] ) ? ( ! empty( $params['post_anonymous'] ) ? 1 : 0 ) : (int) $q['post_anonymous'];

		if ( '' === trim( $title ) ) {
			return new WP_Error( 'invalid_input', 'タイトルは必須です。', array( 'status' => 400 ) );
		}
		if ( YM_Security::contains_url( trim( $title . ' ' . $body ) ) ) {
			return new WP_Error( 'url_forbidden', '募集内容にURLやリンクを含めることはできません。', array( 'status' => 400 ) );
		}
		if ( YM_Security::is_spam_repeated_chars( trim( $title . ' ' . $body ) ) ) {
			return new WP_Error( 'spam_detected', '連続した文字が多すぎるため送信できませんでした。', array( 'status' => 400 ) );
		}

		$existing_extra = ! empty( $q['extra_json'] ) ? ( json_decode( (string) $q['extra_json'], true ) ?: array() ) : array();
		$incoming_extra = isset( $params['extra'] ) && is_array( $params['extra'] ) ? self::sanitize_extra_json( $params['extra'] ) : array();
		$merged_extra   = array_merge( $existing_extra, $incoming_extra );
		if ( isset( $params['also_local_food'] ) ) {
			$merged_extra['also_local_food'] = ! empty( $params['also_local_food'] );
		}

		$ng_check = self::check_ng_words( array( $title, $body, $merged_extra ) );
		if ( is_wp_error( $ng_check ) ) {
			return $ng_check;
		}

		$updated = $wpdb->update(
			$t_questions,
			array(
				'title'          => $title,
				'body'           => $body,
				'category'       => $category,
				'time_slot'      => $time_slot,
				'party_size'     => $party_size,
				'transport'      => $transport,
				'is_urgent'      => $is_urgent,
				'post_anonymous' => $post_anon,
				'extra_json'     => ! empty( $merged_extra ) ? wp_json_encode( $merged_extra, JSON_UNESCAPED_UNICODE ) : '',
			),
			array( 'id' => $qid ),
			array( '%s', '%s', '%s', '%s', '%s', '%s', '%d', '%d', '%s' ),
			array( '%d' )
		);
		if ( false === $updated ) {
			error_log( '[yorimichi-map] update_question DB update failed: ' . (string) $wpdb->last_error );
			return new WP_Error( 'db_error', '募集の更新に失敗しました。', array( 'status' => 500 ) );
		}

		$payload = self::rebuild_snapshot_json();
		return rest_ensure_response(
			array(
				'updated' => true,
				'payload' => $payload,
				'mypage'  => $user ? self::build_user_mypage_data( $user ) : null,
			)
		);
	}

	public static function delete_question( WP_REST_Request $request ) {
		global $wpdb;
		$is_admin = current_user_can( 'manage_options' );
		$user     = YM_Security::get_current_user_row( $request );
		if ( ! $is_admin && ! $user ) {
			return new WP_Error( 'auth_required', 'ログインが必要です。', array( 'status' => 401 ) );
		}

		$qid         = absint( $request['id'] );
		$p           = $wpdb->prefix;
		$t_questions = $p . 'ym_questions';
		$t_reports   = $p . 'ym_spot_reports';

		$q = $wpdb->get_row(
			$wpdb->prepare( "SELECT id, user_id, nickname FROM {$t_questions} WHERE id = %d AND is_hidden = 0", $qid ),
			ARRAY_A
		);
		if ( ! $q ) {
			return new WP_Error( 'not_found', '対象のお助け募集が見つかりませんでした。', array( 'status' => 404 ) );
		}

		if ( ! self::is_record_owned_by_user( $q, $user, true ) ) {
			return new WP_Error( 'forbidden', 'この募集を削除する権限がありません。', array( 'status' => 403 ) );
		}

		$wpdb->query( 'START TRANSACTION' );

		// 紐づく回答レポは削除せず question_id = 0 へ切り離し、店舗本体とレポ本文を保護
		$detached = $wpdb->update(
			$t_reports,
			array( 'question_id' => 0 ),
			array( 'question_id' => $qid ),
			array( '%d' ),
			array( '%d' )
		);
		$del_abuse = $wpdb->delete( $p . 'ym_abuse_reports', array( 'target_type' => 'question', 'target_id' => $qid ), array( '%s', '%d' ) );
		$del_q     = $wpdb->delete( $t_questions, array( 'id' => $qid ), array( '%d' ) );

		if ( false === $detached || false === $del_abuse || false === $del_q ) {
			$wpdb->query( 'ROLLBACK' );
			error_log( '[yorimichi-map] delete_question DB transaction failed: ' . (string) $wpdb->last_error );
			return new WP_Error( 'delete_failed', '募集の削除に失敗しました。', array( 'status' => 500 ) );
		}

		$wpdb->query( 'COMMIT' );
		$payload = self::rebuild_snapshot_json();
		return rest_ensure_response(
			array(
				'deleted'                => true,
				'detached_answers_count' => (int) $detached,
				'payload'                => $payload,
				'mypage'                 => $user ? self::build_user_mypage_data( $user ) : null,
			)
		);
	}

	/**
	 * お助け募集のデフォルト締切判定（対象会場の初回公演日の前日 23:59:59 wp_timezone() 基準）
	 */
	public static function is_question_deadline_passed( int $venue_id, bool $is_urgent = false ): bool {
		if ( $venue_id <= 0 ) {
			return false;
		}
		$dates_raw = get_post_meta( $venue_id, '_ym_event_dates', true );
		$dates     = is_array( $dates_raw ) ? $dates_raw : ( is_string( $dates_raw ) ? json_decode( $dates_raw, true ) : array() );
		if ( ! is_array( $dates ) || empty( $dates ) ) {
			return false;
		}
		$valid = array_values(
			array_filter(
				$dates,
				static fn( $d ): bool => is_string( $d ) && 1 === preg_match( '/^\d{4}-\d{2}-\d{2}$/', $d )
			)
		);
		if ( empty( $valid ) ) {
			return false;
		}
		sort( $valid );
		$tz = wp_timezone();
		try {
			if ( $is_urgent ) {
				$last_live = $valid[ count( $valid ) - 1 ];
				$deadline  = new DateTimeImmutable( $last_live . ' 23:59:59', $tz ); // 当日急募は最終公演日 23:59:59 まで
			} else {
				$first_live = new DateTimeImmutable( $valid[0] . ' 00:00:00', $tz );
				$deadline   = $first_live->modify( '-1 second' ); // 通常は前日 23:59:59 まで
			}
			$now = new DateTimeImmutable( 'now', $tz );
			return $now > $deadline;
		} catch ( Exception $e ) {
			return false;
		}
	}

	public static function toggle_question_helpful( WP_REST_Request $request ) {
		global $wpdb;
		$user = YM_Security::get_current_user_row( $request );
		if ( ! $user ) {
			return new WP_Error( 'auth_required', '「参考になった」を送るにはニックネーム登録（10秒）が必要です。', array( 'status' => 401 ) );
		}
		$qid     = absint( $request['id'] );
		$uid     = (int) $user['id'];
		$t_q     = $wpdb->prefix . 'ym_questions';
		$t_likes = $wpdb->prefix . 'ym_likes';

		$exists_q = (int) $wpdb->get_var( $wpdb->prepare( "SELECT id FROM {$t_q} WHERE id = %d AND is_hidden = 0", $qid ) );
		if ( $exists_q <= 0 ) {
			return new WP_Error( 'not_found', '対象のお助け募集が見つかりませんでした。', array( 'status' => 404 ) );
		}

		$existing = (int) $wpdb->get_var(
			$wpdb->prepare(
				"SELECT id FROM {$t_likes} WHERE user_id = %d AND target_type = 'question_helpful' AND target_id = %d",
				$uid,
				$qid
			)
		);
		if ( $existing > 0 ) {
			$wpdb->delete( $t_likes, array( 'id' => $existing ), array( '%d' ) );
			$active = false;
		} else {
			$wpdb->query(
				$wpdb->prepare(
					"INSERT IGNORE INTO {$t_likes} (user_id, target_type, target_id, created_at) VALUES (%d, 'question_helpful', %d, %s)",
					$uid,
					$qid,
					current_time( 'mysql' )
				)
			);
			$active = true;
		}

		$count = (int) $wpdb->get_var(
			$wpdb->prepare(
				"SELECT COUNT(*) FROM {$t_likes} WHERE target_type = 'question_helpful' AND target_id = %d",
				$qid
			)
		);

		return rest_ensure_response(
			array(
				'helpful'       => $active,
				'helpful_count' => $count,
				'payload'       => self::rebuild_snapshot_json(),
				'mypage'        => self::build_user_mypage_data( $user ),
			)
		);
	}

	public static function toggle_question_save( WP_REST_Request $request ) {
		global $wpdb;
		$user = YM_Security::get_current_user_row( $request );
		if ( ! $user ) {
			return new WP_Error( 'auth_required', 'お助け募集を保存するにはニックネーム登録（10秒）が必要です。', array( 'status' => 401 ) );
		}
		$qid     = absint( $request['id'] );
		$uid     = (int) $user['id'];
		$t_q     = $wpdb->prefix . 'ym_questions';
		$t_likes = $wpdb->prefix . 'ym_likes';

		$exists_q = (int) $wpdb->get_var( $wpdb->prepare( "SELECT id FROM {$t_q} WHERE id = %d AND is_hidden = 0", $qid ) );
		if ( $exists_q <= 0 ) {
			return new WP_Error( 'not_found', '対象のお助け募集が見つかりませんでした。', array( 'status' => 404 ) );
		}

		$existing = (int) $wpdb->get_var(
			$wpdb->prepare(
				"SELECT id FROM {$t_likes} WHERE user_id = %d AND target_type = 'question_saved' AND target_id = %d",
				$uid,
				$qid
			)
		);
		if ( $existing > 0 ) {
			$wpdb->delete( $t_likes, array( 'id' => $existing ), array( '%d' ) );
			$saved = false;
		} else {
			$wpdb->query(
				$wpdb->prepare(
					"INSERT IGNORE INTO {$t_likes} (user_id, target_type, target_id, created_at) VALUES (%d, 'question_saved', %d, %s)",
					$uid,
					$qid,
					current_time( 'mysql' )
				)
			);
			$saved = true;
		}

		return rest_ensure_response(
			array(
				'saved'  => $saved,
				'mypage' => self::build_user_mypage_data( $user ),
			)
		);
	}

	public static function delete_spot_completely( int $spot_id ): bool {
		global $wpdb;
		if ( $spot_id <= 0 ) {
			return false;
		}
		$deleted = $wpdb->delete( $wpdb->prefix . 'ym_spots', array( 'id' => $spot_id ), array( '%d' ) );
		if ( false === $deleted ) {
			return false;
		}
		$wpdb->delete( $wpdb->prefix . 'ym_spot_reports', array( 'spot_id' => $spot_id ), array( '%d' ) );
		$wpdb->delete( $wpdb->prefix . 'ym_plan_items', array( 'spot_id' => $spot_id ), array( '%d' ) );
		$wpdb->query(
			$wpdb->prepare(
				"DELETE FROM {$wpdb->prefix}ym_likes WHERE target_type IN ('spot', 'wishlist', 'visited') AND target_id = %d",
				$spot_id
			)
		);
		$wpdb->delete( $wpdb->prefix . 'ym_abuse_reports', array( 'target_type' => 'spot', 'target_id' => $spot_id ), array( '%s', '%d' ) );

		self::rebuild_snapshot_json();
		return true;
	}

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
