# Changelog

## [0.28.0](https://github.com/TecFancy/dsh-auth-gate/compare/v0.27.0...v0.28.0) (2026-12-28)


### Features

* **cli:** add user remove with last-record guards ([#188](https://github.com/TecFancy/dsh-auth-gate/issues/188)) ([6435712](https://github.com/TecFancy/dsh-auth-gate/commit/6435712713297b0ec6b8db42a47657ce32e32973))

## [0.27.0](https://github.com/TecFancy/dsh-auth-gate/compare/v0.26.1...v0.27.0) (2026-12-23)


### Features

* **login:** add zh/en language switch to server-rendered pages ([#186](https://github.com/TecFancy/dsh-auth-gate/issues/186)) ([958ceb7](https://github.com/TecFancy/dsh-auth-gate/commit/958ceb72c579e1c3b9317fde1d987c05e3001468))

## [0.26.1](https://github.com/TecFancy/dsh-auth-gate/compare/v0.26.0...v0.26.1) (2026-12-20)


### Bug Fixes

* **ui:** clarify native-login pairing and sign-out guidance ([#183](https://github.com/TecFancy/dsh-auth-gate/issues/183)) ([4f16f23](https://github.com/TecFancy/dsh-auth-gate/commit/4f16f23143460c24f01d990edfd1c94926695dd4))

## [0.26.0](https://github.com/TecFancy/dsh-auth-gate/compare/v0.25.3...v0.26.0) (2026-12-20)


### Features

* **guard:** coexist with DSH native login and device pairing ([#180](https://github.com/TecFancy/dsh-auth-gate/issues/180)) ([8cadac8](https://github.com/TecFancy/dsh-auth-gate/commit/8cadac810bd6e452f894890990812eab6a8c14d4))

## [0.25.3](https://github.com/TecFancy/dsh-auth-gate/compare/v0.25.2...v0.25.3) (2026-12-16)


### Bug Fixes

* **guard:** delegate explicitly anonymous routes on opt-in ([#177](https://github.com/TecFancy/dsh-auth-gate/issues/177)) ([35de730](https://github.com/TecFancy/dsh-auth-gate/commit/35de7301bf124117d506a573b1affbf0db9751db))

## [0.25.2](https://github.com/TecFancy/dsh-auth-gate/compare/v0.25.1...v0.25.2) (2026-12-13)


### Bug Fixes

* **client:** move the sign-out CTA to the account security page ([#172](https://github.com/TecFancy/dsh-auth-gate/issues/172)) ([cd4666b](https://github.com/TecFancy/dsh-auth-gate/commit/cd4666b0923e164f462b420e89e057fabebf31aa))

## [0.25.1](https://github.com/TecFancy/dsh-auth-gate/compare/v0.25.0...v0.25.1) (2026-11-26)


### Bug Fixes

* cap the shared-egress lockout at two minutes ([#169](https://github.com/TecFancy/dsh-auth-gate/issues/169)) ([65a07e1](https://github.com/TecFancy/dsh-auth-gate/commit/65a07e156b633d131bd24bc860f701e319595160))
* render the token lockout card and cap the IP probe after its budget ([#167](https://github.com/TecFancy/dsh-auth-gate/issues/167)) ([2430b4d](https://github.com/TecFancy/dsh-auth-gate/commit/2430b4d8b0d8789258b2354fd846ef53ae50cfce))

## [0.25.0](https://github.com/TecFancy/dsh-auth-gate/compare/v0.24.0...v0.25.0) (2026-11-23)


### Features

* report the running version in the account footer and ask operators for a star ([#164](https://github.com/TecFancy/dsh-auth-gate/issues/164)) ([b06dd1c](https://github.com/TecFancy/dsh-auth-gate/commit/b06dd1ce3f288ede74f454dcfc11bdab92fbd087))

## [0.24.0](https://github.com/TecFancy/dsh-auth-gate/compare/v0.23.2...v0.24.0) (2026-11-23)


### Features

* support dsh 0.2.3-alpha.2 route-level authentication ([#162](https://github.com/TecFancy/dsh-auth-gate/issues/162)) ([2010992](https://github.com/TecFancy/dsh-auth-gate/commit/201099277e4d8eb763d1aa84630f1e229c77d7cb))

## [0.23.2](https://github.com/TecFancy/dsh-auth-gate/compare/v0.23.1...v0.23.2) (2026-11-22)


### Bug Fixes

* close the 0.23 four-agent review findings ([#159](https://github.com/TecFancy/dsh-auth-gate/issues/159)) ([5d4c716](https://github.com/TecFancy/dsh-auth-gate/commit/5d4c7167b30055132b1042b3a8e448230b1ee573))

## [0.23.1](https://github.com/TecFancy/dsh-auth-gate/compare/v0.23.0...v0.23.1) (2026-11-19)


### Bug Fixes

* pass peer-carrying resource reads through the guard ([#156](https://github.com/TecFancy/dsh-auth-gate/issues/156)) ([2887845](https://github.com/TecFancy/dsh-auth-gate/commit/2887845fedec4d672f918a42c0e11bccc2a87f81))

## [0.23.0](https://github.com/TecFancy/dsh-auth-gate/compare/v0.22.0...v0.23.0) (2026-11-17)


### Features

* **passkey:** instance-level passkey-only sign-in (`passkey: "required"`) ([#149](https://github.com/TecFancy/dsh-auth-gate/issues/149)) ([6edf554](https://github.com/TecFancy/dsh-auth-gate/commit/6edf5547bbabb7a51b274a79f73e012e093cc8e9))

## [0.22.0](https://github.com/TecFancy/dsh-auth-gate/compare/v0.21.0...v0.22.0) (2026-11-16)


### Features

* rebridge the host browser cookie after admitting an index navigation ([#148](https://github.com/TecFancy/dsh-auth-gate/issues/148)) ([d611a21](https://github.com/TecFancy/dsh-auth-gate/commit/d611a21aaf5d95f3c1049b0e181bc0a5812a60f9))


### Reverts

* undo the mistyped promotion commit ([#146](https://github.com/TecFancy/dsh-auth-gate/issues/146)) ([1d0592e](https://github.com/TecFancy/dsh-auth-gate/commit/1d0592e4b5395f1600f8f0c7b71655c24a397ca0))

## [0.21.0](https://github.com/TecFancy/dsh-auth-gate/compare/v0.20.0...v0.21.0) (2026-11-16)


### Features

* **account:** redesign the Account security settings page ([#141](https://github.com/TecFancy/dsh-auth-gate/issues/141)) ([95f9aef](https://github.com/TecFancy/dsh-auth-gate/commit/95f9aef3a941e6b54fa929fc4802252eaf0cc313))

## [0.20.0](https://github.com/TecFancy/dsh-auth-gate/compare/v0.19.1...v0.20.0) (2026-11-16)


### Features

* **market:** declare card screenshots and gate the list ([#138](https://github.com/TecFancy/dsh-auth-gate/issues/138)) ([87b8a83](https://github.com/TecFancy/dsh-auth-gate/commit/87b8a83f78f2655d55f61cbe001462050b19daea))

## [0.19.1](https://github.com/TecFancy/dsh-auth-gate/compare/v0.19.0...v0.19.1) (2026-11-15)


### Bug Fixes

* make the passkey conditional-UI switch writable from Settings ([#135](https://github.com/TecFancy/dsh-auth-gate/issues/135)) ([419e7c0](https://github.com/TecFancy/dsh-auth-gate/commit/419e7c07ba705f6bd107472bd9ef3081b0b702fa))

## [0.19.0](https://github.com/TecFancy/dsh-auth-gate/compare/v0.18.1...v0.19.0) (2026-11-14)


### Features

* passkey sign-in, and one pseudonymous usage ping per day ([#128](https://github.com/TecFancy/dsh-auth-gate/issues/128)) ([7731ac1](https://github.com/TecFancy/dsh-auth-gate/commit/7731ac1a17fb5f0a7a551007047283ecba100b60))

## [0.18.1](https://github.com/TecFancy/dsh-auth-gate/compare/v0.18.0...v0.18.1) (2026-11-06)


### Bug Fixes

* **guard:** support DSH 0.2.2 resource routes ([#119](https://github.com/TecFancy/dsh-auth-gate/issues/119)) ([3cbaa13](https://github.com/TecFancy/dsh-auth-gate/commit/3cbaa13d8905a7bfca71a4daae33d713c4ae180a))

## [0.18.0](https://github.com/TecFancy/dsh-auth-gate/compare/v0.17.4...v0.18.0) (2026-10-26)


### Features

* first-run launch-token onboarding for unconfigured instances ([#117](https://github.com/TecFancy/dsh-auth-gate/issues/117)) ([f73a13e](https://github.com/TecFancy/dsh-auth-gate/commit/f73a13e5388b007a5a3ed132b652506cc981e0a5))

## [0.17.4](https://github.com/TecFancy/dsh-auth-gate/compare/v0.17.3...v0.17.4) (2026-10-16)


### Code Refactoring

* lay out both halves in FSD and share the /auth contract across them ([#113](https://github.com/TecFancy/dsh-auth-gate/issues/113)) ([dbc9b04](https://github.com/TecFancy/dsh-auth-gate/commit/dbc9b046e4649f74d395d933834807c106579741))

## [0.17.3](https://github.com/TecFancy/dsh-auth-gate/compare/v0.17.2...v0.17.3) (2026-10-13)


### Bug Fixes

* **gate:** bounce cross-site navigations so dsh's Strict cookie is sent ([#111](https://github.com/TecFancy/dsh-auth-gate/issues/111)) ([ea84e6b](https://github.com/TecFancy/dsh-auth-gate/commit/ea84e6bcfbef8d1eeeebf3f761b7690a0e299045))

## [0.17.2](https://github.com/TecFancy/dsh-auth-gate/compare/v0.17.1...v0.17.2) (2026-10-11)


### Bug Fixes

* **compat:** floor the host corridor instead of appending alternatives ([#109](https://github.com/TecFancy/dsh-auth-gate/issues/109)) ([36e07a0](https://github.com/TecFancy/dsh-auth-gate/commit/36e07a0e8816d4935af93997dbf5b4a4316a5f1c))

## [0.17.1](https://github.com/TecFancy/dsh-auth-gate/compare/v0.17.0...v0.17.1) (2026-10-11)


### Bug Fixes

* **gate:** roll back guarded routes per entry on unwrap ([#107](https://github.com/TecFancy/dsh-auth-gate/issues/107)) ([07e1155](https://github.com/TecFancy/dsh-auth-gate/commit/07e115519bbcab16169d3adb2064209934d92627))

## [0.17.0](https://github.com/TecFancy/dsh-auth-gate/compare/v0.16.0...v0.17.0) (2026-10-06)


### Features

* Plugins-page identity, symlink-safe proxy CLI, and the token-mode launch bridge ([#104](https://github.com/TecFancy/dsh-auth-gate/issues/104)) ([77fbeaa](https://github.com/TecFancy/dsh-auth-gate/commit/77fbeaa6ca11d2075c4e30fe97c6401047477ede))

## [0.16.0](https://github.com/TecFancy/dsh-auth-gate/compare/v0.15.0...v0.16.0) (2026-09-29)


### Features

* admin reset, settings user management, and the dsh 0.2.x host corridor ([#97](https://github.com/TecFancy/dsh-auth-gate/issues/97)) ([b0a023a](https://github.com/TecFancy/dsh-auth-gate/commit/b0a023a68912435d133e0961c705b6a87d6741e5))

## [0.15.0](https://github.com/TecFancy/dsh-auth-gate/compare/v0.14.3...v0.15.0) (2026-09-24)


### Features

* self-service password change in the settings panel ([2c1b06d](https://github.com/TecFancy/dsh-auth-gate/commit/2c1b06d04848350de912b6d604b3de5b42c11688))

## [0.14.3](https://github.com/TecFancy/dsh-auth-gate/compare/v0.14.2...v0.14.3) (2026-09-23)


### Bug Fixes

* **login:** render the login card for a failed token login ([b9aa2ce](https://github.com/TecFancy/dsh-auth-gate/commit/b9aa2cee2361208a024cacea2385901c6dfb5fa7))

## [0.14.2](https://github.com/TecFancy/dsh-auth-gate/compare/v0.14.1...v0.14.2) (2026-09-22)


### Bug Fixes

* render the login card for failed logins instead of a bare text page ([#83](https://github.com/TecFancy/dsh-auth-gate/issues/83)) ([58b9318](https://github.com/TecFancy/dsh-auth-gate/commit/58b9318835c84d986f782953459387d0d56afea2))

## [0.14.1](https://github.com/TecFancy/dsh-auth-gate/compare/v0.14.0...v0.14.1) (2026-09-22)


### Bug Fixes

* key login rate-limit buckets on the real client address behind a trusted proxy ([#79](https://github.com/TecFancy/dsh-auth-gate/issues/79)) ([6ec88b2](https://github.com/TecFancy/dsh-auth-gate/commit/6ec88b228e683b2a4533990a9b805b5454ee34d5))

## [0.14.0](https://github.com/TecFancy/dsh-auth-gate/compare/v0.13.1...v0.14.0) (2026-09-22)


### Features

* redesigned login gate with anti-phishing identity block and publicHost ([#75](https://github.com/TecFancy/dsh-auth-gate/issues/75)) ([22b5a30](https://github.com/TecFancy/dsh-auth-gate/commit/22b5a30530711022a28a9066e65d01c31f49c7d9))


### Bug Fixes

* require --target for dsh-auth-proxy (no default upstream) ([#77](https://github.com/TecFancy/dsh-auth-gate/issues/77)) ([3a8228c](https://github.com/TecFancy/dsh-auth-gate/commit/3a8228c380253dd9944d9b96649e720201c95b84))
* retry users-file writes on a transient Windows lock ([#78](https://github.com/TecFancy/dsh-auth-gate/issues/78)) ([6c518ca](https://github.com/TecFancy/dsh-auth-gate/commit/6c518ca8e09820502899b48d9fa356fce724a42a))

## [0.13.1](https://github.com/TecFancy/dsh-auth-gate/compare/v0.13.0...v0.13.1) (2026-09-18)


### Bug Fixes

* allow unauthenticated GET /manifest.webmanifest ([0ef9960](https://github.com/TecFancy/dsh-auth-gate/commit/0ef9960a9a15b934a62e314ad97de9a5ff75fc6f))

## [0.13.0](https://github.com/TecFancy/dsh-auth-gate/compare/v0.12.0...v0.13.0) (2026-09-12)


### Features

* revoke issued sessions when a user is disabled ([#70](https://github.com/TecFancy/dsh-auth-gate/issues/70)) ([b8d5501](https://github.com/TecFancy/dsh-auth-gate/commit/b8d550182b6f6d72860416a29cc8b4eae9f31f59))

## [0.12.0](https://github.com/TecFancy/dsh-auth-gate/compare/v0.11.1...v0.12.0) (2026-08-31)


### Features

* auto-bridge dsh launch-token gate after login (grok-4.6 reviewed) ([b21a50f](https://github.com/TecFancy/dsh-auth-gate/commit/b21a50f5900203ed42e27644ae0043961015cec2))

## [0.11.1](https://github.com/TecFancy/dsh-auth-gate/compare/v0.11.0...v0.11.1) (2026-08-30)


### Bug Fixes

* sign TOTP challenge cookies and fail-close submit path ([#63](https://github.com/TecFancy/dsh-auth-gate/issues/63)) ([820e5e9](https://github.com/TecFancy/dsh-auth-gate/commit/820e5e90a8067162b03d4c9d0c72a50eb891d976))

## [0.11.0](https://github.com/TecFancy/dsh-auth-gate/compare/v0.10.0...v0.11.0) (2026-08-30)


### Features

* M4 TOTP two-stage login (RFC 6238 + challenge cookie + replay guard + user totp CLI) ([#60](https://github.com/TecFancy/dsh-auth-gate/issues/60)) ([320cdd0](https://github.com/TecFancy/dsh-auth-gate/commit/320cdd01941945e1b7398d7ddb43597603af550d))

## [0.10.0](https://github.com/TecFancy/dsh-auth-gate/compare/v0.9.1...v0.10.0) (2026-08-30)


### Features

* configurable logout CTA order + bundled configuration skill ([#54](https://github.com/TecFancy/dsh-auth-gate/issues/54)) ([786c9c0](https://github.com/TecFancy/dsh-auth-gate/commit/786c9c0da1b25f51f10a7a593ff9739839eda1b3))

## [0.9.1](https://github.com/TecFancy/dsh-auth-gate/compare/v0.9.0...v0.9.1) (2026-08-26)


### Bug Fixes

* **proxy:** relay upgrade/connection headers on WebSocket handshake ([#50](https://github.com/TecFancy/dsh-auth-gate/issues/50)) ([d6790b7](https://github.com/TecFancy/dsh-auth-gate/commit/d6790b7d7c002f6477b89d29d07849ffb78ad621))

## [0.9.0](https://github.com/TecFancy/dsh-auth-gate/compare/v0.8.0...v0.9.0) (2026-08-26)


### Features

* authenticated local proxy for the dsh configuration plane + X-Dsh-Proxy deny-list ([6a889c7](https://github.com/TecFancy/dsh-auth-gate/commit/6a889c710b203835bd99eedb09049a23aaf1220d))

## [0.8.0](https://github.com/TecFancy/dsh-auth-gate/compare/v0.7.2...v0.8.0) (2026-08-25)


### Features

* **client:** move sign-out into the settings panel as a centered CTA ([#45](https://github.com/TecFancy/dsh-auth-gate/issues/45)) ([65e232b](https://github.com/TecFancy/dsh-auth-gate/commit/65e232b862ab58a2ad5ca0cfd7f10c9b5e27adb1))

## [0.7.2](https://github.com/TecFancy/dsh-auth-gate/compare/v0.7.1...v0.7.2) (2026-08-19)


### Bug Fixes

* **client:** show the sign-out on the blank new-session page ([#41](https://github.com/TecFancy/dsh-auth-gate/issues/41)) ([732b5d6](https://github.com/TecFancy/dsh-auth-gate/commit/732b5d6d4f5faefe6d0007fe2dfd29221a3f74a0))

## [0.7.1](https://github.com/TecFancy/dsh-auth-gate/compare/v0.7.0...v0.7.1) (2026-08-19)


### Bug Fixes

* **client:** show the sign-out button on the new-session page ([#39](https://github.com/TecFancy/dsh-auth-gate/issues/39)) ([2f5f273](https://github.com/TecFancy/dsh-auth-gate/commit/2f5f2734f3a912bccb72c71b0c4eb28b0880790e))

## [0.7.0](https://github.com/TecFancy/dsh-auth-gate/compare/v0.6.4...v0.7.0) (2026-08-19)


### Features

* **client:** move sign-out to the session header (top-right, icon-only) ([#37](https://github.com/TecFancy/dsh-auth-gate/issues/37)) ([613fd72](https://github.com/TecFancy/dsh-auth-gate/commit/613fd7250b086e11e05e889ac21e153e4fe5bd14))

## [0.6.4](https://github.com/TecFancy/dsh-auth-gate/compare/v0.6.3...v0.6.4) (2026-08-18)


### Bug Fixes

* **client:** use theme hover token for sign-out background ([dd01e11](https://github.com/TecFancy/dsh-auth-gate/commit/dd01e113acb41d3f3a72b2fb7867c014f995f15a))
* **client:** use theme hover token for sign-out background ([088119f](https://github.com/TecFancy/dsh-auth-gate/commit/088119f4802e2b6da657ff14c1843c836912ea3c))

## [0.6.3](https://github.com/TecFancy/dsh-auth-gate/compare/v0.6.2...v0.6.3) (2026-08-17)


### Bug Fixes

* **client:** match settings trigger width in wide state (calc +8px) ([dec24af](https://github.com/TecFancy/dsh-auth-gate/commit/dec24afef52e6d39e1b02e82a5070d048d1c9b25))
* match settings trigger width in wide state ([f4fccb0](https://github.com/TecFancy/dsh-auth-gate/commit/f4fccb08e83609010bb4fb2662f601f47134a76b))

## [0.6.2](https://github.com/TecFancy/dsh-auth-gate/compare/v0.6.1...v0.6.2) (2026-08-17)


### Bug Fixes

* align sign-out button styles with the settings trigger ([765577b](https://github.com/TecFancy/dsh-auth-gate/commit/765577bc46cad86e03f87e3241bcc6db3c784811))
* **client:** align sign-out button styles with the settings trigger ([600e200](https://github.com/TecFancy/dsh-auth-gate/commit/600e20035e45b7082b51ea129d0b5125fac1c16c))

## [0.6.1](https://github.com/TecFancy/dsh-auth-gate/compare/v0.6.0...v0.6.1) (2026-08-17)


### Bug Fixes

* **cli:** resolve symlinked entry before running ([68e0046](https://github.com/TecFancy/dsh-auth-gate/commit/68e004605dcaf708b6ba9f39214f2fe7091ef066))
* dsh-auth CLI entry check under symlinked installs ([f420f64](https://github.com/TecFancy/dsh-auth-gate/commit/f420f647c70d40b886f466f622e21f701f662bc5))

## [0.6.0](https://github.com/TecFancy/dsh-auth-gate/compare/v0.5.1...v0.6.0) (2026-08-17)


### Features

* **client:** add sign-out button to the sidebar foot ([a5bc397](https://github.com/TecFancy/dsh-auth-gate/commit/a5bc3971f39da93d29a6b898bc0c7c0e15254038))
* sign-out button in the GUI sidebar foot (client half) ([18347a7](https://github.com/TecFancy/dsh-auth-gate/commit/18347a79fa442762bebde2a347c9b1227390ffd4))

## [0.5.1](https://github.com/TecFancy/dsh-auth-gate/compare/v0.5.0...v0.5.1) (2026-08-17)


### Bug Fixes

* **login-page:** restore autofocus and raise contrast to WCAG AA ([9dd09de](https://github.com/TecFancy/dsh-auth-gate/commit/9dd09de95f6d4f923b15e83d2b61bf1871e6019d))

## [0.5.0](https://github.com/TecFancy/dsh-auth-gate/compare/v0.4.0...v0.5.0) (2026-08-15)


### Features

* declare dsh.bundle manifest for one-command mounting ([c6a08cd](https://github.com/TecFancy/dsh-auth-gate/commit/c6a08cdd6d9d2dfad9bf2b117f1839beb8b1992f))
* declare dsh.bundle manifest for one-command mounting ([3fa9c0f](https://github.com/TecFancy/dsh-auth-gate/commit/3fa9c0f5861be91e03bdcc4f3b43f93a37067665))

## [0.4.1](https://github.com/TecFancy/dsh-auth-gate/compare/v0.4.0...v0.4.1) (2026-08-15)


### Features

* declare `dsh.bundle` manifest so `dsh plugin add` registers the mount automatically (root [`cordis.patch.yml`](cordis.patch.yml); config overrides now live in the user patch layer, see `deploy/cordis.patch.yml`)

## [0.4.0](https://github.com/TecFancy/dsh-auth-gate/compare/v0.3.0...v0.4.0) (2026-08-15)


### Features

* align plugin name with package (dsh-auth-gate) ([ee3e436](https://github.com/TecFancy/dsh-auth-gate/commit/ee3e4368db4a1e5f36b3f7e1a33447340f3524b9))
* align plugin name with package (dsh-auth-gate) ([9d67d60](https://github.com/TecFancy/dsh-auth-gate/commit/9d67d608d59532857f8f8edeedbaae598f0bdea6))

## [0.3.0](https://github.com/TecFancy/dsh-auth-gate/compare/v0.2.0...v0.3.0) (2026-08-15)


### Features

* **package:** add npm keywords for discoverability ([00efe5f](https://github.com/TecFancy/dsh-auth-gate/commit/00efe5f4590ac8da9f65249703c400c3b22860bc))
* **package:** add npm keywords for discoverability ([479bb9d](https://github.com/TecFancy/dsh-auth-gate/commit/479bb9d79294aa5f7c7271c7abcd24214d7d78a7))

## [0.2.0](https://github.com/TecFancy/dsh-auth-gate/compare/v0.1.2...v0.2.0) (2026-08-15)


### Features

* **login-page:** redesign login page with modern card UI ([ec54466](https://github.com/TecFancy/dsh-auth-gate/commit/ec544660df8b3c733c566343bf949a607124a780))
* **login-page:** redesign login page with modern card UI ([edfe2d8](https://github.com/TecFancy/dsh-auth-gate/commit/edfe2d87c8d2759bab52e0497e98393dc0c0c6d6))

## [0.1.2](https://github.com/TecFancy/dsh-auth-gate/compare/v0.1.1...v0.1.2) (2026-08-15)


### Bug Fixes

* **ci:** pass release_created through job outputs so publish can run ([2af5e56](https://github.com/TecFancy/dsh-auth-gate/commit/2af5e563c66eb3d855604edf9973e8e2dd2d7062))
* **ci:** pass release_created through job outputs so publish can run ([a894966](https://github.com/TecFancy/dsh-auth-gate/commit/a894966bcca15852700b329cd8018716d0a8e36f))

## [0.1.1](https://github.com/TecFancy/dsh-auth-gate/compare/v0.1.0...v0.1.1) (2026-08-15)


### Bug Fixes

* **password-login:** clear failure buckets on successful login ([e41f8c7](https://github.com/TecFancy/dsh-auth-gate/commit/e41f8c7238bc3151b610e7c260dfe400aadccbb4))
* **password-login:** clear failure buckets on successful login + MIT license and metadata cleanup ([ec40f01](https://github.com/TecFancy/dsh-auth-gate/commit/ec40f0117345ae71a00c0f132a68142b7c4874d2))

## 0.1.0 (2026-08-15)


### Features

* implement M1 auth guard and persistent session store ([168b41e](https://github.com/TecFancy/dsh-auth/commit/168b41e145a9a737c48cf064530ad89ba88d23ba))
* **m2:** shared token gate with login page and bearer auth ([aee37b4](https://github.com/TecFancy/dsh-auth/commit/aee37b46162c446a2aa808294aa0c854f8ac23e3))
* **m3:** password login flow with scrypt users file rate limit and CLI ([db21eac](https://github.com/TecFancy/dsh-auth/commit/db21eac9ac30d5a2c1162b26d51597ac46db441d))
