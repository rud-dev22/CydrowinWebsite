<?php
// Only PHP's development server runs this router. Its document root contains
// WordPress in zaplecze/ and nothing from the project or the MySQL data directory.
if ( PHP_SAPI !== 'cli-server' ) {
    exit;
}
if ( ( $_SERVER['HTTP_HOST'] ?? '' ) !== '127.0.0.1:18780' ) {
    http_response_code( 400 );
    exit;
}

$path = rawurldecode( explode( '?', $_SERVER['REQUEST_URI'], 2 )[0] );
if ( str_contains( $path, '..' ) || preg_match( '~[\\\\:\x00-\x1f]~', $path ) ) {
    http_response_code( 404 );
    exit;
}
if ( str_starts_with( $path, '/zaplecze/' ) ) {
    return false;
}
if ( $path === '/contact.php' ) {
    require dirname( __DIR__ ) . '/contact.php';
    return true;
}
if ( $path === '/' ) {
    $path = '/index.html';
}
$file = dirname( __DIR__ ) . $path;
if ( ! preg_match( '~^/(?:[A-Za-z0-9_-]+\.(?:html|css|js)|assets/[^?]+\.(?:png|jpe?g|woff2|webp|svg|ico|avif))$~iD', $path )
    || ! is_file( $file ) ) {
    http_response_code( 404 );
    exit;
}
$types = [
    'html' => 'text/html; charset=utf-8', 'css' => 'text/css; charset=utf-8',
    'js' => 'text/javascript; charset=utf-8', 'woff2' => 'font/woff2',
    'png' => 'image/png', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg',
    'svg' => 'image/svg+xml', 'webp' => 'image/webp', 'ico' => 'image/x-icon', 'avif' => 'image/avif',
];
$ext = strtolower( pathinfo( $file, PATHINFO_EXTENSION ) );
header( 'Content-Type: ' . $types[ $ext ] );
header( 'Cache-Control: no-cache' );
if ( $ext === 'html' ) {
    echo str_replace(
        '<script src="cart.js" defer>',
        '<script src="cart.js" data-catalog="zaplecze/?rest_route=/cydrowin/v1/products" data-orders="zaplecze/?rest_route=/cydrowin/v1/orders" defer>',
        file_get_contents( $file )
    );
} else {
    readfile( $file );
}
