<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * 将来の「会場別・殿堂入り（終演後1週間締切ランキング＆次回同会場ライブ時のX再投稿）」用下地クラス。
 *
 * 注意: 本クラスは下地（準備）のみを提供し、読み込み時にフック登録・DB変更・外部通信・UI描画を行わない。
 *
 * 将来追加予定のアーカイブテーブル想定スキーマ（例: `{$wpdb->prefix}ym_hof_archives` / 未作成）:
 * - `id`              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT (PRIMARY KEY)
 * - `tour_id`         VARCHAR(64) NOT NULL      ツアー識別子（例: '2027-apikura'）
 * - `hall_key`        VARCHAR(64) NOT NULL      年号を除いた恒久会場キー（例: 'hiroshima-hbg'）
 * - `venue_name`      VARCHAR(150) NOT NULL     集計時点の会場名
 * - `deadline_at`     DATETIME NOT NULL         終演後1週間締切日時（wp_timezone 基準・23:59:59）
 * - `rank`            TINYINT UNSIGNED NOT NULL 順位（1, 2, 3...）
 * - `votes_count`     INT UNSIGNED NOT NULL     締切時点の確定票数
 * - `spot_id`         BIGINT UNSIGNED NOT NULL  対象スポットID（ym_spots.id）
 * - `place_id`        VARCHAR(120) NOT NULL     Google Place ID（スポット削除後も店舗識別可能にする）
 * - `place_name`      VARCHAR(150) NOT NULL     集計時点の店名・スポット名
 * - `comment_excerpt` TEXT NOT NULL             投稿時紹介用のコメント抜粋
 * - `status`          VARCHAR(20) NOT NULL      ステータス（'draft' | 'approved' | 'reposted'）
 * - `reposted_at`     DATETIME NULL             次回同会場ライブ時にX再投稿を完了した日時
 * - `created_at`      DATETIME NOT NULL         レコード作成日時
 *
 * 想定インデックス:
 * - UNIQUE KEY `uniq_tour_hall_rank` (`tour_id`, `hall_key`, `rank`)
 * - KEY `idx_hall_status` (`hall_key`, `status`)
 * - KEY `idx_deadline` (`deadline_at`)
 */
class YM_HOF_Prep {

	/**
	 * 将来の拡張フック名（締切・ランキング確定時 / 次回同会場検出時）
	 */
	public const HOOK_HOF_CLOSED       = 'ym_venue_hof_closed';
	public const HOOK_REVISIT_DETECTED = 'ym_venue_revisit_detected';

	/**
	 * アーカイブ想定ステータス値
	 */
	public const STATUS_DRAFT    = 'draft';
	public const STATUS_APPROVED = 'approved';
	public const STATUS_REPOSTED = 'reposted';

	/**
	 * 終演後から締切までの日数（1週間）
	 */
	public const DEADLINE_OFFSET_DAYS = 7;

	private const DEFAULT_HASHTAG = '#ずとまよ #寄り道お助けマップ';
	private const EXCERPT_MAX_LEN = 60;

	/**
	 * 開催日CSV（YYYY-MM-DD）の最終日から wp_timezone() 基準で7日後 23:59:59 を返す純粋関数。
	 *
	 * @param string $event_dates_csv カンマ区切り等の開催日文字列（例: "2027-01-18,2027-01-19"）。
	 * @return string|null 'Y-m-d H:i:s' 形式の締切日時、有効な日付がない場合は null。
	 */
	public static function calc_deadline_at( string $event_dates_csv ): ?string {
		$trimmed = trim( $event_dates_csv );
		if ( '' === $trimmed ) {
			return null;
		}

		$parts = preg_split( '/[\s,、]+/u', $trimmed );
		if ( ! is_array( $parts ) ) {
			return null;
		}

		$valid = array();
		foreach ( $parts as $part ) {
			if ( '' === $part ) {
				continue;
			}
			if ( preg_match( '/^(\d{4})-(\d{2})-(\d{2})$/', $part, $m ) ) {
				if ( checkdate( (int) $m[2], (int) $m[3], (int) $m[1] ) ) {
					$valid[] = $part;
				}
			}
		}

		if ( empty( $valid ) ) {
			return null;
		}

		$valid = array_values( array_unique( $valid ) );
		sort( $valid, SORT_STRING );
		$last_date = end( $valid );
		if ( ! is_string( $last_date ) || '' === $last_date ) {
			return null;
		}

		$tz = function_exists( 'wp_timezone' ) ? wp_timezone() : new DateTimeZone( 'Asia/Tokyo' );
		$dt = DateTimeImmutable::createFromFormat( '!Y-m-d', $last_date, $tz );
		if ( false === $dt ) {
			return null;
		}

		$deadline = $dt->modify( '+' . self::DEADLINE_OFFSET_DAYS . ' days' );
		if ( false === $deadline ) {
			return null;
		}

		return $deadline->setTime( 23, 59, 59 )->format( 'Y-m-d H:i:s' );
	}

