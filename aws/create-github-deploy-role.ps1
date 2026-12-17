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
if ($LASTEXITCODE -ne 0 -or $account -isnot [string] -or $account -notmatch '^[0-9]{12}$') {
    throw "No se pudo comprobar la cuenta de AWS."
}

# El sub inmutable incluye los ID del propietario y del repositorio, no solo sus nombres.
$prefix = gh api repos/javimp21/peatying/actions/oidc/customization/sub `
    --jq 'select(.use_default and .use_immutable_subject) | .sub_claim_prefix'
if ($LASTEXITCODE -ne 0 -or $prefix -isnot [string] -or $prefix -cnotmatch '^repo:javimp21@[0-9]+/peatying@[0-9]+$') {
    throw "No se pudo verificar el prefijo OIDC inmutable de javimp21/peatying."
}

$providerArn = "arn:aws:iam::${account}:oidc-provider/token.actions.githubusercontent.com"
# "$(...)": sin proveedores la CLI no devuelve nada, y -notmatch sobre una lista vacía da "falso".
$existing = "$(aws iam list-open-id-connect-providers --query 'OpenIDConnectProviderList[].Arn' --output text)"
if ($LASTEXITCODE -ne 0) { throw "No se pudieron consultar los proveedores OIDC de AWS." }
if ($existing -notmatch [regex]::Escape($providerArn)) {
    # Desde 2023 AWS valida los certificados de GitHub por su cuenta; el thumbprint ya no se usa, pero la API lo pide.
    aws iam create-open-id-connect-provider --url https://token.actions.githubusercontent.com `
        --client-id-list sts.amazonaws.com --thumbprint-list 6938fd4d98bab03faadb97b34396831e3780aea1 | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "No se pudo crear el proveedor OIDC de GitHub." }
    Write-Host "Proveedor OIDC de GitHub creado"
}

function Write-Filled($name, $path) {
    $template = Get-Content "$PSScriptRoot\$name" -Raw
    $template.Replace("ACCOUNT_ID", $account).Replace("GITHUB_SUB_PREFIX", $prefix) | Set-Content $path -Encoding ascii
}

$roles = "$(aws iam list-roles --query 'Roles[].RoleName' --output text)"
if ($LASTEXITCODE -ne 0) { throw "No se pudieron consultar los roles de AWS." }
$trust = [IO.Path]::GetTempFileName()
$policy = [IO.Path]::GetTempFileName()
try {
    Write-Filled "github-deploy-trust-policy.json" $trust
    Write-Filled "github-deploy-policy.json" $policy
    if (($roles -split '\s+') -notcontains $role) {
        aws iam create-role --role-name $role --assume-role-policy-document "file://$trust" `
            --max-session-duration 3600 --description "GitHub Actions deploy (tags v*) of javimp21/peatying" | Out-Null
        if ($LASTEXITCODE -ne 0) { throw "No se pudo crear el rol $role." }
        Write-Host "Rol $role creado"
    } else {
        aws iam update-assume-role-policy --role-name $role --policy-document "file://$trust"
        if ($LASTEXITCODE -ne 0) { throw "No se pudo actualizar la confianza OIDC de $role." }
    }
    aws iam put-role-policy --role-name $role --policy-name deploy --policy-document "file://$policy"
    if ($LASTEXITCODE -ne 0) { throw "No se pudieron configurar los permisos de $role." }
} finally {
    Remove-Item -LiteralPath $trust, $policy
}

$roleArn = aws iam get-role --role-name $role --query Role.Arn --output text
if ($LASTEXITCODE -ne 0 -or $roleArn -isnot [string] -or $roleArn -cne "arn:aws:iam::${account}:role/$role") {
    throw "No se pudo verificar el ARN de $role."
}
gh variable set AWS_DEPLOY_ROLE_ARN --repo javimp21/peatying --body $roleArn
if ($LASTEXITCODE -ne 0) { throw "No se pudo guardar AWS_DEPLOY_ROLE_ARN en GitHub." }
Write-Host "Listo: variable AWS_DEPLOY_ROLE_ARN guardada en GitHub"
