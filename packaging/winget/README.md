# Carrot Notes — Windows Package Manager (winget) Manifests

These manifests target [`microsoft/winget-pkgs`](https://github.com/microsoft/winget-pkgs) under:

```text
manifests/s/shakerbr/CarrotNotes/0.4.1/
```

## Validate & Submit (on Windows)

```powershell
winget validate --manifest packaging\winget
```

Or submit directly via `wingetcreate` (Microsoft's official CLI):

```powershell
wingetcreate new https://github.com/shakerbr/carrot-notes/releases/download/v0.4.1/carrotnotes_0.4.1_x64-setup.exe
```

Once merged into `microsoft/winget-pkgs`, Windows users can install with:

```powershell
winget install shakerbr.CarrotNotes
```
