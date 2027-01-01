<?php
if (PHP_SAPI !== 'cli') {
	http_response_code(403);
	exit;
}

$root = dirname(__DIR__);
$pass = 0;
$fail = 0;

function ym_test_assert(bool $cond, string $name, string $detail = ''): void {
	global $pass, $fail;
	if ($cond) {
		$pass++;
		echo "[PASS] {$name}" . ($detail !== '' ? " - {$detail}" : '') . PHP_EOL;
	} else {
		$fail++;
		fwrite(STDERR, "[FAIL] {$name}" . ($detail !== '' ? " - {$detail}" : '') . PHP_EOL);
	}
}

// 1. コアPHP群の php -l 構文チェック
$phpFiles = [
	'yorimichi-map.php',
	'includes/class-config.php',
	'includes/class-db.php',
	'includes/class-security.php',
	'includes/class-snapshot-cache.php',
	'includes/class-places-client.php',
	'includes/class-image-storage.php',
	'includes/class-api.php',
	'templates/map-page.php',
];

foreach ($phpFiles as $rel) {
	$abs = $root . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $rel);
	if (!file_exists($abs)) {
		ym_test_assert(false, "php -l {$rel}", 'file not found');
		continue;
	}
	$out = [];
	$code = 0;
	exec(escapeshellarg(PHP_BINARY) . ' -l ' . escapeshellarg($abs) . ' 2>&1', $out, $code);
	ym_test_assert($code === 0, "php -l {$rel}", trim(implode(' ', $out)));
}

// 2. 最小限の WordPress スタブを定義して YM_API を読み込む
if (!defined('ABSPATH')) {
	define('ABSPATH', $root . DIRECTORY_SEPARATOR);
}
if (!function_exists('absint')) {
	function absint($maybeint): int {
		return abs((int) $maybeint);
	}
}
if (!function_exists('sanitize_key')) {
	function sanitize_key(string $key): string {
		return preg_replace('/[^a-z0-9_\-]/', '', strtolower($key)) ?? '';
	}
}
if (!function_exists('sanitize_text_field')) {
	function sanitize_text_field(string $str): string {
		return trim(strip_tags($str));
	}
}
if (!function_exists('wp_strip_all_tags')) {
	function wp_strip_all_tags(string $text): string {
		return strip_tags($text);
	}
}
if (!function_exists('get_post_meta')) {
	function get_post_meta(int $post_id, string $key = '', bool $single = false) {
		return $single ? '' : [];
	}
}
if (!function_exists('wp_date')) {
	function wp_date(string $format, ?int $timestamp = null): string {
		return date($format, $timestamp ?? time());
	}
}
if (!function_exists('home_url')) {
	function home_url(string $path = '/'): string {
		return 'https://example.test' . $path;
	}
}
if (!function_exists('wp_json_encode')) {
	function wp_json_encode($data, int $options = 0, int $depth = 512) {
		return json_encode($data, $options, $depth);
	}
}
if (!class_exists('WP_Error')) {
	class WP_Error {
		public string $code;
		public string $message;
		public $data;
		public function __construct(string $code = '', string $message = '', $data = '') {
			$this->code = $code;
			$this->message = $message;
			$this->data = $data;
		}
		public function get_error_code(): string { return $this->code; }
		public function get_error_message(): string { return $this->message; }
	}
}
if (!function_exists('is_wp_error')) {
	function is_wp_error($thing): bool {
		return $thing instanceof WP_Error;
	}
}
if (!class_exists('WP_REST_Request')) {
	class WP_REST_Request {
		private array $headers;
		private array $params;
		public function __construct(array $headers = [], array $params = []) {
			$this->headers = [];
			foreach ($headers as $k => $v) {
				$this->headers[strtolower($k)] = $v;
			}
			$this->params = $params;
		}
		public function get_header(string $key): string {
			$norm = strtolower(str_replace('-', '_', $key));
			foreach ($this->headers as $hk => $hv) {
				if (str_replace('-', '_', $hk) === $norm) {
					return (string) $hv;
				}
			}
			return '';
		}
		public function get_param(string $key) {
			return $this->params[$key] ?? null;
		}
	}
}

$ym_test_options = [];
$ym_test_usage_count = 0;
$ym_test_remote_post_calls = 0;

if (!function_exists('wp_remote_post')) {
	function wp_remote_post(string $url, array $args = []) {
		global $ym_test_remote_post_calls;
		$ym_test_remote_post_calls++;
		return new WP_Error('blocked_in_test', 'External HTTP is blocked in unit test');
	}
}
if (!function_exists('get_option')) {
	function get_option(string $name, $default = false) {
		global $ym_test_options;
		if (array_key_exists($name, $ym_test_options)) {
			return $ym_test_options[$name];
		}
		if ($name === 'ym_ng_words' && class_exists('YM_API')) {
			return implode("\n", YM_API::get_default_ng_words_preset());
		}
		return $default;
	}
}

