# Installing Shadow Step on iPhone from a Windows Laptop

You do **not** need a Mac to compile **Shadow Step**. GitHub Actions compiles the iOS app on Apple's cloud macOS runners and gives you a ready-to-install `.ipa` file.

---

## Step 1: Push to GitHub & Build the `.ipa`
1. Create a new GitHub repository (public or private) and push the contents of the `ShadowStep/` folder (making sure `.github/workflows/build-ios-ipa.yml` is at the root of the repo).
2. Open your repository on GitHub and click the **Actions** tab.
3. Click **Build Shadow Step iOS IPA** (it starts automatically on push to `main`, or click **Run workflow**).
4. Wait ~2–4 minutes for the green checkmark, open the completed run, and download the **`ShadowStep-iOS-IPA`** artifact zip.
5. Unzip it on your Windows laptop to extract **`ShadowStep-unsigned.ipa`**.

---

## Step 2: Sideload onto Your iPhone (Windows)

### Option A: Sideloadly (Fastest on Windows)
1. Install **iTunes** (non-Microsoft Store version from Apple) and **iCloud** for Windows if not already installed, plus **Sideloadly** (`sideloadly.io`).
2. Connect your iPhone to your Windows laptop via USB and tap **Trust This Computer** on your iPhone.
3. Open **Sideloadly**, drag **`ShadowStep-unsigned.ipa`** into the IPA box, enter your Apple ID, and click **Start**.
4. Wait for Sideloadly to sign and install **Shadow Step** onto your iPhone.

### Option B: AltStore
1. Install **AltServer** on Windows (`altstore.io`) and install **AltStore** onto your iPhone.
2. Copy **`ShadowStep-unsigned.ipa`** to your iPhone (via iCloud Drive / Files) and open it with **AltStore → My Apps → `+`**.

---

## Step 3: Trust & Enable Developer Mode (One-Time on iPhone)
1. On your iPhone, go to **Settings → General → VPN & Device Management**, tap your Apple ID under **Developer App**, and tap **Trust**.
2. On iOS 16+, also enable **Settings → Privacy & Security → Developer Mode** (requires a quick iPhone reboot).
3. Launch **Shadow Step** from your Home Screen!

> **Note on free Apple IDs:** Apple limits free personal signing certificates to **7 days**. Simply reconnect to Sideloadly (or enable Wi-Fi refresh in AltStore/Sideloadly) once a week to refresh without losing your SwiftData save progress.
