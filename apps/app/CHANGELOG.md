# Changelog

## [1.26.0](https://github.com/anoma/zillions/compare/zillions-app-v1.25.0...zillions-app-v1.26.0) (2026-12-17)


### Features

* **swap:** support deposit memos ([#327](https://github.com/anoma/zillions/issues/327)) ([c47664f](https://github.com/anoma/zillions/commit/c47664f42cf7989b68f682b28027e386b905c59a))

## [1.25.0](https://github.com/anoma/zillions/compare/zillions-app-v1.24.0...zillions-app-v1.25.0) (2026-12-16)


### Features

* **app:** show payment link in a modal with Keychain approval steps ([#318](https://github.com/anoma/zillions/issues/318)) ([98a76c5](https://github.com/anoma/zillions/commit/98a76c597335ec07077fe0670eb0d00ab662ef05))
* create many payment links at once ([#324](https://github.com/anoma/zillions/issues/324)) ([7b0a50b](https://github.com/anoma/zillions/commit/7b0a50b85b006ac3fbbc9cea508abda31fcccb35))
* **swap:** "You receive (estimate)" row with help toggletip ([#328](https://github.com/anoma/zillions/issues/328)) ([0d1848b](https://github.com/anoma/zillions/commit/0d1848b121642417450177822ef17d531998deb2))
* **swap:** add more cryptocurrency and blockchain icons ([#323](https://github.com/anoma/zillions/issues/323)) ([50cf1af](https://github.com/anoma/zillions/commit/50cf1af3b3a3158d500e76f525e7b47f1e350f30))
* **vote:** add Voting to the nav, remove the mock poll, and address [#276](https://github.com/anoma/zillions/issues/276) review ([#329](https://github.com/anoma/zillions/issues/329)) ([956a27c](https://github.com/anoma/zillions/commit/956a27c2dc74a3cf2e926b17ff6e696ff7e86bf0))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @zillions/zcore bumped to 0.4.0

## [1.24.0](https://github.com/anoma/zillions/compare/zillions-app-v1.23.0...zillions-app-v1.24.0) (2026-12-15)


### Features

* support the NU8 consensus branch ([#313](https://github.com/anoma/zillions/issues/313)) ([4d6222f](https://github.com/anoma/zillions/commit/4d6222fd2d1f163636766cbb3b585c9c557695b6))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @zillions/zcore bumped to 0.3.0

## [1.23.0](https://github.com/anoma/zillions/compare/zillions-app-v1.22.0...zillions-app-v1.23.0) (2026-12-14)


### Features

* general UI tweaks ([#292](https://github.com/anoma/zillions/issues/292)) ([e0bb2f7](https://github.com/anoma/zillions/commit/e0bb2f7bfc00a55853db72061f449856d7e44c0c))
* **history:** keep expired transactions as Expired ([#310](https://github.com/anoma/zillions/issues/310)) ([cbea4e6](https://github.com/anoma/zillions/commit/cbea4e6dbc11842996b9915a79631027ae2cb88d))
* **send:** warn when a send spends Orchard funds ([#306](https://github.com/anoma/zillions/issues/306)) ([6df88f9](https://github.com/anoma/zillions/commit/6df88f982d78248b73678cabe5e5ae9cbe6b3146))
* **swap:** rank token search, list top tokens first, drop chain filter ([#316](https://github.com/anoma/zillions/issues/316)) ([485f464](https://github.com/anoma/zillions/commit/485f464e099d54b69931e5adb6cfffda4aa700a4))
* **swap:** swap UI improvements ([#293](https://github.com/anoma/zillions/issues/293)) ([1b572dc](https://github.com/anoma/zillions/commit/1b572dcc9029308525d799b5128ecdc6e1be430e))
* Voting page ([#276](https://github.com/anoma/zillions/issues/276)) ([348d3f9](https://github.com/anoma/zillions/commit/348d3f9dd9e0fa78e3f5f0c08560149a9cb305b6))


### Bug Fixes

* recover from a stuck chunk read ([#304](https://github.com/anoma/zillions/issues/304)) ([f32b6e4](https://github.com/anoma/zillions/commit/f32b6e452a3bb237d5ec3cb5252cbce14e6cb984))


### Performance Improvements

* **wallet:** skip transparent discovery when coins are unchanged ([#308](https://github.com/anoma/zillions/issues/308)) ([0ae2789](https://github.com/anoma/zillions/commit/0ae2789a08be80ffabf9d54789c9e5ee30a06569))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @zillions/zcore bumped to 0.2.1

## [1.22.0](https://github.com/anoma/zillions/compare/zillions-app-v1.21.0...zillions-app-v1.22.0) (2026-12-08)


### Features

* Add a screen to summarize a swap displayed in the history. ([#290](https://github.com/anoma/zillions/issues/290)) ([2b76081](https://github.com/anoma/zillions/commit/2b7608120193adfaa9d69a1727f276b8d886b35d))
* swap page via 1Click ([#225](https://github.com/anoma/zillions/issues/225)) ([e7f4505](https://github.com/anoma/zillions/commit/e7f4505bb1bf119ede30356f693d8f6801ab647d))
* Trezor hardware wallet support ([#242](https://github.com/anoma/zillions/issues/242)) ([5967c09](https://github.com/anoma/zillions/commit/5967c09a285294c6e832b0d0e2b01515b4d3fa87))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @zillions/zcore bumped to 0.2.0

## [1.21.0](https://github.com/anoma/zillions/compare/zillions-app-v1.20.0...zillions-app-v1.21.0) (2026-11-27)


### Features

* keychain unlock screen ([#250](https://github.com/anoma/zillions/issues/250)) ([6bbc78c](https://github.com/anoma/zillions/commit/6bbc78ca931ab06c43dd55ef4f02015b15018d7c))
* share only the connected account with sites ([#271](https://github.com/anoma/zillions/issues/271)) ([9f91770](https://github.com/anoma/zillions/commit/9f917703940f7910a704c5539e826cbf86036625))
* show payment links before the funding is mined ([#273](https://github.com/anoma/zillions/issues/273)) ([cbb0c04](https://github.com/anoma/zillions/commit/cbb0c043f641cdf77d7afbf341ced1f2a469fcf9))


### Bug Fixes

* preparations leave the notes made for transfers ([#264](https://github.com/anoma/zillions/issues/264)) ([1e742cd](https://github.com/anoma/zillions/commit/1e742cd0026bf72720a38da5109b487fa8070fd8))

## [1.20.0](https://github.com/anoma/zillions-frontend/compare/zillions-app-v1.19.0...zillions-app-v1.20.0) (2026-11-18)


### Features

* keep the viewing key in the keychain ([#247](https://github.com/anoma/zillions-frontend/issues/247)) ([3d3fb41](https://github.com/anoma/zillions-frontend/commit/3d3fb4114152d018b8b6d0e253497237c41c68d4))


### Bug Fixes

* payments only from authored transactions ([#240](https://github.com/anoma/zillions-frontend/issues/240)) ([d5b7668](https://github.com/anoma/zillions-frontend/commit/d5b76686084eaed5a9682227768c2d6426015532))
* scan the shown transparent address ([#243](https://github.com/anoma/zillions-frontend/issues/243)) ([fe4366b](https://github.com/anoma/zillions-frontend/commit/fe4366b822e77f52c9f694e4c29a03510ab68548))
* security review fixes (part 3) ([#241](https://github.com/anoma/zillions-frontend/issues/241)) ([6e6fe23](https://github.com/anoma/zillions-frontend/commit/6e6fe2327008ad3c8179f370b8ed8ddda97b60d4))
* unshield names its own address ([#236](https://github.com/anoma/zillions-frontend/issues/236)) ([9de44b4](https://github.com/anoma/zillions-frontend/commit/9de44b493161a1c3c2c6bcc410930142dc8432fe))

## [1.19.0](https://github.com/anoma/zillions-interface/compare/zillions-app-v1.18.0...zillions-app-v1.19.0) (2026-11-10)


### Features

* passkey support ([#177](https://github.com/anoma/zillions-interface/issues/177)) ([9297c26](https://github.com/anoma/zillions-interface/commit/9297c26e543eed3449d4ff722293edbd6921ee12))
* simpler send progress ([#224](https://github.com/anoma/zillions-interface/issues/224)) ([8a6a2eb](https://github.com/anoma/zillions-interface/commit/8a6a2ebad4d99ede510e6ef55988bd1fb3eb501b))


### Bug Fixes

* pending send timing and text ([#213](https://github.com/anoma/zillions-interface/issues/213)) ([f9c796b](https://github.com/anoma/zillions-interface/commit/f9c796bc0c0e1ea09c2ba812cf72ea0e6e9c6a1e))

## [1.18.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-app-v1.17.0...zillions-app-v1.18.0) (2026-11-03)


### Features

* NU7 support ([#206](https://github.com/heliaxdev/zillions-interface/issues/206)) ([8ced481](https://github.com/heliaxdev/zillions-interface/commit/8ced4812bd71173acb5198fe87c43822e3d14efd))
* one confirmation, full balance ([#209](https://github.com/heliaxdev/zillions-interface/issues/209)) ([a8531af](https://github.com/heliaxdev/zillions-interface/commit/a8531af76dbb63ee89b0dd1fdce8146508eec162))

## [1.17.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-app-v1.16.1...zillions-app-v1.17.0) (2026-10-30)


### Features

* turn on Move to Ironwood ([#161](https://github.com/heliaxdev/zillions-interface/issues/161)) ([3110e76](https://github.com/heliaxdev/zillions-interface/commit/3110e768af3bbd1e3f4f696da378aad53c97c6c5))


### Bug Fixes

* security review hardening ([#179](https://github.com/heliaxdev/zillions-interface/issues/179)) ([f52153f](https://github.com/heliaxdev/zillions-interface/commit/f52153f5069c36efa7e9c96a3af4433180ce1c5e))
* unify eslint version ([#173](https://github.com/heliaxdev/zillions-interface/issues/173)) ([56c7dfb](https://github.com/heliaxdev/zillions-interface/commit/56c7dfb80457bb6ccda94e8ac69ad3d839d868ae))

## [1.16.1](https://github.com/heliaxdev/zillions-interface/compare/zillions-app-v1.16.0...zillions-app-v1.16.1) (2026-10-26)


### Bug Fixes

* extension page link ([#169](https://github.com/heliaxdev/zillions-interface/issues/169)) ([d367d5a](https://github.com/heliaxdev/zillions-interface/commit/d367d5a95da06e25366c7b95b837e55a9017c8f9))

## [1.16.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-app-v1.15.0...zillions-app-v1.16.0) (2026-10-26)


### Features

* add privacy policy ([#165](https://github.com/heliaxdev/zillions-interface/issues/165)) ([b2e39ba](https://github.com/heliaxdev/zillions-interface/commit/b2e39ba9773f5e3ca4d33474097bfe9300300b4b))


### Bug Fixes

* privacy policy menu is now enabled ([#168](https://github.com/heliaxdev/zillions-interface/issues/168)) ([7631230](https://github.com/heliaxdev/zillions-interface/commit/7631230e354c6e3cfdfd21da166ad5f164a8e616))

## [1.15.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-app-v1.14.0...zillions-app-v1.15.0) (2026-10-26)


### Features

* moving sync indicator elsewhere ([#162](https://github.com/heliaxdev/zillions-interface/issues/162)) ([38412aa](https://github.com/heliaxdev/zillions-interface/commit/38412aae9317eb6ab80cea602d98ae255e18ba1f))

## [1.14.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-app-v1.13.0...zillions-app-v1.14.0) (2026-10-23)


### Features

* bucket anchors for ZIP 318 crossings ([#155](https://github.com/heliaxdev/zillions-interface/issues/155)) ([3c7cc03](https://github.com/heliaxdev/zillions-interface/commit/3c7cc031446b0d9ebc9b40d21fe4e36ce5b4b59e))
* private migration, step by step ([#156](https://github.com/heliaxdev/zillions-interface/issues/156)) ([ada022a](https://github.com/heliaxdev/zillions-interface/commit/ada022a91a98aae87ef116781ce4e10ccc375627))

## [1.13.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-app-v1.12.0...zillions-app-v1.13.0) (2026-10-23)


### Features

* add dark mode ([#157](https://github.com/heliaxdev/zillions-interface/issues/157)) ([ea35462](https://github.com/heliaxdev/zillions-interface/commit/ea354625018b3aa69cfa31305144b3964878a353))
* add instructions to welcome screen ([#147](https://github.com/heliaxdev/zillions-interface/issues/147)) ([a078162](https://github.com/heliaxdev/zillions-interface/commit/a0781622f015cb356fef426373ad0f6cea2a8f8e))
* improve qr code box ([#150](https://github.com/heliaxdev/zillions-interface/issues/150)) ([1ff6fb5](https://github.com/heliaxdev/zillions-interface/commit/1ff6fb5ae604420ccc556b128bad9bec63e5e6cd))
* improve qr code box ([#151](https://github.com/heliaxdev/zillions-interface/issues/151)) ([b9c05de](https://github.com/heliaxdev/zillions-interface/commit/b9c05de3b68d90f98eea79fd5e598dabccd0635e))
* payment links flow ([#158](https://github.com/heliaxdev/zillions-interface/issues/158)) ([a08dae8](https://github.com/heliaxdev/zillions-interface/commit/a08dae872ac35bcc95fea33e118b117eeb7a4abd))
* public receipt links ([#153](https://github.com/heliaxdev/zillions-interface/issues/153)) ([464aa21](https://github.com/heliaxdev/zillions-interface/commit/464aa218c55b9fb607231ed79f8d0f7db7265a70))
* reduce size of send form ([#149](https://github.com/heliaxdev/zillions-interface/issues/149)) ([c65a287](https://github.com/heliaxdev/zillions-interface/commit/c65a28774ffa0e597d23641344da173dae5628b7))

## [1.12.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-app-v1.11.0...zillions-app-v1.12.0) (2026-10-21)


### Features

* app shell without keychain ([#135](https://github.com/heliaxdev/zillions-interface/issues/135)) ([b97456d](https://github.com/heliaxdev/zillions-interface/commit/b97456df695dff6bf0aa882f7bcd1452abb4f599))
* improvements on app drawer ([#134](https://github.com/heliaxdev/zillions-interface/issues/134)) ([8064197](https://github.com/heliaxdev/zillions-interface/commit/80641970e26e94199f038dd8d6b2e9554b9f7f16))
* show pending funds in balances ([#124](https://github.com/heliaxdev/zillions-interface/issues/124)) ([c171500](https://github.com/heliaxdev/zillions-interface/commit/c171500a033153c386a064696757968f971218c2))
* tx progress estimate ([#145](https://github.com/heliaxdev/zillions-interface/issues/145)) ([4e8b99e](https://github.com/heliaxdev/zillions-interface/commit/4e8b99e44ebdec11ff5aeacb708585bcde56b048))


### Bug Fixes

* receipt nested div warning ([#131](https://github.com/heliaxdev/zillions-interface/issues/131)) ([7620a72](https://github.com/heliaxdev/zillions-interface/commit/7620a72e9a9350994e87d59687a0ab086c10a18e))
* unsigned amount on receipt ([#136](https://github.com/heliaxdev/zillions-interface/issues/136)) ([89cbafc](https://github.com/heliaxdev/zillions-interface/commit/89cbafccd6ff02a69bcce49edfb29695f03c5a2d))

## [1.11.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-app-v1.10.0...zillions-app-v1.11.0) (2026-10-20)


### Features

* adding cog and nav on AppHeader ([#114](https://github.com/heliaxdev/zillions-interface/issues/114)) ([66d76e6](https://github.com/heliaxdev/zillions-interface/commit/66d76e65f1f42c29eeaff37fc17f8bfb56c592b9))
* confirmation progress ([#111](https://github.com/heliaxdev/zillions-interface/issues/111)) ([8ad5496](https://github.com/heliaxdev/zillions-interface/commit/8ad54965ce884dd3f0aced43892ccb7f2f57e08f))
* full transactions in history ([#102](https://github.com/heliaxdev/zillions-interface/issues/102)) ([25e1225](https://github.com/heliaxdev/zillions-interface/commit/25e12256fa4ff5056b3da85dd56421c1f1a15685))
* GPU trial decryption ([#106](https://github.com/heliaxdev/zillions-interface/issues/106)) ([587fac3](https://github.com/heliaxdev/zillions-interface/commit/587fac3bbe1d9685fa102ba0638e64457504e4ad))
* ledger shielded sync ([#118](https://github.com/heliaxdev/zillions-interface/issues/118)) ([5415802](https://github.com/heliaxdev/zillions-interface/commit/5415802f0e17c9f653a3bb5a5bf93d7ec12241a4))
* redesign send with a payment link toggle, and a cleaner visual pass ([#103](https://github.com/heliaxdev/zillions-interface/issues/103)) ([6f80721](https://github.com/heliaxdev/zillions-interface/commit/6f8072127ff56ff43cdecf0ef5997a2f18ac555a))


### Bug Fixes

* abort kills in-flight workers ([#116](https://github.com/heliaxdev/zillions-interface/issues/116)) ([a599cb2](https://github.com/heliaxdev/zillions-interface/commit/a599cb2491cb394d6e634f7dcad9b7f69f09ed7f))
* amount field validation ([#122](https://github.com/heliaxdev/zillions-interface/issues/122)) ([3dd968e](https://github.com/heliaxdev/zillions-interface/commit/3dd968e0eee916a68b91f203acec142f14443e83))


### Performance Improvements

* cache sapling params ([#108](https://github.com/heliaxdev/zillions-interface/issues/108)) ([58aa537](https://github.com/heliaxdev/zillions-interface/commit/58aa5374ba464831a82011aaf28da12cbf27f2ec))

## [1.10.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-app-v1.9.0...zillions-app-v1.10.0) (2026-10-15)


### Features

* Ironwood migration flag ([#97](https://github.com/heliaxdev/zillions-interface/issues/97)) ([9a0adfe](https://github.com/heliaxdev/zillions-interface/commit/9a0adfef10826b2105b3a8efb6ac6a7c4b234514))
* mobile layout ([#87](https://github.com/heliaxdev/zillions-interface/issues/87)) ([1329013](https://github.com/heliaxdev/zillions-interface/commit/1329013afdd3fcfef5fee152a1666899a9f4e384))
* send memos ([#98](https://github.com/heliaxdev/zillions-interface/issues/98)) ([c6494e8](https://github.com/heliaxdev/zillions-interface/commit/c6494e8c044ea83a385abffdfe45e1ec805c0afc))
* send progress steps ([#91](https://github.com/heliaxdev/zillions-interface/issues/91)) ([878f04d](https://github.com/heliaxdev/zillions-interface/commit/878f04dc85e49048dc457a28389b8295711f4e1f))
* sync on tab focus and reconnect ([#94](https://github.com/heliaxdev/zillions-interface/issues/94)) ([25482d0](https://github.com/heliaxdev/zillions-interface/commit/25482d02fa9e477252828e6f1399483680e7aed0))


### Bug Fixes

* left-align amount caret ([#96](https://github.com/heliaxdev/zillions-interface/issues/96)) ([043a37d](https://github.com/heliaxdev/zillions-interface/commit/043a37d2f5fa6aa668eed3db9d4520afc8f77a4f))
* self-payment amount and fee ([#99](https://github.com/heliaxdev/zillions-interface/issues/99)) ([e198ff3](https://github.com/heliaxdev/zillions-interface/commit/e198ff321d5a5814fb7a7f2daa1e1e49e3b03a1e))
* validate forms on submit ([#100](https://github.com/heliaxdev/zillions-interface/issues/100)) ([9455a08](https://github.com/heliaxdev/zillions-interface/commit/9455a084499972a9d454d34938793ad836b5bd8c))


### Performance Improvements

* faster send submission ([#92](https://github.com/heliaxdev/zillions-interface/issues/92)) ([5d53ffd](https://github.com/heliaxdev/zillions-interface/commit/5d53ffda95643294f7d86359825c92048b160540))

## [1.9.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-app-v1.8.0...zillions-app-v1.9.0) (2026-10-13)


### Features

* incremental catch-up decrypt ([#78](https://github.com/heliaxdev/zillions-interface/issues/78)) ([f36b2dc](https://github.com/heliaxdev/zillions-interface/commit/f36b2dc128e255a501ee37220489cd1c3c7d8ffe))
* spam era on demand ([#76](https://github.com/heliaxdev/zillions-interface/issues/76)) ([1285997](https://github.com/heliaxdev/zillions-interface/commit/128599755dd3008ec65abc7aca2de59c13be9237))


### Bug Fixes

* **keychain:** limit approval windows and pending sign requests ([#74](https://github.com/heliaxdev/zillions-interface/issues/74)) ([3698f7b](https://github.com/heliaxdev/zillions-interface/commit/3698f7be6f4e7b28ab9356417eb8082a85851dd6))
* **keychain:** scope viewing keys and signing to the active account ([#73](https://github.com/heliaxdev/zillions-interface/issues/73)) ([53258ed](https://github.com/heliaxdev/zillions-interface/commit/53258eda88ff551d1c090e5f36e68094f0b41b5e))

## [1.8.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-app-v1.7.3...zillions-app-v1.8.0) (2026-10-13)

### Features

- fixed setup height ([#70](https://github.com/heliaxdev/zillions-interface/issues/70)) ([4a36c2d](https://github.com/heliaxdev/zillions-interface/commit/4a36c2df6585f4d82c18f50c744c1446a3787801))
- newest-first sync ([#56](https://github.com/heliaxdev/zillions-interface/issues/56)) ([ebcbad4](https://github.com/heliaxdev/zillions-interface/commit/ebcbad4fa19754740da4f7c842b5387319d88c57))
- sync phases ([#57](https://github.com/heliaxdev/zillions-interface/issues/57)) ([dc37100](https://github.com/heliaxdev/zillions-interface/commit/dc37100a643abd4b5bb2b5b91eedd9ba4d78bd62))

## [1.7.3](https://github.com/heliaxdev/zillions-interface/compare/zillions-app-v1.7.2...zillions-app-v1.7.3) (2026-10-08)

### Bug Fixes

- shorten the total balance label ([5ef2c32](https://github.com/heliaxdev/zillions-interface/commit/5ef2c3287f7d33a4878622fde34847d2e6eb1747))

## [1.7.2](https://github.com/heliaxdev/zillions-interface/compare/zillions-app-v1.7.1...zillions-app-v1.7.2) (2026-10-07)

### Bug Fixes

- name and date shielded history mid-sync ([2e60763](https://github.com/heliaxdev/zillions-interface/commit/2e60763b633e7b423f354f6e7feca653737c924f))

## [1.7.1](https://github.com/heliaxdev/zillions-interface/compare/zillions-app-v1.7.0...zillions-app-v1.7.1) (2026-10-06)

### Bug Fixes

- keep a Sapling-only send with no change in history ([f7034d6](https://github.com/heliaxdev/zillions-interface/commit/f7034d632c91cbad892a06da745f4b05e330d861))

## [1.7.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-app-v1.6.0...zillions-app-v1.7.0) (2026-10-02)

### Features

- a move between our own shielded pools shows as Migrated ([8ebdd5f](https://github.com/heliaxdev/zillions-interface/commit/8ebdd5f80c3d02a77be9861a9b65d3c5d46c263f))
- migrate Orchard to Ironwood immediately ([ec2c5b1](https://github.com/heliaxdev/zillions-interface/commit/ec2c5b14551e9f598c8b41dcaf6b5c45e669fdbc))
- Move to Ironwood section and migration page (work in progress) ([95a800c](https://github.com/heliaxdev/zillions-interface/commit/95a800c6056b2efe5a51370c3f39b8bb9c214ed4))
- pending transactions show in history with a Status column ([0104e03](https://github.com/heliaxdev/zillions-interface/commit/0104e035b90e3bf7324a0af54ff1b514f86414f5))
- plan the private Orchard to Ironwood migration (ZIP 318) ([f763204](https://github.com/heliaxdev/zillions-interface/commit/f76320472e9cd0aa033d55390ed472543d336bd7))
- show the app version; mobile header ends with the menu ([98d5fd7](https://github.com/heliaxdev/zillions-interface/commit/98d5fd7ca7377ebb20afd8355f4fd3b4b4c82f84))

### Bug Fixes

- migration recommends a VPN, not Tor Browser ([730f857](https://github.com/heliaxdev/zillions-interface/commit/730f857f8b37cb363f422a9dc2c18def997f64b1))
- pending receipts showed a date thousands of years ahead ([2996fe0](https://github.com/heliaxdev/zillions-interface/commit/2996fe0f5f008c5a2950c32f7b9456bea002bf3b))

## [1.6.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-app-v1.5.0...zillions-app-v1.6.0) (2026-10-02)

### Features

- copy the receipt's addresses ([d4e6f7f](https://github.com/heliaxdev/zillions-interface/commit/d4e6f7f2bd85bf9c6b91a0f0f9d65d593f22741f))
- keep a transparent send's change transparent ([31ab51a](https://github.com/heliaxdev/zillions-interface/commit/31ab51af399c6a584610b9cdf89b304ac7e8e022))
- say when a transparent send moves funds to shielded ([854b484](https://github.com/heliaxdev/zillions-interface/commit/854b484b4a7cb5979c56dc13b863c56e614db8e2))
- show own transparent addresses as "Transparent" in history ([a2cce43](https://github.com/heliaxdev/zillions-interface/commit/a2cce437f3fb5efd8fbd42483c459c9595a7f4b1))

### Bug Fixes

- Max finds the no-change amount; the send form explains amounts it can't cover ([2d0a3e6](https://github.com/heliaxdev/zillions-interface/commit/2d0a3e6589c55e7d264d6fe7ee544aaede5551a3))
- name recent transactions in history soon after a reload ([6967a89](https://github.com/heliaxdev/zillions-interface/commit/6967a89312c96c6e9ba51322fa2042795019ad8e))
- no history flash on load ([a534372](https://github.com/heliaxdev/zillions-interface/commit/a534372847a9f082aa294ac034331b8830b7971e))
- read memos with upstream's ZIP 302 parser ([e918256](https://github.com/heliaxdev/zillions-interface/commit/e9182562ddb255b9382c149e7894d05d8da0a534))
- show sends to transparent addresses in history ([49dce47](https://github.com/heliaxdev/zillions-interface/commit/49dce4734d168b67cc5038904b1f33c5c8a6654e))
- show the last synced transparent state on load ([7ece6ec](https://github.com/heliaxdev/zillions-interface/commit/7ece6ecc9c7fcbf0e2324d41d230ecb0da0970aa))

## [1.5.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-app-v1.4.0...zillions-app-v1.5.0) (2026-10-02)

### Features

- a separate address per pending unshield ([7ceaffb](https://github.com/heliaxdev/zillions-interface/commit/7ceaffbdf1bb52a56d755db7b1366368904bfe41))
- add nullifiers check ([c861c47](https://github.com/heliaxdev/zillions-interface/commit/c861c47b583c24ec7d2cbf528e41a3ebba632dc8))
- add placeholder component ([e3762df](https://github.com/heliaxdev/zillions-interface/commit/e3762df9c300c42c39166c231201f70ac62103bb))
- cache transparent sync and blocks ([9db4713](https://github.com/heliaxdev/zillions-interface/commit/9db47132bce8724801639691db712ea6b462ed58))
- chain-tip bound, per-height zip212, pool warning ([2f8fbee](https://github.com/heliaxdev/zillions-interface/commit/2f8fbeef243f30fda0f0191b41723a5518c0e2b8))
- chunk ranges from the server's tip ([ec81048](https://github.com/heliaxdev/zillions-interface/commit/ec81048d4d362518a1725a0f85d8411bbb5fb936))
- clean code ([332dc79](https://github.com/heliaxdev/zillions-interface/commit/332dc795d42bcc2c94b68c770072f270bfee9469))
- drop sends until zcore builds transactions ([4c3c025](https://github.com/heliaxdev/zillions-interface/commit/4c3c025720da3bc0b4f29a07cca4ac616355d2ee))
- drop the memo field from send ([e74e80c](https://github.com/heliaxdev/zillions-interface/commit/e74e80ca46e22ec568288d8529beaad28b343f25))
- filter undefined spent notes ([6cae166](https://github.com/heliaxdev/zillions-interface/commit/6cae166b05c2798a4677011a15637921b733fccd))
- fresh header address on every view ([203ff1d](https://github.com/heliaxdev/zillions-interface/commit/203ff1d81ac4590c8134e4d156838a5f74d202bf))
- full note decryption ([99db2ab](https://github.com/heliaxdev/zillions-interface/commit/99db2abdae01d7a618e0af3853a5f77bdf1ed7fb))
- full notes from the indexer's memos and outgoing ([903813d](https://github.com/heliaxdev/zillions-interface/commit/903813dbc9ce0b247ff10be2e91f9b0f98bd53a8))
- hardcode the orchard chunk range ([3dca7f2](https://github.com/heliaxdev/zillions-interface/commit/3dca7f22764224174b17f2ebb419e07e52796754))
- integrate with UI ([aaddfc5](https://github.com/heliaxdev/zillions-interface/commit/aaddfc5e6b5e738daef0f94eeb6fcd3479cf006e))
- ironwood in the app ([6bfb78c](https://github.com/heliaxdev/zillions-interface/commit/6bfb78c41c4dcd8add29b6ee1d3f75f7bc0c45d7))
- isolate db layer ([a5263b0](https://github.com/heliaxdev/zillions-interface/commit/a5263b0775a24e36a80a35de5dd48fe3b7566976))
- keep what spending a note needs ([ee79d70](https://github.com/heliaxdev/zillions-interface/commit/ee79d7025568f43b1df33bc0631c3606e58f5b57))
- mobile bottom nav and tappable tooltips ([4c8a2e3](https://github.com/heliaxdev/zillions-interface/commit/4c8a2e3400a46f03db47edd3dba075d9f9e6bfb5))
- note crawler ([c70bfa8](https://github.com/heliaxdev/zillions-interface/commit/c70bfa81d37dc5fc70aabec35026e2ebff33a2e6))
- one history entry per transaction ([87b1059](https://github.com/heliaxdev/zillions-interface/commit/87b10598aa83bea6586bd5c27681d41ebce81838))
- optional birthday ([3e8dcff](https://github.com/heliaxdev/zillions-interface/commit/3e8dcffa11565d5db2275f00981d8e4b2c1e71f5))
- orchard chunks on the 2^14 grid ([a0f795b](https://github.com/heliaxdev/zillions-interface/commit/a0f795b1e308a5636cee068967190d0a028d6a77))
- orchard compact notes from /ciphertexts ([a14e2b3](https://github.com/heliaxdev/zillions-interface/commit/a14e2b34f6f1325d34523e6884fe7626e33d09b4))
- orchard spend tracking ([8537d0f](https://github.com/heliaxdev/zillions-interface/commit/8537d0fabdb2c7b440d96d94c96908483164ef9c))
- parallel zcrawler ([e220bef](https://github.com/heliaxdev/zillions-interface/commit/e220bef381c5e8037c3106ece7285fdeb9d6b869))
- pending sends, sends across pools, and retries ([5eb9aec](https://github.com/heliaxdev/zillions-interface/commit/5eb9aecf83b71bde309e0ec3dd0cfb65383f7396))
- pool-filtered crawl ([8224823](https://github.com/heliaxdev/zillions-interface/commit/8224823360cd659dc0236dacd6d142c88f82c201))
- prove Sapling spends and outputs ([e608514](https://github.com/heliaxdev/zillions-interface/commit/e608514df0705299491bcf5803a49d9f0c13a623))
- render received notes ([0d5b219](https://github.com/heliaxdev/zillions-interface/commit/0d5b2196803b26af901e4dbc7649059604d4dfa0))
- render spent notes ([6134f1e](https://github.com/heliaxdev/zillions-interface/commit/6134f1e6c925d8696d2c48292d10d6039dbbb1bf))
- rescan the tip chunk, stop at the birthday ([81fcdc2](https://github.com/heliaxdev/zillions-interface/commit/81fcdc2da6b6afdb55977225123541cccd8b7c65))
- rotate addresses in the app and keychain ([f44ba73](https://github.com/heliaxdev/zillions-interface/commit/f44ba7371913d53ad7a32c2c0ae89ec63764af46))
- sapling compact notes from /ciphertexts ([f909feb](https://github.com/heliaxdev/zillions-interface/commit/f909feb9d989114137e475f4befa7b9d81e87b13))
- sapling spend tracking via /sync ([efdc5da](https://github.com/heliaxdev/zillions-interface/commit/efdc5daaf0eeefd9361ff83dd218ca73ae423b43))
- scan from last to first ([57803ec](https://github.com/heliaxdev/zillions-interface/commit/57803ecc4c0aa0a0fab5ee043107a8783118f669))
- send and unshield again, on zcore ([a2d3a13](https://github.com/heliaxdev/zillions-interface/commit/a2d3a137ae73c9715726e25c3f259e3b497f3bf0))
- shield through upstream's shielding planner ([877163d](https://github.com/heliaxdev/zillions-interface/commit/877163dc6c0a83c967323620ec638305e31557e4))
- shield transparent funds from the app ([892b9e3](https://github.com/heliaxdev/zillions-interface/commit/892b9e3c3624f0328242221bfb1e2839c6b131fa))
- show the recipient of shielded sends ([010558b](https://github.com/heliaxdev/zillions-interface/commit/010558b9fb3444a3876fc6978888cb701167dc5b))
- sync from the remote indexer's full history ([9c2bf68](https://github.com/heliaxdev/zillions-interface/commit/9c2bf68f58b09c7d6db467948db89b9c92255e36))
- sync oldest-first and find spends without the local crawler ([cc6892f](https://github.com/heliaxdev/zillions-interface/commit/cc6892fca2f5e756a7da468de9fb18aa9d7fd548))
- transparent balance and history ([0667781](https://github.com/heliaxdev/zillions-interface/commit/06677810ab62392cf3f64bfe5236c3f917697546))
- transparent derivation, tx parsing, lightwalletd client ([8061599](https://github.com/heliaxdev/zillions-interface/commit/80615992a930567ab457aaa1517525c32ae36094))
- update balance on progress ([8b0a12a](https://github.com/heliaxdev/zillions-interface/commit/8b0a12a4283324b7b205b5a59599c53cc3d3c9ed))
- update chunks endpoint ([5cd7f93](https://github.com/heliaxdev/zillions-interface/commit/5cd7f93a516a00515bc32e7178ac5c5ba8489ade))
- zcore crate on NU6.3 releases ([4a234bd](https://github.com/heliaxdev/zillions-interface/commit/4a234bd28b9bb216f6ed049377caff75afc42709))

### Bug Fixes

- build the app without Node's Buffer in tests ([da497ab](https://github.com/heliaxdev/zillions-interface/commit/da497ab52918124a39b56d916f495b89f56bb488))
- decrypt internal-scope change notes ([1dc311a](https://github.com/heliaxdev/zillions-interface/commit/1dc311aa16288c9976d581792e50e047b5d1bc61))
- home buttons responsive layout ([b0d7473](https://github.com/heliaxdev/zillions-interface/commit/b0d7473b51acde5f9707a91b1ddb5d12c37954e3))
- look up history blocks even when the crawl fails ([0b77b8b](https://github.com/heliaxdev/zillions-interface/commit/0b77b8bbb6b9973f9d01dc297578a4e82fdac745))
- match spends by nf_tag ([2c795af](https://github.com/heliaxdev/zillions-interface/commit/2c795af256d3119362257427442e8c9ba139ae29))
- transparent addresses in history ([72e6769](https://github.com/heliaxdev/zillions-interface/commit/72e67696aacfb37ad12c8909f91841c83a0d6005))
- typecheck errors in fresh and unshield addresses ([55762d9](https://github.com/heliaxdev/zillions-interface/commit/55762d962000b95d901ff1f0f39b488369b52540))

### Performance Improvements

- stream-fold orchard nullifiers ([7983b0f](https://github.com/heliaxdev/zillions-interface/commit/7983b0f33935a13f47073120254012f1e3447dba))

## [1.4.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-app-v1.3.0...zillions-app-v1.4.0) (2026-07-11)

### Features

- format progress percentage ([9f8671c](https://github.com/heliaxdev/zillions-interface/commit/9f8671c82c29b4663a79f7e0fb0fa0403a00d4cc))

### Bug Fixes

- recover from corrupt wallet cache ([#34](https://github.com/heliaxdev/zillions-interface/issues/34)) ([9b99bb4](https://github.com/heliaxdev/zillions-interface/commit/9b99bb486050ea45dc4af72f5e764bb4930b2b0b))

## [1.3.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-app-v1.2.0...zillions-app-v1.3.0) (2026-07-10)

### Features

- add transfer success state ([#16](https://github.com/heliaxdev/zillions-interface/issues/16)) ([4e2e166](https://github.com/heliaxdev/zillions-interface/commit/4e2e1666ee027a4a760f05950f27c03aa045affc))

## [1.2.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-app-v1.1.0...zillions-app-v1.2.0) (2026-07-10)

### Features

- add shield icon ([2abd095](https://github.com/heliaxdev/zillions-interface/commit/2abd09522577c5e02cc54b558a403ea0d7833550))
- add the transaction page ([#14](https://github.com/heliaxdev/zillions-interface/issues/14)) ([272fd7a](https://github.com/heliaxdev/zillions-interface/commit/272fd7a0d97d0de41bea7a88a627c23a6201742a))
- align transfer forms ([1c2d79c](https://github.com/heliaxdev/zillions-interface/commit/1c2d79c5926bbfd36d950d0400201c22c228f805))
- improve pending communication ([b39b6e2](https://github.com/heliaxdev/zillions-interface/commit/b39b6e26b6cd0c753a91e9f69c32d2a6eeed3819))
- restore full history after sync ([#12](https://github.com/heliaxdev/zillions-interface/issues/12)) ([8c697db](https://github.com/heliaxdev/zillions-interface/commit/8c697db6f817b8c79701560ab1ebf9394e985a97))
- sapling send support ([#10](https://github.com/heliaxdev/zillions-interface/issues/10)) ([65965ca](https://github.com/heliaxdev/zillions-interface/commit/65965ca83ee5e59e199ebc7a4571f0954e3b40fb))
- show pending balance ([41ee005](https://github.com/heliaxdev/zillions-interface/commit/41ee00542e9fac462e0479b17583663c311d9521))

## [1.1.0](https://github.com/heliaxdev/zillions-interface/compare/zillions-app-v1.0.0...zillions-app-v1.1.0) (2026-07-07)

### Features

- bump min keychain version ([72fdb47](https://github.com/heliaxdev/zillions-interface/commit/72fdb478f617d5c814ef38b94c5f30c81072eba2))
- consolidate the SDK behind a single @zillions/sdk package ([#4](https://github.com/heliaxdev/zillions-interface/issues/4)) ([7e5b0ef](https://github.com/heliaxdev/zillions-interface/commit/7e5b0efdcff8279089f15d5a921892fd598a0af0))
- JS-driven wallet sync ([#6](https://github.com/heliaxdev/zillions-interface/issues/6)) ([3654bd1](https://github.com/heliaxdev/zillions-interface/commit/3654bd1159a5f1618090b9c92098faac9902ded7))

## 1.0.0 (2026-07-07)

### Features

- add keychain min version check ([fdff526](https://github.com/heliaxdev/zillions-interface/commit/fdff52685b9ebf2d3bfd5f024902a7c900ceb80f))

### Bug Fixes

- unify React on 19.2.7 across app and keychain ([#3](https://github.com/heliaxdev/zillions-interface/issues/3)) ([b7c3842](https://github.com/heliaxdev/zillions-interface/commit/b7c38425e500bba2928b105e23c2740130302c39))
