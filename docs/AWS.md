# Secret Santa, Sorted on AWS (region ap-south-1)

Live site: https://main.d2wyo9gjb5ph8j.amplifyapp.com (Amplify Hosting, served through CloudFront)

| Service | Resource | What it does |
| --- | --- | --- |
| **Amplify** | app `d2wyo9gjb5ph8j`, branch `main` | Hosts the web app (manual zip deploys) |
| **API Gateway** | HTTP API `q8zw23ld11` | `https://q8zw23ld11.execute-api.ap-south-1.amazonaws.com`, CORS limited to the site |
| **Lambda** | `sss-api` | The whole API (`services/api/src/lambda.ts`) |
| **Lambda** | `sss-auth-triggers` | Cognito custom-auth triggers: email a 6-digit code (`authTriggers.ts`) |
| **Cognito** | user pool `ap-south-1_MwQtirnwf`, client `6brni0lghuv8k9ar4r2pnrnhbq` | Users, sessions and tokens; passwordless email code; `ops` group |
| **DynamoDB** | table `SecretSantaSorted` (+ `GSI1`) | All app data, pay-per-request |
| **EventBridge Scheduler** | `sss-fulfilment-simulator` (1 min), `sss-reminders` (1 day) | Background jobs |
| **IAM** | `sss-lambda-role`, `sss-scheduler-role` | Least-privilege roles for the above |

Redeploy after a code change: `powershell -File deploy/deploy.ps1` (`-Target api` or `-Target web` for one half).

Notes
- Login codes are emailed through the SMTP account configured in the `sss-auth-triggers` environment (Gmail SMTP).
  Cognito's own email sender and SES are not used (new-account limits); moving to SES later only needs the trigger changed.
- `OPS_EMAILS` (Lambda environment of `sss-api`) lists the emails that get the fulfilment "ops" role.
