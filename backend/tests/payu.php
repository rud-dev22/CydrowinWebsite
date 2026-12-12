<?php
// Standalone checks for the PayU response. No network, account or WordPress required.
if ( PHP_SAPI !== 'cli' ) {
    exit;
}
define( 'ABSPATH', __DIR__ );
define( 'Cydrowin\\LOCAL_ORDERS', true );
function wp_get_environment_type() { return 'local'; }
function add_action( ...$args ) {}
function add_filter( ...$args ) {}
require dirname( __DIR__ ) . '/cydrowin-payu.php';

$payment = [ 'id' => 'TEST123', 'reference' => 'example', 'total' => 5500 ];
$order = [
    'orderId' => 'TEST123', 'extOrderId' => 'example', 'merchantPosId' => '300746',
    'currencyCode' => 'PLN', 'totalAmount' => '5500', 'status' => 'COMPLETED',
];
$example = [ 'status' => [ 'statusCode' => 'SUCCESS' ], 'orders' => [ $order ] ];
foreach ( [ 'NEW', 'PENDING', 'WAITING_FOR_CONFIRMATION', 'CANCELED', 'COMPLETED' ] as $status ) {
    $result = $example;
    $result['orders'][0]['status'] = $status;
    if ( Cydrowin\sandbox_status( $result, $payment ) !== $status ) {
        throw new RuntimeException( "Incorrect status $status" );
    }
}
$reject = static function ( $result ) use ( $payment ) {
    try {
        Cydrowin\sandbox_status( $result, $payment );
    } catch ( RuntimeException $error ) {
        return;
    }
    throw new RuntimeException( 'Accepted an invalid PayU response' );
};
$reject( [] );
$reject( [ 'status' => [ 'statusCode' => 'ERROR' ], 'orders' => [ $order ] ] );
$reject( [ 'orders' => [ $order, $order ] ] + $example );
foreach ( [ 'orderId' => 'OTHER', 'extOrderId' => 'different', 'status' => 'SUCCESS',
    'merchantPosId' => '123', 'currencyCode' => 'EUR', 'totalAmount' => '55' ] as $key => $value ) {
    $result = $example;
    $result['orders'][0][ $key ] = $value;
    $reject( $result );
    unset( $result['orders'][0][ $key ] );
    $reject( $result );
}
echo "PayU response checks passed.\n";
