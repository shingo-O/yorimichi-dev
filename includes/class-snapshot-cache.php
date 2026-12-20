<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class YM_Snapshot_Cache {

	public static function get_cache_paths(): array {
		$upload_dir = wp_upload_dir();
		$dir        = trailingslashit( $upload_dir['basedir'] ) . YM_Config::CACHE_DIR_NAME;
		$url        = trailingslashit( $upload_dir['baseurl'] ) . YM_Config::CACHE_DIR_NAME;
		$photos_dir = $dir . '/photos';
		$photos_url = trailingslashit( $url ) . 'photos';

		return array(
			'dir'           => $dir,
			'cache_dir_url' => trailingslashit( $url ),
			'photos_dir'    => $photos_dir,
			'photos_url'    => $photos_url,
			'snapshot_path' => $dir . '/snapshot.json',
			'snapshot_url'  => trailingslashit( $url ) . 'snapshot.json',
			'lock_path'     => $dir . '/snapshot.lock',
		);
	}

	public static function get_local_cached_photo_url( string $place_id ): string {
		// Google Place Photos キャッシュ利用は廃止済み
		return '';
	}

	public static function ensure_snapshot(): array {
		$paths = self::get_cache_paths();
		if ( ! file_exists( $paths['snapshot_path'] ) ) {
			self::rebuild();
		}
		$ver = file_exists( $paths['snapshot_path'] ) ? (string) filemtime( $paths['snapshot_path'] ) : YM_VERSION;
		return array(
			'snapshot_url'  => $paths['snapshot_url'] . '?v=' . $ver,
			'cache_dir_url' => $paths['cache_dir_url'],
		);
	}

	/**
	 * 排他ロック＋一時ファイル＋rename()によるアトミック書き出し
	 *
	 * @return array|false 生成されたペイロード配列、失敗時は false
	 */
	public static function rebuild() {
		$paths = self::get_cache_paths();
		if ( ! wp_mkdir_p( $paths['dir'] ) || ! wp_mkdir_p( $paths['photos_dir'] ) ) {
			error_log( '[YorimichiMap] Failed to create cache dir: ' . $paths['dir'] );
			return false;
		}

		$lock_fp = @fopen( $paths['lock_path'], 'c' );
		if ( ! $lock_fp ) {
			error_log( '[YorimichiMap] Failed to open snapshot lock file.' );
			return false;
		}

		if ( ! flock( $lock_fp, LOCK_EX ) ) {
			fclose( $lock_fp );
			error_log( '[YorimichiMap] Failed to acquire snapshot lock.' );
			return false;
		}

		try {
			$payload = self::build_full_payload();
			$json    = wp_json_encode( $payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES );
			if ( ! is_string( $json ) ) {
				error_log( '[YorimichiMap] Failed to encode snapshot JSON.' );
				return false;
			}

			if ( ! self::atomic_write( $paths['snapshot_path'], $paths['dir'], $json ) ) {
				return false;
			}

			return $payload;
		} finally {
			flock( $lock_fp, LOCK_UN );
			fclose( $lock_fp );
		}
	}

	public static function write_shiori_json( array $plan ): bool {
		if ( empty( $plan['share_code'] ) || empty( $plan['is_public'] ) ) {
			if ( ! empty( $plan['share_code'] ) ) {
				self::delete_shiori_json( (string) $plan['share_code'] );
			}
			return false;
		}
		$safe_code = preg_replace( '/[^a-zA-Z0-9\-]/', '', (string) $plan['share_code'] );
		if ( '' === $safe_code ) {
			return false;
		}
		$paths = self::get_cache_paths();
		if ( ! wp_mkdir_p( $paths['dir'] ) ) {
			return false;
		}
		$json = wp_json_encode( $plan, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES );
		if ( ! is_string( $json ) ) {
			return false;
		}
		return self::atomic_write( $paths['dir'] . '/shiori-' . $safe_code . '.json', $paths['dir'], $json );
	}

	public static function delete_shiori_json( string $share_code ): bool {
		$safe_code = preg_replace( '/[^a-zA-Z0-9\-]/', '', $share_code );
		if ( '' === $safe_code ) {
			return false;
		}
		$paths = self::get_cache_paths();
		$file  = $paths['dir'] . '/shiori-' . $safe_code . '.json';
		if ( file_exists( $file ) ) {
			return @unlink( $file );
		}
		return true;
	}

	private static function atomic_write( string $dest_path, string $dir, string $content ): bool {
		$tmp_file = tempnam( $dir, 'ym_tmp_' );
		if ( false === $tmp_file ) {
			error_log( '[YorimichiMap] tempnam failed in: ' . $dir );
			return false;
		}

		$written = file_put_contents( $tmp_file, $content );
		if ( false === $written || $written < strlen( $content ) ) {
			@unlink( $tmp_file );
			error_log( '[YorimichiMap] Partial write while building JSON cache.' );
			return false;
		}

		@chmod( $tmp_file, 0644 );
		if ( ! @rename( $tmp_file, $dest_path ) ) {
			@unlink( $tmp_file );
			error_log( '[YorimichiMap] Failed to atomically replace cache file: ' . $dest_path );
			return false;
		}

		return true;
	}

	private static function filter_extra( ?string $json, array $allowed_keys ): array {
		if ( empty( $json ) ) {
			return array();
		}
		$decoded = json_decode( $json, true );
		if ( ! is_array( $decoded ) ) {
			return array();
		}
		return array_intersect_key( $decoded, array_flip( $allowed_keys ) );
	}

	public static function map_spot_public( array $row, array $reports = array(), array $crowd_stats = array() ): array {
		$is_anon = ! empty( $row['post_anonymous'] );
		$tags    = ! empty( $row['tags_json'] ) ? json_decode( (string) $row['tags_json'], true ) : array();
		$extra   = self::filter_extra( $row['extra_json'] ?? null, YM_Config::PUBLIC_EXTRA_SPOT_KEYS );
		$cat     = YM_Config::normalize_category( (string) ( $row['category'] ?? 'other' ) );

		$cats = array( $cat );
		if ( ! empty( $extra['categories'] ) && is_array( $extra['categories'] ) ) {
			foreach ( $extra['categories'] as $c ) {
				$cats[] = YM_Config::normalize_category( (string) $c );
			}
		}
		$cats                = array_values( array_unique( $cats ) );
		$extra['categories'] = $cats;

		$image_url = ( ( $row['image_status'] ?? '' ) === YM_Config::IMAGE_STATUS_APPROVED )
			? (string) ( $row['image_url'] ?? '' )
			: '';

		$is_google_photo = static function ( string $u ): bool {
			return '' === $u || str_contains( $u, 'yorimichi-cache/photos/' ) || str_contains( $u, 'places.googleapis.com' );
		};

		$user_photos = array();
		$seen_urls   = array();
		if ( '' !== $image_url && ! $is_google_photo( $image_url ) ) {
			$seen_urls[ $image_url ] = true;
			$user_photos[]           = array(
				'url'        => $image_url,
				'created_at' => (string) ( $row['created_at'] ?? '' ),
			);
		}
		foreach ( $reports as $rep ) {
			$rurl = (string) ( $rep['image_url'] ?? '' );
			if ( '' !== $rurl && ! isset( $seen_urls[ $rurl ] ) && ! $is_google_photo( $rurl ) ) {
				$seen_urls[ $rurl ] = true;
				$user_photos[]      = array(
					'url'        => $rurl,
					'created_at' => (string) ( $rep['created_at'] ?? '' ),
				);
			}
		}
		$photo_url = ! empty( $user_photos ) ? (string) $user_photos[0]['url'] : '';

		$business_hours = (string) ( $row['business_hours'] ?? '' );
		if ( ! empty( $extra['full_business_hours'] ) ) {
			$business_hours = (string) $extra['full_business_hours'];
		}

		$today       = wp_date( 'Y-m-d' );
		$crowd_today = ( ( $row['crowd_today_date'] ?? '' ) === $today ) ? (int) ( $row['crowd_today_count'] ?? 0 ) : 0;

		return array(
			'id'                   => (int) $row['id'],
			'venue_id'             => (int) $row['venue_id'],
			'spot_type'            => (string) $row['spot_type'],
			'category'             => $cat,
			'categories'           => $cats,
			'time_slot'            => YM_Config::normalize_time_slot( (string) ( $row['time_slot'] ?? 'anytime' ) ),
			'status'               => (string) ( $row['status'] ?? YM_Config::SPOT_STATUS_APPROVED ),
			'tags'                 => is_array( $tags ) ? YM_Config::normalize_tags( $tags ) : array(),
			'place_name'           => (string) $row['place_name'],
			'address'              => (string) $row['address'],
			'business_hours'       => $business_hours,
			'google_place_id'      => (string) $row['google_place_id'],
			'image_url'            => $image_url,
			'photo_url'            => $photo_url,
			'user_photos'          => $user_photos,
			'rating'               => isset( $extra['rating'] ) ? (float) $extra['rating'] : null,
			'user_rating_count'    => (int) ( $extra['user_rating_count'] ?? 0 ),
			'weekday_descriptions' => ( ! empty( $extra['weekday_descriptions'] ) && is_array( $extra['weekday_descriptions'] ) ) ? $extra['weekday_descriptions'] : array(),
			'lat'                  => (float) $row['lat'],
			'lng'                  => (float) $row['lng'],
			'comment'              => (string) $row['comment'],
			'nickname'             => $is_anon ? '名無しの遠征民' : (string) $row['nickname'],
			'is_anonymous'         => $is_anon,
			// 匿名投稿時の名寄せ防止: user_idは公開JSONに含めない
			'likes_count'          => (int) $row['likes_count'],
			'crowd_today_count'    => $crowd_today,
			'crowd_stats'          => ! empty( $crowd_stats ) ? $crowd_stats : array( 'total_groups' => 0, 'slots' => array() ),
			'extra'                => $extra,
			'reports'              => $reports,
			'created_at'           => (string) $row['created_at'],
		);
	}

	public static function map_question_public( array $row ): array {
		$is_anon = ! empty( $row['post_anonymous'] );
		return array(
			'id'           => (int) $row['id'],
			'venue_id'     => (int) $row['venue_id'],
			'category'     => YM_Config::normalize_category( (string) ( $row['category'] ?? 'other' ) ),
			'time_slot'    => YM_Config::normalize_time_slot( (string) ( $row['time_slot'] ?? 'before_live' ) ),
			'party_size'   => (string) $row['party_size'],
			'transport'    => (string) $row['transport'],
			'is_urgent'    => (int) $row['is_urgent'],
			'is_closed'    => (int) $row['is_closed'],
			'is_official'  => (int) ( $row['is_official'] ?? 0 ),
			'title'        => (string) $row['title'],
			'body'         => (string) $row['body'],
			'nickname'     => $is_anon ? '名無しの遠征民' : (string) $row['nickname'],
			'is_anonymous' => $is_anon,
			'extra'        => self::filter_extra( $row['extra_json'] ?? null, YM_Config::PUBLIC_EXTRA_QUESTION_KEYS ),
			'created_at'   => (string) $row['created_at'],
		);
	}

	public static function map_report_public( array $row ): array {
		$is_anon   = ! empty( $row['post_anonymous'] );
		$image_url = ( ( $row['image_status'] ?? '' ) === YM_Config::IMAGE_STATUS_APPROVED )
			? (string) ( $row['image_url'] ?? '' )
			: '';

		return array(
			'id'           => (int) $row['id'],
			'spot_id'      => (int) $row['spot_id'],
			'question_id'  => (int) $row['question_id'],
			'comment'      => (string) $row['comment'],
			'image_url'    => $image_url,
			'nickname'     => $is_anon ? '名無しの遠征民' : (string) $row['nickname'],
			'is_anonymous' => $is_anon,
			'extra'        => self::filter_extra( $row['extra_json'] ?? null, YM_Config::PUBLIC_EXTRA_REPORT_KEYS ),
			'created_at'   => (string) $row['created_at'],
		);
	}

	/**
	 * N+1解消: 全公開しおりの items を IN 句1発で一括取得
	 */
	public static function hydrate_plans_batch( array $plan_rows ): array {
		global $wpdb;
		if ( empty( $plan_rows ) ) {
			return array();
		}

		$plan_ids = array_map( static fn( array $r ): int => (int) $r['id'], $plan_rows );
		$in_sql   = implode( ',', array_fill( 0, count( $plan_ids ), '%d' ) );

		$items_rows = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT i.id, i.plan_id, i.item_type, i.status, i.spot_id, i.day_number, i.target_date, i.time_slot, i.custom_time, i.end_time, i.duration_minutes, i.custom_title, i.memo, i.place_json, i.sort_order,
				        s.id AS joined_spot_id, s.venue_id AS spot_venue_id, s.place_name AS spot_place_name, s.category AS spot_category, s.business_hours AS spot_business_hours, s.lat AS spot_lat, s.lng AS spot_lng, s.google_place_id AS spot_google_place_id
				 FROM {$wpdb->prefix}ym_plan_items i
				 LEFT JOIN {$wpdb->prefix}ym_spots s ON i.spot_id = s.id AND i.spot_id > 0
				 WHERE i.plan_id IN ({$in_sql})
				 ORDER BY i.plan_id ASC, i.day_number ASC, i.sort_order ASC, i.id ASC",
				$plan_ids
			),
			ARRAY_A
		);

		$by_plan = array();
		foreach ( (array) $items_rows as $it ) {
			$pid          = (int) $it['plan_id'];
			$spot_id      = (int) $it['spot_id'];
			$raw_type     = (string) ( $it['item_type'] ?? '' );
			$raw_status   = (string) ( $it['status'] ?? '' );
			$custom_time  = (string) ( $it['custom_time'] ?? '' );
			$custom_title = (string) ( $it['custom_title'] ?? '' );
			$trimmed_ttl  = trim( $custom_title );

			$status = ( 'candidate' === $raw_status || 'candidate' === $raw_type || '' === trim( $custom_time ) )
				? 'candidate'
				: 'scheduled';

			if ( $spot_id > 0 ) {
				$item_type = 'spot';
			} elseif ( 'グッズ受け取り' === $trimmed_ttl ) {
				$item_type = 'goods';
			} elseif ( in_array( $raw_type, array( 'live', 'official' ), true ) || str_ends_with( $trimmed_ttl, '開場' ) || str_ends_with( $trimmed_ttl, '開演' ) ) {
				$item_type = 'live';
			} else {
				$item_type = 'custom';
			}

			$dto = array(
				'id'               => (int) $it['id'],
				'plan_id'          => $pid,
				'item_type'        => $item_type,
				'status'           => $status,
				'spot_id'          => $spot_id,
				'day_number'       => (int) $it['day_number'],
				'target_date'      => (string) $it['target_date'],
				'time_slot'        => (string) $it['time_slot'],
				'custom_time'      => $custom_time,
				'end_time'         => (string) ( $it['end_time'] ?? '' ),
				'duration_minutes' => max( 15, (int) ( $it['duration_minutes'] ?? 60 ) ),
				'custom_title'     => $custom_title,
				'memo'             => (string) $it['memo'],
				'sort_order'       => (int) $it['sort_order'],
			);

			if ( $spot_id > 0 && ! empty( $it['joined_spot_id'] ) ) {
				$dto['spot'] = array(
					'id'              => (int) $it['joined_spot_id'],
					'venue_id'        => (int) ( $it['spot_venue_id'] ?? 0 ),
					'place_name'      => (string) ( $it['spot_place_name'] ?? '' ),
					'category'        => (string) ( $it['spot_category'] ?? '' ),
					'business_hours'  => (string) ( $it['spot_business_hours'] ?? '' ),
					'lat'             => (float) ( $it['spot_lat'] ?? 0 ),
					'lng'             => (float) ( $it['spot_lng'] ?? 0 ),
					'google_place_id' => (string) ( $it['spot_google_place_id'] ?? '' ),
				);
			} elseif ( $spot_id === 0 && ! empty( $it['place_json'] ) ) {
				$decoded_place = json_decode( (string) $it['place_json'], true );
				if ( is_array( $decoded_place ) && ( ! empty( $decoded_place['place_name'] ) || ! empty( $decoded_place['lat'] ) ) ) {
					$dto['place'] = array(
						'place_name'      => (string) ( $decoded_place['place_name'] ?? '' ),
						'address'         => (string) ( $decoded_place['address'] ?? '' ),
						'business_hours'  => (string) ( $decoded_place['business_hours'] ?? '' ),
						'google_place_id' => (string) ( $decoded_place['google_place_id'] ?? '' ),
						'lat'             => (float) ( $decoded_place['lat'] ?? 0 ),
						'lng'             => (float) ( $decoded_place['lng'] ?? 0 ),
					);
				}
			}

			$by_plan[ $pid ][] = $dto;
		}

		$out = array();
		foreach ( $plan_rows as $row ) {
			$pid   = (int) $row['id'];
			$items = $by_plan[ $pid ] ?? array();
			$out[] = array(
				'id'             => $pid,
				'share_code'     => (string) $row['share_code'],
				'owner_username' => (string) $row['owner_username'],
				'venue_id'       => (int) $row['venue_id'],
				'title'          => (string) $row['title'],
				'start_date'     => (string) $row['start_date'],
				'days_count'     => (int) $row['days_count'],
				'is_public'      => (int) $row['is_public'],
				'is_official'    => (int) ( $row['is_official'] ?? 0 ),
				'is_guest'       => (int) ( $row['is_guest'] ?? 0 ),
				'note'           => (string) ( $row['note'] ?? '' ),
				'extra'          => self::filter_extra( $row['extra_json'] ?? null, YM_Config::PUBLIC_EXTRA_PLAN_KEYS ),
				'likes_count'    => (int) $row['likes_count'],
				'item_count'     => count( $items ),
				'items'          => $items,
				'updated_at'     => (string) $row['updated_at'],
				'created_at'     => (string) ( $row['created_at'] ?? '' ),
			);
		}

		return $out;
	}

	public static function build_full_payload(): array {
		global $wpdb;
		$p = $wpdb->prefix;

		$report_rows = (array) $wpdb->get_results(
			"SELECT id, spot_id, question_id, post_anonymous, image_url, image_status, comment, extra_json, nickname, created_at
			 FROM {$p}ym_spot_reports
			 WHERE is_hidden = 0
			 ORDER BY id ASC",
			ARRAY_A
		);
		$reports_by_spot = array();
		foreach ( $report_rows as $rr ) {
			$reports_by_spot[ (int) $rr['spot_id'] ][] = self::map_report_public( $rr );
		}

		$crowd_rows = (array) $wpdb->get_results(
			"SELECT i.spot_id, i.target_date, i.time_slot, COUNT(DISTINCT i.plan_id) AS groups_cnt
			 FROM {$p}ym_plan_items i
			 INNER JOIN {$p}ym_plans pl ON pl.id = i.plan_id
			 WHERE pl.is_hidden = 0 AND i.item_type = 'spot' AND i.status = 'scheduled' AND i.spot_id > 0
			 GROUP BY i.spot_id, i.target_date, i.time_slot",
			ARRAY_A
		);
		$crowd_by_spot = array();
		foreach ( $crowd_rows as $cr ) {
			$sid = (int) $cr['spot_id'];
			if ( ! isset( $crowd_by_spot[ $sid ] ) ) {
				$crowd_by_spot[ $sid ] = array(
					'total_groups' => 0,
					'slots'        => array(),
				);
			}
			$cnt                                    = (int) $cr['groups_cnt'];
			$crowd_by_spot[ $sid ]['total_groups'] += $cnt;
			$crowd_by_spot[ $sid ]['slots'][]       = array(
				'date'      => (string) $cr['target_date'],
				'time_slot' => (string) $cr['time_slot'],
				'groups'    => $cnt,
			);
		}

		$spot_rows = (array) $wpdb->get_results(
			"SELECT id, venue_id, post_anonymous, spot_type, category, time_slot, status, tags_json, extra_json, place_name, address, business_hours, google_place_id, image_url, image_status, lat, lng, comment, nickname, likes_count, crowd_today_count, crowd_today_date, created_at
			 FROM {$p}ym_spots
			 WHERE is_hidden = 0 AND status != 'rejected_not_found'
			 ORDER BY id DESC
			 LIMIT 1000",
			ARRAY_A
		);

		$spots          = array();
		$spots_by_venue = array();
		foreach ( $spot_rows as $sr ) {
			$sid = (int) $sr['id'];
			$vid = (int) $sr['venue_id'];
			$spots[] = self::map_spot_public(
				$sr,
				$reports_by_spot[ $sid ] ?? array(),
				$crowd_by_spot[ $sid ] ?? array()
			);
			$spots_by_venue[ $vid ] = ( $spots_by_venue[ $vid ] ?? 0 ) + 1;
		}

		$venue_posts = get_posts(
			array(
				'post_type'   => 'ym_venue',
				'post_status' => 'publish',
				'numberposts' => -1,
				'orderby'     => 'menu_order ID',
				'order'       => 'ASC',
			)
		);

		$venues = array();
		foreach ( $venue_posts as $vp ) {
			$vid         = (int) $vp->ID;
			$hubs_raw    = (string) get_post_meta( $vid, '_ym_hubs_json', true );
			$raw_dates   = (string) get_post_meta( $vid, '_ym_event_dates', true );
			$event_dates = array_values( array_filter( array_map( 'trim', explode( ',', $raw_dates ) ) ) );
			$venues[]    = array(
				'id'          => $vid,
				'name'        => (string) $vp->post_title,
				'title'       => (string) $vp->post_title,
				'tour'        => (string) ( get_post_meta( $vid, '_ym_tour', true ) ?: 'アピクラ電機 2027' ),
				'prefecture'  => (string) get_post_meta( $vid, '_ym_prefecture', true ),
				'dates'       => (string) get_post_meta( $vid, '_ym_dates', true ),
				'event_dates' => $event_dates,
				'open_time'   => (string) ( get_post_meta( $vid, '_ym_open_time', true ) ?: '17:00' ),
				'start_time'  => (string) ( get_post_meta( $vid, '_ym_start_time', true ) ?: '18:00' ),
				'end_time'    => '20:30',
				'lat'         => (float) get_post_meta( $vid, '_ym_lat', true ),
				'lng'         => (float) get_post_meta( $vid, '_ym_lng', true ),
				'hubs'        => '' !== $hubs_raw ? ( json_decode( $hubs_raw, true ) ?: array() ) : array(),
				'spot_count'  => (int) ( $spots_by_venue[ $vid ] ?? 0 ),
				'badge_title' => (string) $vp->post_title . ' 遠征マスター',
			);
		}

		$q_helpful_rows = (array) $wpdb->get_results(
			"SELECT target_id, COUNT(*) AS cnt FROM {$p}ym_likes WHERE target_type = 'question_helpful' GROUP BY target_id",
			ARRAY_A
		);
		$q_helpful_map = array();
		foreach ( $q_helpful_rows as $hr ) {
			$q_helpful_map[ (int) $hr['target_id'] ] = (int) $hr['cnt'];
		}

		$q_rows = (array) $wpdb->get_results(
			"SELECT id, venue_id, post_anonymous, category, time_slot, party_size, transport, is_urgent, is_closed, is_official, title, body, extra_json, nickname, created_at
			 FROM {$p}ym_questions
			 WHERE is_hidden = 0
			 ORDER BY is_urgent DESC, id DESC
			 LIMIT 500",
			ARRAY_A
		);
		$questions = array();
		foreach ( $q_rows as $qr ) {
			$mapped                  = self::map_question_public( $qr );
			$mapped['helpful_count'] = $q_helpful_map[ (int) $qr['id'] ] ?? 0;
			$questions[]             = $mapped;
		}

		$plan_rows = (array) $wpdb->get_results(
			"SELECT id, share_code, owner_username, venue_id, title, start_date, days_count, is_public, is_official, is_guest, note, extra_json, likes_count, created_at, updated_at
			 FROM {$p}ym_plans
			 WHERE is_public = 1 AND is_hidden = 0
			 ORDER BY updated_at DESC
			 LIMIT 200",
			ARRAY_A
		);
		$public_plans = self::hydrate_plans_batch( $plan_rows );

		$blog_posts = get_posts(
			array(
				'post_type'   => 'ym_blog',
				'post_status' => 'publish',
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
				'title'    => (string) $bp->post_title,
				'url'      => (string) get_post_meta( $bp->ID, '_ym_blog_url', true ),
				'author'   => (string) get_post_meta( $bp->ID, '_ym_author', true ),
				'is_admin' => (int) get_post_meta( $bp->ID, '_ym_is_admin', true ),
			);
		}

		return array(
			'generated_at' => wp_date( 'c' ),
			'venues'       => $venues,
			'spots'        => $spots,
			'questions'    => $questions,
			'public_plans' => $public_plans,
			'blogs'        => $blogs,
		);
	}
}
