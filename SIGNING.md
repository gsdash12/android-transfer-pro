# Code signing

To sign Windows builds you need a code signing certificate (PFX) and its password.

Recommended (electron-builder env vars):

- `CSC_LINK` — URL or filesystem path to your `.p12`/.pfx file
- `CSC_KEY_PASSWORD` — password for the certificate

Examples:

PowerShell (temporary env):

```powershell
$env:CSC_LINK = 'C:\path\to\cert.pfx'
$env:CSC_KEY_PASSWORD = 'password'
npm run dist
```

Using a secure CI (recommended): put certificate in CI secrets and set `CSC_LINK` to a secure file, or use `electron-builder` code signing providers.

Windows signtool (manual):

1. Acquire a certificate and install it or keep `cert.pfx`.
2. Use `signtool.exe` from Windows SDK to sign the generated exe/installer:

```powershell
& "C:\Program Files (x86)\Windows Kits\10\bin\x64\signtool.exe" sign /f C:\path\to\cert.pfx /p PASSWORD /tr http://timestamp.digicert.com /td sha256 "dist\Android Transfer Pro Setup 1.0.0.exe"
```

If you want me to automate signing in CI, tell me which provider you're using (GitHub Actions, Azure DevOps, etc.) and I will add the workflow steps.
