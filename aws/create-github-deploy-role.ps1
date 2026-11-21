# Crea (una sola vez) lo que necesita GitHub Actions para desplegar sin guardar ninguna clave de AWS:
#  1. AWS confía en los tokens que firma GitHub (proveedor OIDC).
#  2. Un rol que solo puede asumir un workflow de este repo lanzado por un tag v* (ver github-deploy-trust-policy.json).
#     En cada despliegue GitHub recibe credenciales que caducan en una hora.
#  3. Ese rol solo puede subir la imagen a ECR y ejecutar el despliegue en el servidor (github-deploy-policy.json).
# Al final guarda el ARN del rol como variable del repo (AWS_DEPLOY_ROLE_ARN), que usa .github/workflows/deploy.yml.
#
# Uso:  .\aws\create-github-deploy-role.ps1      (necesita aws login como admin y gh autenticado)
$ErrorActionPreference = "Stop"
$role = "ragpeat-github-deploy"
$account = aws sts get-caller-identity --query Account --output text

$providerArn = "arn:aws:iam::${account}:oidc-provider/token.actions.githubusercontent.com"
# "$(...)": sin proveedores la CLI no devuelve nada, y -notmatch sobre una lista vacía da "falso".
$existing = "$(aws iam list-open-id-connect-providers --query 'OpenIDConnectProviderList[].Arn' --output text)"
if ($existing -notmatch [regex]::Escape($providerArn)) {
    # Desde 2023 AWS valida los certificados de GitHub por su cuenta; el thumbprint ya no se usa, pero la API lo pide.
    aws iam create-open-id-connect-provider --url https://token.actions.githubusercontent.com `
        --client-id-list sts.amazonaws.com --thumbprint-list 6938fd4d98bab03faadb97b34396831e3780aea1 | Out-Null
    Write-Host "Proveedor OIDC de GitHub creado"
}

function Write-Filled($name) {
    $path = Join-Path ([IO.Path]::GetTempPath()) $name
    (Get-Content "$PSScriptRoot\$name" -Raw) -replace "ACCOUNT_ID", $account | Set-Content $path -Encoding ascii
    return $path
}
$trust = Write-Filled "github-deploy-trust-policy.json"
$policy = Write-Filled "github-deploy-policy.json"

$roles = "$(aws iam list-roles --query 'Roles[].RoleName' --output text)"
if ($roles -notmatch "\b$role\b") {
    aws iam create-role --role-name $role --assume-role-policy-document "file://$trust" `
        --max-session-duration 3600 --description "GitHub Actions deploy (tags v*) of javimp21/peatying" | Out-Null
    Write-Host "Rol $role creado"
} else {
    aws iam update-assume-role-policy --role-name $role --policy-document "file://$trust"
}
aws iam put-role-policy --role-name $role --policy-name deploy --policy-document "file://$policy"
Remove-Item $trust, $policy

$roleArn = aws iam get-role --role-name $role --query Role.Arn --output text
gh variable set AWS_DEPLOY_ROLE_ARN --repo javimp21/peatying --body $roleArn
Write-Host "Listo: variable AWS_DEPLOY_ROLE_ARN guardada en GitHub"
