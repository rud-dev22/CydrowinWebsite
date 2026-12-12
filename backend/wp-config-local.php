<?php
// Copied to www/zaplecze/wp-config.php by local.ps1. Secrets stay above www.
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}
$local = json_decode( file_get_contents( dirname( __DIR__, 2 ) . '/private.json' ), true, 16, JSON_THROW_ON_ERROR );
define( 'DB_NAME', 'cydrowin' );
define( 'DB_USER', 'cydrowin' );
define( 'DB_PASSWORD', $local['db'] );
define( 'DB_HOST', '127.0.0.1:13316' );
define( 'DB_CHARSET', 'utf8mb4' );
define( 'DB_COLLATE', '' );
$table_prefix = 'cw_';
foreach ( [ 'AUTH_KEY', 'SECURE_AUTH_KEY', 'LOGGED_IN_KEY', 'NONCE_KEY',
    'AUTH_SALT', 'SECURE_AUTH_SALT', 'LOGGED_IN_SALT', 'NONCE_SALT' ] as $key ) {
    define( $key, hash_hmac( 'sha512', $key, $local['salt'] ) );
}
unset( $local, $key );

define( 'WP_HOME', 'http://127.0.0.1:18780/zaplecze' );
define( 'WP_SITEURL', WP_HOME );
define( 'WP_ENVIRONMENT_TYPE', 'local' );
define( 'WP_DEBUG', false );
define( 'WP_HTTP_BLOCK_EXTERNAL', true );
// Permit only the PayU test API. All other external WordPress HTTP requests stay blocked.
define( 'WP_ACCESSIBLE_HOSTS', 'secure.snd.payu.com' );
define( 'DISALLOW_FILE_MODS', true );
define( 'DISABLE_WP_CRON', true );
define( 'WP_MEMORY_LIMIT', '256M' );
define( 'WP_MAX_MEMORY_LIMIT', '512M' );
require_once ABSPATH . 'wp-settings.php';
