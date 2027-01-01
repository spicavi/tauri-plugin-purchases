# tauri-plugin-purchases

In-app purchases and subscriptions for [Tauri 2](https://tauri.app) apps, with
one JavaScript API over **StoreKit 2** on iOS and **Google Play Billing** on
Android.

[![npm](https://img.shields.io/npm/v/@spicavi/tauri-plugin-purchases)](https://www.npmjs.com/package/@spicavi/tauri-plugin-purchases)
[![crates.io](https://img.shields.io/crates/v/tauri-plugin-purchases)](https://crates.io/crates/tauri-plugin-purchases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](https://github.com/spicavi/tauri-plugin-purchases/blob/main/LICENSE)

![The example app on iOS: a paywall with a free trial, Apple's payment sheet, and the active subscription](https://raw.githubusercontent.com/spicavi/tauri-plugin-purchases/main/docs/images/ios.png)

*The [example app](https://github.com/spicavi/tauri-plugin-purchases/tree/main/examples/basic)
on iOS, buying from a local StoreKit test store.*

- **Products** with localized prices, billing periods and introductory offers,
  including whether this account can still use the offer
- **Purchases** where cancelling is a result, not an error
- **Restore, entitlements and renewal status**
- **Events** for purchases that complete outside your app, such as a parent's
  approval or a refund
- **A credential for your server** with every purchase, so you can verify it
  with Apple or Google

## Platform support

|                     | iOS                    | Android                | Desktop |
| ------------------- | ---------------------- | ---------------------- | ------- |
| Store               | StoreKit 2             | Google Play Billing 8  | none    |
| Minimum version     | iOS 15                 | Android 7 (API 24)     |         |
| Subscriptions       | yes                    | yes                    | no      |
| One-time purchases  | yes                    | yes                    | no      |
| Consumables         | yes, see [below](#consumables) | bought once only, see [below](#consumables) | no |

On desktop `isSupported()` answers `{ supported: false }` and every other call
rejects, so one codebase can run everywhere.

## Install

```bash
pnpm add @spicavi/tauri-plugin-purchases
# or: npm install, yarn add, bun add
```

```toml
# src-tauri/Cargo.toml
[dependencies]
tauri-plugin-purchases = "0.2"
```

```rust
// src-tauri/src/lib.rs
tauri::Builder::default()
    .plugin(tauri_plugin_purchases::init())
```

```jsonc
// src-tauri/capabilities/default.json
{ "permissions": ["purchases:default"] }
```

### iOS

Set the deployment target to 15.0 or later. A lower one fails the build.

```jsonc
// src-tauri/tauri.conf.json
{ "bundle": { "iOS": { "minimumSystemVersion": "15.0" } } }
```

If you change it after a build, run `cargo clean -p tauri-plugin-purchases`.

Create your products in App Store Connect, or use a
[StoreKit configuration file](https://developer.apple.com/documentation/xcode/setting-up-storekit-testing-in-xcode)
to develop without an account. No entitlement is needed.

### Android

- Use version 2.1 or later of the Kotlin Gradle plugin. Older Tauri templates
  pin 1.9 in `src-tauri/gen/android/build.gradle.kts`, which fails with many
  `Unresolved reference` errors; change it to `2.2.10`.
- Create your products in the Play Console and upload a build to any track.
  [License testers](https://developer.android.com/google/play/billing/test) can
  then buy from local builds.

The billing permission is added for you.

## Quick start

```ts
import {
  getEntitlements,
  getProducts,
  onPurchaseUpdated,
  purchase,
} from '@spicavi/tauri-plugin-purchases';

// 1. Once, early at startup: purchases that complete outside purchase().
await onPurchaseUpdated((p) => verifyOnServer(p.jws));

// 2. What does this user already own?
const owned = await getEntitlements();

// 3. Show what you sell. Promise a trial only when `introEligible` is true.
const [plus] = await getProducts(['app.example.plus.monthly']);
const trial = plus.subscription?.introEligible ?? false;
console.log(plus.title, plus.displayPrice, trial);

// 4. Buy it.
const result = await purchase(plus.id, {
  appAccountToken: userUuid, // ties the purchase to your user
});
if (result.outcome === 'purchased') {
  await verifyOnServer(result.purchase.jws);
}
```

`outcome` is `purchased`, `pending` (waiting for approval; the purchase arrives
through `onPurchaseUpdated`) or `cancelled`.

## Verify on your server

Unlock paid features from your server, not from the values in the app: those
are for display only. Send it `jws` from each purchase.

|                    | iOS                                     | Android                            |
| ------------------ | --------------------------------------- | ---------------------------------- |
| `jws` contains     | StoreKit's signed transaction           | the Play purchase token            |
| Check it with      | App Store Server API, or its signature  | Google Play Developer API          |
| `environment`      | `production`, `sandbox` or `xcode`; `unknown` on iOS 15 | always `unknown`   |

Never grant production access for a `sandbox` or `xcode` purchase. Where the
environment is `unknown`, read it from the verified credential.

The plugin completes each purchase with the store itself (`finish()` on iOS,
acknowledgement on Android) and does not wait for your server. If that was
unreachable, check `getEntitlements()` again at the next launch.

## API

| Function | What it does |
| -------- | ------------ |
| `isSupported()` | Whether purchases work on this device, and why not |
| `getProducts(ids)` | Products with price, period and introductory offer |
| `purchase(id, options?)` | Opens the store's payment sheet |
| `getEntitlements()` | What the user owns now; no prompt, safe at launch |
| `restorePurchases()` | The same, after syncing with the store; for a "Restore purchases" button |
| `getSubscriptionStatus(id)` | Whether a subscription is active and will renew |
| `manageSubscriptions()` | Opens the store's page to change or cancel |
| `onPurchaseUpdated(handler)` | Purchases that complete outside `purchase()` |

Every type is documented in
[`guest-js/index.ts`](https://github.com/spicavi/tauri-plugin-purchases/blob/main/guest-js/index.ts).

## Good to know

### Events

`onPurchaseUpdated` also delivers what completed before you called it. What
arrives depends on the store:

- **iOS:** renewals, approvals, offer codes, refunds and revocations.
- **Android:** pending purchases that complete, and new purchases made outside
  the app, such as resubscribing. Renewals are only visible to your server.

### Consumables

The plugin is built for subscriptions and one-time unlocks.

- **Android:** consumables are reported as `nonConsumable` and never consumed,
  so a user can buy each one only once.
- **iOS:** consumables can be bought repeatedly, but `getEntitlements()` does
  not include them. Record the purchase as soon as `purchase()` returns.

### Differences on Android

- `expiresAt` and `revokedAt` are missing. Ask your server.
- `getSubscriptionStatus` only knows `active`, `subscribed` and
  `willAutoRenew`.
- `restorePurchases()` and `getEntitlements()` do the same thing.
- `appAccountToken` can be any string up to 64 characters. On iOS it must be a
  UUID.
- `quantity` is ignored.
- `introEligible` is accurate if the offer's eligibility in the Play Console is
  "New customer acquisition".

## Example app

[`examples/basic`](https://github.com/spicavi/tauri-plugin-purchases/tree/main/examples/basic)
is the paywall in the screenshots. It comes with a StoreKit test store, so you
can try it in the iOS simulator without an Apple developer account.

## Contributing

Bug reports and pull requests are welcome in the
[issue tracker](https://github.com/spicavi/tauri-plugin-purchases/issues).
Please include the platform, OS version and Tauri version.

## License

[MIT](https://github.com/spicavi/tauri-plugin-purchases/blob/main/LICENSE)
