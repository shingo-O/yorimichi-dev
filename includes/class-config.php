<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class YM_Config {

	// 距離制限（km）
	public const VENUE_RADIUS_KM = 20.0;
	public const HUB_RADIUS_KM   = 10.0;
	public const HOTEL_RADIUS_KM = 10.0;

	// API枠・保留キュー
	public const DEFAULT_DAILY_API_LIMIT  = 300;
	public const PENDING_SUB_LIMIT_RATIO  = 0.15;
	public const PENDING_QUEUE_MAX_TOTAL  = 50;
	public const PENDING_MAX_PER_IP_DAY   = 3;
	public const PENDING_MIN_COMMENT_LEN  = 10;
	public const PENDING_MAX_RETRIES      = 5;
	public const PENDING_BATCH_PER_RUN    = 10;

	// 通報・モデレーション
	public const ABUSE_AUTO_HIDE_THRESHOLD = 3;
	public const ADMIN_LIST_PER_PAGE       = 50;

	// 画像アップロード
	public const IMAGE_DIR_NAME   = 'yorimichi-images';
	public const CACHE_DIR_NAME   = 'yorimichi-cache';
	public const IMAGE_MAX_BYTES  = 8388608; // 8MB
	public const IMAGE_MAX_DIM    = 800;
	public const IMAGE_QUALITY    = 82;

	// しおり・入力上限
	public const SHIORI_MAX_DAYS       = 7;
	public const SHIORI_MAX_ITEMS      = 100;
	public const SHIORI_MAX_UNPLACED   = 100;
	public const SHIORI_MAX_JSON_BYTES = 65536;

	// セッション・ログ保持
	public const SESSION_TTL_SECONDS = 2592000; // 30日
	public const USAGE_RETENTION_DAYS = 90;

	// レート制限
	public const RL_SPOT_COOLDOWN_SEC     = 45;
	public const RL_SPOT_PER_DAY          = 10;
	public const RL_QUESTION_COOLDOWN_SEC = 45;
	public const RL_QUESTION_PER_DAY      = 10;
	public const RL_REPORT_COOLDOWN_SEC   = 20;
	public const RL_REPORT_PER_DAY        = 20;
	public const RL_SHIORI_COOLDOWN_SEC   = 3;
	public const RL_SHIORI_CREATE_PER_DAY = 30;
	public const RL_SHIORI_PER_DAY        = 300;
	public const RL_LOGIN_PER_10MIN       = 10;
	public const RL_REGISTER_PER_HOUR     = 5;
	public const RL_UPLOAD_PER_HOUR       = 20;
	public const RL_ABUSE_PER_HOUR        = 15;
	public const RL_MAP_PING_PER_MIN      = 10;

	// 許可リスト（PHP / JS 単一ソース）
	public const CATEGORIES = array(
		'ramen'       => 'ラーメン・麺類',
		'local_food'  => '名物・ご当地',
		'cafe'        => '喫茶・カフェ',
		'dining'      => 'ご飯・居酒屋',
		'sightseeing' => '観光・暇つぶし',
		'other'       => 'その他',
	);

	public const CATEGORY_ALIASES = array(
		'meibutsu' => 'local_food',
		'meal'     => 'dining',
		'food'     => 'dining',
		'sight'    => 'sightseeing',
	);

	public const TIME_SLOTS = array(
		'before_live' => '開演前（昼〜夕方）',
		'just_before' => '開場直前・サクッと',
		'after_live'  => '終演後・打ち上げ',
		'anytime'     => 'いつでもOK',
		'morning'     => '朝',
		'lunch'       => '昼',
		'night'       => '夜・宿泊',
	);

	public const SPOT_TAGS = array(
		'reserve'     => '予約推奨',
		'early_close' => '早じまい注意',
		'cash_only'   => '現金のみ',
		'wifi_power'  => '電源・Wi-Fi',
		'near_venue'  => '徒歩圏',
	);

	public const TAG_ALIASES = array(
		'power'    => 'wifi_power',
		'cash'     => 'cash_only',
		'station'  => 'near_venue',
		'walkable' => 'near_venue',
	);

	public const SPOT_TYPES = array(
		'yorimichi',
		'past',
		'local',
		'local_rec',
		'answer',
		'chain',
	);

	public const VISIT_STATUSES = array(
		'visited_now',
		'visited_past',
		'note',
		'closed_info',
	);

	public const SPOT_STATUS_APPROVED = 'approved';
	public const SPOT_STATUS_PENDING  = 'pending_api';
	public const SPOT_STATUS_REJECTED = 'rejected_not_found';

	public const IMAGE_STATUS_NONE            = 'none';
	public const IMAGE_STATUS_APPROVED        = 'approved';
	public const IMAGE_STATUS_PENDING         = 'pending';
	public const IMAGE_STATUS_HIDDEN_REPORTED = 'hidden_reported';
	public const IMAGE_STATUS_DELETED         = 'deleted';

	public const PLACE_ALLOWED_TYPES = array(
		'restaurant',
		'cafe',
		'bakery',
		'bar',
		'convenience_store',
		'fast_food_restaurant',
		'ramen_restaurant',
		'shopping_mall',
		'department_store',
		'tourist_attraction',
		'park',
		'lodging',
		'hotel',
		'train_station',
		'subway_station',
		'bus_station',
		'meal_takeaway',
	);

	// 公開JSONに含める extra_json キー（ホワイトリスト）
	public const PUBLIC_EXTRA_SPOT_KEYS = array(
		'categories',
		'also_local_food',
		'budget',
		'photo_url',
		'rating',
		'user_rating_count',
		'weekday_descriptions',
		'full_business_hours',
		'hub_name',
		'question_id',
		'question_title',
	);

	public const PUBLIC_EXTRA_QUESTION_KEYS = array(
		'lodging_label',
		'lodging_lat',
		'lodging_lng',
		'categories',
		'also_local_food',
		'tags',
	);

	public const PUBLIC_EXTRA_REPORT_KEYS = array(
		'visit_status',
		'x_post_url',
		'budget',
	);

	public const PUBLIC_EXTRA_PLAN_KEYS = array(
		'candidates',
		'private_spots',
		'picks',
		'live_dates',
	);

	public static function normalize_category( string $raw ): string {
		$key = sanitize_key( $raw );
		if ( isset( self::CATEGORY_ALIASES[ $key ] ) ) {
			$key = self::CATEGORY_ALIASES[ $key ];
		}
		return isset( self::CATEGORIES[ $key ] ) ? $key : 'other';
	}

	public static function normalize_time_slot( string $raw ): string {
		$key = sanitize_key( $raw );
		return isset( self::TIME_SLOTS[ $key ] ) ? $key : 'anytime';
	}

	public static function normalize_tags( array $raw_tags ): array {
		$out = array();
		foreach ( $raw_tags as $tag ) {
			$raw = sanitize_text_field( (string) $tag );
			if ( '名物・ご当地' === $raw ) {
				$out[] = '名物・ご当地';
				continue;
			}
			$key = sanitize_key( $raw );
			if ( isset( self::TAG_ALIASES[ $key ] ) ) {
				$key = self::TAG_ALIASES[ $key ];
			}
			if ( isset( self::SPOT_TAGS[ $key ] ) ) {
				$out[] = $key;
			}
		}
		return array_values( array_unique( $out ) );
	}

	public static function to_frontend_config( array $cache_info ): array {
		$browser_key = (string) get_option( 'ym_google_maps_browser_api_key', '' );
		if ( '' === $browser_key ) {
			// 旧キーからの移行フォールバック（設定分離後は空にする）
			$browser_key = (string) get_option( 'ym_google_maps_api_key', '' );
		}

		global $wpdb;
		$daily_limit = max( 1, (int) get_option( 'ym_daily_api_limit', 300 ) );
		$daily_used  = 0;
		if ( isset( $wpdb ) && is_object( $wpdb ) ) {
			$t_usage    = $wpdb->prefix . 'ym_api_usage';
			$today      = wp_date( 'Y-m-d' );
			$daily_used = (int) $wpdb->get_var(
				$wpdb->prepare( "SELECT COALESCE(SUM(used_count), 0) FROM {$t_usage} WHERE usage_date = %s", $today )
			);
		}
		$api_limit_near = $daily_used >= (int) floor( $daily_limit * 0.9 );

		$turnstile_site_key = ( class_exists( 'YM_Security' ) && method_exists( 'YM_Security', 'is_turnstile_enabled' ) && YM_Security::is_turnstile_enabled() )
			? trim( (string) get_option( 'ym_turnstile_site_key', '' ) )
			: '';

		return array(
			'siteTitle'        => (string) get_option( 'ym_site_title', '寄り道お助けマップ' ),
			'restUrl'          => esc_url_raw( rest_url( 'yorimichi/v1/' ) ),
			'snapshotUrl'      => $cache_info['snapshot_url'] ?? '',
			'cacheDirUrl'      => $cache_info['cache_dir_url'] ?? '',
			'mapsApiKey'       => $browser_key,
			'mapId'            => trim( (string) get_option( 'ym_google_maps_map_id', '' ) ),
			'hasApiKey'        => '' !== $browser_key,
			'turnstileSiteKey' => $turnstile_site_key,
			'dailyApiLimit' => $daily_limit,
			'dailyApiUsed'  => $daily_used,
			'apiLimitNear'  => $api_limit_near,
			'isAdmin'       => current_user_can( 'manage_options' ),
			'isDebug'     => ( defined( 'WP_DEBUG' ) && WP_DEBUG ),
			'adminXId'    => (string) get_option( 'ym_admin_x_id', '' ),
			'mainBlogUrl' => (string) get_option( 'ym_main_blog_url', home_url( '/' ) ),
			'termsUrl'    => (string) get_option( 'ym_terms_url', '' ),
			'privacyUrl'  => (string) get_option( 'ym_privacy_url', '' ),
			'hashtag'     => (string) get_option( 'ym_hashtag', '#ずとまよ #寄り道お助けマップ' ),
			'pageUrl'     => (string) get_permalink(),
			'serverToday' => wp_date( 'Y-m-d' ),
			'constants'   => array(
				'categories'    => self::CATEGORIES,
				'timeSlots'     => self::TIME_SLOTS,
				'spotTags'      => self::SPOT_TAGS,
				'visitStatuses' => self::VISIT_STATUSES,
			),
		);
	}
}