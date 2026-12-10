# Install digua on Windows: irm https://raw.githubusercontent.com/coco40725/digua/main/install.ps1 | iex
function Install-Digua {
    $ErrorActionPreference = 'Stop'
    $ProgressPreference = 'SilentlyContinue'
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

    $releaseUrl = $env:DIGUA_RELEASE_URL
    if (-not $releaseUrl) {
        $releaseUrl = 'https://github.com/coco40725/digua/releases/latest/download'
    }
    $releaseUrl = $releaseUrl.TrimEnd('/')

    $installDir = $env:DIGUA_INSTALL_DIR
    if (-not $installDir) {
        $installDir = Join-Path $env:LOCALAPPDATA 'digua'
    }

    if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) {
        throw 'install.ps1 is for Windows; on macOS or Linux run: curl -fsSL https://raw.githubusercontent.com/coco40725/digua/main/install.sh | sh'
    }

    if (-not [Environment]::Is64BitOperatingSystem) {
        throw 'digua is released for 64-bit Windows only'
    }

    $asset = 'digua-windows-x64.zip'
    $work = Join-Path ([IO.Path]::GetTempPath()) ('digua-install-' + [Guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $work | Out-Null

    try {
        Write-Host "Downloading $asset"
        $archive = Join-Path $work $asset
        $sums = Join-Path $work 'SHA256SUMS'
        Invoke-WebRequest -UseBasicParsing -Uri "$releaseUrl/$asset" -OutFile $archive
        Invoke-WebRequest -UseBasicParsing -Uri "$releaseUrl/SHA256SUMS" -OutFile $sums

        $expected = $null
        foreach ($line in Get-Content -Path $sums) {
            $fields = $line -split '\s+', 2
            if ($fields.Count -eq 2 -and $fields[1].TrimStart('*') -eq $asset) {
                $expected = $fields[0].ToLowerInvariant()
            }
        }
        if (-not $expected) {
            throw "SHA256SUMS has no line for $asset"
        }

        $actual = (Get-FileHash -Algorithm SHA256 -Path $archive).Hash.ToLowerInvariant()
        if ($actual -ne $expected) {
            throw "checksum mismatch for $asset (expected $expected, got $actual); nothing was installed"
        }

        $parent = Split-Path -Parent $installDir
        New-Item -ItemType Directory -Force -Path $parent | Out-Null
        $staging = Join-Path $parent ('.digua-staging-' + [Guid]::NewGuid().ToString('N'))
        Expand-Archive -Path $archive -DestinationPath $staging
        if (-not (Test-Path (Join-Path $staging 'digua.exe'))) {
            Remove-Item -Recurse -Force $staging
            throw "$asset has no digua.exe"
        }

        $previous = Join-Path $parent ('.digua-previous-' + [Guid]::NewGuid().ToString('N'))
        if (Test-Path $installDir) {
            try {
                Move-Item -Path $installDir -Destination $previous
            } catch {
                Remove-Item -Recurse -Force $staging
                throw "could not replace $installDir; close every running digua (digua serve windows) and try again"
            }
        }

        try {
            Move-Item -Path $staging -Destination $installDir
        } catch {
            if (Test-Path $previous) {
                Move-Item -Path $previous -Destination $installDir
            }
            throw "could not move the new version into $installDir"
        }

        if (Test-Path $previous) {
            Remove-Item -Recurse -Force $previous -ErrorAction SilentlyContinue
        }

        $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
        $userEntries = @()
        if ($userPath) {
            $userEntries = $userPath -split ';' | Where-Object { $_ }
        }
        if ($userEntries -notcontains $installDir) {
            $newPath = (@($userEntries) + $installDir) -join ';'
            [Environment]::SetEnvironmentVariable('Path', $newPath, 'User')
            Write-Host "Added $installDir to your user PATH (new terminals pick it up)."
        }
        if (($env:Path -split ';') -notcontains $installDir) {
            $env:Path = "$env:Path;$installDir"
        }

        $version = $null
        try {
            $versionFile = Join-Path $work 'VERSION'
            Invoke-WebRequest -UseBasicParsing -Uri "$releaseUrl/VERSION" -OutFile $versionFile
            $version = (Get-Content -Path $versionFile -TotalCount 1).Trim()
        } catch {
            $version = & (Join-Path $installDir 'digua.exe') --version
        }

        Write-Host "Installed digua $version to $installDir"
        Write-Host ''
        Write-Host 'Start it with: digua serve'
        Write-Host "Or double-click digua.bat in $installDir"
    } finally {
        Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
    }
}

Install-Digua