$wpdb = new class {
	public string $prefix = 'wp_';
	public function prepare(string $query, ...$args): string {
		return $query;
	}
	public function get_var(string $query) {
		global $ym_test_usage_count;
		return $ym_test_usage_count;
	}
};

require_once $root . '/includes/class-config.php';
require_once $root . '/includes/class-security.php';
require_once $root . '/includes/class-places-client.php';
require_once $root . '/includes/class-snapshot-cache.php';
require_once $root . '/includes/class-api.php';

// 3. YM_API::mask_plan_private_locations_for_public() のホテル座標マスク検証
$samplePlan = [
	'id' => 1,
	'venue_id' => 0,
	'title' => 'テスト遠征しおり',
	'is_public' => 1,
	'extra' => [
		'private_spots' => [
			[
				'type' => 'hotel',
				'name' => 'テスト駅前ホテル',
				'lat' => 35.6812,
				'lng' => 139.7671,
				'blurred_lat' => 35.6800,
				'blurred_lng' => 139.7650,
				'hub_label' => '東京駅周辺',
			],
		],
	],
	'items' => [
		[
			'spot_id' => 0,
			'custom_title' => 'ホテルチェックイン',
			'place' => [
				'place_name' => 'テスト駅前ホテル',
				'address' => '東京都千代田区丸の内1-1-1',
				'google_place_id' => 'ChIJ_secret_hotel',
				'lat' => 35.6812,
				'lng' => 139.7671,
				'is_private' => 1,
			],
		],
	],
];

$masked = YM_API::mask_plan_private_locations_for_public($samplePlan);
$maskedPrivateSpot = $masked['extra']['private_spots'][0] ?? [];
$privateSpotMasked = !empty($maskedPrivateSpot['is_blurred'])
	&& ($maskedPrivateSpot['name'] ?? '') === '東京駅周辺'
	&& !isset($maskedPrivateSpot['blurred_lat'])
	&& abs((float) ($maskedPrivateSpot['lat'] ?? 0) - 35.6800) < 0.0001;
ym_test_assert($privateSpotMasked, 'mask_plan_private_locations_for_public blurs private_spots hotel to hub');

$maskedItem = $masked['items'][0] ?? [];
$maskedPlace = $maskedItem['place'] ?? [];
$itemMasked = !empty($maskedPlace['is_blurred'])
	&& ($maskedPlace['address'] ?? 'x') === ''
	&& ($maskedPlace['google_place_id'] ?? 'x') === ''
	&& ($maskedItem['custom_title'] ?? '') === '宿泊先（周辺エリア）';
ym_test_assert($itemMasked, 'mask_plan_private_locations_for_public masks private lodging item address/place_id/title');

// 4. NGワード正規化・誤爆防止検証
$norm = YM_API::normalize_for_ng_check('  テ ス ト　ＡＢＣ  ');
ym_test_assert($norm !== '', 'normalize_for_ng_check returns normalized string', "got={$norm}");

$safeWords = ['まんじゅう', 'ちんすこう', '会場周辺の美味しいカフェ'];
foreach ($safeWords as $word) {
	$res = YM_API::test_ng_words_text($word);
	$matched = !empty($res['matched']);
	ym_test_assert(!$matched, "NG word false-positive guard: {$word}");
}

$preset = YM_API::get_default_ng_words_preset();
if (!empty($preset)) {
	$firstNg = (string) $preset[0];
	$ngRes = YM_API::test_ng_words_text($firstNg);
	ym_test_assert(!empty($ngRes['matched']), 'NG word detection hits default preset entry');
} else {
	ym_test_assert(false, 'get_default_ng_words_preset returns non-empty array');
}

// 5. 23会場シードJSON検証
$venuesPath = $root . '/data/tour-2027-venues.json';
$venuesJson = file_exists($venuesPath) ? json_decode((string) file_get_contents($venuesPath), true) : null;
$venuesList = is_array($venuesJson) && isset($venuesJson['venues']) && is_array($venuesJson['venues']) ? $venuesJson['venues'] : [];
ym_test_assert(count($venuesList) === 23, 'data/tour-2027-venues.json decodes to 23 venues', 'count=' . count($venuesList));

