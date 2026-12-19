/** All configuration comes from environment variables. Nothing is hardcoded. */
export interface AppConfig {
  /** "local" = DynamoDB Local + terminal OTP; "aws" = Cognito + Lambda. */
  appEnv: 'local' | 'aws';
  /** Cognito user pool and app client (APP_ENV=aws only). */
  cognitoUserPoolId?: string;
  cognitoClientId?: string;
  port: number;
  tableName: string;
  /** DynamoDB Local URL. Leave unset to talk to real Amazon DynamoDB later. */
  dynamoEndpoint?: string;
  region: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  tokenSecret: string;
  opsEmails: string[];
  fulfilmentSpeed: 'demo' | 'real';
  webOrigin: string;
}

type Env = Record<string, string | undefined>;

function required(env: Env, name: string): string {
  const value = env[name];
  if (!value) throw new Error(`Missing environment variable ${name}. Copy .env.example to .env.`);
  return value;
}

/** Database settings only. Scripts such as the seed need these but not the token secret. */
export function loadDbConfig(env: Env = process.env): DbConfig {
  const config: DbConfig = {
    tableName: env.TABLE_NAME ?? 'SecretSantaSorted',
    region: env.AWS_REGION ?? 'ap-south-1',
  };
  if (env.DYNAMO_ENDPOINT) config.dynamoEndpoint = env.DYNAMO_ENDPOINT;
  // Temporary credentials (Lambda sets a session token) must go through the SDK's own chain.
  if (!env.AWS_SESSION_TOKEN) {
    if (env.AWS_ACCESS_KEY_ID) config.accessKeyId = env.AWS_ACCESS_KEY_ID;
    if (env.AWS_SECRET_ACCESS_KEY) config.secretAccessKey = env.AWS_SECRET_ACCESS_KEY;
  }
  return config;
}

export function loadConfig(env: Env = process.env): AppConfig {
  const appEnv = env.APP_ENV ?? 'local';
  if (appEnv !== 'local' && appEnv !== 'aws')
    throw new Error(`APP_ENV=${appEnv} is not supported; use "local" or "aws".`);
  const speed = env.FULFILMENT_SPEED ?? 'demo';
  if (speed !== 'demo' && speed !== 'real')
    throw new Error('FULFILMENT_SPEED must be demo or real');

  const config: AppConfig = {
    appEnv,
    port: Number(env.PORT ?? 4000),
    tableName: env.TABLE_NAME ?? 'SecretSantaSorted',
    region: env.AWS_REGION ?? 'ap-south-1',
    // On AWS, Cognito issues and verifies tokens, so no HMAC secret is needed.
    tokenSecret: appEnv === 'aws' ? (env.TOKEN_SECRET ?? '') : required(env, 'TOKEN_SECRET'),
    opsEmails: (env.OPS_EMAILS ?? '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
    fulfilmentSpeed: speed,
    webOrigin: env.WEB_ORIGIN ?? 'http://localhost:5173',
  };
  if (appEnv === 'aws') {
    config.cognitoUserPoolId = required(env, 'COGNITO_USER_POOL_ID');
    config.cognitoClientId = required(env, 'COGNITO_CLIENT_ID');
  }
  if (env.DYNAMO_ENDPOINT) config.dynamoEndpoint = env.DYNAMO_ENDPOINT;
  // Temporary credentials (Lambda sets a session token) must go through the SDK's own chain.
  if (!env.AWS_SESSION_TOKEN) {
    if (env.AWS_ACCESS_KEY_ID) config.accessKeyId = env.AWS_ACCESS_KEY_ID;
    if (env.AWS_SECRET_ACCESS_KEY) config.secretAccessKey = env.AWS_SECRET_ACCESS_KEY;
  }
  return config;
}

/** Only the settings needed to reach the database. */
export type DbConfig = Pick<
  AppConfig,
  'tableName' | 'region' | 'dynamoEndpoint' | 'accessKeyId' | 'secretAccessKey'
>;
