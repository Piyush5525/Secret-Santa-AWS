# AWS adapters (not built yet)

Empty on purpose. When we move to AWS, each local adapter in `../local/` gets an AWS twin here,
selected by `APP_ENV=aws` inside `createContext()`. No business logic belongs in an adapter.

| Port            | Local adapter                        | AWS adapter to write                              |
| --------------- | ------------------------------------ | ------------------------------------------------- |
| `AuthProvider`  | OTP printed in terminal + HMAC token | Amazon Cognito (passwordless email OTP)           |
| `Repository`    | DynamoDB Local                       | Amazon DynamoDB (same code, no endpoint override) |
| `GiftAdvisor`   | Rule-based scorer                    | Amazon Bedrock, local scorer kept as fallback     |
| `MessageWriter` | Templates                            | Amazon Bedrock, templates kept as fallback        |
| `Scheduler`     | `setInterval`                        | Amazon EventBridge Scheduler                      |
| `Mailer`        | Writes to terminal                   | Amazon SES                                        |