// 6. YM_Security 認証トークン抽出（ヘッダーのみ・クエリ拒否）＆距離計算
$reqBearer = new WP_REST_Request(['Authorization' => 'Bearer tok_abc123'], ['token' => 'query_should_ignore']);
ym_test_assert(
	YM_Security::extract_request_token($reqBearer) === 'tok_abc123',
	'YM_Security::extract_request_token reads Bearer header'
);
$reqCustom = new WP_REST_Request(['X-YM-Auth-Token' => 'custom_tok_456'], []);
ym_test_assert(
	YM_Security::extract_request_token($reqCustom) === 'custom_tok_456',
	'YM_Security::extract_request_token reads X-YM-Auth-Token header'
);
$reqQueryOnly = new WP_REST_Request([], ['token' => 'leak_in_url_999', 'auth_token' => 'leak_in_url_999']);
ym_test_assert(
	YM_Security::extract_request_token($reqQueryOnly) === '',
	'YM_Security::extract_request_token ignores URL query params'
);
$distKm = YM_Security::haversine_km(35.6812, 139.7671, 35.6751, 139.7633);
ym_test_assert(
	$distKm > 0.6 && $distKm < 0.95,
	'YM_Security::haversine_km calculates Tokyo->Yurakucho ~0.76km',
	'got=' . round($distKm, 3) . 'km'
);

// 7. YM_Places_Client 日次クォータ上限ロック（課金ゼロ保証）
$ym_test_options['ym_google_maps_server_api_key'] = 'TEST_SERVER_KEY';
$ym_test_options['ym_daily_api_limit'] = 30;
$ym_test_usage_count = 10; // 3バケット合計 = 30（上限到達）
$ym_test_remote_post_calls = 0;
ym_test_assert(
	YM_Places_Client::can_consume_quota(1) === false,
	'YM_Places_Client::can_consume_quota returns false when daily limit reached'
);
$quotaRes = YM_Places_Client::autocomplete('東京駅');
ym_test_assert(
	is_wp_error($quotaRes) && $quotaRes->get_error_code() === 'daily_quota_exceeded' && $ym_test_remote_post_calls === 0,
	'YM_Places_Client::autocomplete blocks request with daily_quota_exceeded without external HTTP'
);
$ym_test_options = [];
$ym_test_usage_count = 0;

// 8. YM_Snapshot_Cache 匿名投稿（post_anonymous=1）の user_id 非露出＆ニックネーム秘匿
$anonSpot = YM_Snapshot_Cache::map_spot_public([
	'id' => 101,
	'venue_id' => 1,
	'user_id' => 42,
	'post_anonymous' => 1,
	'user_display_name' => '実名ユーザー太郎',
	'nickname' => '実名ユーザー太郎',
	'spot_type' => 'normal',
	'category' => 'cafe',
	'time_slot' => 'before',
	'status' => 'verified',
	'place_name' => '駅前カフェ',
	'address' => '東京都千代田区',
	'business_hours' => '',
	'google_place_id' => '',
	'image_url' => '',
	'image_status' => 'none',
	'lat' => 35.68,
	'lng' => 139.76,
	'comment' => 'おいしかった',
	'likes_count' => 3,
	'created_at' => '2027-01-15 12:00:00',
]);
ym_test_assert(
	!array_key_exists('user_id', $anonSpot) && $anonSpot['is_anonymous'] === true && $anonSpot['nickname'] === '名無しの遠征民',
	'YM_Snapshot_Cache::map_spot_public strips user_id and masks nickname when post_anonymous=1'
);

$anonQuestion = YM_Snapshot_Cache::map_question_public([
	'id' => 201,
	'venue_id' => 1,
	'user_id' => 42,
	'post_anonymous' => 1,
	'user_display_name' => '実名ユーザー太郎',
	'nickname' => '実名ユーザー太郎',
	'category' => 'dining',
	'time_slot' => 'after',
	'party_size' => 'solo',
	'transport' => 'train',
	'is_urgent' => 0,
	'is_closed' => 0,
	'is_official' => 0,
	'title' => '終演後のご飯',
	'body' => '一人でも入りやすい店',
	'created_at' => '2027-01-15 12:00:00',
]);
ym_test_assert(
	!array_key_exists('user_id', $anonQuestion) && $anonQuestion['is_anonymous'] === true && $anonQuestion['nickname'] === '名無しの遠征民',
	'YM_Snapshot_Cache::map_question_public strips user_id and masks nickname when post_anonymous=1'
);

$anonReport = YM_Snapshot_Cache::map_report_public([
	'id' => 301,
	'spot_id' => 101,
	'question_id' => 0,
	'user_id' => 42,
	'post_anonymous' => 1,
	'user_display_name' => '実名ユーザー太郎',
	'nickname' => '実名ユーザー太郎',
	'image_url' => '',
	'image_status' => 'none',
	'comment' => '追記レポ',
	'created_at' => '2027-01-15 13:00:00',
]);
ym_test_assert(
	!array_key_exists('user_id', $anonReport) && $anonReport['is_anonymous'] === true && $anonReport['nickname'] === '名無しの遠征民',
	'YM_Snapshot_Cache::map_report_public strips user_id and masks nickname when post_anonymous=1'
);

echo PHP_EOL . "=== PHP TEST SUMMARY: PASS={$pass}, FAIL={$fail} ===" . PHP_EOL;
exit($fail > 0 ? 1 : 0);
