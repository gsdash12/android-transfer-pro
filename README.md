# Android Transfer Pro

> High-speed PC ↔ Android file transfer (Electron + adbkit)

Quick start

1. Install Node.js 18+ and ensure `npm` is on your PATH.
2. From PowerShell or CMD:

```powershell
cd /d D:\android-transfer-pro
npm install
npm start
```

Build Windows installer

```powershell
# optional: install NSIS if you want the nsis target
choco install nsis

cd /d D:\android-transfer-pro
npm run dist
```

Notes

- Add a 256×256 ICO at `build/icon.ico` to brand the installer (optional).
- If `npm run dist` fails with missing NSIS, install NSIS or change the `win.target` in `package.json`.
- For faster packaging without an installer, set a `portable` target in `build.win.target`.

Security

Run `npm audit` and `npm audit fix` to review dependency vulnerabilities before shipping.

License

This scaffold is provided as-is for development and learning.