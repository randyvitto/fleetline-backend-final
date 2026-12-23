import { envBool, envInt, envString, paymentWindowMinutes } from '@app/shared';

/** payment-service settings (defaults mirror .env.example). */
export function paymentConfig() {
  const isProduction = envBool('MIDTRANS_IS_PRODUCTION', false);
  const mock = envBool('MIDTRANS_MOCK', false);
  return {
    httpPort: envInt('PAYMENT_HTTP_PORT', 4002),
    tcpPort: envInt('PAYMENT_TCP_PORT', 4003),
    mainTcpHost: envString('MAIN_TCP_HOST', 'localhost'),
    mainTcpPort: envInt('MAIN_TCP_PORT', 4001),
    dbName: envString('PAYMENT_DB_NAME', 'fleetline_payment'),
    publicUrl: envString('PAYMENT_PUBLIC_URL', 'http://localhost:4002').replace(/\/+$/, ''),
    windowMinutes: paymentWindowMinutes(),
    midtrans: {
      mock,
      isProduction,
      serverKey: envString('MIDTRANS_SERVER_KEY'),
      // Newer dashboards sign notifications with a separate "Signature Secret Key"
      // (Settings -> Access Keys -> General Credentials). Empty = server key only.
      signatureKey: envString('MIDTRANS_SIGNATURE_KEY'),
      snapUrl: isProduction
        ? 'https://app.midtrans.com/snap/v1/transactions'
        : 'https://app.sandbox.midtrans.com/snap/v1/transactions',
      apiBaseUrl: isProduction ? 'https://api.midtrans.com' : 'https://api.sandbox.midtrans.com',
    },
  };
}

export type PaymentConfig = ReturnType<typeof paymentConfig>;
export const PAYMENT_CONFIG = 'PAYMENT_CONFIG';
