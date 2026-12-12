#Requires -Version 7.3

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

$repository = Split-Path -Parent $PSScriptRoot
$revision = (git -C $repository rev-parse HEAD).Trim()
$releaseInputs = @(
    '.dockerignore', 'package.json', 'package-lock.json', 'compose.yaml', 'deploy/compose.oci.yaml',
    'frontend/Dockerfile', 'frontend/index.html', 'frontend/nginx.conf', 'frontend/package.json',
    'frontend/vite.config.js', 'frontend/src', 'backend', 'public', 'shared'
)
$pending = git -C $repository status --porcelain --untracked-files=all -- $releaseInputs
if ($pending) { throw 'Commit changes to the release inputs before building images.' }

$releaseRoot = Join-Path $repository 'backups/oci-releases'
$releaseDirectory = Join-Path $releaseRoot $revision
$checksums = Join-Path $releaseDirectory 'SHA256SUMS'
if (Test-Path -LiteralPath $checksums) { throw "A complete release already exists at $releaseDirectory" }

$images = foreach ($service in @('backend', 'frontend')) {
    $image = "vinyl-wave-${service}:$revision"
    $dockerfile = Join-Path $repository "$service/Dockerfile"
    docker buildx build --platform linux/arm64 --load --file $dockerfile --tag $image `
        --label "org.opencontainers.image.revision=$revision" $repository | Out-Host
    $architecture = docker image inspect --format '{{.Os}}/{{.Architecture}}' $image
    if ($architecture -ne 'linux/arm64') { throw "Unexpected platform for $image" }
    $image
}

$currentRevision = (git -C $repository rev-parse HEAD).Trim()
if ($revision -ne $currentRevision -or (git -C $repository status --porcelain --untracked-files=all -- $releaseInputs)) {
    throw 'Release inputs changed while the images were being built. Build again from the intended commit.'
}

New-Item -ItemType Directory -Path $releaseDirectory -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $repository 'compose.yaml') -Destination $releaseDirectory
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'compose.oci.yaml') -Destination $releaseDirectory
Set-Content -LiteralPath (Join-Path $releaseDirectory 'release.env') -Value "VINYL_WAVE_RELEASE=$revision" -Encoding ascii
docker image save --output (Join-Path $releaseDirectory 'images.tar') $images

$manifest = foreach ($name in @('compose.yaml', 'compose.oci.yaml', 'release.env', 'images.tar')) {
    $digest = (Get-FileHash -LiteralPath (Join-Path $releaseDirectory $name) -Algorithm SHA256).Hash.ToLowerInvariant()
    "$digest  $name"
}
Set-Content -LiteralPath $checksums -Value (($manifest -join "`n") + "`n") -Encoding ascii -NoNewline
Write-Output $releaseDirectory
