# Changelog

## [0.19.0](https://github.com/anoma/zillions/compare/zillions-keychain-v0.18.0...zillions-keychain-v0.19.0) (2026-12-16)


### Features

* create many payment links at once ([#324](https://github.com/anoma/zillions/issues/324)) ([7b0a50b](https://github.com/anoma/zillions/commit/7b0a50b85b006ac3fbbc9cea508abda31fcccb35))
* prepare hardware wallets and Sapling sends for NU8 ([#326](https://github.com/anoma/zillions/issues/326)) ([61f9a93](https://github.com/anoma/zillions/commit/61f9a936d31c338cd443a5447943f2dccb31a2af))
* **vote:** add Voting to the nav, remove the mock poll, and address [#276](https://github.com/anoma/zillions/issues/276) review ([#329](https://github.com/anoma/zillions/issues/329)) ([956a27c](https://github.com/anoma/zillions/commit/956a27c2dc74a3cf2e926b17ff6e696ff7e86bf0))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @zillions/zcore bumped to 0.4.0

## [0.18.0](https://github.com/anoma/zillions/compare/zillions-keychain-v0.17.0...zillions-keychain-v0.18.0) (2026-12-15)


### Features

* support the NU8 consensus branch ([#313](https://github.com/anoma/zillions/issues/313)) ([4d6222f](https://github.com/anoma/zillions/commit/4d6222fd2d1f163636766cbb3b585c9c557695b6))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @zillions/zcore bumped to 0.3.0

## [0.17.0](https://github.com/anoma/zillions/compare/zillions-keychain-v0.16.0...zillions-keychain-v0.17.0) (2026-12-14)


### Features

* Voting page ([#276](https://github.com/anoma/zillions/issues/276)) ([348d3f9](https://github.com/anoma/zillions/commit/348d3f9dd9e0fa78e3f5f0c08560149a9cb305b6))


### Bug Fixes

* **keychain:** check the password and the popup in the background ([#309](https://github.com/anoma/zillions/issues/309)) ([7db0988](https://github.com/anoma/zillions/commit/7db0988333faa238c688b80bbe458f951bca2d31))


### Performance Improvements

* **keychain:** warm the prover before a claim ([#302](https://github.com/anoma/zillions/issues/302)) ([8f38583](https://github.com/anoma/zillions/commit/8f38583e6f2472d4ac98c3576609b44d0d9ba47b))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @zillions/zcore bumped to 0.2.1

## [0.16.0](https://github.com/anoma/zillions/compare/zillions-keychain-v0.15.0...zillions-keychain-v0.16.0) (2026-12-08)


### Features

* Trezor hardware wallet support ([#242](https://github.com/anoma/zillions/issues/242)) ([5967c09](https://github.com/anoma/zillions/commit/5967c09a285294c6e832b0d0e2b01515b4d3fa87))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @zillions/zcore bumped to 0.2.0

## [0.15.0](https://github.com/anoma/zillions/compare/zillions-keychain-v0.14.0...zillions-keychain-v0.15.0) (2026-11-27)


### Features

* first-send change warning ([#270](https://github.com/anoma/zillions/issues/270)) ([37cf2b7](https://github.com/anoma/zillions/commit/37cf2b70e11829396dc8ac1ee0018a84314153aa))
* keychain unlock screen ([#250](https://github.com/anoma/zillions/issues/250)) ([6bbc78c](https://github.com/anoma/zillions/commit/6bbc78ca931ab06c43dd55ef4f02015b15018d7c))
* restore seed phrase copy behind a clipboard warning ([#274](https://github.com/anoma/zillions/issues/274)) ([8ad310c](https://github.com/anoma/zillions/commit/8ad310ca01985661e0621ba9f8aaa4f7565bae9c))
* share only the connected account with sites ([#271](https://github.com/anoma/zillions/issues/271)) ([9f91770](https://github.com/anoma/zillions/commit/9f917703940f7910a704c5539e826cbf86036625))


### Bug Fixes

* keychain crypto from source ([#253](https://github.com/anoma/zillions/issues/253)) ([d0b003e](https://github.com/anoma/zillions/commit/d0b003e0bdb988d1c7615440acbb0fcc5098b91a))


### Performance Improvements

* threaded proving in Chrome ([#267](https://github.com/anoma/zillions/issues/267)) ([972a212](https://github.com/anoma/zillions/commit/972a2121513ef319fa86229b7d841939363f97fa))

## [0.14.0](https://github.com/anoma/zillions-frontend/compare/zillions-keychain-v0.13.1...zillions-keychain-v0.14.0) (2026-11-18)


### Features

* keep the viewing key in the keychain ([#247](https://github.com/anoma/zillions-frontend/issues/247)) ([3d3fb41](https://github.com/anoma/zillions-frontend/commit/3d3fb4114152d018b8b6d0e253497237c41c68d4))


### Bug Fixes

* security review fixes (part 3) ([#241](https://github.com/anoma/zillions-frontend/issues/241)) ([6e6fe23](https://github.com/anoma/zillions-frontend/commit/6e6fe2327008ad3c8179f370b8ed8ddda97b60d4))
* unshield names its own address ([#236](https://github.com/anoma/zillions-frontend/issues/236)) ([9de44b4](https://github.com/anoma/zillions-frontend/commit/9de44b493161a1c3c2c6bcc410930142dc8432fe))

## [0.13.1](https://github.com/anoma/zillions-interface/compare/zillions-keychain-v0.13.0...zillions-keychain-v0.13.1) (2026-11-11)


### Bug Fixes

* security review fixes (part 2) ([#223](https://github.com/anoma/zillions-interface/issues/223)) ([ac1a239](https://github.com/anoma/zillions-interface/commit/ac1a23930dc3854474f4ac4691312e7be3eaddbe))

## [0.13.0](https://github.com/anoma/zillions-interface/compare/zillions-keychain-v0.12.0...zillions-keychain-v0.13.0) (2026-11-10)


### Features

* passkey support ([#177](https://github.com/anoma/zillions-interface/issues/177)) ([9297c26](https://github.com/anoma/zillions-interface/commit/9297c26e543eed3449d4ff722293edbd6921ee12))


### Bug Fixes

* **keychain:** harden approval windows against hijacked input and navigation ([#220](https://github.com/anoma/zillions-interface/issues/220)) ([854a94e](https://github.com/anoma/zillions-interface/commit/854a94ed3669618d118699311f61a99d6fbca357))

## [0.12.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-keychain-v0.11.1...zillions-keychain-v0.12.0) (2026-11-03)


### Features

* NU7 support ([#206](https://github.com/heliaxdev/zillions-interface/issues/206)) ([8ced481](https://github.com/heliaxdev/zillions-interface/commit/8ced4812bd71173acb5198fe87c43822e3d14efd))

## [0.11.1](https://github.com/heliaxdev/zillions-interface/compare/zillions-keychain-v0.11.0...zillions-keychain-v0.11.1) (2026-11-03)


### Bug Fixes

* missing process polyfill and rollback read/write all permissions ([#203](https://github.com/heliaxdev/zillions-interface/issues/203)) ([cb2855f](https://github.com/heliaxdev/zillions-interface/commit/cb2855fccedaf5e37c4665bef1cbd83d5d9f33b6))

## [0.11.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-keychain-v0.10.0...zillions-keychain-v0.11.0) (2026-10-30)


### Features

* many ui tweaks ([#172](https://github.com/heliaxdev/zillions-interface/issues/172)) ([0217729](https://github.com/heliaxdev/zillions-interface/commit/0217729872fb733f2fd964a92906133e48c95a32))
* review create keys ([#195](https://github.com/heliaxdev/zillions-interface/issues/195)) ([851c4c9](https://github.com/heliaxdev/zillions-interface/commit/851c4c9065e3d232e7c95ab70dcaa594ca5ab115))


### Bug Fixes

* security review hardening ([#179](https://github.com/heliaxdev/zillions-interface/issues/179)) ([f52153f](https://github.com/heliaxdev/zillions-interface/commit/f52153f5069c36efa7e9c96a3af4433180ce1c5e))
* unify eslint version ([#173](https://github.com/heliaxdev/zillions-interface/issues/173)) ([56c7dfb](https://github.com/heliaxdev/zillions-interface/commit/56c7dfb80457bb6ccda94e8ac69ad3d839d868ae))

## [0.10.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-keychain-v0.9.0...zillions-keychain-v0.10.0) (2026-10-26)


### Features

* add animation on Z for extension ([#167](https://github.com/heliaxdev/zillions-interface/issues/167)) ([99118ca](https://github.com/heliaxdev/zillions-interface/commit/99118ca39f1b07dea3152466bebfe43493740874))

## [0.9.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-keychain-v0.8.0...zillions-keychain-v0.9.0) (2026-10-23)


### Features

* payment links flow ([#158](https://github.com/heliaxdev/zillions-interface/issues/158)) ([a08dae8](https://github.com/heliaxdev/zillions-interface/commit/a08dae872ac35bcc95fea33e118b117eeb7a4abd))

## [0.8.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-keychain-v0.7.0...zillions-keychain-v0.8.0) (2026-10-21)


### Features

* firefox build optimizations ([#126](https://github.com/heliaxdev/zillions-interface/issues/126)) ([c6e5779](https://github.com/heliaxdev/zillions-interface/commit/c6e57798097a23b339382555285c14aef727e560))

## [0.7.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-keychain-v0.6.0...zillions-keychain-v0.7.0) (2026-10-20)


### Features

* firefox extension setup ([#104](https://github.com/heliaxdev/zillions-interface/issues/104)) ([7748f84](https://github.com/heliaxdev/zillions-interface/commit/7748f844af093cdd2adc1b9fe6ad9438fb9191c0))
* ledger integration ([#113](https://github.com/heliaxdev/zillions-interface/issues/113)) ([b59ca1f](https://github.com/heliaxdev/zillions-interface/commit/b59ca1f2676b03daa294cc3e1b366c19f5a523c2))
* ledger sends ([#120](https://github.com/heliaxdev/zillions-interface/issues/120)) ([2cba66a](https://github.com/heliaxdev/zillions-interface/commit/2cba66ae98b150616cfdecceaa135d9c32569033))
* ledger shielded sync ([#118](https://github.com/heliaxdev/zillions-interface/issues/118)) ([5415802](https://github.com/heliaxdev/zillions-interface/commit/5415802f0e17c9f653a3bb5a5bf93d7ec12241a4))


### Bug Fixes

* ledger browser and model support ([#121](https://github.com/heliaxdev/zillions-interface/issues/121)) ([dfdf6f8](https://github.com/heliaxdev/zillions-interface/commit/dfdf6f898f3b9b313512f2d7a1c3def6b1686493))

## [0.6.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-keychain-v0.5.1...zillions-keychain-v0.6.0) (2026-10-14)


### Features

* preparing keychain for release ([#59](https://github.com/heliaxdev/zillions-interface/issues/59)) ([d7a761f](https://github.com/heliaxdev/zillions-interface/commit/d7a761f8cd70722a2c6cc6f509cac695981b2ee3))
* update url to zillions.money ([#86](https://github.com/heliaxdev/zillions-interface/issues/86)) ([e1ec742](https://github.com/heliaxdev/zillions-interface/commit/e1ec74294d301e23bd39d37c5eb39f7515a9fb32))

## [0.5.1](https://github.com/heliaxdev/zillions-interface/compare/zillions-keychain-v0.5.0...zillions-keychain-v0.5.1) (2026-10-13)


### Bug Fixes

* **keychain:** fail closed without a password and keep a password-only vault ([#80](https://github.com/heliaxdev/zillions-interface/issues/80)) ([9114475](https://github.com/heliaxdev/zillions-interface/commit/91144755d782f0e2e4c35a680884d248739e4e47))
* **keychain:** inject the provider in the top frame only ([#83](https://github.com/heliaxdev/zillions-interface/issues/83)) ([86f38d3](https://github.com/heliaxdev/zillions-interface/commit/86f38d326a6b42d01ab38f6bdbdb7d6e2ab5b991))
* **keychain:** keep the service worker alive while approvals are pending ([#79](https://github.com/heliaxdev/zillions-interface/issues/79)) ([108051e](https://github.com/heliaxdev/zillions-interface/commit/108051e1c5106dcb46609e82a4953f516a4fc027))
* **keychain:** limit approval windows and pending sign requests ([#74](https://github.com/heliaxdev/zillions-interface/issues/74)) ([3698f7b](https://github.com/heliaxdev/zillions-interface/commit/3698f7be6f4e7b28ab9356417eb8082a85851dd6))
* **keychain:** scope viewing keys and signing to the active account ([#73](https://github.com/heliaxdev/zillions-interface/issues/73)) ([53258ed](https://github.com/heliaxdev/zillions-interface/commit/53258eda88ff551d1c090e5f36e68094f0b41b5e))
* **keychain:** stop deriving account ids from the seed phrase ([#82](https://github.com/heliaxdev/zillions-interface/issues/82)) ([2ba21ae](https://github.com/heliaxdev/zillions-interface/commit/2ba21aea72d352a4be7b5c0846bd73eec1d18cc3))
* **keychain:** store each session value as its own storage item ([#81](https://github.com/heliaxdev/zillions-interface/issues/81)) ([3e324ac](https://github.com/heliaxdev/zillions-interface/commit/3e324acfdb03a7458655cdfb86d1fe69bbdba275))
* **keychain:** submit each sign approval exactly once ([#75](https://github.com/heliaxdev/zillions-interface/issues/75)) ([5b39e29](https://github.com/heliaxdev/zillions-interface/commit/5b39e29de8be2fd49df04b6b8aa30f9da64cc413))
* **keychain:** warn and require acknowledgement for high sign fees ([#71](https://github.com/heliaxdev/zillions-interface/issues/71)) ([6f360d5](https://github.com/heliaxdev/zillions-interface/commit/6f360d5f0669b786ac9337fb96924edfabac5bc9))

## [0.5.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-keychain-v0.4.1...zillions-keychain-v0.5.0) (2026-10-13)


### Features

* remove rpc calls and birthday on extension ([#54](https://github.com/heliaxdev/zillions-interface/issues/54)) ([9f7d0d3](https://github.com/heliaxdev/zillions-interface/commit/9f7d0d3cad58d9273d619c3c160600e31b01697a))

## [0.4.1](https://github.com/heliaxdev/zillions-interface/compare/zillions-keychain-v0.4.0...zillions-keychain-v0.4.1) (2026-10-07)


### Bug Fixes

* show keychain approval errors instead of a blank window ([67fdc39](https://github.com/heliaxdev/zillions-interface/commit/67fdc3968771364b6fa97cf73c90a0f9915787bd))

## [0.4.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-keychain-v0.3.0...zillions-keychain-v0.4.0) (2026-10-06)


### Features

* ironwood support on commitments and improved visualization ([#43](https://github.com/heliaxdev/zillions-interface/issues/43)) ([4477e93](https://github.com/heliaxdev/zillions-interface/commit/4477e93f6a885320b9475e51db41de642a9f3f78))

## [0.3.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-keychain-v0.2.1...zillions-keychain-v0.3.0) (2026-10-02)


### Features

* integrate with UI ([aaddfc5](https://github.com/heliaxdev/zillions-interface/commit/aaddfc5e6b5e738daef0f94eeb6fcd3479cf006e))
* keychain keys from zcore ([57e7b4b](https://github.com/heliaxdev/zillions-interface/commit/57e7b4bf2a3cf6cc276f4b74527a90635d699369))
* keychain signs PCZTs with zcore ([bc520a7](https://github.com/heliaxdev/zillions-interface/commit/bc520a7bf2c278783e3495b26ad4cf2fabcbfd16))
* keychain signs shielded spends ([3e416c0](https://github.com/heliaxdev/zillions-interface/commit/3e416c06b08ab00b4c98e9024520c1598ad62614))
* rotate addresses in the app and keychain ([f44ba73](https://github.com/heliaxdev/zillions-interface/commit/f44ba7371913d53ad7a32c2c0ae89ec63764af46))

## [0.2.1](https://github.com/heliaxdev/zillions-interface/compare/zillions-keychain-v0.2.0...zillions-keychain-v0.2.1) (2026-07-10)


### Bug Fixes

* wallet birthday at or below Sapling activation ([#13](https://github.com/heliaxdev/zillions-interface/issues/13)) ([4dce0f3](https://github.com/heliaxdev/zillions-interface/commit/4dce0f36d12565a8eb6f7c4bc5dfd61aa06106b6))

## [0.2.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-keychain-v0.1.1...zillions-keychain-v0.2.0) (2026-07-07)


### Features

* consolidate the SDK behind a single @zillions/sdk package ([#4](https://github.com/heliaxdev/zillions-interface/issues/4)) ([7e5b0ef](https://github.com/heliaxdev/zillions-interface/commit/7e5b0efdcff8279089f15d5a921892fd598a0af0))

## [0.1.1](https://github.com/heliaxdev/zillions-interface/compare/zillions-keychain-v0.1.0...zillions-keychain-v0.1.1) (2026-07-07)


### Features

* remove readonly input styling ([85989b8](https://github.com/heliaxdev/zillions-interface/commit/85989b80688c2d2588a82e5cb0d141b524dddcd4))


### Bug Fixes

* unify React on 19.2.7 across app and keychain ([#3](https://github.com/heliaxdev/zillions-interface/issues/3)) ([b7c3842](https://github.com/heliaxdev/zillions-interface/commit/b7c38425e500bba2928b105e23c2740130302c39))