	/**
	 * 終演後1週間締切ランキング確定時のX投稿用テキストを整形するヘルパー（外部通信なし）。
	 *
	 * @param array $entry {
	 *     @type string $venue_name      会場名
	 *     @type int    $rank            順位（1以上）
	 *     @type string $place_name      スポット・店舗名
	 *     @type int    $votes_count     票数
	 *     @type string $comment_excerpt コメント抜粋
	 *     @type string $tour_name       ツアー表示名（任意）
	 *     @type string $tour_id         ツアーID（tour_name 未指定時のフォールバック）
	 *     @type string $url             参照URL（任意）
	 *     @type string $hashtag         ハッシュタグ（未指定時は既定タグを使用）
	 * }
	 * @return string 整形済み投稿テキスト。必須要素が不足する場合は空文字。
	 */
	public static function build_ranking_post_text( array $entry ): string {
		$parsed = self::normalize_entry( $entry );
		if ( null === $parsed ) {
			return '';
		}

		$header = '【殿堂入り発表】' . $parsed['venue_name'];
		if ( '' !== $parsed['tour_label'] ) {
			$header .= '（' . $parsed['tour_label'] . '）';
		}

		return self::assemble_post_text( $header, $parsed['spot_line'], $parsed );
	}

	/**
	 * 次回同会場ライブ検出時のX再投稿用テキストを整形するヘルパー（外部通信なし）。
	 *
	 * @param array $entry {
	 *     @type string $venue_name      会場名
	 *     @type int    $rank            前回順位（1以上）
	 *     @type string $place_name      スポット・店舗名
	 *     @type int    $votes_count     前回獲得票数
	 *     @type string $comment_excerpt コメント抜粋
	 *     @type string $tour_name       過去ツアー表示名（任意）
	 *     @type string $tour_id         過去ツアーID（tour_name 未指定時のフォールバック）
	 *     @type string $url             参照URL（任意）
	 *     @type string $hashtag         ハッシュタグ（未指定時は既定タグを使用）
	 * }
	 * @return string 整形済み再投稿テキスト。必須要素が不足する場合は空文字。
	 */
	public static function build_revisit_post_text( array $entry ): string {
		$parsed = self::normalize_entry( $entry );
		if ( null === $parsed ) {
			return '';
		}

		$header    = '【過去の殿堂入りスポット】' . $parsed['venue_name'];
		$spot_line = ( '' !== $parsed['tour_label'] ? $parsed['tour_label'] . ' ' : '' ) . $parsed['spot_line'];

		return self::assemble_post_text(
			$header,
			$spot_line,
			$parsed,
			'次回の遠征の寄り道参考にどうぞ。'
		);
	}

	private static function normalize_entry( array $entry ): ?array {
		$venue_name = self::clean_text( (string) ( $entry['venue_name'] ?? '' ) );
		$place_name = self::clean_text( (string) ( $entry['place_name'] ?? '' ) );
		if ( '' === $venue_name || '' === $place_name ) {
			return null;
		}

		$tour_label = self::clean_text( (string) ( $entry['tour_name'] ?? ( $entry['tour_id'] ?? '' ) ) );
		$rank       = isset( $entry['rank'] ) ? (int) $entry['rank'] : 0;
		$votes      = isset( $entry['votes_count'] ) ? max( 0, (int) $entry['votes_count'] ) : null;
		$excerpt    = self::clean_text( (string) ( $entry['comment_excerpt'] ?? '' ), self::EXCERPT_MAX_LEN );
		$url        = trim( (string) ( $entry['url'] ?? '' ) );
		$hashtag    = array_key_exists( 'hashtag', $entry )
			? self::clean_text( (string) $entry['hashtag'] )
			: self::DEFAULT_HASHTAG;

		$spot_line = '';
		if ( $rank > 0 ) {
			$spot_line .= '第' . $rank . '位：';
		}
		$spot_line .= $place_name;
		if ( null !== $votes ) {
			$spot_line .= '（' . $votes . '票）';
		}

		return array(
			'venue_name' => $venue_name,
			'tour_label' => $tour_label,
			'spot_line'  => $spot_line,
			'excerpt'    => $excerpt,
			'url'        => $url,
			'hashtag'    => $hashtag,
		);
	}

	private static function assemble_post_text( string $header, string $spot_line, array $parsed, string $closing = '' ): string {
		$lines = array( $header, $spot_line );

		if ( '' !== $parsed['excerpt'] ) {
			$lines[] = '「' . $parsed['excerpt'] . '」';
		}
		if ( '' !== $closing ) {
			$lines[] = $closing;
		}
		if ( '' !== $parsed['url'] ) {
			$lines[] = $parsed['url'];
		}
		if ( '' !== $parsed['hashtag'] ) {
			$lines[] = $parsed['hashtag'];
		}

		return implode( "\n", $lines );
	}

	private static function clean_text( string $raw, int $max_chars = 0 ): string {
		$stripped  = function_exists( 'wp_strip_all_tags' ) ? wp_strip_all_tags( $raw ) : strip_tags( $raw );
		$collapsed = preg_replace( '/\s+/u', ' ', trim( $stripped ) );
		$text      = is_string( $collapsed ) ? $collapsed : trim( $stripped );

		if ( $max_chars > 0 && '' !== $text ) {
			$len = function_exists( 'mb_strlen' ) ? mb_strlen( $text, 'UTF-8' ) : strlen( $text );
			if ( $len > $max_chars ) {
				$cut  = function_exists( 'mb_substr' )
					? mb_substr( $text, 0, $max_chars, 'UTF-8' )
					: substr( $text, 0, $max_chars );
				$text = rtrim( $cut ) . '…';
			}
		}

		return $text;
	}
}
