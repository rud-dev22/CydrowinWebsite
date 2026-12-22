<?php
namespace Cydrowin;

if ( PHP_SAPI !== 'cli' ) {
    exit;
}

// Intercept the namespaced mail call. Nothing leaves this process.
function mail( $to, $subject, $body, $headers ) {
    global $messages, $accept;
    $messages[] = compact( 'to', 'subject', 'body', 'headers' );
    if ( $accept === null ) {
        throw new \RuntimeException( 'Mail transport unavailable' );
    }
    return $accept;
}

require dirname( __DIR__, 2 ) . '/contact.php';

$messages = [];
$accept = true;
$data = [
    'name' => 'Łucja Żółć',
    'email' => 'test@example.invalid',
    'message' => "Dzień dobry!\nDrugi wiersz.",
    'to' => 'ignored@example.invalid',
];
foreach ( [
    [ 'name' => ' ' ], [ 'name' => str_repeat( 'a', 101 ) ],
    [ 'email' => 'invalid' ], [ 'email' => "a@example.invalid\r\nBcc: other@example.invalid" ],
    [ 'message' => [] ], [ 'message' => "\t\n" ], [ 'message' => str_repeat( 'ą', 5001 ) ],
] as $invalid ) {
    if ( submit_contact( $invalid + $data ) !== 422 || $messages ) {
        throw new \RuntimeException( 'Invalid input reached the mail transport.' );
    }
}

foreach ( [ false, null, true ] as $accept ) {
    $status = submit_contact( $data );
    if ( $status !== ( $accept ? 200 : 503 ) || count( $messages ) !== 1 ) {
        throw new \RuntimeException( 'Unexpected send count or confirmation status.' );
    }
    $mail = array_pop( $messages );
    $body = base64_decode( $mail['body'], true );
    if ( $mail['to'] !== 'biuro@cydrowin.pl' || $mail['headers']['Reply-To'] !== $data['email']
        || ! str_contains( $body, $data['name'] ) || ! str_contains( $body, $data['email'] )
        || ! str_contains( $body, "Dzień dobry!\r\nDrugi wiersz." ) ) {
        throw new \RuntimeException( 'Incorrect recipient, reply address or message.' );
    }
}
echo "Contact form checks passed.\n";
