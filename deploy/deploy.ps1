# Redeploys Secret Santa, Sorted to AWS. Needs the AWS CLI signed in (aws sts get-caller-identity).
# Usage: powershell -File deploy/deploy.ps1 [-Target all|api|web]
param([ValidateSet('all','api','web')][string]$Target = 'all')
$ErrorActionPreference = 'Stop'
$Region = 'ap-south-1'; $AppId = 'd2wyo9gjb5ph8j'
$ApiUrl = 'https://q8zw23ld11.execute-api.ap-south-1.amazonaws.com'
$WebUrl = "https://main.$AppId.amplifyapp.com"
$Root = Split-Path -Parent $PSScriptRoot
$Tmp = Join-Path $Root 'deploy/.build'
New-Item -ItemType Directory -Force $Tmp | Out-Null
Set-Location $Root

function Deploy-Lambda($name, $entry) {
  npx esbuild $entry --bundle --platform=node --target=node22 --format=cjs --outfile="$Tmp/$name/index.js" --log-level=warning
  $zip = "$Tmp/$name.zip"; Remove-Item $zip -ErrorAction SilentlyContinue
  Compress-Archive -Path "$Tmp/$name/index.js" -DestinationPath $zip
  aws lambda update-function-code --function-name $name --zip-file "fileb://$zip" --region $Region --query LastUpdateStatus --output text
  aws lambda wait function-updated-v2 --function-name $name --region $Region
}

if ($Target -in 'all','api') {
  Deploy-Lambda 'sss-api' 'services/api/src/lambda.ts'
  Deploy-Lambda 'sss-auth-triggers' 'services/api/src/authTriggers.ts'
}

if ($Target -in 'all','web') {
  $env:VITE_API_URL = $ApiUrl; $env:VITE_PUBLIC_URL = $WebUrl
  npm run build -w @sss/web
  $zip = "$Tmp/web.zip"; Remove-Item $zip -ErrorAction SilentlyContinue
  # tar writes forward-slash paths (Compress-Archive does not, which breaks Amplify). No "./" prefix.
  $names = (Get-ChildItem 'apps/web/dist').Name
  & "$env:WINDIR\System32\tar.exe" -a -cf $zip -C 'apps/web/dist' @names
  $dep = aws amplify create-deployment --app-id $AppId --branch-name main --region $Region --output json | ConvertFrom-Json
  Invoke-RestMethod -Method Put -Uri $dep.zipUploadUrl -ContentType 'application/zip' -InFile $zip | Out-Null
  aws amplify start-deployment --app-id $AppId --branch-name main --job-id $dep.jobId --region $Region --query jobSummary.status --output text
}
Write-Host "Done. $WebUrl"
