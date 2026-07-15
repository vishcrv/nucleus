$repo = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Start-Process -FilePath "npm.cmd" -ArgumentList "run", "dev" `
  -WorkingDirectory $repo -WindowStyle Hidden `
  -RedirectStandardOutput "$repo\dev.log" `
  -RedirectStandardError "$repo\dev-error.log"
