<?php
namespace Cydrowin;

const CONTACT_ADDRESS = 'biuro@cydrowin.pl';

function submit_contact( array $data ): int {
    $name = $data['name'] ?? null;
    $email = $data['email'] ?? null;
    $message = $data['message'] ?? null;
    if ( ! is_string( $name ) || ! is_string( $email ) || ! is_string( $message )
        || ! preg_match( '/\A[^\x00-\x1f\x7f]{1,100}\z/u', $name ) || ! preg_match( '/\S/u', $name )
        || strlen( $email ) > 254 || preg_match( '/[\x00-\x20\x7f,<>]/', $email )
        || ! filter_var( $email, FILTER_VALIDATE_EMAIL )
        || ! preg_match( '/\A[^\x00]{1,5000}\z/u', $message ) || ! preg_match( '/\S/u', $message ) ) {
        return 422;
    }

    // Keep the visitor's address out of the envelope and the From header.
    $headers = [
        'From' => 'Cydrowin <' . CONTACT_ADDRESS . '>',
        'Reply-To' => $email,
        'MIME-Version' => '1.0',
        'Content-Type' => 'text/plain; charset=UTF-8',
        'Content-Transfer-Encoding' => 'base64',
    ];
    $message = preg_replace( "/\r\n?|\n/", "\r\n", trim( $message ) );
    $body = "Imię i nazwisko: " . trim( $name ) . "\r\nAdres e-mail: $email\r\n\r\n$message";
    try {
        $sent = @mail( CONTACT_ADDRESS, 'Cydrowin - formularz kontaktowy', chunk_split( base64_encode( $body ) ), $headers );
    } catch ( \Throwable $error ) {
        return 503;
    }
    return $sent === true ? 200 : 503;
}

if ( PHP_SAPI === 'cli' ) {
    return;
}

header( 'Content-Type: application/json; charset=utf-8' );
header( 'Cache-Control: no-store' );
if ( $_SERVER['REQUEST_METHOD'] !== 'POST' ) {
    header( 'Allow: POST' );
    $status = 405;
} elseif ( ( $_SERVER['HTTP_SEC_FETCH_SITE'] ?? 'same-origin' ) !== 'same-origin' ) {
    $status = 403;
} elseif ( strtolower( trim( explode( ';', $_SERVER['CONTENT_TYPE'] ?? '' )[0] ) ) !== 'application/json' ) {
    $status = 415;
} else {
    $body = file_get_contents( 'php://input', false, null, 0, 65537 );
    if ( strlen( $body ) > 65536 ) {
        $status = 413;
    } else {
        $data = json_decode( $body, true, 4 );
        $status = is_array( $data ) ? submit_contact( $data ) : 400;
    }
}
http_response_code( $status );
echo json_encode( [ 'sent' => $status === 200 ] );
