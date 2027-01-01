# Example app

A paywall that calls every plugin function, with a log of each result below it.

```bash
pnpm install        # in the repository root: the plugin's JS package
cd examples/basic
pnpm install
```

## iOS, with the test store

```bash
pnpm tauri ios init
pnpm tauri ios dev --open
```

`Example.storekit` holds the products, so no Apple developer account is needed
in the simulator. In Xcode, drag it into the project, then choose it under
Product > Scheme > Edit Scheme > Run > Options > StoreKit Configuration and run
the app from Xcode. Undo purchases under Debug > StoreKit > Manage Transactions.

## Android

Google Play only sells to apps it knows. Change `identifier` in
`src-tauri/tauri.conf.json` to your own app's, create the products listed at the
top of `src/main.ts` in the Play Console, upload a build to any track and sign
in as a license tester.

```bash
pnpm tauri android init
pnpm tauri android dev
```
